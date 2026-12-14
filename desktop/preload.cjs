/**
 * جسر آمن بين الواجهة و Electron (contextIsolation=true)
 * يُستخدم لحفظ النسخ الاحتياطية في مجلد بيانات البرنامج بدون فتح نوافذ.
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('alnour', {
  /** هل التطبيق يعمل داخل غلاف سطح المكتب؟ */
  isDesktop: true,
  platform: process.platform,
  /** حفظ محتوى نصي في مجلد النسخ الاحتياطية داخل بيانات البرنامج */
  saveBackup: (fileName, contents, customDir) =>
    ipcRenderer.invoke('alnour:save-backup', { fileName, contents, customDir }),
  /** فتح حوار اختيار مجلد النسخ الاحتياطية */
  selectBackupFolder: () => ipcRenderer.invoke('alnour:select-backup-folder'),
  /** فتح مجلد النسخ الاحتياطية في مستكشف الملفات */
  openBackupFolder: () => ipcRenderer.invoke('alnour:open-backup-folder'),
  /** معلومات عن مجلد البيانات */
  getDataInfo: () => ipcRenderer.invoke('alnour:data-info'),
  /** طباعة (فتح حوار الطباعة الخاص بالنظام) */
  print: () => ipcRenderer.invoke('alnour:print'),
});
