import React, { useState, useMemo } from 'react';
import {
  Receipt,
  Search,
  Filter,
  PlusCircle,
  Download,
  Trash2,
  Edit2,
  Eye,
  Building2,
  User,
  Calendar,
  Hash,
  UploadCloud,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import { AppSettings, Client, IssuingCompany, Invoice } from '../types';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { InvoiceDetailsModal } from './InvoiceDetailsModal';
import { downloadXlsx, downloadCsv } from '../utils/exporter';
import { FileSpreadsheet } from 'lucide-react';

interface InvoicesViewProps {
  invoices: Invoice[];
  clients: Client[];
  companies: IssuingCompany[];
  onOpenNewInvoice: () => void;
  onEditInvoice: (invoice: Invoice) => void;
  onDeleteInvoice: (id: string) => void;
  onOpenPdfImport?: () => void;
  onOpenCsvImport?: () => void;
  settings: AppSettings;
  canDelete: boolean;
}

export const InvoicesView: React.FC<InvoicesViewProps> = ({
  invoices,
  clients,
  companies,
  onOpenNewInvoice,
  onEditInvoice,
  onDeleteInvoice,
  onOpenPdfImport,
  onOpenCsvImport,
  settings,
  canDelete,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterClient, setFilterClient] = useState('');
  const [filterCompany, setFilterCompany] = useState('');
  const [filterMonth, setFilterMonth] = useState('');
  const [viewingInvoice, setViewingInvoice] = useState<Invoice | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<string | null>(null);

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const matchesSearch =
        inv.invoiceNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        inv.description.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesClient = !filterClient || inv.clientId === filterClient;
      const matchesCompany = !filterCompany || inv.companyId === filterCompany;
      const matchesMonth = !filterMonth || inv.date.startsWith(filterMonth);

      return matchesSearch && matchesClient && matchesCompany && matchesMonth;
    });
  }, [invoices, searchQuery, filterClient, filterCompany, filterMonth]);

  // Totals for filtered view
  const totalBeforeTax = filteredInvoices.reduce((s, i) => s + i.amountBeforeTax, 0);
  const totalTax = filteredInvoices.reduce((s, i) => s + i.taxAmount, 0);
  const totalWithTax = filteredInvoices.reduce((s, i) => s + i.totalAmount, 0);
  const totalCommission = filteredInvoices.reduce((s, i) => s + i.commissionAmount, 0);
  const totalWithholding = filteredInvoices.reduce((s, i) => s + (i.withholdingTaxAmount || 0), 0);

  const buildRows = (): (string | number | null)[][] => [
    ['سجل الفواتير والمحاسبة قبل الضريبة'],
    ['تاريخ التصدير', new Date().toISOString().split('T')[0]],
    [],
    [
      'سيريال الفاتورة',
      'تاريخ الفاتورة',
      'العميل المستلم',
      'الرقم الضريبي للعميل',
      'الشركة المخرجة للفاتورة',
      'بيان البضاعة',
      'المبلغ قبل الضريبة',
      'نسبة الضريبة %',
      'قيمة الضريبة',
      'الإجمالي شامل الضريبة',
      'خصم أ/ت نموذج 41 %',
      'قيمة خصم نموذج 41',
      'صافي الفاتورة بعد الخصم',
      'نسبة العمولة %',
      'العمولة المستحقة',
      'المسدد من العمولة',
      'حالة السداد',
      'الملاحظات',
    ],
    ...filteredInvoices.map((inv) => {
      const client = clients.find((c) => c.id === inv.clientId);
      const comp = companies.find((c) => c.id === inv.companyId);
      return [
        inv.invoiceNumber,
        inv.date,
        client?.name || '',
        client?.taxNumber || '',
        comp?.name || '',
        inv.description,
        inv.amountBeforeTax,
        inv.taxRate,
        inv.taxAmount,
        inv.totalAmount,
        inv.withholdingTaxRate || 0,
        inv.withholdingTaxAmount || 0,
        inv.totalAmount - (inv.withholdingTaxAmount || 0),
        inv.commissionRate,
        inv.commissionAmount,
        inv.paidCommissionAmount,
        inv.status === 'paid' ? 'مسددة' : inv.status === 'partial' ? 'جزئية' : 'غير مسددة',
        inv.notes || '',
      ];
    }),
    [],
    ['الإجمالي قبل الضريبة', totalBeforeTax],
    ['إجمالي الضريبة', totalTax],
    ['الإجمالي شامل الضريبة', totalWithTax],
    ['إجمالي خصم نموذج 41', totalWithholding],
    ['إجمالي العمولة المستحقة', totalCommission],
  ];

  const stamp = new Date().toISOString().slice(0, 10);

  const handleExportXlsx = () => {
    downloadXlsx([{ name: 'الفواتير', rows: buildRows() }], `سجل_الفواتير_${stamp}.xlsx`);
  };

  const handleExportCSV = () => {
    downloadCsv(buildRows(), `سجل_الفواتير_${stamp}.csv`);
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Search/Filter bar */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4 no-print">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Receipt className="w-5 h-5 text-emerald-700" />
              <span>سجل الفواتير الصادرة</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              قائمة الفواتير المرفوعة على السيستم ومحسوبة على القيمة قبل الضريبة
            </p>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto flex-wrap">
            {onOpenPdfImport && (
              <button
                onClick={onOpenPdfImport}
                className="py-2 px-3.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs"
                title="استيراد فواتير سابقة من ملفات PDF لمنظومة الضرائب المصرية"
              >
                <UploadCloud className="w-4 h-4 text-emerald-700" />
                <span>استيراد PDF</span>
              </button>
            )}
            {onOpenCsvImport && (
              <button
                onClick={onOpenCsvImport}
                className="py-2 px-3.5 text-xs font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs"
                title="استيراد فواتير من ملف Excel أو CSV"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                <span>استيراد Excel</span>
              </button>
            )}
            <button
              onClick={handleExportXlsx}
              className="py-2 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5"
              title="تصدير Excel حقيقي (xlsx)"
            >
              <Download className="w-4 h-4 text-emerald-700" />
              <span>تصدير إكسل</span>
            </button>
            <button
              onClick={handleExportCSV}
              className="py-2 px-2.5 text-xs font-semibold text-slate-500 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors"
              title="تصدير CSV"
            >
              CSV
            </button>
            <button
              onClick={onOpenNewInvoice}
              className="py-2 px-4 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <PlusCircle className="w-4 h-4" />
              <span>تسجيل فاتورة جديدة</span>
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالسيريال أو البيان..."
              className="w-full pl-3 pr-9 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
            />
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
          </div>

          <select
            value={filterClient}
            onChange={(e) => setFilterClient(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 bg-white"
          >
            <option value="">جميع العملاء</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={filterCompany}
            onChange={(e) => setFilterCompany(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 bg-white"
          >
            <option value="">جميع الشركات المصدرة</option>
            {companies.map((comp) => (
              <option key={comp.id} value={comp.id}>
                {comp.name}
              </option>
            ))}
          </select>

          <input
            type="month"
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            placeholder="الشهر"
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 bg-white tabular-nums"
          />
        </div>
      </div>

      {/* Aggregate Bar for Current Selection */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs no-print">
        <div>
          <span className="text-slate-500 block">إجمالي قبل الضريبة:</span>
          <span className="font-mono font-bold text-slate-900 text-sm tabular-nums">
            {formatCurrency(totalBeforeTax)}
          </span>
        </div>
        <div>
          <span className="text-slate-500 block">ضريبة 14%:</span>
          <span className="font-mono font-bold text-amber-800 text-sm tabular-nums">
            {formatCurrency(totalTax)}
          </span>
        </div>
        <div>
          <span className="text-slate-500 block">الإجمالي شامل الضريبة:</span>
          <span className="font-mono font-bold text-slate-900 text-sm tabular-nums">
            {formatCurrency(totalWithTax)}
          </span>
        </div>
        <div>
          <span className="text-emerald-800 block font-semibold">إجمالي العمولة المستحقة:</span>
          <span className="font-mono font-black text-emerald-900 text-sm tabular-nums">
            {formatCurrency(totalCommission)}
          </span>
        </div>
      </div>

      {/* Invoices Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden no-print">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-3">سيريال الفاتورة</th>
                <th className="py-3 px-3">التاريخ</th>
                <th className="py-3 px-3">العميل المستلم</th>
                <th className="py-3 px-3">الشركة المخرجة للفاتورة</th>
                <th className="py-3 px-3">البيان</th>
                <th className="py-3 px-3 text-left">قبل الضريبة</th>
                <th className="py-3 px-3 text-left">الضريبة 14%</th>
                <th className="py-3 px-3 text-left">الإجمالي</th>
                <th className="py-3 px-3 text-center">النسبة</th>
                <th className="py-3 px-3 text-left bg-emerald-50 text-emerald-900 font-bold">
                  العمولة المستحقة
                </th>
                <th className="py-3 px-3 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredInvoices.length > 0 ? (
                filteredInvoices.map((inv) => {
                  const client = clients.find((c) => c.id === inv.clientId);
                  const company = companies.find((comp) => comp.id === inv.companyId);

                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-3 font-mono font-bold text-slate-900">
                        <div className="flex items-center gap-1.5">
                          <span>{inv.invoiceNumber}</span>
                          {inv.withholdingTaxAmount ? (
                            <span
                              className="text-[9px] font-sans font-bold bg-blue-50 text-blue-700 border border-blue-200/80 px-1.5 py-0.5 rounded"
                              title={`خصم أ/ت نموذج 41 بنسبة ${inv.withholdingTaxRate}% (${formatNumber(inv.withholdingTaxAmount)} ج.م)`}
                            >
                              ن41 ({inv.withholdingTaxRate}%)
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-600">
                        {inv.date}
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900">
                        {client?.name || '-'}
                      </td>
                      <td className="py-3 px-3 text-slate-700">
                        {company?.name || '-'}
                      </td>
                      <td className="py-3 px-3 text-slate-600 max-w-[180px] truncate" title={inv.description}>
                        {inv.description}
                      </td>
                      <td className="py-3 px-3 text-left font-mono font-bold text-slate-900 tabular-nums">
                        {formatNumber(inv.amountBeforeTax)}
                      </td>
                      <td className="py-3 px-3 text-left font-mono text-slate-500 tabular-nums">
                        {formatNumber(inv.taxAmount)}
                      </td>
                      <td className="py-3 px-3 text-left font-mono text-slate-800 tabular-nums">
                        {formatNumber(inv.totalAmount)}
                      </td>
                      <td className="py-3 px-3 text-center font-mono text-slate-600 tabular-nums">
                        {inv.commissionRate}%
                      </td>
                      <td className="py-3 px-3 text-left font-mono font-black text-emerald-900 bg-emerald-50/40 tabular-nums">
                        {formatNumber(inv.commissionAmount)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {inv.attachment && (
                            <button
                              onClick={() => setPreviewAttachment(inv.attachment || null)}
                              className="p-1 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded transition-colors"
                              title="عرض صورة الفاتورة المرفقة"
                            >
                              <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
                            </button>
                          )}
                          <button
                            onClick={() => setViewingInvoice(inv)}
                            className="p-1 text-slate-500 hover:text-emerald-700 hover:bg-slate-100 rounded transition-colors"
                            title="معاينة وطباعة الفاتورة A4"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onEditInvoice(inv)}
                            className="p-1 text-slate-500 hover:text-emerald-700 hover:bg-slate-100 rounded transition-colors"
                            title="تعديل الفاتورة"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {canDelete && (
                            <button
                              onClick={() => onDeleteInvoice(inv.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                              title="حذف الفاتورة"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400">
                    لا توجد فواتير تطابق معايير البحث
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Attachment Preview Modal */}
      {previewAttachment && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-2xl overflow-hidden shadow-2xl max-w-xl w-full border border-slate-200">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <span className="font-bold text-sm">صورة الفاتورة / المستند المرفق</span>
              <button
                onClick={() => setPreviewAttachment(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex items-center justify-center bg-slate-50 max-h-[75vh] overflow-auto">
              <img
                src={previewAttachment}
                alt="مرفق الفاتورة"
                className="max-w-full max-h-[70vh] rounded-lg shadow-sm object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Invoice Details and Print Modal */}
      <InvoiceDetailsModal
        isOpen={viewingInvoice !== null}
        onClose={() => setViewingInvoice(null)}
        invoice={viewingInvoice}
        client={clients.find((c) => c.id === viewingInvoice?.clientId)}
        company={companies.find((comp) => comp.id === viewingInvoice?.companyId)}
        settings={settings}
      />
    </div>
  );
};
