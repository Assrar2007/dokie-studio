const { app, BrowserWindow, dialog, shell } = require('electron');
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

async function startWorkspaceServer() {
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
    minWidth: 1040,
    minHeight: 700,
    show: false,
    title: 'Deck Studio Desktop',
    backgroundColor: '#f5f8fc',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(origin)) event.preventDefault();
  });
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
  await ensureOllama();
  const origin = await startWorkspaceServer();
  createWindow(origin);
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
