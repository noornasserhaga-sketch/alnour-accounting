/**
 * جسر غلاف سطح المكتب (Electron) — يعمل بأمان داخل المتصفح أيضاً.
 */
export interface DesktopBridge {
  isDesktop: boolean;
  platform?: string;
  saveBackup?: (fileName: string, contents: string, customDir?: string) => Promise<{ ok: boolean; path?: string; error?: string }>;
  openBackupFolder?: () => Promise<{ ok: boolean; dir?: string }>;
  selectBackupFolder?: () => Promise<{ ok?: boolean; canceled?: boolean; folder?: string }>;
  getDataInfo?: () => Promise<{ userData: string; backups: string; version: string }>;
  print?: () => Promise<{ ok: boolean }>;
}

declare global {
  interface Window {
    alnour?: DesktopBridge;
  }
}

export function getDesktop(): DesktopBridge | null {
  return typeof window !== 'undefined' && window.alnour ? window.alnour : null;
}

export const isDesktop = (): boolean => !!getDesktop()?.isDesktop;

/**
 * حفظ نسخة احتياطية:
 * - داخل سطح المكتب: إلى مجلد بيانات البرنامج بهدوء (بدون نافذة حفظ).
 * - داخل المتصفح: تنزيل عادي.
 */
export async function saveBackupFile(fileName: string, contents: string, customDir?: string): Promise<{ ok: boolean; path?: string; autoDownloaded?: boolean }> {
  const d = getDesktop();
  if (d?.saveBackup) {
    const res = await d.saveBackup(fileName, contents, customDir);
    if (res?.ok) return { ok: true, path: res.path };
    return { ok: false };
  }
  try {
    const blob = new Blob([contents], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return { ok: true, autoDownloaded: true };
  } catch {
    return { ok: false };
  }
}

export async function pickBackupFolder(): Promise<string | null> {
  const d = getDesktop();
  if (d?.selectBackupFolder) {
    const res = await d.selectBackupFolder();
    if (res?.ok && res.folder) return res.folder;
  }
  return null;
}
