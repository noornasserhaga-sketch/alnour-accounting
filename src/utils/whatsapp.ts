/**
 * مساعد إرسال الإشعارات والمطالبات عبر WhatsApp
 * يتولى تجهيز رقم الهاتف المصري وبناء النصوص الاحترافية
 */

import { formatCurrency, formatNumber } from './formatters';

/**
 * تنظيف وتحويل رقم الهاتف إلى صيغة دولية ملائمة لواتساب
 * مثال: 01012345678 -> 201012345678
 */
export function formatEgyptianPhone(rawPhone?: string): string {
  if (!rawPhone) return '';
  let cleaned = rawPhone.replace(/[\s\-\(\)\.]/g, '').trim();

  // تحويل الأرقام العربية إلى إنجليزية إن وُجدت
  const arDigits = '٠١٢٣٤٥٦٧٨٩';
  cleaned = cleaned.replace(/[٠-٩]/g, (d) => String(arDigits.indexOf(d)));

  if (cleaned.startsWith('+')) cleaned = cleaned.slice(1);
  if (cleaned.startsWith('00')) cleaned = cleaned.slice(2);

  // إذا بدأ بـ 01 (مصر)
  if (cleaned.startsWith('01')) {
    cleaned = '20' + cleaned.slice(1);
  }

  return cleaned;
}

/** فتح رابط واتساب في نافذة جديدة أو تطبيق واتساب ديسكتوب */
export function openWhatsApp(rawPhone: string, message: string): boolean {
  const phone = formatEgyptianPhone(rawPhone);
  if (!phone) return false;

  const encoded = encodeURIComponent(message);
  const url = `https://wa.me/${phone}?text=${encoded}`;
  window.open(url, '_blank', 'noopener,noreferrer');
  return true;
}

/** نص رسالة المطالبة الشهرية */
export function buildClaimWhatsAppMessage(params: {
  clientName: string;
  monthName: string;
  totalCommission: number;
  previousBalance: number;
  paymentsInMonth: number;
  netDue: number;
  businessName: string;
}): string {
  const { clientName, monthName, totalCommission, previousBalance, paymentsInMonth, netDue, businessName } = params;

  return [
    `السيد/ة: *${clientName}* المحترم`,
    `تحية طيبة من *${businessName || 'مكتب النور لحسابات الضرائب'}* 🌸`,
    ``,
    `إليكم ملخص كشف المطالبة عن شهر (*${monthName}*):`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `🔹 عمولة فواتير الشهر: ${formatCurrency(totalCommission)}`,
    previousBalance !== 0 ? `🔹 رصيد سابق مرحل: ${formatCurrency(previousBalance)}` : null,
    paymentsInMonth > 0 ? `✅ المسدد خلال الشهر: ${formatCurrency(paymentsInMonth)}` : null,
    `━━━━━━━━━━━━━━━━━━━━`,
    `💰 *صافي المبلغ المستحق*: *${formatCurrency(netDue)}*`,
    ``,
    `شاكرين ومقدرين حسن تعاونكم الدائم معنا 🤝`,
  ]
    .filter((line) => line !== null)
    .join('\n');
}

/** نص رسالة سند القبض */
export function buildReceiptWhatsAppMessage(params: {
  clientName: string;
  receiptNumber: string;
  date: string;
  amount: number;
  paymentMethod: string;
  receivedFor?: string;
  remainingBalance?: number;
  businessName: string;
}): string {
  const { clientName, receiptNumber, date, amount, paymentMethod, receivedFor, remainingBalance, businessName } = params;

  const methodLabel: Record<string, string> = {
    cash: 'نقداً في الخزينة',
    bank_transfer: 'تحويل بنكي',
    instapay: 'إنستاباي (InstaPay)',
    cheque: 'شيك بنكي',
  };

  return [
    `السيد/ة: *${clientName}* المحترم`,
    `تحية طيبة من *${businessName || 'مكتب النور لحسابات الضرائب'}* 🌸`,
    ``,
    `تم استلام سدادكم بنجاح وتم قيده في حسابكم:`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `📄 *رقم السند*: ${receiptNumber}`,
    `📅 *التاريخ*: ${date}`,
    `💳 *طريقة السداد*: ${methodLabel[paymentMethod] || paymentMethod}`,
    `💵 *المبلغ المسدد*: *${formatCurrency(amount)}*`,
    receivedFor ? `📝 *البيان*: ${receivedFor}` : null,
    remainingBalance !== undefined ? `⚖️ *الرصيد المتبقي*: ${formatCurrency(remainingBalance)}` : null,
    `━━━━━━━━━━━━━━━━━━━━`,
    `شكراً لتعاملكم الراقي وموثوقيتكم دائمًا 🤝`,
  ]
    .filter((line) => line !== null)
    .join('\n');
}

/** نص رسالة ملخص كشف الحساب */
export function buildStatementWhatsAppMessage(params: {
  clientName: string;
  totalInvoiced: number;
  totalPaid: number;
  balance: number;
  businessName: string;
}): string {
  const { clientName, totalInvoiced, totalPaid, balance, businessName } = params;

  return [
    `السيد/ة: *${clientName}* المحترم`,
    `تحية طيبة من *${businessName || 'مكتب النور لحسابات الضرائب'}* 🌸`,
    ``,
    `ملخص الموقف المالي لحسابكم حتى تاريخ اليوم:`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `📊 إجمالي العمولات المستحقة: ${formatCurrency(totalInvoiced)}`,
    `✅ إجمالي المسددات: ${formatCurrency(totalPaid)}`,
    `━━━━━━━━━━━━━━━━━━━━`,
    balance > 0
      ? `🔴 *الرصيد المتبقي مستحق السداد*: *${formatCurrency(balance)}*`
      : balance < 0
      ? `🟢 *رصيد دائن لكم*: *${formatCurrency(Math.abs(balance))}*`
      : `🟢 *الحساب مسدد بالكامل (الرصيد 0.00)*`,
    ``,
    `يسعدنا دائماً خدمتكم والتواصل معكم 🤝`,
  ].join('\n');
}

