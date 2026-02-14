import { app, BrowserWindow, ipcMain, session } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
// Get __dirname in ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// For packaged app, preload.js is in the same directory as main.js (dist-electron)
const getPreloadPath = () => {
    if (app.isPackaged) {
        return path.join(app.getAppPath(), 'dist-electron', 'preload.js');
    }
    return path.join(__dirname, 'preload.js');
};
const isDev = process.env.NODE_ENV === 'development';
let mainWindow = null;
function createWindow() {
    const preloadPath = getPreloadPath();
    mainWindow = new BrowserWindow({
        width: 1400,
        height: 900,
        minWidth: 1000,
        minHeight: 700,
        backgroundColor: '#0a0a0a',
        titleBarStyle: 'hiddenInset',
        trafficLightPosition: { x: 20, y: 20 },
        webPreferences: {
            preload: preloadPath,
            contextIsolation: true,
            nodeIntegration: false,
        },
    });
    if (isDev) {
        mainWindow.loadURL('http://localhost:3000');
        mainWindow.webContents.openDevTools();
    }
    else {
        const indexPath = app.isPackaged
            ? path.join(app.getAppPath(), 'dist', 'index.html')
            : path.join(__dirname, '../dist/index.html');
        mainWindow.loadFile(indexPath);
    }
    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}
app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});
app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
    }
});
// Handle Grok API GET requests (e.g. list models)
ipcMain.handle('grok-api-get', async (_, { endpoint, apiKey }) => {
    try {
        const response = await fetch(`https://api.x.ai/v1${endpoint}`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
            },
        });
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.error?.message || `API Error: ${response.status}`);
        }
        return await response.json();
    }
    catch (error) {
        throw new Error(error.message || 'Failed to fetch from Grok API');
    }
});
// Handle Grok API calls from renderer
ipcMain.handle('grok-api', async (_, { endpoint, body, apiKey }) => {
    try {
        const response = await fetch(`https://api.x.ai/v1${endpoint}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`,
            },
            body: JSON.stringify(body),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error?.message || `API Error: ${response.status}`);
        }
        return await response.json();
    }
    catch (error) {
        throw new Error(error.message || 'Failed to call Grok API');
    }
});
// Handle Claude API calls from renderer
ipcMain.handle('claude-api', async (_, { body, apiKey }) => {
    try {
        const response = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01',
            },
            body: JSON.stringify(body),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error?.message || `API Error: ${response.status}`);
        }
        return await response.json();
    }
    catch (error) {
        throw new Error(error.message || 'Failed to call Claude API');
    }
});
// Camera thumbnails: store on disk to avoid localStorage quota (base64 images are huge)
const getThumbnailsDir = () => {
    const dir = path.join(app.getPath('userData'), 'camera_thumbnails');
    if (!fs.existsSync(dir))
        fs.mkdirSync(dir, { recursive: true });
    return dir;
};
ipcMain.handle('save-thumbnail', async (_, cameraId, dataUrl) => {
    try {
        const dir = getThumbnailsDir();
        const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, '');
        const buf = Buffer.from(base64, 'base64');
        const safeId = cameraId.replace(/[^a-zA-Z0-9_-]/g, '_');
        const filePath = path.join(dir, `${safeId}.jpg`);
        fs.writeFileSync(filePath, buf);
    }
    catch (e) {
        throw new Error(e.message || 'Failed to save thumbnail');
    }
});
ipcMain.handle('load-thumbnail', async (_, cameraId) => {
    try {
        const dir = getThumbnailsDir();
        const safeId = cameraId.replace(/[^a-zA-Z0-9_-]/g, '_');
        const filePath = path.join(dir, `${safeId}.jpg`);
        if (!fs.existsSync(filePath))
            return null;
        const buf = fs.readFileSync(filePath);
        return `data:image/jpeg;base64,${buf.toString('base64')}`;
    }
    catch {
        return null;
    }
});
ipcMain.handle('list-thumbnails', async () => {
    try {
        const dir = getThumbnailsDir();
        const files = fs.readdirSync(dir);
        return files.filter(f => f.endsWith('.jpg')).map(f => f.replace(/\.jpg$/, ''));
    }
    catch {
        return [];
    }
});
ipcMain.handle('delete-thumbnail', async (_, cameraId) => {
    try {
        const dir = getThumbnailsDir();
        const safeId = cameraId.replace(/[^a-zA-Z0-9_-]/g, '_');
        const filePath = path.join(dir, `${safeId}.jpg`);
        if (fs.existsSync(filePath))
            fs.unlinkSync(filePath);
    }
    catch {
        // ignore
    }
});
// Fetch image URL and return as data URL (bypasses CORS for gallery thumbnails)
ipcMain.handle('fetch-image', async (_, url) => {
    try {
        const response = await fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'image/webp,image/apng,image/*,*/*;q=0.8',
                'Referer': new URL(url).origin + '/',
            },
        });
        if (!response.ok)
            return null;
        const buf = Buffer.from(await response.arrayBuffer());
        const contentType = response.headers.get('content-type') || 'image/jpeg';
        const base64 = buf.toString('base64');
        return `data:${contentType};base64,${base64}`;
    }
    catch {
        return null;
    }
});
// Handle fetching external URLs (for gallery scanning)
ipcMain.handle('fetch-url', async (_, url) => {
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 25000);
        const response = await fetch(url, {
            signal: controller.signal,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
            },
        });
        clearTimeout(timeout);
        if (!response.ok) {
            throw new Error(`Failed to fetch: ${response.status}`);
        }
        return await response.text();
    }
    catch (error) {
        throw new Error(error.message || 'Failed to fetch URL');
    }
});
// Tumblr login: persistent session for authenticated fetches (bypasses mature content wall)
const TUMBLR_PARTITION = 'persist:tumblr';
let tumblrLoginWindow = null;
ipcMain.handle('open-tumblr-login', () => {
    if (tumblrLoginWindow && !tumblrLoginWindow.isDestroyed()) {
        tumblrLoginWindow.focus();
        return;
    }
    tumblrLoginWindow = new BrowserWindow({
        width: 480,
        height: 680,
        webPreferences: {
            partition: TUMBLR_PARTITION,
            nodeIntegration: false,
            contextIsolation: true,
        },
    });
    tumblrLoginWindow.loadURL('https://www.tumblr.com/login');
    tumblrLoginWindow.setTitle('Login to Tumblr');
    tumblrLoginWindow.on('closed', () => { tumblrLoginWindow = null; });
    // When user navigates away from login page, they're logged in
    tumblrLoginWindow.webContents.on('did-navigate-in-page', (_, url) => {
        if (!url.includes('/login'))
            tumblrLoginWindow?.setTitle('✓ Logged in! Close this window, then scan.');
    });
    tumblrLoginWindow.webContents.on('did-navigate', (_, url) => {
        if (!url.includes('/login'))
            tumblrLoginWindow?.setTitle('✓ Logged in! Close this window, then scan.');
    });
});
ipcMain.handle('close-tumblr-login-window', () => {
    if (tumblrLoginWindow && !tumblrLoginWindow.isDestroyed()) {
        tumblrLoginWindow.close();
        tumblrLoginWindow = null;
    }
});
// Fetch Tumblr page HTML using logged-in session (for mature blogs)
ipcMain.handle('fetch-tumblr-page-authenticated', async (_, url) => {
    const ses = session.fromPartition(TUMBLR_PARTITION);
    await ses.flushStorageData(); // Ensure cookies from login window are persisted
    return new Promise((resolve) => {
        const win = new BrowserWindow({
            width: 1,
            height: 1,
            show: false,
            webPreferences: {
                partition: TUMBLR_PARTITION,
                nodeIntegration: false,
                contextIsolation: true,
            },
        });
        const timeout = setTimeout(() => {
            if (!win.isDestroyed())
                win.close();
            resolve(null);
        }, 25000);
        let handled = false;
        win.webContents.on('did-finish-load', () => {
            if (handled)
                return;
            handled = true;
            // Tumblr renders content via JS; wait for images to load (6s for slow blogs)
            setTimeout(() => {
                if (win.isDestroyed())
                    return;
                win.webContents.executeJavaScript(`
          (function() {
            const html = document.documentElement.outerHTML;
            const urls = [];
            const re = /https?:\\/\\/\\d+\\.media\\.tumblr\\.com\\/[^\\s"'<>]+\\.(jpg|jpeg|png|webp|gif)(?:\\?[^\\s"']*)?/gi;
            let m;
            while ((m = re.exec(html)) !== null) urls.push(m[0]);
            return { html, urls };
          })();
        `).then((result) => {
                    clearTimeout(timeout);
                    win.close();
                    resolve(result?.html || null);
                }).catch(() => {
                    clearTimeout(timeout);
                    win.close();
                    resolve(null);
                });
            }, 6000);
        });
        win.loadURL(url, { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' }).catch(() => {
            clearTimeout(timeout);
            win.close();
            resolve(null);
        });
    });
});
// Fetch Tumblr API using logged-in session (for mature/private blogs)
ipcMain.handle('fetch-tumblr-api-authenticated', async (_, blogName) => {
    const apiUrl = `https://${blogName}.tumblr.com/api/read/json?num=50`;
    const ses = session.fromPartition(TUMBLR_PARTITION);
    await ses.flushStorageData();
    return new Promise((resolve) => {
        const win = new BrowserWindow({
            width: 1,
            height: 1,
            show: false,
            webPreferences: {
                partition: TUMBLR_PARTITION,
                nodeIntegration: false,
                contextIsolation: true,
            },
        });
        const timeout = setTimeout(() => {
            if (!win.isDestroyed())
                win.close();
            resolve(null);
        }, 30000);
        win.webContents.on('did-finish-load', () => {
            win.webContents.executeJavaScript(`
        (function() {
          const el = document.body || document.documentElement;
          return el ? (el.innerText || el.textContent || '') : '';
        })();
      `).then((text) => {
                clearTimeout(timeout);
                win.close();
                resolve(text && text.length > 100 ? text : null);
            }).catch(() => {
                clearTimeout(timeout);
                win.close();
                resolve(null);
            });
        });
        win.loadURL(apiUrl, { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36' }).catch(() => {
            clearTimeout(timeout);
            win.close();
            resolve(null);
        });
    });
});
// Dedicated Tumblr API fetch (v1 read API - no auth needed)
ipcMain.handle('fetch-tumblr-api', async (_, blogName) => {
    try {
        const apiUrl = `https://${blogName}.tumblr.com/api/read/json?num=50`;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 30000);
        const response = await fetch(apiUrl, {
            signal: controller.signal,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'application/json, text/javascript, */*',
            },
        });
        clearTimeout(timeout);
        if (!response.ok)
            return null;
        return await response.text();
    }
    catch {
        return null;
    }
});
