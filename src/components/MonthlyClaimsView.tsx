import React, { useState, useMemo } from 'react';
import {
  Printer,
  Share2,
  Download,
  Calendar,
  User,
  Hash,
  Building2,
  Copy,
  Check,
  CreditCard,
  Send,
  FileSpreadsheet,
  AlertCircle,
  FileCheck,
  UploadCloud,
} from 'lucide-react';
import { AppSettings, Client, IssuingCompany, Invoice, Payment } from '../types';
import {
  calculateMonthlyClaim,
  formatCurrency,
  formatNumber,
  generateWhatsAppMessage,
  downloadClaimCSV,
} from '../utils/formatters';
import { PrintableClaim } from './PrintableClaim';
import { openWhatsApp, formatEgyptianPhone } from '../utils/whatsapp';

interface MonthlyClaimsViewProps {
  clients: Client[];
  companies: IssuingCompany[];
  invoices: Invoice[];
  payments: Payment[];
  settings: AppSettings;
  initialClientId?: string;
  onOpenPaymentModal: (clientId: string) => void;
  onOpenNewInvoice: () => void;
  onOpenPdfImport?: () => void;
}

export const MonthlyClaimsView: React.FC<MonthlyClaimsViewProps> = ({
  clients,
  companies,
  invoices,
  payments,
  settings,
  initialClientId,
  onOpenPaymentModal,
  onOpenNewInvoice,
  onOpenPdfImport,
}) => {
  // Default to initial client or first client
  const [selectedClientId, setSelectedClientId] = useState<string>(
    initialClientId || (clients.length > 0 ? clients[0].id : '')
  );

  React.useEffect(() => {
    if (initialClientId) {
      setSelectedClientId(initialClientId);
    }
  }, [initialClientId]);

  const currentYearMonth = new Date().toISOString().slice(0, 7); // e.g. "2026-11"
  const [selectedMonth, setSelectedMonth] = useState<string>(currentYearMonth);
  const [copiedSerial, setCopiedSerial] = useState(false);
  const [copiedWhatsApp, setCopiedWhatsApp] = useState(false);
  const [previewMode, setPreviewMode] = useState<'interactive' | 'print_preview'>('interactive');

  const selectedClient = useMemo(() => {
    return clients.find((c) => c.id === selectedClientId) || clients[0];
  }, [clients, selectedClientId]);

  const claimData = useMemo(() => {
    if (!selectedClient) return null;
    return calculateMonthlyClaim(
      selectedClient,
      selectedMonth,
      invoices,
      companies,
      payments
    );
  }, [selectedClient, selectedMonth, invoices, companies, payments]);

  const [isBatchPrinting, setIsBatchPrinting] = useState(false);

  const allMonthClaims = useMemo(() => {
    return clients
      .filter((c) => !c.archived)
      .map((c) => calculateMonthlyClaim(c, selectedMonth, invoices, companies, payments))
      .filter((claim) => claim.invoices.length > 0 || claim.previousBalance !== 0);
  }, [clients, selectedMonth, invoices, companies, payments]);

  const handleCopySerial = () => {
    if (!claimData) return;
    navigator.clipboard.writeText(claimData.claimSerial);
    setCopiedSerial(true);
    setTimeout(() => setCopiedSerial(false), 2000);
  };

  const handleSendWhatsApp = () => {
    if (!claimData) return;
    const message = generateWhatsAppMessage(claimData);
    openWhatsApp(claimData.client.phone, message);
  };

  const handleBatchPrint = () => {
    setIsBatchPrinting(true);
    setTimeout(() => {
      window.print();
      setIsBatchPrinting(false);
    }, 200);
  };

  const handleCopyWhatsAppText = () => {
    if (!claimData) return;
    const message = generateWhatsAppMessage(claimData);
    navigator.clipboard.writeText(message);
    setCopiedWhatsApp(true);
    setTimeout(() => setCopiedWhatsApp(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Control Bar (No Print) */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs no-print space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <FileCheck className="w-5 h-5 text-emerald-700" />
              <span>كشوفات الحساب والمطالبات الشهرية بالسيريال</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              تجميع فواتير العميل طول الشهر واستخراج المطالبة بالسيريال واسم الشركة المصدرة
            </p>
          </div>

          {/* Quick interactive vs print preview toggle */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs font-medium">
            <button
              onClick={() => setPreviewMode('interactive')}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                previewMode === 'interactive'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              العرض التفاعلي
            </button>
            <button
              onClick={() => setPreviewMode('print_preview')}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                previewMode === 'print_preview'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              معاينة الطباعة A4
            </button>
          </div>
        </div>

        {/* Filters: Client & Month */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              اختر العميل المستلم
            </label>
            <div className="relative">
              <select
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className="w-full pl-3 pr-9 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 bg-white"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <User className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              الشهر المحاسبي
            </label>
            <div className="relative">
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full pl-3 pr-9 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 tabular-nums bg-white"
              />
              <Calendar className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
            </div>
          </div>

          <div className="flex items-end gap-2">
            <button
              onClick={handlePrint}
              className="py-2 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center justify-center gap-1.5"
              title="طباعة كشف الحساب A4 للعميل المختار"
            >
              <Printer className="w-4 h-4 text-slate-700" />
              <span>طباعة</span>
            </button>

            {allMonthClaims.length > 1 && (
              <button
                type="button"
                onClick={handleBatchPrint}
                className="py-2 px-3 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center justify-center gap-1.5 border border-slate-200"
                title="طباعة كشوفات جميع العملاء عن هذا الشهر دفعة واحدة"
              >
                <Printer className="w-4 h-4 text-emerald-700" />
                <span className="hidden sm:inline">طباعة مجمعة ({allMonthClaims.length})</span>
              </button>
            )}

            <button
              onClick={handleSendWhatsApp}
              className="flex-1 py-2 px-3 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors flex items-center justify-center gap-1.5 shadow-xs"
            >
              <Send className="w-4 h-4" />
              <span>واتساب للعميل</span>
            </button>

            <button
              onClick={() => claimData && downloadClaimCSV(claimData)}
              className="py-2 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center justify-center"
              title="تصدير ملف إكسل CSV"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            </button>
          </div>
        </div>
      </div>

      {/* Claim Data Body */}
      {claimData && claimData.invoices.length > 0 ? (
        previewMode === 'print_preview' ? (
          <div className="bg-slate-200 p-4 sm:p-8 rounded-xl overflow-x-auto">
            <PrintableClaim claim={claimData} />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Top Serial Banner */}
            <div className="bg-emerald-900 text-white rounded-xl p-5 sm:p-6 shadow-sm no-print">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs uppercase font-mono tracking-widest text-emerald-300">
                      كشف حساب ومطالبة شهرية مجمعة
                    </span>
                    <span className="text-xs bg-emerald-800/80 text-emerald-200 px-2 py-0.5 rounded border border-emerald-700">
                      شهر {claimData.monthNameAr}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 mt-2">
                    <span className="text-2xl font-black font-mono tracking-wide">
                      {claimData.claimSerial}
                    </span>
                    <button
                      onClick={handleCopySerial}
                      className="text-xs bg-emerald-800 hover:bg-emerald-700 text-white px-2.5 py-1 rounded-md transition-colors flex items-center gap-1"
                    >
                      {copiedSerial ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-300" />
                          <span>تم النسخ</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>نسخ السيريال</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-emerald-200/90 mt-1">
                    العميل: <strong className="text-white">{claimData.client.name}</strong> · نسبة العمولة: {claimData.client.defaultCommissionRate}% من إجمالي ما قبل الضريبة
                  </p>
                </div>

                <div className="text-left sm:text-right bg-emerald-800/60 p-3.5 rounded-lg border border-emerald-700/60 shrink-0">
                  <span className="text-xs text-emerald-200 block mb-0.5">
                    صافي المستحق المطلوب تحصيله:
                  </span>
                  <span className="text-2xl font-bold font-mono text-white tabular-nums">
                    {formatCurrency(claimData.netDue)}
                  </span>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      onClick={() => onOpenPaymentModal(claimData.client.id)}
                      className="px-3 py-1 bg-white text-emerald-900 text-xs font-bold rounded hover:bg-emerald-50 transition-colors flex items-center gap-1"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>تسجيل سداد</span>
                    </button>
                    <button
                      onClick={handleCopyWhatsAppText}
                      className="px-3 py-1 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-medium rounded transition-colors flex items-center gap-1"
                    >
                      {copiedWhatsApp ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>نسخ الرسالة</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Section 1: Breakdown By Issuing Company */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-emerald-700" />
                    <span>إجمالي الفواتير باسم الشركة المخرجة للفاتورة</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    تجميع الفواتير حسب اسم كل شركة أصدرت الفواتير لهذا العميل خلال الشهر
                  </p>
                </div>
                <span className="text-xs text-slate-500 font-mono">
                  {claimData.companySummaries.length} شركات مصدرة
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {claimData.companySummaries.map((comp) => (
                  <div
                    key={comp.companyId}
                    className="p-4 rounded-lg border border-slate-200 bg-slate-50 hover:border-emerald-300 transition-colors space-y-2.5"
                  >
                    <div className="flex items-start justify-between">
                      <div className="font-bold text-slate-900 text-xs leading-snug">
                        {comp.companyName}
                      </div>
                      <span className="text-[11px] font-mono bg-white px-2 py-0.5 rounded border border-slate-200 text-slate-700">
                        {comp.invoiceCount} فواتير
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500 font-mono">
                      بطاقة ضريبية: {comp.taxNumber || 'غير مسجلة'}
                    </div>

                    <div className="pt-2 border-t border-slate-200/80 space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-600">المبلغ قبل الضريبة:</span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {formatCurrency(comp.totalBeforeTax)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">ضريبة ق.م 14%:</span>
                        <span className="font-mono text-amber-800 tabular-nums">
                          {formatCurrency(comp.totalTax)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">الإجمالي شامل الضريبة:</span>
                        <span className="font-mono text-slate-700 tabular-nums">
                          {formatCurrency(comp.totalWithTax)}
                        </span>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-slate-200 text-emerald-900 font-bold bg-emerald-50/70 p-1.5 rounded">
                        <span>العمولة المستحقة:</span>
                        <span className="font-mono tabular-nums">
                          {formatCurrency(comp.totalCommission)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Section 2: Detailed Invoices Table with Serials */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                    <Hash className="w-4 h-4 text-emerald-700" />
                    <span>جدول تفصيل فواتير الشهر بسيريال كل فاتورة</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    كشف بجميع الفواتير الصادرة للعميل وتاريخها وسيريالها مع تطبيق نسبة العمولة قبل الضريبة
                  </p>
                </div>
                <span className="text-xs text-slate-500 font-mono">
                  {claimData.invoices.length} فواتير
                </span>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">سيريال الفاتورة</th>
                      <th className="py-2.5 px-3">التاريخ</th>
                      <th className="py-2.5 px-3">الشركة المخرجة للفاتورة</th>
                      <th className="py-2.5 px-3">بيان البضاعة</th>
                      <th className="py-2.5 px-3 text-left">قبل الضريبة</th>
                      <th className="py-2.5 px-3 text-left">الضريبة 14%</th>
                      <th className="py-2.5 px-3 text-left">الإجمالي</th>
                      <th className="py-2.5 px-3 text-center">النسبة</th>
                      <th className="py-2.5 px-3 text-left bg-emerald-50 text-emerald-900 font-bold">
                        العمولة المستحقة
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {claimData.invoices.map((inv) => {
                      const comp = claimData.companySummaries.find(
                        (c) => c.companyId === inv.companyId
                      );
                      return (
                        <tr key={inv.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                            {inv.invoiceNumber}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-600">
                            {inv.date}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-slate-800">
                            {comp?.companyName || '-'}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 max-w-[200px] truncate">
                            {inv.description}
                          </td>
                          <td className="py-2.5 px-3 text-left font-mono font-semibold text-slate-900 tabular-nums">
                            {formatNumber(inv.amountBeforeTax)}
                          </td>
                          <td className="py-2.5 px-3 text-left font-mono text-slate-500 tabular-nums">
                            {formatNumber(inv.taxAmount)}
                          </td>
                          <td className="py-2.5 px-3 text-left font-mono text-slate-800 tabular-nums">
                            {formatNumber(inv.totalAmount)}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono text-slate-600 tabular-nums">
                            {inv.commissionRate}%
                          </td>
                          <td className="py-2.5 px-3 text-left font-mono font-bold text-emerald-900 bg-emerald-50/40 tabular-nums">
                            {formatNumber(inv.commissionAmount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-slate-100/80 font-bold border-t border-slate-300">
                    <tr>
                      <td colSpan={4} className="py-3 px-3 text-slate-800">
                        الإجماليات الكلية:
                      </td>
                      <td className="py-3 px-3 text-left font-mono text-slate-900 tabular-nums">
                        {formatNumber(claimData.totalBeforeTax)}
                      </td>
                      <td className="py-3 px-3 text-left font-mono text-slate-600 tabular-nums">
                        {formatNumber(claimData.totalTax)}
                      </td>
                      <td className="py-3 px-3 text-left font-mono text-slate-900 tabular-nums">
                        {formatNumber(claimData.totalWithTax)}
                      </td>
                      <td className="py-3 px-3 text-center">-</td>
                      <td className="py-3 px-3 text-left font-mono text-emerald-900 bg-emerald-100/60 tabular-nums">
                        {formatNumber(claimData.totalCommission)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Financial Summary & Settlement Box */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
              <h3 className="font-bold text-slate-900 text-sm mb-4">
                تسوية ومطالبة الحساب عن شهر {claimData.monthNameAr}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-slate-500 block mb-1">إجمالي الفواتير قبل الضريبة</span>
                  <span className="text-base font-bold font-mono text-slate-900 tabular-nums">
                    {formatCurrency(claimData.totalBeforeTax)}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-slate-500 block mb-1">إجمالي ضريبة 14%</span>
                  <span className="text-base font-bold font-mono text-amber-800 tabular-nums">
                    {formatCurrency(claimData.totalTax)}
                  </span>
                </div>
                <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200">
                  <span className="text-emerald-900 block mb-1 font-semibold">عمولتك المستحقة (قبل الضريبة)</span>
                  <span className="text-base font-bold font-mono text-emerald-900 tabular-nums">
                    {formatCurrency(claimData.totalCommission)}
                  </span>
                </div>
                <div className="p-3 bg-emerald-700 text-white rounded-lg shadow-xs">
                  <span className="text-emerald-100 block mb-1">المتبقي المطلوب سداده</span>
                  <span className="text-lg font-black font-mono text-white tabular-nums">
                    {formatCurrency(claimData.netDue)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )
      ) : (
        <div className="bg-white p-12 text-center rounded-xl border border-dashed border-slate-300 space-y-3">
          <AlertCircle className="w-10 h-10 text-slate-400 mx-auto" />
          <h3 className="font-bold text-slate-800 text-base">
            لا توجد فواتير مسجلة لهذا العميل في شهر {selectedMonth}
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            عند رفع أي فاتورة من على السيستم لهذا العميل سيتم احتسابها تلقائياً وإضافتها في كشف الحساب الشهري بالسيريال.
          </p>
          <button
            onClick={onOpenNewInvoice}
            className="mt-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-sm transition-colors"
          >
            تسجيل فاتورة جديدة الآن
          </button>
        </div>
      )}

      {/* Hidden container specifically for Native Print (A4 layout) */}
      <div className="hidden print:block">
        {isBatchPrinting ? (
          allMonthClaims.map((claim, idx) => (
            <div key={claim.client.id} className={idx < allMonthClaims.length - 1 ? 'break-after-page' : ''}>
              <PrintableClaim claim={claim} />
            </div>
          ))
        ) : (
          claimData && <PrintableClaim claim={claimData} />
        )}
      </div>
    </div>
  );
};
