// اختبار منطق الترقيم والدفتر — يعمل عبر esbuild->node
import { allocatePayments, syncInvoicesWithPayments, getClientBalance, getPreviousBalance, buildAccountStatement } from '../src/utils/ledger.ts';
import { nextInvoiceNumber, nextReceiptNumber, parseSerial } from '../src/utils/numbering.ts';
import { numberToArabicWords } from '../src/utils/formatters.ts';
import { toWesternNumber } from '../src/utils/etaPdfParser.ts';

let pass = 0, fail = 0;
const eq = (name, a, b) => {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (ok) { pass++; } else { fail++; console.log('FAIL', name, '=>', a, '!==', b); }
};

const inv = (id, date, commission, extra = {}) => ({
  id, invoiceNumber: id.toUpperCase(), date, clientId: 'c1', companyId: 'comp1',
  description: 'x', amountBeforeTax: commission * 40, taxRate: 14,
  taxAmount: commission * 5.6, totalAmount: commission * 45.6,
  commissionRate: 2.5, commissionAmount: commission, paidCommissionAmount: 0,
  status: 'unpaid', createdAt: date + 'T00:00:00Z', ...extra,
});
const pay = (id, date, amount) => ({
  id, clientId: 'c1', date, amount, paymentMethod: 'cash', referenceNumber: id, receiptNumber: id.toUpperCase(),
});

// 1) الترقيم التسلسلي
eq('serial parse', parseSerial('INV-2026-0042'), { prefix: 'INV-', year: 2026, seq: 42, digits: 4 });
eq('serial parse plain', parseSerial('12'), { prefix: '', seq: 12, digits: 2 });
eq('next invoice empty', nextInvoiceNumber([], 'INV-', 2026), 'INV-2026-0001');
eq('next invoice', nextInvoiceNumber([{ invoiceNumber: 'INV-2026-0007' }], 'INV-', 2026), 'INV-2026-0008');
eq('next invoice after delete (gap)', nextInvoiceNumber([{ invoiceNumber: 'INV-2026-0009' }, { invoiceNumber: 'INV-2026-0003' }], 'INV-', 2026), 'INV-2026-0010');
eq('next invoice other year', nextInvoiceNumber([{ invoiceNumber: 'INV-2025-0055' }], 'INV-', 2026), 'INV-2026-0001');
eq('next receipt', nextReceiptNumber([{ receiptNumber: 'REC-2026-004' }], 'REC-', 2026), 'REC-2026-005');
eq('legacy 4-digit continues sequence', nextInvoiceNumber([{ invoiceNumber: 'INV-2026-0001' }, { invoiceNumber: 'INV-2026-8801' }], 'INV-', 2026), 'INV-2026-8802');
eq('big seq respected', nextInvoiceNumber([{ invoiceNumber: 'INV-2026-9002' }], 'INV-', 2026), 'INV-2026-9003');
eq('receipt continues max', nextReceiptNumber([{ receiptNumber: 'REC-2026-005' }, { receiptNumber: 'REC-2026-813' }], 'REC-', 2026), 'REC-2026-814');

// 2) توزيع السندات (FIFO) وربط المسدد
const invoices = [inv('i1', '2026-01-05', 1000), inv('i2', '2026-01-20', 2000), inv('i3', '2026-02-10', 3000)];
let alloc = allocatePayments(invoices, [pay('p1', '2026-01-10', 1500)]);
eq('alloc FIFO i1', alloc.perInvoice.i1, 1000);
eq('alloc FIFO i2', alloc.perInvoice.i2, 500);
eq('alloc FIFO i3', alloc.perInvoice.i3, 0);
eq('alloc unallocated', alloc.unallocatedTotal, 0);

// 3) المزامنة: حالة السداد تُشتق من السندات
let synced = syncInvoicesWithPayments(invoices, [pay('p1', '2026-01-10', 1500)]);
eq('sync i1 paid', synced.find((i) => i.id === 'i1').status, 'paid');
eq('sync i2 partial', synced.find((i) => i.id === 'i2').status, 'partial');
eq('sync i2 amount', synced.find((i) => i.id === 'i2').paidCommissionAmount, 500);
eq('sync i3 unpaid', synced.find((i) => i.id === 'i3').status, 'unpaid');

// 4) الرصيد الدائن لا يُقصّ (المشكلة القديمة)
const bal = getClientBalance(invoices.slice(0, 1), [pay('p9', '2026-01-10', 1500)]);
eq('credit balance negative', bal.balance, -500);
eq('credit unallocated', bal.credit, 500);
eq('credit totals', [bal.totalCommission, bal.totalPaid], [1000, 1500]);

// 5) الرصيد المرحّل قبل شهر = سالب عند الدفع الزائد
eq('prev balance negative', getPreviousBalance(invoices, [pay('p1', '2026-01-10', 5000)], '2026-02'), -2000);
eq('prev balance positive', getPreviousBalance(invoices, [], '2026-02'), 3000);

// 6) كشف حساب من فترة لفترة
const st = buildAccountStatement(
  { id: 'c1', name: 'عميل', phone: '0100', defaultCommissionRate: 2.5, createdAt: '2026-01-01' },
  invoices,
  [pay('p1', '2026-01-10', 1500), pay('p2', '2026-02-20', 1000)],
  '2026-02-01',
  '2026-02-28'
);
eq('statement opening', st.openingBalance, 1500);    // 1000+2000 عمولة قبل فبراير - 1500 مسدد
eq('statement rows', st.rows.length, 2);
eq('statement debit', st.totalDebit, 3000);
eq('statement credit', st.totalCredit, 1000);
eq('statement closing', st.closingBalance, 3500);    // 1500 + 3000 - 1000
eq('statement running last', st.rows[st.rows.length - 1].running, 3500);

// 7) التفقيط العربي (Tafqeet)
eq('tafqeet zero', numberToArabicWords(0), 'فقط صفر جنيه مصري لا غير');
eq('tafqeet 1', numberToArabicWords(1), 'فقط جنيه مصري واحد لا غير');
eq('tafqeet 2', numberToArabicWords(2), 'فقط جنيهان مصريان لا غير');
eq('tafqeet 1500.75 with piasters', numberToArabicWords(1500.75), 'فقط ألف وخمسمائة جنيه مصري وخمسة وسبعون قرشاً لا غير');
eq('tafqeet billions no undefined', numberToArabicWords(2000000000), 'فقط ملياران جنيه مصري لا غير');
eq('tafqeet negative', numberToArabicWords(-500), 'فقط سالب خمسمائة جنيه مصري لا غير');

// 8) تحويل أرقام الفواتير والـ PDF بدقة
eq('western number thousands comma', toWesternNumber('1,250,500.00'), 1250500);
eq('western number arabic numerals with comma', toWesternNumber('١,٢٥٠,٥٠٠.٥٠'), 1250500.5);
eq('western number european format', toWesternNumber('1.250.500,00'), 1250500);
eq('western number simple decimal', toWesternNumber('1500,75'), 1500.75);
eq('western number zero', toWesternNumber('0.00'), 0);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
