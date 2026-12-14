/**
 * منطق الترقيم التلقائي للسيريالات (فواتير / سندات قبض)
 * Auto numbering with duplicate protection
 */
import { Invoice, Payment } from '../types';

/** يستخرج المسلسل الرقمي من أي سيريال، مثال: INV-2026-0042 -> {year:2026, seq:42, prefix:'INV-'} */
export function parseSerial(serial: string): {
  prefix: string;
  year?: number;
  seq: number;
  /** عدد أرقام المسلسل (يميّز الصيغة القديمة 4 أرقام عن الجديدة) */
  digits: number;
} {
  const s = (serial || '').trim();
  const m = s.match(/^(.*?)(\d{4})[-\/ ]?(\d+)$/);
  if (m) {
    return { prefix: m[1], year: parseInt(m[2], 10), seq: parseInt(m[3], 10), digits: m[3].length };
  }
  const onlyNum = s.match(/(\d+)\s*$/);
  return {
    prefix: s.replace(/\d+\s*$/, ''),
    seq: onlyNum ? parseInt(onlyNum[1], 10) : 0,
    digits: onlyNum ? onlyNum[1].length : 0,
  };
}

/**
 * يولّد السيريال التالي بناءً على أعلى رقم موجود فعلياً (وليس عدد السجلات)
 * حتى لا يحدث تكرار بعد الحذف.
 */
export function nextInvoiceNumber(invoices: Invoice[], prefix = 'INV-', year = new Date().getFullYear()): string {
  const p = (prefix || 'INV-').trim();
  // نعتبر فقط السيريالات المطابقة لنفس البادئة وبنفس صيغة الأرقام (4 خانات)
  // حتى لا تفسد الأرقام العشوائية القديمة (مثل INV-2026-8903) التسلسل الجديد.
  const usedInYear = invoices
    .map((i) => parseSerial(i.invoiceNumber))
    .filter((x) => x.prefix === p && (x.digits === 4 || x.seq >= 10000) && (!x.year || x.year === year));
  const maxSeq = usedInYear.reduce((m, x) => Math.max(m, x.seq), 0);
  return `${p}${year}-${String(maxSeq + 1).padStart(4, '0')}`;
}

export function nextReceiptNumber(payments: Payment[], prefix = 'REC-', year = new Date().getFullYear()): string {
  const p = (prefix || 'REC-').trim();
  const usedInYear = payments
    .map((x) => parseSerial(x.receiptNumber || ''))
    .filter((x) => x.prefix === p && x.digits >= 3 && (!x.year || x.year === year));
  const maxSeq = usedInYear.reduce((m, x) => Math.max(m, x.seq), 0);
  return `${p}${year}-${String(maxSeq + 1).padStart(3, '0')}`;
}

/** هل السيريال مستخدم بالفعل؟ (باستثناء الفاتورة الجاري تعديلها) */
export function isInvoiceNumberTaken(
  invoices: Invoice[],
  serial: string,
  exceptId?: string
): Invoice | undefined {
  const norm = (serial || '').trim().toLowerCase();
  return invoices.find((i) => i.invoiceNumber.trim().toLowerCase() === norm && i.id !== exceptId);
}

export function isReceiptNumberTaken(
  payments: Payment[],
  serial: string,
  exceptId?: string
): Payment | undefined {
  const norm = (serial || '').trim().toLowerCase();
  return payments.find(
    (p) => (p.receiptNumber || '').trim().toLowerCase() === norm && p.id !== exceptId
  );
}
