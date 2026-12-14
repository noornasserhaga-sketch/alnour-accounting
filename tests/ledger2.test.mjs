import { syncInvoicesWithPayments, getClientBalance, buildAccountStatement } from '../src/utils/ledger.ts';

let pass=0, fail=0;
const eq=(n,a,b)=>{ if(JSON.stringify(a)===JSON.stringify(b)) pass++; else {fail++;console.log('FAIL',n,':',JSON.stringify(a),'!==',JSON.stringify(b));} };

const V = (n, m, d) => ({ id:'i'+n, invoiceNumber:'INV-2026-000'+n, clientId:'c1', date:d, commissionAmount:m,
  paidCommissionAmount:0, status:'unpaid', commissionRate:2.5, description:'t', amountBeforeTax:0, taxRate:14, taxAmount:0, totalAmount:0, companyId:'co1' });
const invoices = [V(1,1000,'2026-01-10'), V(2,2000,'2026-02-10'), V(3,3000,'2026-03-10')];
const P = (id, a, d) => ({ id, clientId:'c1', amount:a, date:d, receiptNumber:'REC-2026-00'+id, paymentMethod:'cash', referenceNumber:'' });

// دفعة 1500 => FIFO: i1 كاملة (1000) + i2 جزئية (500)
let r = syncInvoicesWithPayments(invoices, [P('1',1500,'2026-01-15')]);
eq('i1 status', r[0].status, 'paid');
eq('i1 amount', r[0].paidCommissionAmount, 1000);
eq('i2 status', r[1].status, 'partial');
eq('i2 amount', r[1].paidCommissionAmount, 500);
eq('i3 status', r[2].status, 'unpaid');
eq('i3 amount', r[2].paidCommissionAmount, 0);

// دفعة ثانية 4000 => i2 تكتمل (1500) + i3 جزئية (2500)
r = syncInvoicesWithPayments(invoices, [P('1',1500,'2026-01-15'), P('2',4000,'2026-04-15')]);
eq('i2 full', r[1].paidCommissionAmount, 2000);
eq('i2 paid', r[1].status, 'paid');
eq('i3 partial', r[2].paidCommissionAmount, 2500);
eq('i3 partial status', r[2].status, 'partial');

// دفعة زائدة => رصيد دائن
const pays = [P('1',1500,'2026-01-15'), P('2',4000,'2026-04-15'), P('3',5000,'2026-05-15')];
r = syncInvoicesWithPayments(invoices, pays);
eq('all paid', r.every(i=>i.status==='paid'), true);
const b = getClientBalance(r, pays);
eq('totalCommission', b.totalCommission, 6000);
eq('totalPaid', b.totalPaid, 10500);
eq('balance negative (credit)', b.balance, -4500);
eq('credit field', b.credit, 4500);

// كشف حساب: الفترة تغطي كل شيء
const client = { id:'c1', name:'عميل', taxNumber:'', phone:'', defaultCommissionRate:2.5, createdAt:'2026-01-01' };
const st = buildAccountStatement(client, invoices, pays, '2026-01-01', '2026-12-31');
eq('opening 0', st.openingBalance, 0);
eq('totalDebit 6000', st.totalDebit, 6000);
eq('totalCredit 10500', st.totalCredit, 10500);
eq('closing -4500 (credit)', st.closingBalance, -4500);
eq('rows count', st.rows.length, 6);
eq('last running', st.rows[st.rows.length-1].running, -4500);

// كشف فترة جزئية: الافتتاحي = كل حركة قبل 2026-03-01 فقط
// قبل الفترة: فواتير jan+feb = 3000 ، دفعة 15-01 = 1500  =>  الافتتاحي 1500
const st2 = buildAccountStatement(client, invoices, pays, '2026-03-01', '2026-03-31');
eq('period opening', st2.openingBalance, 1500);
eq('period rows: only March invoice', st2.rows.filter(x=>x.type==='invoice').length, 1);
eq('period totalDebit', st2.totalDebit, 3000);
eq('period totalCredit', st2.totalCredit, 0);
eq('period closing', st2.closingBalance, 4500);

// فترة تغطي الدفعة الكبيرة: الافتتاحي يجب أن يعكس كل ما سبق
const st3 = buildAccountStatement(client, invoices, pays, '2026-06-01', '2026-06-30');
eq('June opening = all before', st3.openingBalance, (1000+2000+3000)-(1500+4000+5000));
eq('June opening negative', st3.openingBalance, -4500);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail?1:0);
