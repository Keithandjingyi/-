const { app, BrowserWindow, dialog, ipcMain, net, protocol, session } = require('electron');
const { randomUUID } = require('node:crypto');
const { mkdir, readFile, realpath, rename, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { isInside, scanPhotos } = require('./library.cjs');

const origin = 'album://local';
const dist = path.resolve(__dirname, '../dist');
const staticTypes = new Map([
  ['/index.html', 'text/html; charset=utf-8'],
  ['/styles.css', 'text/css; charset=utf-8'],
  ['/app.js', 'text/javascript; charset=utf-8'],
  ['/hand_landmarker.task', 'application/octet-stream'],
]);
const csp = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self'; media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";

protocol.registerSchemesAsPrivileged([
  { scheme: 'album', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

app.setName('隔空相册');
let mainWindow;
let library;
let preferences;

function isAlbumUrl(url) {
  return url === origin || url?.startsWith(`${origin}/`);
}

async function fileResponse(file, mime, extraHeaders = {}) {
  const response = await net.fetch(pathToFileURL(file).href);
  return new Response(response.body, {
    status: response.status,
    headers: { 'Content-Type': mime, ...extraHeaders },
  });
}

async function serveAlbum(request) {
  const url = new URL(request.url);
  if (url.host !== 'local' || request.method !== 'GET') return new Response(null, { status: 404 });
  const filename = url.pathname === '/' ? '/index.html' : url.pathname;
  const type = staticTypes.get(filename);
  try {
    if (type) return await fileResponse(path.join(dist, filename.slice(1)), type, { 'Content-Security-Policy': csp });
    if (/^\/wasm\/vision_wasm_[a-z_]+\.(js|wasm)$/.test(filename)) {
      const mime = filename.endsWith('.wasm') ? 'application/wasm' : 'text/javascript; charset=utf-8';
      return await fileResponse(path.join(dist, filename.slice(1)), mime);
    }
    const match = /^\/photo\/([a-f0-9-]+)\/(\d+)$/.exec(filename);
    const currentLibrary = library;
    const photo = match && currentLibrary?.id === match[1] && currentLibrary.photos[Number(match[2])];
    if (photo) {
      const file = await realpath(photo.file);
      if (isInside(currentLibrary.root, file)) {
        return await fileResponse(file, photo.mime, { 'Cache-Control': 'no-store' });
      }
    }
  } catch {
    return new Response(null, { status: 404 });
  }
  return new Response(null, { status: 404 });
}

function getPreferencesFile() {
  return path.join(app.getPath('userData'), 'album-settings.json');
}

async function readPreferences() {
  try {
    const saved = JSON.parse(await readFile(getPreferencesFile(), 'utf8'));
    return {
      folder: typeof saved?.folder === 'string' && path.isAbsolute(saved.folder) ? saved.folder : '',
      includeSubfolders: saved?.includeSubfolders === true,
    };
  } catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) console.error(error);
    return { folder: '', includeSubfolders: false };
  }
}

async function writePreferences(settings) {
  const file = getPreferencesFile();
  const temporaryFile = `${file}.${randomUUID()}.tmp`;
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(temporaryFile, JSON.stringify(settings, null, 2), 'utf8');
  await rename(temporaryFile, file);
}

function snapshot(settings, currentLibrary, message = '') {
  return {
    folder: settings.folder,
    folderName: path.basename(settings.folder) || settings.folder,
    includeSubfolders: settings.includeSubfolders,
    message,
    photos: currentLibrary?.photos.map(({ name, relativeName }, index) => ({
      name,
      relativeName,
      url: `${origin}/photo/${currentLibrary.id}/${index}`,
    })) ?? [],
  };
}

let scanQueue = Promise.resolve();
function loadFolder(getSettings) {
  const operation = scanQueue.then(async () => {
    const settings = getSettings();
    let nextLibrary;
    let message = '';
    if (settings.folder) {
      try {
        nextLibrary = { ...await scanPhotos(settings.folder, settings.includeSubfolders), id: randomUUID() };
        if (nextLibrary.skipped) message = `有 ${nextLibrary.skipped} 个子文件夹无法读取。`;
      } catch {
        message = '无法读取这个文件夹，请检查路径、磁盘连接或访问权限。';
      }
    }
    library = nextLibrary;
    preferences = settings;
    try {
      await writePreferences(settings);
    } catch (error) {
      console.error(error);
      message += '此次目录设置无法保存。';
    }
    return snapshot(settings, library, message);
  });
  scanQueue = operation.catch(console.error);
  return operation;
}

function registerLibraryHandlers() {
  function handle(channel, listener) {
    ipcMain.handle(channel, (event, ...args) => {
      if (!isAlbumUrl(event.senderFrame?.url) || event.sender !== mainWindow?.webContents) {
        throw Error('请求来自未知页面');
      }
      return listener(...args);
    });
  }
  handle('album:restore', () => loadFolder(() => preferences));
  handle('album:refresh', (includeSubfolders) => loadFolder(() => ({
    ...preferences,
    includeSubfolders: includeSubfolders === true,
  })));
  handle('album:choose-folder', async () => {
    const options = { title: '选择照片文件夹', properties: ['openDirectory', 'dontAddToRecent'] };
    if (preferences.folder) options.defaultPath = preferences.folder;
    const selection = await dialog.showOpenDialog(mainWindow, options);
    if (selection.canceled || !selection.filePaths[0]) return null;
    return loadFolder(() => ({ ...preferences, folder: selection.filePaths[0] }));
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 720,
    minHeight: 580,
    backgroundColor: '#0b1020',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  mainWindow.removeMenu();
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault());
  void mainWindow.loadURL(`${origin}/index.html`);
}

app.whenReady().then(async () => {
  preferences = await readPreferences();
  protocol.handle('album', serveAlbum);
  const appSession = session.defaultSession;
  appSession.setPermissionCheckHandler((contents, permission, requestingOrigin, details) => (
    permission === 'media' && details.mediaType !== 'audio' && details.isMainFrame
      && isAlbumUrl(requestingOrigin) && contents === mainWindow?.webContents
  ));
  appSession.setPermissionRequestHandler((contents, permission, callback, details) => {
    callback(permission === 'media' && details.isMainFrame && details.mediaTypes?.length === 1 && details.mediaTypes[0] === 'video'
      && isAlbumUrl(details.requestingUrl) && contents === mainWindow?.webContents);
  });
  registerLibraryHandlers();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}).catch((error) => {
  console.error(error);
  app.quit();
});

app.on('window-all-closed', () => app.quit());
