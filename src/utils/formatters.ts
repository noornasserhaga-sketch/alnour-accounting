import { Client, Invoice, IssuingCompany, MonthlyClaimData, CompanySummary, Payment } from '../types';
import { PYTHON_SCRIPT_CONTENT } from '../data/pythonCode';
import { getPreviousBalance, round2 } from './ledger';

export const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('ar-EG', {
    style: 'decimal',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount) + ' ج.م';
};

export const formatNumber = (num: number): string => {
  return new Intl.NumberFormat('ar-EG', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(num);
};

export const numberToArabicWords = (amount: number): string => {
  if (amount === 0 || isNaN(amount)) return 'فقط صفر جنيه مصري لا غير';

  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);

  const ones = [
    '',
    'واحد',
    'اثنان',
    'ثلاثة',
    'أربعة',
    'خمسة',
    'ستة',
    'سبعة',
    'ثمانية',
    'تسعة',
    'عشرة',
    'أحد عشر',
    'اثنا عشر',
    'ثلاثة عشر',
    'أربعة عشر',
    'خمسة عشر',
    'ستة عشر',
    'سبعة عشر',
    'ثمانية عشر',
    'تسعة عشر',
  ];
  const tens = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const hundreds = [
    '',
    'مائة',
    'مئتان',
    'ثلاثمائة',
    'أربعمائة',
    'خمسمائة',
    'ستمائة',
    'سبعمائة',
    'ثمانمائة',
    'تسعمائة',
  ];

  const convertThreeDigits = (n: number): string => {
    let res = '';
    const h = Math.floor(n / 100);
    const rem = n % 100;
    if (h > 0) res += hundreds[h];
    if (rem > 0) {
      if (res) res += ' و';
      if (rem < 20) {
        res += ones[rem];
      } else {
        const o = rem % 10;
        const t = Math.floor(rem / 10);
        if (o > 0) res += ones[o] + ' و';
        res += tens[t];
      }
    }
    return res;
  };

  const integerPart = Math.floor(absAmount);
  const fractionPart = Math.round((absAmount - integerPart) * 100);

  const billions = Math.floor(integerPart / 1000000000);
  const millions = Math.floor((integerPart % 1000000000) / 1000000);
  const thousands = Math.floor((integerPart % 1000000) / 1000);
  const remainder = integerPart % 1000;

  const parts: string[] = [];

  if (billions > 0) {
    if (billions === 1) parts.push('مليار');
    else if (billions === 2) parts.push('ملياران');
    else if (billions >= 3 && billions <= 10) parts.push(convertThreeDigits(billions) + ' مليارات');
    else parts.push(convertThreeDigits(billions) + ' مليار');
  }

  if (millions > 0) {
    if (millions === 1) parts.push('مليون');
    else if (millions === 2) parts.push('مليونان');
    else if (millions >= 3 && millions <= 10) parts.push(convertThreeDigits(millions) + ' ملايين');
    else parts.push(convertThreeDigits(millions) + ' مليون');
  }

  if (thousands > 0) {
    if (thousands === 1) parts.push('ألف');
    else if (thousands === 2) parts.push('ألفان');
    else if (thousands >= 3 && thousands <= 10) parts.push(convertThreeDigits(thousands) + ' آلاف');
    else parts.push(convertThreeDigits(thousands) + ' ألف');
  }

  if (remainder > 0) {
    parts.push(convertThreeDigits(remainder));
  }

  let poundWord = 'جنيه مصري';
  if (integerPart === 1) poundWord = 'جنيه مصري واحد';
  else if (integerPart === 2) poundWord = 'جنيهان مصريان';
  else if (integerPart >= 3 && integerPart <= 10) poundWord = 'جنيهات مصرية';
  else if (integerPart >= 11 && integerPart <= 99) poundWord = 'جنيهاً مصرياً';
  else poundWord = 'جنيه مصري';

  const words = parts.join(' و');
  let result = '';
  if (integerPart > 0) {
    if (integerPart === 1 || integerPart === 2) {
      result = poundWord;
    } else {
      result = words + ' ' + poundWord;
    }
  }

  if (fractionPart > 0) {
    let piasterWord = '';
    if (fractionPart === 1) piasterWord = 'قرش واحد';
    else if (fractionPart === 2) piasterWord = 'قرشان';
    else if (fractionPart >= 3 && fractionPart <= 10) piasterWord = convertThreeDigits(fractionPart) + ' قروش';
    else piasterWord = convertThreeDigits(fractionPart) + ' قرشاً';

    if (result) {
      result += ' و' + piasterWord;
    } else {
      result = piasterWord;
    }
  }

  if (!result) result = 'صفر جنيه مصري';
  if (isNegative) result = 'سالب ' + result;

  return `فقط ${result} لا غير`;
};

export const getMonthNameAr = (monthStr: string): string => {
  // monthStr is YYYY-MM
  const [year, month] = monthStr.split('-');
  const date = new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1);
  return date.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
};

export const calculateMonthlyClaim = (
  client: Client,
  month: string, // YYYY-MM
  allInvoices: Invoice[],
  allCompanies: IssuingCompany[],
  allPayments: { clientId: string; date: string; amount: number }[]
): MonthlyClaimData => {
  // Filter invoices for this client and month
  const clientInvoices = allInvoices.filter(
    (inv) => inv.clientId === client.id && inv.date.startsWith(month)
  );

  // Group by issuing company
  const companyMap = new Map<string, CompanySummary>();

  for (const inv of clientInvoices) {
    const comp = allCompanies.find((c) => c.id === inv.companyId) || {
      id: inv.companyId,
      name: 'شركة غير محددة',
      taxNumber: '-',
      commercialRegister: '-',
    };

    if (!companyMap.has(comp.id)) {
      companyMap.set(comp.id, {
        companyId: comp.id,
        companyName: comp.name,
        taxNumber: comp.taxNumber,
        commercialRegister: comp.commercialRegister,
        invoiceCount: 0,
        totalBeforeTax: 0,
        totalTax: 0,
        totalWithTax: 0,
        totalCommission: 0,
      });
    }

    const summary = companyMap.get(comp.id)!;
    summary.invoiceCount += 1;
    summary.totalBeforeTax += inv.amountBeforeTax;
    summary.totalTax += inv.taxAmount;
    summary.totalWithTax += inv.totalAmount;
    summary.totalCommission += inv.commissionAmount;
  }

  const companySummaries = Array.from(companyMap.values());

  const totalBeforeTax = clientInvoices.reduce((sum, inv) => sum + inv.amountBeforeTax, 0);
  const totalTax = clientInvoices.reduce((sum, inv) => sum + inv.taxAmount, 0);
  const totalWithTax = clientInvoices.reduce((sum, inv) => sum + inv.totalAmount, 0);
  const totalCommission = clientInvoices.reduce((sum, inv) => sum + inv.commissionAmount, 0);

  // Payments in this month
  const paymentsInMonth = allPayments
    .filter((p) => p.clientId === client.id && p.date.startsWith(month))
    .reduce((sum, p) => sum + p.amount, 0);

  // رصيد مرحّل قبل الشهر (يمكن أن يكون سالباً = رصيد دائن للعميل)
  const previousBalance = getPreviousBalance(
    allInvoices.filter((inv) => inv.clientId === client.id),
    (allPayments as Payment[]).filter((p) => p.clientId === client.id),
    month
  );

  const netDue = round2(totalCommission + previousBalance - paymentsInMonth);

  // Generate serialized claim code: CLM-YYYYMM-C{client_index}-{count}
  const cleanMonth = month.replace('-', '');
  const claimSerial = `CLM-${cleanMonth}-${client.id.replace('client-', 'C')}-${String(clientInvoices.length).padStart(3, '0')}`;

  return {
    claimSerial,
    month,
    monthNameAr: getMonthNameAr(month),
    client,
    invoices: clientInvoices,
    companySummaries,
    totalBeforeTax,
    totalTax,
    totalWithTax,
    totalCommission,
    previousBalance,
    paymentsInMonth,
    netDue,
  };
};

export const generateWhatsAppMessage = (claim: MonthlyClaimData): string => {
  const lines: string[] = [];

  lines.push(`السلام عليكم ورحمة الله وبركاته،`);
  lines.push(`السادة/ ${claim.client.name}`);
  lines.push(``);
  lines.push(`كشف حساب ومطالبة شهرية مجمعة عن شهر: ${claim.monthNameAr}`);
  lines.push(`سيريال المطالبة: *${claim.claimSerial}*`);
  lines.push(`━━━━━━━━━━━━━━━━━━━━━`);
  lines.push(``);
  lines.push(`*ملخص الفواتير حسب الشركات المصدرة:*`);

  claim.companySummaries.forEach((comp, idx) => {
    lines.push(
      `${idx + 1}. *${comp.companyName}* (${comp.invoiceCount} فواتير)`
    );
    lines.push(`   - إجمالي قبل الضريبة: ${comp.totalBeforeTax.toLocaleString('en-US')} ج.م`);
    lines.push(`   - ضريبة القيمة المضافة 14%: ${comp.totalTax.toLocaleString('en-US')} ج.م`);
    lines.push(`   - الإجمالي شامل الضريبة: ${comp.totalWithTax.toLocaleString('en-US')} ج.م`);
    lines.push(`   - العمولة المستحقة: *${comp.totalCommission.toLocaleString('en-US')} ج.م*`);
    lines.push(``);
  });

  lines.push(`━━━━━━━━━━━━━━━━━━━━━`);
  lines.push(`*تفاصيل الفواتير بالسيريال:*`);
  claim.invoices.forEach((inv, i) => {
    lines.push(
      `• فاتورة رقم: *${inv.invoiceNumber}* | ${inv.amountBeforeTax.toLocaleString('en-US')} ج.م قبل الضريبة | عمولة: ${inv.commissionAmount.toLocaleString('en-US')} ج.م`
    );
  });

  lines.push(`━━━━━━━━━━━━━━━━━━━━━`);
  lines.push(`*الإجماليات والحساب المالي:*`);
  lines.push(`• إجمالي الفواتير قبل الضريبة: *${claim.totalBeforeTax.toLocaleString('en-US')} ج.م*`);
  lines.push(`• إجمالي الضرائب 14%: *${claim.totalTax.toLocaleString('en-US')} ج.م*`);
  lines.push(`• إجمالي الفواتير شامل الضريبة: *${claim.totalWithTax.toLocaleString('en-US')} ج.م*`);
  lines.push(`• إجمالي العمولة المستحقة: *${claim.totalCommission.toLocaleString('en-US')} ج.م*`);
  if (claim.paymentsInMonth > 0) {
    lines.push(`• المسدد خلال الشهر: ${claim.paymentsInMonth.toLocaleString('en-US')} ج.م`);
  }
  lines.push(`• *صافي المبلغ المطلوب سداده: ${claim.netDue.toLocaleString('en-US')} ج.م*`);
  lines.push(``);
  lines.push(`شاكرين حسن تعاونكم الدائم.`);

  return lines.join('\n');
};

export const downloadClaimCSV = (claim: MonthlyClaimData) => {
  const rows = [
    ['كشف حساب ومطالبة شهرية', claim.claimSerial],
    ['العميل', claim.client.name, 'الهاتف', claim.client.phone],
    ['الشهر المحاسبي', claim.monthNameAr, 'تاريخ الإصدار', new Date().toISOString().split('T')[0]],
    [],
    ['ملخص الشركات المصدرة للفواتير'],
    ['اسم الشركة المصدرة', 'البطاقة الضريبية', 'عدد الفواتير', 'الإجمالي قبل الضريبة', 'قيمة الضريبة 14%', 'الإجمالي شامل الضريبة', 'العمولة المستحقة'],
    ...claim.companySummaries.map((c) => [
      c.companyName,
      c.taxNumber,
      c.invoiceCount,
      c.totalBeforeTax,
      c.totalTax,
      c.totalWithTax,
      c.totalCommission,
    ]),
    [],
    ['تفاصيل الفواتير بالسيريال'],
    ['سيريال الفاتورة', 'تاريخ الفاتورة', 'الشركة المصدرة', 'بيان البضاعة/التوريد', 'المبلغ قبل الضريبة', 'نسبة الضريبة %', 'قيمة الضريبة', 'الإجمالي شامل الضريبة', 'نسبة العمولة %', 'قيمة العمولة المستحقة'],
    ...claim.invoices.map((inv) => {
      const comp = claim.companySummaries.find((c) => c.companyId === inv.companyId);
      return [
        inv.invoiceNumber,
        inv.date,
        comp?.companyName || '',
        inv.description,
        inv.amountBeforeTax,
        inv.taxRate,
        inv.taxAmount,
        inv.totalAmount,
        inv.commissionRate,
        inv.commissionAmount,
      ];
    }),
    [],
    ['ملخص الحساب'],
    ['إجمالي الفواتير قبل الضريبة', claim.totalBeforeTax],
    ['إجمالي الضريبة 14%', claim.totalTax],
    ['إجمالي الفواتير شامل الضريبة', claim.totalWithTax],
    ['إجمالي العمولة المستحقة قبل الضريبة', claim.totalCommission],
    ['المدفوع خلال الشهر', claim.paymentsInMonth],
    ['صافي الرصيد المستحق', claim.netDue],
  ];

  const csvContent =
    '\uFEFF' +
    rows
      .map((row) =>
        row
          .map((cell) => {
            const str = String(cell ?? '');
            if (str.includes(',') || str.includes('"') || str.includes('\n')) {
              return `"${str.replace(/"/g, '""')}"`;
            }
            return str;
          })
          .join(',')
      )
      .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `كشف_حساب_${claim.claimSerial}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

export const downloadPythonScriptFile = () => {
  const blob = new Blob([PYTHON_SCRIPT_CONTENT], { type: 'text/x-python;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', 'accounting_system.py');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
