/**
 * الأمان: تشفير رمز PIN + التحقق من الصلاحيات
 * لا تُخزَّن رموز PIN كنص صريح بعد الآن.
 */
import { AppUser, UserPermissions, UserRole } from '../types';

/** SHA-256 غير متزامن (Web Crypto) + ملح ثابت لكل مستخدم */
export async function hashPin(pin: string, userId: string): Promise<string> {
  const data = new TextEncoder().encode(`alnour|v1|${userId}|${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return (
    'p1$' +
    Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  );
}

/** هل الكلمة المشفرة هي نفس الرمز؟ (يدعم الحقول القديمة النصية للتوافق) */
export async function verifyPin(pin: string, user: AppUser): Promise<boolean> {
  if (!user.pin) return true; // بدون رمز = مفتوح
  if (user.pin.startsWith('p1$')) {
    return (await hashPin(pin, user.id)) === user.pin;
  }
  // توافق مع النسخ القديمة: ترحيل تلقائي عند أول تحقق ناجح
  return pin === user.pin;
}

export function isHashed(pin?: string): boolean {
  return !!pin && pin.startsWith('p1$');
}

export const PERMISSION_LABELS: Record<keyof UserPermissions, string> = {
  canRegisterInvoices: 'تسجيل وتعديل الفواتير',
  canIssueReceipts: 'إصدار سندات القبض',
  canManageClients: 'إدارة العملاء',
  canManageCompanies: 'إدارة الشركات',
  canViewReports: 'عرض التقارير والكشوفات',
  canEditSettings: 'تعديل الإعدادات والنسخ الاحتياطي',
  canDeleteRecords: 'حذف السجلات',
  canManageExpenses: 'إدارة المصروفات وسندات الصرف',
};

export const DEFAULT_PERMISSIONS_BY_ROLE: Record<UserRole, UserPermissions> = {
  admin: {
    canRegisterInvoices: true,
    canIssueReceipts: true,
    canManageClients: true,
    canManageCompanies: true,
    canViewReports: true,
    canEditSettings: true,
    canDeleteRecords: true,
    canManageExpenses: true,
  },
  cashier: {
    canRegisterInvoices: true,
    canIssueReceipts: true,
    canManageClients: true,
    canManageCompanies: false,
    canViewReports: false,
    canEditSettings: false,
    canDeleteRecords: false,
    canManageExpenses: false,
  },
  accountant: {
    canRegisterInvoices: true,
    canIssueReceipts: true,
    canManageClients: true,
    canManageCompanies: true,
    canViewReports: true,
    canEditSettings: false,
    canDeleteRecords: false,
    canManageExpenses: true,
  },
};

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'مدير عام (أدمن)',
  cashier: 'كاشير',
  accountant: 'محاسب',
};

/** هل يملك المستخدم الصلاحية المطلوبة؟ */
export function can(user: AppUser | null | undefined, permission: keyof UserPermissions): boolean {
  if (!user) return false;
  if (!user.isActive) return false;
  if (user.role === 'admin') return true;
  return !!user.permissions?.[permission];
}
