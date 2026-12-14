export interface IssuingCompany {
  id: string;
  name: string;
  taxNumber: string;
  commercialRegister: string;
  phone?: string;
  address?: string;
}

export interface Client {
  id: string;
  name: string;
  phone: string;
  taxNumber?: string;
  defaultCommissionRate: number; // e.g. 2.5 means 2.5%
  notes?: string;
  /** عميل مؤرشف (لا يظهر في القوائم المنسدلة لكن تبقى سجلاته) */
  archived?: boolean;
  createdAt: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string; // سيريال / رقم الفاتورة
  date: string; // YYYY-MM-DD
  clientId: string;
  companyId: string;
  description: string;
  amountBeforeTax: number; // المبلغ قبل الضريبة
  taxRate: number; // e.g. 14 for 14%
  taxAmount: number; // قيمة الضريبة
  totalAmount: number; // المبلغ الإجمالي شامل الضريبة
  commissionRate: number; // نسبة العمولة / المحاسبة على المبلغ قبل الضريبة
  commissionAmount: number; // قيمة العمولة المستحقة
  paidCommissionAmount: number; // المسدد من العمولة
  status: 'paid' | 'partial' | 'unpaid';
  notes?: string;
  /** نسبة الخصم تحت حساب الضريبة (نموذج 41 ضرائب) e.g. 1% أو 3% */
  withholdingTaxRate?: number;
  /** قيمة الخصم تحت حساب الضريبة */
  withholdingTaxAmount?: number;
  /** مرفق المستند أو صورة الفاتورة (Base64 data URL) */
  attachment?: string;
  createdAt: string;
}

export interface Payment {
  id: string;
  clientId: string;
  date: string;
  amount: number;
  paymentMethod: 'cash' | 'bank_transfer' | 'instapay' | 'cheque';
  referenceNumber: string;
  receiptNumber?: string; // سيريال سند القبض (مثال: REC-2026-001)
  receivedFor?: string; // بيان السند (وذلك قيمة ...)
  notes?: string;
  /** مرفق إشعار التحويل البنكي أو إنستاباي (Base64 data URL) */
  attachment?: string;
  createdAt?: string;
}

export type ExpenseCategory =
  | 'rent' // إيجار المكتب
  | 'salaries' // مرتبات وأجور العاملين
  | 'transport' // انتقالات ومأموريات الضرائب
  | 'office' // أدوات مكتبية ومطبوعات
  | 'utilities' // كهرباء وإنترنت وهاتف
  | 'hospitality' // ضيافة وبوفيه
  | 'gov_fees' // رسوم حكومية ودمغات
  | 'other'; // مصروفات عمومية أخرى

export interface Expense {
  id: string;
  expenseNumber: string; // مثال: EXP-2026-001
  date: string; // YYYY-MM-DD
  category: ExpenseCategory;
  amount: number;
  paidTo: string; // اسم المستفيد أو الجهة
  paymentMethod: 'cash' | 'bank_transfer' | 'instapay' | 'cheque';
  description: string; // بيان المصروف
  companyId?: string; // اختياري: إذا كان المصروف خاص بشركة معينة
  notes?: string;
  attachment?: string; // صورة الفاتورة أو إيصال الصرف
  createdAt?: string;
}
export interface AppSettings {
  businessName: string;
  businessPhone: string;
  businessAddress: string;
  defaultTaxRate: number; // 14%
  defaultCommissionRate: number; // 2.5%
  invoicePrefix: string; // INV-
  receiptPrefix: string; // REC-
  expensePrefix?: string; // EXP-
  currency: string;
  /** مسار مخصص لحفظ النسخ الاحتياطية */
  customBackupDir?: string;
  /** تفعيل ضريبة الخصم والإضافة (نموذج 41) */
  enableWithholdingTax?: boolean;
}

export interface CompanySummary {
  companyId: string;
  companyName: string;
  taxNumber: string;
  commercialRegister: string;
  invoiceCount: number;
  totalBeforeTax: number;
  totalTax: number;
  totalWithTax: number;
  totalCommission: number;
}

export interface MonthlyClaimData {
  claimSerial: string;
  month: string; // YYYY-MM
  monthNameAr: string;
  client: Client;
  invoices: Invoice[];
  companySummaries: CompanySummary[];
  totalBeforeTax: number;
  totalTax: number;
  totalWithTax: number;
  totalCommission: number;
  previousBalance: number;
  paymentsInMonth: number;
  netDue: number;
}

export type UserRole = 'admin' | 'cashier' | 'accountant';

export interface UserPermissions {
  canRegisterInvoices: boolean;
  canIssueReceipts: boolean;
  canManageClients: boolean;
  canManageCompanies: boolean;
  canViewReports: boolean;
  canEditSettings: boolean;
  canDeleteRecords: boolean;
  canManageExpenses?: boolean;
}

export interface AppUser {
  id: string;
  name: string;
  username: string;
  pin: string;
  role: UserRole;
  permissions: UserPermissions;
  isActive: boolean;
  createdAt: string;
}

export type AuditAction =
  | 'create_invoice'
  | 'edit_invoice'
  | 'delete_invoice'
  | 'create_receipt'
  | 'edit_receipt'
  | 'delete_receipt'
  | 'create_client'
  | 'edit_client'
  | 'delete_client'
  | 'archive_client'
  | 'create_company'
  | 'edit_company'
  | 'delete_company'
  | 'save_settings'
  | 'backup_export'
  | 'backup_restore'
  | 'import_pdf'
  | 'import_csv'
  | 'create_expense'
  | 'edit_expense'
  | 'delete_expense';

export interface AuditEntry {
  id: string;
  timestamp: string; // ISO
  userId: string;
  userName: string;
  userRole: UserRole;
  action: AuditAction;
  details: string;
  targetId?: string;
}
