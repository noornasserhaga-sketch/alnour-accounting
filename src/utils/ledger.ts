/**
 * دفتر الحسابات (Ledger)
 * حل مشكلة عدم تزامن "المسدد" في الفاتورة مع سندات القبض،
 * والرصيد المرحّل السالب (دفعات زيادة) الذي كان يُفقد.
 *
 * القاعدة: سند القبض هو المصدر الوحيد للحقيقة بشأن المدفوعات.
 * مسدد الفاتورة يُشتق من السندات (توزيع FIFO حسب تاريخ الفاتورة).
 */
import { Client, Invoice, Payment } from '../types';

export interface AllocatedPayment {
  payment: Payment;
  /** المبلغ المخصص لكل فاتورة */
  allocations: { invoiceId: string; amount: number }[];
  /** الجزء غير المخصص (دفعة زيادة / رصيد دائن للعميل) */
  unallocated: number;
}

/** يوزع سندات القبض على فواتير العميل بالترتيب الزمني */
export function allocatePayments(
  clientInvoices: Invoice[],
  clientPayments: Payment[]
): { perInvoice: Record<string, number>; unallocatedTotal: number } {
  const invoices = [...clientInvoices].sort((a, b) =>
    a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date)
  );
  const payments = [...clientPayments].sort((a, b) =>
    a.date === b.date ? (a.createdAt || '').localeCompare(b.createdAt || '') : a.date.localeCompare(b.date)
  );

  const remaining: Record<string, number> = {};
  invoices.forEach((i) => (remaining[i.id] = i.commissionAmount));
  const perInvoice: Record<string, number> = {};
  invoices.forEach((i) => (perInvoice[i.id] = 0));

  let unallocatedTotal = 0;

  for (const pay of payments) {
    let left = pay.amount;
    for (const inv of invoices) {
      if (left <= 0) break;
      const due = remaining[inv.id];
      if (due <= 0) continue;
      const take = Math.min(due, left);
      perInvoice[inv.id] += take;
      remaining[inv.id] -= take;
      left -= take;
    }
    if (left > 0.005) unallocatedTotal += left;
  }

  // تقريب لتفادي أخطاء الفاصلة العائمة
  Object.keys(perInvoice).forEach((k) => {
    perInvoice[k] = Math.round(perInvoice[k] * 100) / 100;
  });

  return { perInvoice, unallocatedTotal: Math.round(unallocatedTotal * 100) / 100 };
}

/** يعيد فواتير العميل بعد مزامنة المسدد وحالة السداد مع السندات */
export function syncInvoicesWithPayments(
  clientInvoices: Invoice[],
  clientPayments: Payment[]
): Invoice[] {
  const { perInvoice } = allocatePayments(clientInvoices, clientPayments);
  return clientInvoices.map((inv) => {
    const paid = perInvoice[inv.id] ?? 0;
    let status: Invoice['status'] = 'unpaid';
    if (inv.commissionAmount > 0 && paid >= inv.commissionAmount) status = 'paid';
    else if (paid > 0) status = 'partial';
    if (paid === inv.paidCommissionAmount && status === inv.status) return inv;
    return { ...inv, paidCommissionAmount: paid, status };
  });
}

/** مزامنة كل الفواتير مع كل السندات */
export function syncAllInvoices(invoices: Invoice[], payments: Payment[]): Invoice[] {
  const byClient = new Map<string, Invoice[]>();
  invoices.forEach((i) => {
    const arr = byClient.get(i.clientId) || [];
    arr.push(i);
    byClient.set(i.clientId, arr);
  });

  const paysByClient = new Map<string, Payment[]>();
  payments.forEach((p) => {
    const arr = paysByClient.get(p.clientId) || [];
    arr.push(p);
    paysByClient.set(p.clientId, arr);
  });

  const result: Invoice[] = [];
  byClient.forEach((invList, clientId) => {
    result.push(...syncInvoicesWithPayments(invList, paysByClient.get(clientId) || []));
  });
  return result;
}

export interface ClientBalance {
  /** إجمالي العمولات المستحقة على العميل */
  totalCommission: number;
  /** إجمالي ما تم تسديده */
  totalPaid: number;
  /** الرصيد (موجب = مستحق على العميل، سالب = رصيد دائن للعميل) */
  balance: number;
  /** إجمالي الدفعات الزائدة غير المخصصة لفاتورة معينة */
  credit: number;
  unpaidInvoicesCount: number;
}

/** رصيد العميل مع دعم الرصيد الدائن (لا يُقصّ عند الصفر) */
export function getClientBalance(clientInvoices: Invoice[], clientPayments: Payment[]): ClientBalance {
  const totalCommission = round2(clientInvoices.reduce((s, i) => s + i.commissionAmount, 0));
  const totalPaid = round2(clientPayments.reduce((s, p) => s + p.amount, 0));
  const { unallocatedTotal } = allocatePayments(clientInvoices, clientPayments);
  const sync = syncInvoicesWithPayments(clientInvoices, clientPayments);
  return {
    totalCommission,
    totalPaid,
    balance: round2(totalCommission - totalPaid),
    credit: unallocatedTotal,
    unpaidInvoicesCount: sync.filter((i) => i.status !== 'paid').length,
  };
}

/** رصيد مرحّل قبل شهر معين (YYYY-MM) يمكن أن يكون سالباً */
export function getPreviousBalance(
  clientInvoices: Invoice[],
  clientPayments: Payment[],
  month: string
): number {
  const beforeInv = clientInvoices.filter((i) => i.date < month);
  const beforePay = clientPayments.filter((p) => p.date < month);
  const commission = beforeInv.reduce((s, i) => s + i.commissionAmount, 0);
  const paid = beforePay.reduce((s, p) => s + p.amount, 0);
  return round2(commission - paid);
}

/** كشف حساب لفترة مفتوحة (من تاريخ إلى تاريخ) برصيد افتتاحي */
export interface LedgerRow {
  date: string;
  type: 'invoice' | 'payment';
  ref: string;
  description: string;
  debit: number;
  credit: number;
  running: number;
}

export function buildAccountStatement(
  client: Client,
  clientInvoices: Invoice[],
  clientPayments: Payment[],
  from: string,
  to: string
): {
  openingBalance: number;
  rows: LedgerRow[];
  totalDebit: number;
  totalCredit: number;
  closingBalance: number;
} {
  const entries: Omit<LedgerRow, 'running'>[] = [];

  clientInvoices.forEach((inv) => {
    entries.push({
      date: inv.date,
      type: 'invoice',
      ref: inv.invoiceNumber,
      description: `فاتورة عمولة (${inv.commissionRate}%) — ${inv.description}`,
      debit: inv.commissionAmount,
      credit: 0,
    });
  });

  clientPayments.forEach((p) => {
    entries.push({
      date: p.date,
      type: 'payment',
      ref: p.receiptNumber || p.referenceNumber,
      description: p.receivedFor || 'سداد',
      debit: 0,
      credit: p.amount,
    });
  });

  entries.sort((a, b) => a.date.localeCompare(b.date));

  const before = entries.filter((e) => e.date < from);
  const openingBalance = round2(before.reduce((s, e) => s + e.debit - e.credit, 0));

  const within = entries.filter((e) => e.date >= from && e.date <= to);

  let running = openingBalance;
  const rows: LedgerRow[] = within.map((e) => {
    running = round2(running + e.debit - e.credit);
    return { ...e, running };
  });

  return {
    openingBalance,
    rows,
    totalDebit: round2(within.reduce((s, e) => s + e.debit, 0)),
    totalCredit: round2(within.reduce((s, e) => s + e.credit, 0)),
    closingBalance: running,
  };
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
