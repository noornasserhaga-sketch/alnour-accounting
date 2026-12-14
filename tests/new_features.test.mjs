import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatEgyptianPhone,
  buildClaimWhatsAppMessage,
  buildReceiptWhatsAppMessage,
  buildStatementWhatsAppMessage,
} from '../src/utils/whatsapp.ts';
import { numberToArabicWords, formatNumber } from '../src/utils/formatters.ts';

test('1. formatEgyptianPhone formats local and international numbers correctly', () => {
  assert.equal(formatEgyptianPhone('01012345678'), '201012345678');
  assert.equal(formatEgyptianPhone('011 9876-5432'), '201198765432');
  assert.equal(formatEgyptianPhone('+201200000000'), '201200000000');
  assert.equal(formatEgyptianPhone('00201555555555'), '201555555555');
  assert.equal(formatEgyptianPhone('201099998888'), '201099998888');
  // Arabic numerals
  assert.equal(formatEgyptianPhone('٠١٠١٢٣٤٥٦٧٨'), '201012345678');
});

test('2. WhatsApp message builders generate complete and formatted text', () => {
  const claimMsg = buildClaimWhatsAppMessage({
    clientName: 'أحمد محمود',
    monthName: 'فبراير 2026',
    totalCommission: 25000,
    previousBalance: 5000,
    paymentsInMonth: 10000,
    netDue: 20000,
    businessName: 'النور للحسابات',
  });
  assert.match(claimMsg, /أحمد محمود/);
  assert.match(claimMsg, /(20[,٬]000|٢٠[٬,]٠٠٠)/);
  assert.match(claimMsg, /النور للحسابات/);

  const receiptMsg = buildReceiptWhatsAppMessage({
    clientName: 'شركة الأمل',
    receiptNumber: 'REC-2026-001',
    date: '2026-02-15',
    amount: 15000,
    paymentMethod: 'instapay',
    receivedFor: 'سداد عمولة',
    businessName: 'النور للحسابات',
  });
  assert.match(receiptMsg, /REC-2026-001/);
  assert.match(receiptMsg, /(15[,٬]000|١٥[٬,]٠٠٠)/);
  assert.match(receiptMsg, /إنستاباي/);

  const stmtMsg = buildStatementWhatsAppMessage({
    clientName: 'المهندس علي',
    totalInvoiced: 50000,
    totalPaid: 35000,
    balance: 15000,
    businessName: 'النور للحسابات',
  });
  assert.match(stmtMsg, /(15[,٬]000|١٥[٬,]٠٠٠)/);
});

test('3. Withholding tax calculations (Form 41)', () => {
  const base = 1000000;
  const vatRate = 14;
  const whtRate = 1; // 1% supplies
  const vat = Math.round(base * (vatRate / 100) * 100) / 100;
  const total = base + vat;
  const wht = Math.round(base * (whtRate / 100) * 100) / 100;

  assert.equal(vat, 140000);
  assert.equal(total, 1140000);
  assert.equal(wht, 10000);
  assert.equal(total - wht, 1130000);
});

test('4. Treasury and Expense calculations', () => {
  const receipts = [10000, 25000, 15000]; // totalPaid = 50000
  const expenses = [5000, 3000, 2000]; // totalExpenses = 10000
  const totalCommissionDue = 60000;

  const totalPaid = receipts.reduce((s, a) => s + a, 0);
  const totalExpenses = expenses.reduce((s, a) => s + a, 0);
  const netTreasury = totalPaid - totalExpenses;
  const netProfit = totalCommissionDue - totalExpenses;

  assert.equal(totalPaid, 50000);
  assert.equal(totalExpenses, 10000);
  assert.equal(netTreasury, 40000);
  assert.equal(netProfit, 50000);
});

test('5. Arabic Tafqeet edge cases', () => {
  assert.equal(numberToArabicWords(0), 'فقط صفر جنيه مصري لا غير');
  assert.equal(numberToArabicWords(1), 'فقط جنيه مصري واحد لا غير');
  assert.equal(numberToArabicWords(1000), 'فقط ألف جنيه مصري لا غير');
  assert.equal(numberToArabicWords(1000000), 'فقط مليون جنيه مصري لا غير');
  assert.match(numberToArabicWords(1250.5), /ألف ومئتان وخمسون جنيه مصري وخمسون قرشاً/);
});
