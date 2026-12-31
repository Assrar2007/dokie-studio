import nativeFs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AsyncLocalStorage } from 'node:async_hooks';
import blobSdk from './blob-sdk.cjs';

const root = path.dirname(fileURLToPath(import.meta.url));
export const IS_VERCEL = Boolean(process.env.VERCEL);
export const DATA_ROOT = path.resolve(process.env.FRAME_DATA_DIR || path.join(root, 'data'));
export const PUBLIC_ROOT = path.join(root, 'public');
export const UPLOAD_PUBLIC_ROOT = path.resolve(process.env.FRAME_UPLOADS_ROOT || (IS_VERCEL ? path.join(DATA_ROOT, 'blob-files') : PUBLIC_ROOT));
export const EXPORTS_ROOT = path.resolve(process.env.FRAME_EXPORTS_DIR || path.join(root, 'exports'));
export const UPLOADS_ROOT = path.join(UPLOAD_PUBLIC_ROOT, 'uploads');
/** Account records. Kept apart from every workspace. */
export const ACCOUNTS_ROOT = `${DATA_ROOT}-accounts`;

/**
 * Hosted storage belongs to one workspace at a time. Each request runs inside its user's workspace,
 * so the same file paths lead to different private folders. The site owner keeps the original
 * folder (prefix ''), so nothing has to be moved. Outside a workspace only account records can be used.
 */
const workspace = new AsyncLocalStorage();
export const inWorkspace = (prefix, fn) => workspace.run({ prefix }, fn);
export const workspacePrefix = () => workspace.getStore()?.prefix;

const { get, list, put, del } = blobSdk;
const blobStoreEnabled = IS_VERCEL;
const makeError = (message, code) => Object.assign(new Error(message), { code });

function inside(base, absolute) {
  const relative = path.relative(base, absolute);
  if (relative === '') return '';
  if (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)) return relative.split(path.sep).join('/');
  return null;
}
function storageKey(file) {
  const absolute = path.resolve(file), account = inside(ACCOUNTS_ROOT, absolute);
  if (account !== null) return 'accounts/' + account;
  for (const [base, prefix] of [[DATA_ROOT, 'workspace-data/'], [UPLOADS_ROOT, 'uploads/']]) {
    const relative = inside(base, absolute);
    if (relative === null) continue;
    const owner = workspacePrefix();
    if (blobStoreEnabled && owner === undefined) throw makeError('No workspace is selected for this request.', 'NO_WORKSPACE');
    return (owner || '') + prefix + relative;
  }
  return null;
}

/** A Blob store can be connected with a read-write token, or (newer projects) with BLOB_STORE_ID and Vercel's OIDC sign-in. */
export const blobConnected = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
function assertBlobReady() {
  if (!blobConnected()) throw new Error('Vercel storage is not connected. Create a private Blob store for this project.');
}

async function blobBytes(key) {
  assertBlobReady();
  const result = await get(key, { access: 'private', useCache: false });
  if (!result) throw makeError(`No such file: ${key}`, 'ENOENT');
  if (result.statusCode !== 200 || !result.stream) throw new Error('Private storage did not respond as expected. Try again.');
  return Buffer.from(await new Response(result.stream).arrayBuffer());
}

function contentType(file) {
  const ext = path.extname(file).toLowerCase();
  return ({ '.json':'application/json', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.svg':'image/svg+xml', '.pdf':'application/pdf', '.pptx':'application/vnd.openxmlformats-officedocument.presentationml.presentation', '.docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.csv':'text/csv', '.md':'text/markdown', '.txt':'text/plain' })[ext] || 'application/octet-stream';
}

async function putBytes(key, file, data, overwrite = true) {
  assertBlobReady();
  try { await put(key, data, { access: 'private', allowOverwrite: overwrite, contentType: contentType(file), cacheControlMaxAge: 60 }); }
  catch (e) { if (!overwrite && await exactBlob(key)) throw makeError(`File exists: ${key}`, 'EEXIST'); throw e; }
}

async function exactBlob(key) {
  assertBlobReady();
  let cursor;
  do {
    const page = await list({ prefix: key, limit: 1000, ...(cursor ? { cursor } : {}) });
    const found = page.blobs.find(blob => blob.pathname === key);
    if (found) return found;
    cursor = page.cursor;
  } while (cursor);
  return null;
}

async function listDirectory(keyPrefix) {
  assertBlobReady();
  const names = new Set();
  let cursor;
  do {
    const page = await list({ prefix: keyPrefix, limit: 1000, ...(cursor ? { cursor } : {}) });
    for (const blob of page.blobs) {
      const remainder = blob.pathname.slice(keyPrefix.length);
      if (remainder) names.add(remainder.split('/')[0]);
    }
    cursor = page.cursor;
  } while (cursor);
  return [...names].sort();
}

async function readFile(file, options) {
  const key = storageKey(file);
  if (!blobStoreEnabled || !key) return nativeFs.readFile(file, options);
  const data = await blobBytes(key);
  const encoding = typeof options === 'string' ? options : options?.encoding;
  return encoding ? data.toString(encoding) : data;
}

async function writeFile(file, data, options) {
  const key = storageKey(file);
  if (!blobStoreEnabled || !key) return nativeFs.writeFile(file, data, options);
  const encoding = typeof options === 'string' ? options : options?.encoding || 'utf8';
  const bytes = Buffer.isBuffer(data) || data instanceof Uint8Array ? Buffer.from(data) : Buffer.from(String(data), encoding);
  // flag 'wx' creates the file only if it does not exist yet, as in Node.
  await putBytes(key, file, bytes, options?.flag !== 'wx');
}

async function readdir(directory, options) {
  const key = storageKey(directory);
  if (!blobStoreEnabled || !key) return nativeFs.readdir(directory, options);
  const names = await listDirectory(key.endsWith('/') ? key : `${key}/`);
  return options?.withFileTypes ? names.map(name => ({ name, isFile: () => false, isDirectory: () => true })) : names;
}

async function mkdir(directory, options) {
  const key = storageKey(directory);
  if (blobStoreEnabled && key) return undefined;
  return nativeFs.mkdir(directory, options);
}

async function stat(file) {
  const key = storageKey(file);
  if (!blobStoreEnabled || !key) return nativeFs.stat(file);
  const blob = await exactBlob(key);
  if (!blob) throw makeError(`No such file: ${file}`, 'ENOENT');
  const timestamp = new Date(blob.uploadedAt || Date.now());
  return { size: blob.size, mtime: timestamp, birthtime: timestamp, isFile: () => true, isDirectory: () => false };
}

async function access(file) {
  const key = storageKey(file);
  if (!blobStoreEnabled || !key) return nativeFs.access(file);
  if (!await exactBlob(key)) throw makeError(`No such file: ${file}`, 'ENOENT');
}

async function unlink(file) {
  const key = storageKey(file);
  if (!blobStoreEnabled || !key) return nativeFs.unlink(file);
  const blob = await exactBlob(key);
  if (!blob) throw makeError(`No such file: ${file}`, 'ENOENT');
  await del(key, { access: 'private' });
}

async function rename(source, destination) {
  const from = storageKey(source), to = storageKey(destination);
  if (!blobStoreEnabled || !from || !to) return nativeFs.rename(source, destination);
  const bytes = await blobBytes(from);
  await putBytes(to, destination, bytes);
  const current = await exactBlob(from);
  if (current) await del(from, { access: 'private' });
}

/** Bytes stored by the current hosted workspace. */
export async function workspaceBytes() {
  if (!blobStoreEnabled) return 0;
  assertBlobReady();
  const owner = workspacePrefix(); if (owner === undefined) throw makeError('No workspace is selected for this request.', 'NO_WORKSPACE');
  let total = 0, cursor;
  do {
    const page = await list({ prefix: `${owner}workspace-data/`, limit: 1000, ...(cursor ? { cursor } : {}) });
    for (const blob of page.blobs) total += blob.size || 0;
    cursor = page.cursor;
  } while (cursor);
  return total;
}

const overrides = { readFile, writeFile, readdir, mkdir, stat, access, unlink, rename };
export const fs = new Proxy(nativeFs, {
  get(target, property) {
    if (property in overrides) return overrides[property];
    const value = Reflect.get(target, property, target);
    return typeof value === 'function' ? value.bind(target) : value;
  }
});
