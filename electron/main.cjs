const { app, BrowserWindow, dialog, safeStorage, session, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');

app.setName('Deck Studio Desktop');
if (!app.requestSingleInstanceLock()) app.quit();

let mainWindow;
let server;
let ollamaProcess;
let quitting = false;

const appRoot = app.getAppPath();
const userRoot = app.getPath('userData');
const dataRoot = path.join(userRoot, 'data');
const uploadRoot = path.join(userRoot, 'uploads');
const exportRoot = path.join(userRoot, 'exports');

function exists(file) {
  try { return fs.existsSync(file); } catch { return false; }
}

async function migrateFolder(source, destination) {
  if (!exists(source) || exists(destination)) return;
  await fs.promises.mkdir(path.dirname(destination), { recursive: true });
  await fs.promises.cp(source, destination, { recursive: true, errorOnExist: false, force: false });
}

async function reservePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(error => error ? reject(error) : resolve(port));
    });
  });
}

async function ollamaModels() {
  try {
    const response = await fetch('http://127.0.0.1:11434/api/tags', { signal: AbortSignal.timeout(1200) });
    if (!response.ok) return null;
    return (await response.json()).models || [];
  } catch { return null; }
}

async function ensureOllama() {
  if (await ollamaModels()) return;
  const candidates = [
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'Ollama', 'ollama.exe'),
    process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Ollama', 'ollama.exe'),
    'C:\\Users\\' + (process.env.USERNAME || '') + '\\AppData\\Local\\Programs\\Ollama\\ollama.exe'
  ].filter(Boolean);
  const executable = candidates.find(exists);
  if (!executable) return;

  try {
    ollamaProcess = spawn(executable, ['serve'], { windowsHide: true, stdio: 'ignore' });
    ollamaProcess.once('error', () => { ollamaProcess = null; });
    for (let attempt = 0; attempt < 30; attempt++) {
      if (await ollamaModels()) return;
      await new Promise(resolve => setTimeout(resolve, 300));
    }
  } catch { ollamaProcess = null; }
}

const windowRules = { contextIsolation: true, nodeIntegration: false, sandbox: true };
const sameOrigin = (url, origin) => { try { return new URL(url).origin === origin; } catch { return false; } };

/** The local server runs in this process and uses these two features through it. */
globalThis.deckStudioDesktop = {
  // Windows ties the encryption to the signed-in user account.
  encrypt: text => { if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows could not encrypt the key, so it was not saved.'); return safeStorage.encryptString(text).toString('base64'); },
  decrypt: value => safeStorage.decryptString(Buffer.from(value, 'base64')),
  async renderPdf(url) {
    const page = new BrowserWindow({ show: false, width: 1280, height: 800, webPreferences: windowRules });
    try {
      const origin = new URL(url).origin;
      page.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      page.webContents.on('will-navigate', (event, next) => { if (!sameOrigin(next, origin)) event.preventDefault(); });
      await page.loadURL(url);
      for (let attempt = 0; attempt < 150; attempt++) {
        const state = await page.webContents.executeJavaScript("document.documentElement.dataset.ready || ''");
        if (state === 'true') return await page.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } });
        if (state === 'error') break;
        await new Promise(resolve => setTimeout(resolve, 200));
      }
      throw new Error('The PDF pages could not be prepared. Your presentation has not changed.');
    } finally { page.destroy(); }
  }
};

async function startWorkspaceServer() {
  // Older builds shipped starting data inside the app folder. Copy it once, and never overwrite.
  await migrateFolder(path.join(appRoot, 'data'), dataRoot);
  await migrateFolder(path.join(appRoot, 'public', 'uploads'), path.join(uploadRoot, 'uploads'));
  await fs.promises.mkdir(dataRoot, { recursive: true });
  await fs.promises.mkdir(path.join(uploadRoot, 'uploads'), { recursive: true });
  await fs.promises.mkdir(exportRoot, { recursive: true });

  const port = await reservePort();
  process.env.PORT = String(port);
  process.env.FRAME_DATA_DIR = dataRoot;
  process.env.FRAME_UPLOADS_ROOT = uploadRoot;
  process.env.FRAME_EXPORTS_DIR = exportRoot;
  delete process.env.VERCEL;
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.APP_PASSWORD;
  delete process.env.DOKIE_MCP_TOKEN;

  const workspace = await import(pathToFileURL(path.join(appRoot, 'server.mjs')).href);
  server = workspace.server;
  const origin = `http://127.0.0.1:${port}`;
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch(`${origin}/api/bootstrap`, { signal: AbortSignal.timeout(1000) });
      if (response.ok) return origin;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error('The local workspace server did not start.');
}

function createWindow(origin) {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 720,
    minHeight: 560,
    show: false,
    title: 'Deck Studio Desktop',
    backgroundColor: '#f5f8fc',
    autoHideMenuBar: true,
    webPreferences: windowRules
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!sameOrigin(url, origin)) event.preventDefault();
  });
  // Without this, Electron silently refuses to close a page that still has unsaved work.
  mainWindow.webContents.on('will-prevent-unload', event => {
    const choice = dialog.showMessageBoxSync(mainWindow, { type: 'question', buttons: ['Stay', 'Leave'], defaultId: 0, cancelId: 0, message: 'Your last changes are still being saved.', detail: 'Stay for a moment to let them finish, or leave now.' });
    if (choice === 1) event.preventDefault();
  });
  session.defaultSession.setPermissionRequestHandler((contents, permission, allow) => allow(['fullscreen', 'clipboard-sanitized-write'].includes(permission) && sameOrigin(contents.getURL(), origin)));
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.loadURL(origin);
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  const origin = await startWorkspaceServer();
  createWindow(origin);
  // The studio does not wait for Ollama. Its models appear once it is ready.
  await ensureOllama();
  mainWindow?.webContents.executeJavaScript("window.dispatchEvent(new Event('models-ready'))").catch(() => {});
}).catch(error => {
  dialog.showErrorBox('Deck Studio Desktop could not start', error.message || String(error));
  app.quit();
});

app.on('before-quit', () => {
  quitting = true;
  if (server?.listening) server.close();
  if (ollamaProcess && !ollamaProcess.killed) ollamaProcess.kill();
});

app.on('window-all-closed', () => {
  if (!quitting) app.quit();
});

function pathToFileURL(file) {
  return require('node:url').pathToFileURL(file);
}
