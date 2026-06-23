const { app, BrowserWindow, ipcMain, globalShortcut, Tray, Menu, dialog, clipboard, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const db = require('./database');

let mainWindow = null;
let tray = null;
let currentShortcut = 'Alt+Shift+T';

function telRequest(token, method, payload = null) {
  const https = require('https');
  return new Promise((resolve, reject) => {
    const url = `https://api.telegram.org/bot${token}/${method}`;
    const options = {
      method: payload ? 'POST' : 'GET',
      headers: {}
    };
    if (payload) {
      options.headers['Content-Type'] = 'application/json';
    }
    
    const req = https.request(url, options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(e);
        }
      });
    });
    
    req.on('error', reject);
    if (payload) {
      req.write(JSON.stringify(payload));
    }
    req.end();
  });
}




function createTray() {
  const iconPath = path.join(__dirname, 'icon.ico');
  let icon;
  if (fs.existsSync(iconPath)) {
    icon = nativeImage.createFromPath(iconPath);
  } else {
    icon = nativeImage.createFromBuffer(Buffer.from(trayIconBase64, 'base64'));
  }
  tray = new Tray(icon);
  tray.setToolTip('Task & CRM Planner');
  
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Открыть Planner', click: () => {
        if (mainWindow) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
          
          mainWindow.setAlwaysOnTop(true);
          mainWindow.setAlwaysOnTop(false);
          
          setTimeout(() => {
            if (mainWindow) {
              mainWindow.focus();
              mainWindow.webContents.focus();
              mainWindow.webContents.send('window-focused');
            }
          }, 100);
        }
      } 
    },
    { type: 'separator' },
    { label: 'Выход', click: () => {
        app.isQuitting = true;
        app.quit();
      } 
    }
  ]);
  
  tray.setContextMenu(contextMenu);
  
  tray.on('click', () => {
    if (mainWindow) {
      if (mainWindow.isVisible() && mainWindow.isFocused()) {
        mainWindow.hide();
      } else {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
        
        mainWindow.setAlwaysOnTop(true);
        mainWindow.setAlwaysOnTop(false);
        
        setTimeout(() => {
          if (mainWindow) {
            mainWindow.focus();
            mainWindow.webContents.focus();
            mainWindow.webContents.send('window-focused');
          }
        }, 100);
      }
    }
  });
}

function createWindow() {
  const iconPath = path.join(__dirname, 'icon.ico');
  let icon;
  if (fs.existsSync(iconPath)) {
    icon = nativeImage.createFromPath(iconPath);
  } else {
    icon = nativeImage.createFromBuffer(Buffer.from(trayIconBase64, 'base64'));
  }
  mainWindow = new BrowserWindow({
    width: 1706,   // Launch size: 16:9 aspect ratio (960p)
    height: 960,
    minWidth: 800,
    minHeight: 550,
    frame: false, // Frameless for custom header overlay
    transparent: false,
    backgroundColor: '#0c0d12', // Matches our dark CSS theme exactly
    show: false,
    icon: icon, // Sets the application taskbar icon
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  mainWindow.once('ready-to-show', () => {
    // Check if started via autostart hidden
    const isHidden = process.argv.includes('--hidden');
    if (!isHidden) {
      mainWindow.show();
    }
  });

  // Notify renderer when window gets focus to restore cursor state
  mainWindow.on('focus', () => {
    mainWindow.webContents.send('window-focused');
  });

  // Intercept close events to minimize to tray
  mainWindow.on('close', (event) => {
    const data = db.loadDatabase();
    const hideToTray = data.settings.system.hideToTray !== false;
    if (!app.isQuitting && hideToTray) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Global Shortcuts
function registerGlobalShortcut(shortcut) {
  globalShortcut.unregisterAll();
  currentShortcut = shortcut;
  
  try {
    const registered = globalShortcut.register(shortcut, () => {
      if (mainWindow) {
        // Restore if minimized, show, and focus
        if (mainWindow.isMinimized()) {
          mainWindow.restore();
        }
        mainWindow.show();
        mainWindow.focus();
        
        // Windows focus stealing workaround
        mainWindow.setAlwaysOnTop(true);
        mainWindow.setAlwaysOnTop(false);
        
        // Timeout to ensure OS window activation is completed
        setTimeout(() => {
          if (mainWindow) {
            mainWindow.focus();
            mainWindow.webContents.focus();
            mainWindow.webContents.send('window-focused');
          }
        }, 100);
        
        // Read clipboard and send to renderer
        const text = clipboard.readText();
        mainWindow.webContents.send('global-shortcut-triggered', text);
      }
    });
    if (!registered) {
      console.error(`Failed to register global shortcut: ${shortcut}`);
    }
  } catch (e) {
    console.error('Error registering global shortcut:', e);
  }
}

let localServer = null;
let localServerPort = null;

function startLocalServer(settings) {
  if (localServer) {
    try {
      localServer.close();
    } catch (e) {
      console.error('Error closing local server:', e);
    }
    localServer = null;
    localServerPort = null;
  }

  const systemSettings = (settings && settings.system) || {};
  const enabled = systemSettings.apiEnabled !== false;
  const port = parseInt(systemSettings.apiPort, 10) || 5050;
  const token = systemSettings.apiToken;

  if (!enabled) {
    console.log('Local HTTP server is disabled in settings.');
    return;
  }

  const http = require('http');

  localServer = http.createServer((req, res) => {
    // CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
      res.writeHead(200);
      res.end();
      return;
    }

    // Validate Authorization Header
    const authHeader = req.headers['authorization'];
    const requestToken = authHeader ? authHeader.replace('Bearer ', '') : '';

    if (requestToken !== token) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Unauthorized: Invalid API Token' }));
      return;
    }

    // Parse URL safely
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

    if (req.method === 'GET' && url.pathname === '/api/folders') {
      try {
        const currentDb = db.loadDatabase();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          folders: currentDb.folders || [],
          tags: currentDb.tags || []
        }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Internal Server Error' }));
      }
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/tasks') {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body);
          if (!payload.title) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Title is required' }));
            return;
          }

          const currentDb = db.loadDatabase();
          const newItemId = 'item_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
          const targetFolderId = payload.folderId || 'inbox';
          const nowIso = new Date().toISOString();

          const newItem = {
            id: newItemId,
            folderId: targetFolderId,
            type: 'record',
            title: payload.title,
            description: payload.description || '',
            dateTime: null,
            tags: payload.tags || [],
            subtags: payload.subtags || [],
            completed: false,
            outcome: null,
            createdAt: nowIso,
            updatedAt: nowIso
          };

          currentDb.items = currentDb.items || [];
          currentDb.items.push(newItem);

          const saveSuccess = db.saveDatabase(currentDb);
          if (!saveSuccess) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Failed to write to database' }));
            return;
          }

          // Notify renderer that DB was updated externally
          if (mainWindow) {
            mainWindow.webContents.send('db-updated-externally', currentDb);
          }

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, item: newItem }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
        }
      });
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });

  localServer.on('error', (err) => {
    console.error('Local HTTP server error:', err);
    localServer = null;
    localServerPort = null;
  });

  localServer.listen(port, '127.0.0.1', () => {
    localServerPort = port;
    console.log(`Local HTTP server successfully listening at http://127.0.0.1:${port}`);
  });
}

// App Event Listeners
app.whenReady().then(() => {
  createTray();
  createWindow();
  
  // Load settings and init shortcuts
  const data = db.loadDatabase();
  const shortcut = data.settings.keybindings.globalShortcut || 'Alt+Shift+T';
  registerGlobalShortcut(shortcut);
  
  // Start local HTTP API server
  startLocalServer(data.settings);
  
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (localServer) {
    try { localServer.close(); } catch (_) {}
  }
});

ipcMain.handle('db-get', async () => {
  return db.loadDatabase();
});

ipcMain.handle('db-save', async (event, data, upload = true) => {
  if (upload) {
    data.updatedAt = Date.now(); // Conflict resolution timestamp
  }
  const result = db.saveDatabase(data);
  if (result) {
    startLocalServer(data.settings);
  }
  return result;
});

ipcMain.handle('db-export', async (event, destPath) => {
  return db.exportDatabase(destPath);
});

ipcMain.handle('db-import', async (event, srcPath) => {
  const result = db.importDatabase(srcPath);
  if (result.success && mainWindow) {
    // Reload shortcuts if they changed
    const shortcut = result.data.settings.keybindings.globalShortcut || 'Alt+Shift+T';
    registerGlobalShortcut(shortcut);
    // Restart API server
    startLocalServer(result.data.settings);
  }
  return result;
});

ipcMain.handle('get-local-server-address', () => {
  if (localServer && localServerPort) {
    return `http://127.0.0.1:${localServerPort}`;
  }
  return 'offline';
});

ipcMain.handle('db-get-path', () => {
  return db.getDbPath();
});

ipcMain.handle('settings-update-shortcut', (event, shortcut) => {
  registerGlobalShortcut(shortcut);
  return true;
});

ipcMain.handle('settings-set-autolaunch', (event, enable) => {
  const { exec } = require('child_process');
  
  let installedPath = '';
  if (process.env.LOCALAPPDATA) {
    installedPath = path.join(process.env.LOCALAPPDATA, 'Programs', 'task-crm-planner', 'TaskCRMPlanner.exe');
  }
  
  const hasInstalled = installedPath && fs.existsSync(installedPath);
  const runPath = hasInstalled ? installedPath : process.execPath;
  
  if (process.platform === 'win32') {
    if (enable) {
      const cmd = `reg add "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run" /v "electron.app.TaskCRMPlanner" /t REG_SZ /d "\\"${runPath}\\" --hidden" /f`;
      exec(cmd, (err) => {
        if (err) console.error('Failed to set autostart registry:', err);
      });
    } else {
      const cmd = `reg delete "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run" /v "electron.app.TaskCRMPlanner" /f`;
      exec(cmd, (err) => {
        if (err) console.error('Failed to delete autostart registry:', err);
      });
    }
  } else {
    app.setLoginItemSettings({
      openAtLogin: enable,
      path: runPath,
      args: ['--hidden']
    });
  }
  return true;
});


// System Utility Handlers
ipcMain.on('window-minimize', () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.on('window-close', () => {
  if (mainWindow) mainWindow.close();
});

ipcMain.handle('dialog-select-export', async () => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Экспорт резервной копии БД',
    defaultPath: path.join(app.getPath('downloads'), 'planner_backup.json'),
    filters: [{ name: 'JSON Files', extensions: ['json'] }]
  });
  return result.filePath;
});

ipcMain.handle('dialog-select-import', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Импорт резервной копии БД',
    defaultPath: app.getPath('downloads'),
    filters: [{ name: 'JSON Files', extensions: ['json'] }],
    properties: ['openFile']
  });
  return result.filePaths[0];
});

ipcMain.handle('system-write-clipboard', (event, text) => {
  clipboard.writeText(text);
  return true;
});

ipcMain.handle('system-open-external', async (event, url) => {
  const { shell } = require('electron');
  await shell.openExternal(url);
  return true;
});

ipcMain.handle('dialog-export-extension', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Выберите папку для сохранения расширения',
    defaultPath: app.getPath('downloads'),
    properties: ['openDirectory', 'createDirectory']
  });

  if (result.canceled || !result.filePaths[0]) {
    return { success: false, error: 'Cancelled' };
  }

  const targetDir = path.join(result.filePaths[0], 'Planner-Link');
  
  try {
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    const filesToCopy = ['manifest.json', 'popup.html', 'popup.js', 'background.js', 'icon.png'];
    const sourceDir = path.join(__dirname, 'chrome-extension');

    for (const file of filesToCopy) {
      const srcPath = path.join(sourceDir, file);
      const destPath = path.join(targetDir, file);
      fs.copyFileSync(srcPath, destPath);
    }

    return { success: true, path: targetDir };
  } catch (err) {
    console.error('Failed to export extension:', err);
    return { success: false, error: err.message };
  }
});
