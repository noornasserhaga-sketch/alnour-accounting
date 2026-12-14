import React from 'react';
import { X, Printer, Share2, Building2, User, Hash, Calendar, DollarSign, FileText, CheckCircle2 } from 'lucide-react';
import { Invoice, Client, IssuingCompany, AppSettings } from '../types';
import { formatCurrency, formatNumber, numberToArabicWords } from '../utils/formatters';
import { PrintableInvoice } from './PrintableInvoice';
import { openWhatsApp, formatEgyptianPhone } from '../utils/whatsapp';

interface InvoiceDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: Invoice | null;
  client?: Client;
  company?: IssuingCompany;
  settings?: AppSettings;
}

export const InvoiceDetailsModal: React.FC<InvoiceDetailsModalProps> = ({
  isOpen,
  onClose,
  invoice,
  client,
  company,
  settings,
}) => {
  if (!isOpen || !invoice) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleShareWhatsApp = () => {
    if (!client) return;
    const text = [
      `*تفاصيل الفاتورة الضريبية*`,
      `رقم الفاتورة: *${invoice.invoiceNumber}*`,
      `التاريخ: ${invoice.date}`,
      `الشركة المصدرة: ${company?.name || 'غير محدد'}`,
      `العميل المستلم: ${client.name}`,
      `━━━━━━━━━━━━━━━━━━━━━`,
      `البيان: ${invoice.description}`,
      `المبلغ قبل الضريبة: *${formatCurrency(invoice.amountBeforeTax)}*`,
      `ضريبة القيمة المضافة 14%: ${formatCurrency(invoice.taxAmount)}`,
      invoice.withholdingTaxAmount
        ? `الخصم والتحصيل (${invoice.withholdingTaxRate}%): -${formatCurrency(invoice.withholdingTaxAmount)}`
        : null,
      `الإجمالي شامل الضريبة: *${formatCurrency(invoice.totalAmount)}*`,
      `(${numberToArabicWords(invoice.totalAmount)})`,
      `━━━━━━━━━━━━━━━━━━━━━`,
      `نسبة العمولة: ${invoice.commissionRate}% (على المبلغ قبل الضريبة)`,
      `قيمة العمولة المستحقة: *${formatCurrency(invoice.commissionAmount)}*`,
      `━━━━━━━━━━━━━━━━━━━━━`,
      `مكتب ${settings?.businessName || 'النور للحسابات'}`,
    ]
      .filter(Boolean)
      .join('\n');

    openWhatsApp(client.phone, text);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
      {/* نسخة الطباعة الرسمية A4 (تظهر فقط عند الطباعة) */}
      <PrintableInvoice
        invoice={invoice}
        client={client}
        company={company}
        businessName={settings?.businessName || 'النور للحسابات'}
        businessPhone={settings?.businessPhone}
        businessAddress={settings?.businessAddress}
      />

      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden flex flex-col max-h-[92vh] no-print">
        {/* Modal Controls Bar (Hidden during Print) */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between shrink-0 no-print">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-400/30 flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">معاينة وطباعة الفاتورة</h2>
              <p className="text-xs text-slate-400 font-mono">سيريال: {invoice.invoiceNumber}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleShareWhatsApp}
              className="px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-emerald-100 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>واتساب</span>
            </button>
            <button
              onClick={handlePrint}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة A4</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Container */}
        <div className="p-6 sm:p-8 overflow-y-auto flex-1 bg-slate-50 text-slate-900">
          <div className="bg-white p-6 sm:p-8 rounded-xl border border-slate-200 shadow-xs print:border-none print:shadow-none print:p-0">
            {/* Invoice Official Header */}
            <div className="flex items-start justify-between border-b-2 border-slate-900 pb-5 mb-6">
              <div className="flex items-center gap-3.5">
                <img
                  src="/assets/aistudio/1793569829419_8167d103.jpg"
                  alt="النور للحسابات"
                  className="w-14 h-14 rounded-xl object-cover border border-slate-300 shadow-xs"
                />
                <div>
                  <div className="text-xl font-black text-slate-900 mb-0.5">
                    {company?.name || settings?.businessName || 'النور للحسابات'}
                  </div>
                  <div className="text-xs text-emerald-800 font-bold">
                    فاتورة ضريبية رسمية (محاسبة قبل الضريبة)
                  </div>
                  {company?.taxNumber && (
                    <div className="text-xs text-slate-500 mt-0.5 font-mono">
                      البطاقة الضريبية: {company.taxNumber} {company.commercialRegister ? `• س.ت: ${company.commercialRegister}` : ''}
                    </div>
                  )}
                </div>
              </div>

              <div className="text-left font-mono">
                <div className="text-xs text-slate-500 font-sans">رقم الفاتورة</div>
                <div className="text-lg font-black text-emerald-800 bg-slate-100 px-3 py-1 rounded border border-slate-300">
                  {invoice.invoiceNumber}
                </div>
                <div className="text-xs text-slate-500 mt-1 font-sans">
                  التاريخ: {invoice.date}
                </div>
              </div>
            </div>

            {/* Buyer & Seller Info Strip */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 mb-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-slate-500 block mb-0.5">المشتري (العميل المستلم):</span>
                <span className="font-bold text-slate-900 text-sm block">{client?.name || 'عميل تجاري'}</span>
                {client?.taxNumber && (
                  <span className="text-slate-600 font-mono block mt-0.5">
                    رقم التسجيل الضريبي: {client.taxNumber}
                  </span>
                )}
                {client?.phone && (
                  <span className="text-slate-600 font-mono block">هاتف: {client.phone}</span>
                )}
              </div>
              <div className="sm:border-r sm:border-slate-200 sm:pr-4">
                <span className="text-slate-500 block mb-0.5">الشركة المخرجة للفاتورة:</span>
                <span className="font-bold text-slate-900 text-sm block">{company?.name || 'شركة توريدات'}</span>
                {company?.taxNumber && (
                  <span className="text-slate-600 font-mono block mt-0.5">
                    البطاقة الضريبية: {company.taxNumber}
                  </span>
                )}
                {company?.address && (
                  <span className="text-slate-600 block mt-0.5">{company.address}</span>
                )}
              </div>
            </div>

            {/* Invoice Breakdown Table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden mb-6">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">م</th>
                    <th className="py-2.5 px-3">البيان / الوصف</th>
                    <th className="py-2.5 px-3 text-left">المبلغ قبل الضريبة</th>
                    <th className="py-2.5 px-3 text-left">ضريبة ق.م 14%</th>
                    <th className="py-2.5 px-3 text-left">الإجمالي شامل الضريبة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-3 px-3 font-mono">1</td>
                    <td className="py-3 px-3 font-medium text-slate-900">{invoice.description}</td>
                    <td className="py-3 px-3 text-left font-mono font-bold text-slate-900">
                      {formatCurrency(invoice.amountBeforeTax)}
                    </td>
                    <td className="py-3 px-3 text-left font-mono text-slate-600">
                      {formatCurrency(invoice.taxAmount)}
                    </td>
                    <td className="py-3 px-3 text-left font-mono font-black text-slate-900">
                      {formatCurrency(invoice.totalAmount)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Totals & Commission Breakdown Strip */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3 mb-6 text-xs">
              <div className="flex justify-between items-center text-slate-700">
                <span>المبلغ الأساسي (قبل الضريبة):</span>
                <span className="font-mono font-bold text-sm text-slate-900">{formatCurrency(invoice.amountBeforeTax)}</span>
              </div>
              <div className="flex justify-between items-center text-slate-700">
                <span>ضريبة القيمة المضافة (14%):</span>
                <span className="font-mono font-bold text-sm text-amber-800">{formatCurrency(invoice.taxAmount)}</span>
              </div>
              {invoice.withholdingTaxAmount ? (
                <>
                  <div className="flex justify-between items-center text-blue-900 bg-blue-50/70 p-2 rounded-lg border border-blue-200">
                    <span>الخصم والتحصيل (نموذج 41 - {invoice.withholdingTaxRate}%):</span>
                    <span className="font-mono font-bold text-sm text-blue-800">
                      - {formatCurrency(invoice.withholdingTaxAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-slate-800 font-bold bg-slate-100 p-2 rounded-lg border border-slate-200">
                    <span>صافي الفاتورة بعد استقطاع نموذج 41:</span>
                    <span className="font-mono font-black text-sm text-slate-900">
                      {formatCurrency(invoice.totalAmount - invoice.withholdingTaxAmount)}
                    </span>
                  </div>
                </>
              ) : null}
              <div className="flex justify-between items-center pt-2 border-t border-slate-200 text-slate-900 font-bold">
                <span className="text-sm">إجمالي الفاتورة المطلوب:</span>
                <span className="font-mono font-black text-base text-slate-900">{formatCurrency(invoice.totalAmount)}</span>
              </div>
              <div className="text-[11px] text-slate-600 bg-white p-2 rounded-lg border border-slate-200 font-semibold">
                {numberToArabicWords(invoice.totalAmount)}
              </div>
            </div>

            {/* Commission Notice */}
            <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-xl flex items-center justify-between text-xs text-emerald-950 mb-6">
              <div>
                <span className="font-bold block">أتعاب وعمولة المحاسبة المستحقة:</span>
                <span className="text-[11px] text-emerald-800">
                  تم الاحتساب بنسبة {invoice.commissionRate}% على المبلغ الأساسي قبل الضريبة ({formatCurrency(invoice.amountBeforeTax)})
                </span>
              </div>
              <div className="font-mono font-black text-base text-emerald-900">
                {formatCurrency(invoice.commissionAmount)}
              </div>
            </div>

            {invoice.attachment && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl mb-6 text-xs">
                <span className="font-bold text-slate-700 block mb-2">المستند / صورة الفاتورة المرفقة:</span>
                <img
                  src={invoice.attachment}
                  alt="مرفق الفاتورة"
                  className="max-h-48 rounded-lg border border-slate-300 object-contain mx-auto shadow-xs"
                />
              </div>
            )}

            {invoice.notes && (
              <div className="text-xs text-slate-500 mb-6 border-t border-slate-100 pt-3">
                <span className="font-bold block text-slate-700 mb-0.5">ملاحظات:</span>
                <p>{invoice.notes}</p>
              </div>
            )}

            {/* Signatures */}
            <div className="grid grid-cols-2 gap-8 pt-8 border-t border-slate-200 text-center text-xs">
              <div>
                <span className="text-slate-500 block mb-12">توقيع المستلم:</span>
                <span className="text-slate-400">..................................</span>
              </div>
              <div>
                <span className="text-slate-500 block mb-12">توقيع وختم الإدارة:</span>
                <span className="text-slate-400">..................................</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

