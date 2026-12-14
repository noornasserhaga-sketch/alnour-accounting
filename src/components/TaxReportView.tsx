import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Printer, Percent, Building2, Receipt } from 'lucide-react';
import { AppSettings, Client, Invoice, IssuingCompany } from '../types';
import { formatNumber, formatCurrency } from '../utils/formatters';
import { downloadXlsx } from '../utils/exporter';

/**
 * تقرير ضريبة القيمة المضافة الشهري
 * يعرض إجمالي المبيعات (قبل الضريبة)، الضريبة المستحقة، وتفصيلاً بالشركة المصدرة —
 * وهو الشكل الذي يحتاجه المحاسب لتقديم الإقرار الشهري لمنظومة ETA.
 */
interface TaxReportViewProps {
  invoices: Invoice[];
  clients: Client[];
  companies: IssuingCompany[];
  settings: AppSettings;
}

export const TaxReportView: React.FC<TaxReportViewProps> = ({ invoices, clients, companies, settings }) => {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const [month, setMonth] = useState<string>(currentMonth);

  const monthInvoices = useMemo(
    () =>
      invoices
        .filter((i) => i.date.startsWith(month))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [invoices, month]
  );

  const totals = useMemo(() => {
    const base = monthInvoices.reduce((s, i) => s + i.amountBeforeTax, 0);
    const tax = monthInvoices.reduce((s, i) => s + i.taxAmount, 0);
    const total = monthInvoices.reduce((s, i) => s + i.totalAmount, 0);
    const commission = monthInvoices.reduce((s, i) => s + i.commissionAmount, 0);
    const withholding = monthInvoices.reduce((s, i) => s + (i.withholdingTaxAmount || 0), 0);
    return {
      base: Math.round(base * 100) / 100,
      tax: Math.round(tax * 100) / 100,
      total: Math.round(total * 100) / 100,
      commission: Math.round(commission * 100) / 100,
      withholding: Math.round(withholding * 100) / 100,
      count: monthInvoices.length,
    };
  }, [monthInvoices]);

  const withholdingInvoices = useMemo(
    () => monthInvoices.filter((i) => (i.withholdingTaxAmount || 0) > 0),
    [monthInvoices]
  );

  /** تجميع حسب نسبة الضريبة (لدعم النسب المختلفة والإعفاءات) */
  const byRate = useMemo(() => {
    const map = new Map<number, { base: number; tax: number; count: number }>();
    monthInvoices.forEach((i) => {
      const r = i.taxRate || 0;
      const cur = map.get(r) || { base: 0, tax: 0, count: 0 };
      cur.base += i.amountBeforeTax;
      cur.tax += i.taxAmount;
      cur.count += 1;
      map.set(r, cur);
    });
    return Array.from(map.entries())
      .map(([rate, v]) => ({ rate, ...v }))
      .sort((a, b) => b.rate - a.rate);
  }, [monthInvoices]);

  const byCompany = useMemo(() => {
    const map = new Map<string, { name: string; taxNumber: string; base: number; tax: number; count: number }>();
    monthInvoices.forEach((i) => {
      const comp = companies.find((c) => c.id === i.companyId);
      const key = comp?.id || 'unknown';
      const cur = map.get(key) || {
        name: comp?.name || 'شركة غير محددة',
        taxNumber: comp?.taxNumber || '-',
        base: 0,
        tax: 0,
        count: 0,
      };
      cur.base += i.amountBeforeTax;
      cur.tax += i.taxAmount;
      cur.count += 1;
      map.set(key, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.base - a.base);
  }, [monthInvoices, companies]);

  const handleExport = () => {
    const summary: (string | number | null)[][] = [
      ['تقرير ضريبة القيمة المضافة'],
      ['المنشأة', settings.businessName],
      ['الشهر', month],
      [],
      ['عدد الفواتير', totals.count],
      ['إجمالي المبيعات قبل الضريبة', totals.base],
      ['إجمالي ضريبة القيمة المضافة المستحقة', totals.tax],
      ['الإجمالي شامل الضريبة', totals.total],
      ['إجمالي العمولات', totals.commission],
      [],
      ['حسب نسبة الضريبة'],
      ['النسبة %', 'عدد الفواتير', 'المبلغ قبل الضريبة', 'قيمة الضريبة'],
      ...byRate.map((r) => [r.rate, r.count, r.base, r.tax]),
      [],
      ['حسب الشركة المصدرة'],
      ['الشركة', 'الرقم الضريبي', 'عدد الفواتير', 'المبلغ قبل الضريبة', 'الضريبة'],
      ...byCompany.map((c) => [c.name, c.taxNumber, c.count, c.base, c.tax]),
    ];

    const detail: (string | number | null)[][] = [
      ['التاريخ', 'سيريال الفاتورة', 'العميل', 'الرقم الضريبي للعميل', 'الشركة المصدرة', 'قبل الضريبة', 'النسبة', 'الضريبة', 'الإجمالي'],
      ...monthInvoices.map((i) => [
        i.date,
        i.invoiceNumber,
        clients.find((c) => c.id === i.clientId)?.name || '-',
        clients.find((c) => c.id === i.clientId)?.taxNumber || '-',
        companies.find((c) => c.id === i.companyId)?.name || '-',
        i.amountBeforeTax,
        i.taxRate,
        i.taxAmount,
        i.totalAmount,
      ]),
      [],
      ['الإجمالي', '', '', '', '', totals.base, '', totals.tax, totals.total],
    ];

    const form41Rows: (string | number | null)[][] = [
      ['بيان الخصم تحت حساب الضريبة (نموذج 41)'],
      ['المنشأة', settings.businessName],
      ['الشهر', month],
      ['إجمالي مبالغ الخصم المستقطعة', totals.withholding],
      [],
      ['التاريخ', 'رقم الفاتورة', 'الشركة المخرجة', 'رقم التسجيل الضريبي', 'المبلغ قبل الضريبة', 'النسبة %', 'قيمة الخصم المستقطع'],
      ...withholdingInvoices.map((i) => {
        const comp = companies.find((c) => c.id === i.companyId);
        return [
          i.date,
          i.invoiceNumber,
          comp?.name || '-',
          comp?.taxNumber || '-',
          i.amountBeforeTax,
          i.withholdingTaxRate || 0,
          i.withholdingTaxAmount || 0,
        ];
      }),
    ];

    downloadXlsx(
      [
        { name: 'ملخص الإقرار', rows: summary },
        { name: 'تفصيل الفواتير', rows: detail },
        { name: 'نموذج 41 ضرائب', rows: form41Rows },
      ],
      `تقرير_الضرائب_${month}.xlsx`
    );
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* التحكم */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs no-print flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="flex-1">
          <label className="block text-[11px] font-bold text-slate-600 mb-1">الشهر</label>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 tabular-nums"
          />
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleExport}
            className="px-3 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            تصدير إكسل
          </button>
          <button
            onClick={() => window.print()}
            className="px-3 py-2 text-xs font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 border border-slate-300"
          >
            <Printer className="w-3.5 h-3.5" />
            طباعة
          </button>
        </div>
      </div>

      {/* بطاقات الملخص */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: 'عدد الفواتير', value: String(totals.count), icon: Receipt, color: 'text-slate-800' },
          { label: 'المبيعات قبل الضريبة', value: formatCurrency(totals.base), icon: Percent, color: 'text-slate-900' },
          { label: 'ضريبة القيمة المضافة 14%', value: formatCurrency(totals.tax), icon: Building2, color: 'text-amber-800' },
          { label: 'الخصم والإضافة (نموذج 41)', value: formatCurrency(totals.withholding), icon: Percent, color: 'text-blue-800' },
          { label: 'الإجمالي شامل الضريبة', value: formatCurrency(totals.total), icon: FileSpreadsheet, color: 'text-emerald-800' },
        ].map((c) => (
          <div key={c.label} className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
            <div className="flex items-center gap-1.5 text-[10px] text-slate-500 mb-1">
              <c.icon className="w-3.5 h-3.5" />
              {c.label}
            </div>
            <div className={`font-mono font-black text-sm tabular-nums ${c.color}`}>{c.value}</div>
          </div>
        ))}
      </div>

      {/* حسب النسبة */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <h3 className="px-4 py-2.5 text-xs font-black text-slate-900 border-b border-slate-200 bg-slate-50">
          التوزيع حسب نسبة الضريبة
        </h3>
        <table className="w-full text-right text-xs">
          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
            <tr>
              <th className="py-2 px-3">النسبة</th>
              <th className="py-2 px-3">عدد الفواتير</th>
              <th className="py-2 px-3 text-left">المبلغ قبل الضريبة</th>
              <th className="py-2 px-3 text-left">قيمة الضريبة</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {byRate.length === 0 && (
              <tr>
                <td colSpan={4} className="py-6 text-center text-slate-400">
                  لا توجد فواتير في هذا الشهر
                </td>
              </tr>
            )}
            {byRate.map((r) => (
              <tr key={r.rate}>
                <td className="py-2 px-3 font-bold">{r.rate}%</td>
                <td className="py-2 px-3 font-mono">{r.count}</td>
                <td className="py-2 px-3 text-left font-mono tabular-nums">{formatNumber(r.base)}</td>
                <td className="py-2 px-3 text-left font-mono tabular-nums text-amber-800">{formatNumber(r.tax)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* حسب الشركة */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <h3 className="px-4 py-2.5 text-xs font-black text-slate-900 border-b border-slate-200 bg-slate-50">
          التوزيع حسب الشركة المصدرة
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2 px-3">الشركة</th>
                <th className="py-2 px-3">الرقم الضريبي</th>
                <th className="py-2 px-3">الفواتير</th>
                <th className="py-2 px-3 text-left">قبل الضريبة</th>
                <th className="py-2 px-3 text-left">الضريبة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {byCompany.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400">
                    —
                  </td>
                </tr>
              )}
              {byCompany.map((c) => (
                <tr key={c.name} className="hover:bg-slate-50/70">
                  <td className="py-2 px-3 font-semibold text-slate-900">{c.name}</td>
                  <td className="py-2 px-3 font-mono text-slate-600">{c.taxNumber}</td>
                  <td className="py-2 px-3 font-mono">{c.count}</td>
                  <td className="py-2 px-3 text-left font-mono tabular-nums">{formatNumber(c.base)}</td>
                  <td className="py-2 px-3 text-left font-mono tabular-nums text-amber-800">{formatNumber(c.tax)}</td>
                </tr>
              ))}
            </tbody>
            {byCompany.length > 0 && (
              <tfoot className="bg-slate-100 border-t-2 border-slate-300">
                <tr>
                  <td colSpan={2} className="py-2 px-3 font-black">الإجمالي</td>
                  <td className="py-2 px-3 font-mono font-black">{totals.count}</td>
                  <td className="py-2 px-3 text-left font-mono font-black tabular-nums">{formatNumber(totals.base)}</td>
                  <td className="py-2 px-3 text-left font-mono font-black tabular-nums text-amber-900">{formatNumber(totals.tax)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* تفصيل الفواتير */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <h3 className="px-4 py-2.5 text-xs font-black text-slate-900 border-b border-slate-200 bg-slate-50">
          تفصيل فواتير الشهر ({monthInvoices.length})
        </h3>
        <div className="overflow-x-auto max-h-[28rem]">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
              <tr>
                <th className="py-2 px-3">التاريخ</th>
                <th className="py-2 px-3">السيريال</th>
                <th className="py-2 px-3">العميل</th>
                <th className="py-2 px-3">الشركة</th>
                <th className="py-2 px-3 text-left">قبل الضريبة</th>
                <th className="py-2 px-3 text-left">الضريبة</th>
                <th className="py-2 px-3 text-left">الإجمالي</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {monthInvoices.map((i) => (
                <tr key={i.id} className="hover:bg-slate-50/70">
                  <td className="py-1.5 px-3 font-mono text-slate-600">{i.date}</td>
                  <td className="py-1.5 px-3 font-mono font-bold text-emerald-900">{i.invoiceNumber}</td>
                  <td className="py-1.5 px-3 text-slate-800 truncate max-w-[12rem]">
                    {clients.find((c) => c.id === i.clientId)?.name || '-'}
                  </td>
                  <td className="py-1.5 px-3 text-slate-600 truncate max-w-[12rem]">
                    {companies.find((c) => c.id === i.companyId)?.name || '-'}
                  </td>
                  <td className="py-1.5 px-3 text-left font-mono tabular-nums">{formatNumber(i.amountBeforeTax)}</td>
                  <td className="py-1.5 px-3 text-left font-mono tabular-nums text-amber-800">{formatNumber(i.taxAmount)}</td>
                  <td className="py-1.5 px-3 text-left font-mono font-bold tabular-nums">{formatNumber(i.totalAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* بيان الخصم والإضافة (نموذج 41 ضرائب) */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="px-4 py-2.5 text-xs font-black text-slate-900 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <span>بيان مبالغ الخصم تحت حساب الضريبة (نموذج 41 ضرائب)</span>
          <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
            إجمالي الخصم: {formatCurrency(totals.withholding)}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2 px-3">التاريخ</th>
                <th className="py-2 px-3">السيريال</th>
                <th className="py-2 px-3">الشركة المخرجة</th>
                <th className="py-2 px-3">رقم التسجيل الضريبي</th>
                <th className="py-2 px-3 text-left">المبلغ قبل الضريبة</th>
                <th className="py-2 px-3 text-center">النسبة</th>
                <th className="py-2 px-3 text-left">قيمة الخصم المستقطع</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {withholdingInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-400">
                    لا توجد فواتير خاضعة للخصم والتحصيل (نموذج 41) في هذا الشهر
                  </td>
                </tr>
              ) : (
                withholdingInvoices.map((i) => {
                  const comp = companies.find((c) => c.id === i.companyId);
                  return (
                    <tr key={i.id} className="hover:bg-slate-50/70">
                      <td className="py-1.5 px-3 font-mono text-slate-600">{i.date}</td>
                      <td className="py-1.5 px-3 font-mono font-bold text-slate-900">{i.invoiceNumber}</td>
                      <td className="py-1.5 px-3 text-slate-800">{comp?.name || '-'}</td>
                      <td className="py-1.5 px-3 font-mono text-slate-600">{comp?.taxNumber || '-'}</td>
                      <td className="py-1.5 px-3 text-left font-mono tabular-nums">{formatNumber(i.amountBeforeTax)}</td>
                      <td className="py-1.5 px-3 text-center font-mono font-bold text-blue-800">{i.withholdingTaxRate}%</td>
                      <td className="py-1.5 px-3 text-left font-mono font-bold tabular-nums text-blue-900">
                        {formatNumber(i.withholdingTaxAmount || 0)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-[11px] text-slate-400 text-center leading-relaxed">
        هذا التقرير لأغراض المراجعة الداخلية وتجهيز الإقرار الشهري.
        <br />
        التقديم الرسمي يتم من خلال بوابة منظومة الفاتورة الإلكترونية (ETA) باستخدام ملف الفواتير الأصلي.
      </p>
    </div>
  );
};
