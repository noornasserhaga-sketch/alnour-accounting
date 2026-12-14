/**
 * النور للحسابات - غلاف سطح المكتب (Electron)
 * Alnour Accounting - Desktop shell
 *
 * يحمّل نسخة الإنتاج المبنية داخل مجلد dist/ مع خادم محلي داخلي
 * (لأن التطبيق يستخدم modules و pdf worker ويحتاج http:// وليس file://)
 * ويحفظ بيانات التطبيق المحلية في مجلد بيانات المستخدم.
 */
const { app, BrowserWindow, Menu, shell, dialog, session, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');

const APP_TITLE = 'النور للحسابات';
const DIST_DIR = path.join(__dirname, '..', 'dist');
const DEV_URL = process.env.ALNOUR_DEV_URL || ''; // مثال: http://localhost:3000 للتطوير

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
};

let mainWindow = null;
let localServer = null;
let appUrl = DEV_URL;

/** خادم ملفات محلي بسيط وسريع لخدمة مجلد dist */
function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let urlPath;
      try {
        urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      } catch {
        res.writeHead(400).end('Bad request');
        return;
      }

      if (urlPath === '/' || urlPath === '') urlPath = '/index.html';

      const filePath = path.normalize(path.join(rootDir, urlPath));
      // منع الخروج خارج مجلد التطبيق
      if (!filePath.startsWith(rootDir)) {
        res.writeHead(403).end('Forbidden');
        return;
      }

      fs.readFile(filePath, (err, data) => {
        if (err) {
          // توجيه أي مسار غير موجود إلى index.html (SPA)
          fs.readFile(path.join(rootDir, 'index.html'), (err2, html) => {
            if (err2) {
              res.writeHead(404).end('Not found');
              return;
            }
            res.writeHead(200, { 'Content-Type': MIME['.html'] });
            res.end(html);
          });
          return;
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME[ext] || 'application/octet-stream',
          'Cache-Control': 'no-cache',
        });
        res.end(data);
      });
    });

    server.on('error', reject);
    // المنفذ 0 = منفذ متاح تلقائياً على 127.0.0.1 فقط
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}/index.html` });
    });
  });
}

/** مجلد النسخ الاحتياطية داخل بيانات البرنامج */
function backupDir() {
  const dir = path.join(app.getPath('userData'), 'backups');
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {}
  return dir;
}

/** حذف النسخ الأقدم والاحتفاظ بآخر 30 نسخة فقط */
function pruneBackups(dir, keep = 30) {
  try {
    const files = fs
      .readdirSync(dir)
      .filter((f) => f.toLowerCase().endsWith('.json'))
      .map((f) => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t);
    files.slice(keep).forEach(({ f }) => {
      try {
        fs.unlinkSync(path.join(dir, f));
      } catch {}
    });
  } catch {}
}

function registerIpc() {
  ipcMain.handle('alnour:save-backup', (_evt, { fileName, contents, customDir }) => {
    try {
      let dir = backupDir();
      if (customDir && typeof customDir === 'string' && fs.existsSync(customDir)) {
        dir = customDir;
      }
      const safe = String(fileName || 'backup.json').replace(/[\/:*?"<>|]/g, '_');
      const target = path.join(dir, safe);
      fs.writeFileSync(target, contents, 'utf8');
      pruneBackups(dir);
      return { ok: true, path: target, dir };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  });

  ipcMain.handle('alnour:select-backup-folder', async () => {
    try {
      if (!mainWindow) return { canceled: true };
      const res = await dialog.showOpenDialog(mainWindow, {
        title: 'اختر مجلد النسخ الاحتياطية المخصص (Google Drive / قرص خارجي)',
        properties: ['openDirectory', 'createDirectory'],
      });
      if (res.canceled || !res.filePaths?.[0]) return { canceled: true };
      return { ok: true, folder: res.filePaths[0] };
    } catch (e) {
      return { canceled: true, error: String(e) };
    }
  });

  ipcMain.handle('alnour:open-backup-folder', async () => {
    const dir = backupDir();
    await shell.openPath(dir);
    return { ok: true, dir };
  });

  ipcMain.handle('alnour:data-info', () => ({
    userData: app.getPath('userData'),
    backups: backupDir(),
    version: app.getVersion(),
  }));

  ipcMain.handle('alnour:print', async () => {
    if (mainWindow) {
      mainWindow.webContents.print({});
    }
    return { ok: true };
  });
}

function buildMenu() {
  const template = [
    {
      label: 'ملف',
      submenu: [
        {
          label: 'طباعة الصفحة الحالية',
          accelerator: 'CmdOrCtrl+P',
          click: () => mainWindow && mainWindow.webContents.print({}),
        },
        { type: 'separator' },
        { label: 'إغلاق', role: 'quit' },
      ],
    },
    {
      label: 'تحرير',
      submenu: [
        { role: 'undo', label: 'تراجع' },
        { role: 'redo', label: 'إعادة' },
        { type: 'separator' },
        { role: 'cut', label: 'قص' },
        { role: 'copy', label: 'نسخ' },
        { role: 'paste', label: 'لصق' },
        { role: 'selectAll', label: 'تحديد الكل' },
      ],
    },
    {
      label: 'عرض',
      submenu: [
        { role: 'reload', label: 'إعادة تحميل' },
        { role: 'forceReload', label: 'إعادة تحميل قوية' },
        { role: 'toggleDevTools', label: 'أدوات المطور' },
        { type: 'separator' },
        { role: 'resetZoom', label: 'حجم افتراضي' },
        { role: 'zoomIn', label: 'تكبير' },
        { role: 'zoomOut', label: 'تصغير' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'ملء الشاشة' },
      ],
    },
    {
      label: 'مساعدة',
      submenu: [
        {
          label: 'فتح مجلد البيانات',
          click: () => shell.openPath(app.getPath('userData')),
        },
        {
          label: 'فتح مجلد النسخ الاحتياطية',
          click: () => shell.openPath(backupDir()),
        },
        {
          label: `حول البرنامج (${APP_TITLE})`,
          click: () =>
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'حول البرنامج',
              message: `${APP_TITLE} — نظام المحاسبة والفواتير قبل الضريبة`,
              detail:
                `الإصدار: ${app.getVersion()}\n` +
                'برنامج حسابات متكامل لحساب فواتير وعمولات العملاء قبل الضريبة،\n' +
                'سندات القبض، والكشوفات الشهرية المجمعة بالسيريال.\n\n' +
                `مجلد البيانات:\n${app.getPath('userData')}`,
              buttons: ['حسناً'],
              noLink: true,
            }),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    title: APP_TITLE,
    backgroundColor: '#f8fafc',
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // روابط خارجية (واتساب/بريد) تُفتح في المتصفح الافتراضي وليس داخل النافذة
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (appUrl && url.startsWith(appUrl)) return;
    if (/^https?:\/\//i.test(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  if (!appUrl) {
    dialog.showErrorBox(
      'خطأ في التشغيل',
      'لم يتم العثور على ملفات البرنامج المبنية.\nيرجى تشغيل "npm run build" أولاً ثم إعادة المحاولة.',
    );
    app.quit();
    return;
  }

  // الطباعة: نستخدم نافذة الطباعة الخاصة بالنظام (تدعم العربية واتجاه RTL)
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.control && input.key.toLowerCase() === 'p' && input.type === 'keyDown') {
      event.preventDefault();
      mainWindow.webContents.print({});
    }
  });

  mainWindow.loadURL(appUrl);
}

// السماح بحفظ/اختيار الملفات (النسخ الاحتياطي JSON) دون أي أذونات إضافية
app.whenReady().then(async () => {
  if (!DEV_URL) {
    if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
      dialog.showErrorBox(
        'ملفات البرنامج غير موجودة',
        'لم يتم العثور على مجلد dist.\nيرجى تشغيل: npm run build\nثم إعادة تشغيل البرنامج.',
      );
      app.quit();
      return;
    }
    try {
      const { server, url } = await startStaticServer(DIST_DIR);
      localServer = server;
      appUrl = url;
    } catch (e) {
      dialog.showErrorBox('خطأ', 'تعذر بدء الخادم الداخلي:\n' + String(e));
      app.quit();
      return;
    }
  }

  // منع قوائم سياق المتصفح غير المرغوبة وتفعيل الطباعة المباشرة
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => {
    // لا نحتاج أذونات خاصة (الكاميرا/الموقع) في هذا البرنامج
    cb(false);
  });

  registerIpc();
  buildMenu();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// نافذة واحدة فقط
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

app.on('before-quit', () => {
  if (localServer) {
    try {
      localServer.close();
    } catch {}
  }
});
