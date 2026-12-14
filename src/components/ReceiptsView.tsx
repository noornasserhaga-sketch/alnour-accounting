import React, { useState, useMemo } from 'react';
import {
  CreditCard,
  Plus,
  Printer,
  Share2,
  Trash2,
  Search,
  Calendar,
  User,
  Hash,
  FileCheck,
  Check,
  X,
  Send,
  Building,
  Edit2,
  ReceiptText,
  Image as ImageIcon,
  FileSpreadsheet,
} from 'lucide-react';
import { Client, Payment, AppSettings } from '../types';
import { formatCurrency, formatNumber, numberToArabicWords } from '../utils/formatters';
import { PrintableThermalReceipt } from './PrintableThermalReceipt';
import { openWhatsApp, buildReceiptWhatsAppMessage } from '../utils/whatsapp';
import { downloadXlsx } from '../utils/exporter';

interface ReceiptsViewProps {
  payments: Payment[];
  clients: Client[];
  settings: AppSettings;
  onOpenNewReceipt: () => void;
  onDeleteReceipt: (id: string) => void;
  /** تعديل سند موجود (بدل الحذف وإعادة الإنشاء) */
  onEditReceipt?: (payment: Payment) => void;
  canDelete: boolean;
}

export const ReceiptsView: React.FC<ReceiptsViewProps> = ({
  payments,
  clients,
  settings,
  onOpenNewReceipt,
  onDeleteReceipt,
  onEditReceipt,
  canDelete,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterClient, setFilterClient] = useState('');
  const [selectedReceipt, setSelectedReceipt] = useState<Payment | null>(null);
  const [selectedThermalReceipt, setSelectedThermalReceipt] = useState<Payment | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<string | null>(null);

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      const client = clients.find((c) => c.id === p.clientId);
      const matchesSearch =
        (p.receiptNumber || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.referenceNumber || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.receivedFor || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (client?.name || '').toLowerCase().includes(searchQuery.toLowerCase());

      const matchesClient = !filterClient || p.clientId === filterClient;

      return matchesSearch && matchesClient;
    });
  }, [payments, clients, searchQuery, filterClient]);

  const totalCollected = filteredPayments.reduce((sum, p) => sum + p.amount, 0);

  const getMethodLabel = (method: Payment['paymentMethod']) => {
    switch (method) {
      case 'instapay':
        return 'إنستاباي (InstaPay)';
      case 'bank_transfer':
        return 'تحويل بنكي';
      case 'cash':
        return 'نقداً (كاش)';
      case 'cheque':
        return 'شيك مصرفي';
      default:
        return 'أخرى';
    }
  };

  const handlePrintReceipt = (receipt: Payment) => {
    setSelectedReceipt(receipt);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const handleSendWhatsAppReceipt = (receipt: Payment) => {
    const client = clients.find((c) => c.id === receipt.clientId);
    if (!client || !client.phone) return;

    const receiptNum = receipt.receiptNumber || `REC-${receipt.id.slice(-4)}`;
    const text = buildReceiptWhatsAppMessage({
      clientName: client.name,
      receiptNumber: receiptNum,
      date: receipt.date,
      amount: receipt.amount,
      paymentMethod: receipt.paymentMethod,
      receivedFor: receipt.receivedFor || receipt.notes,
      businessName: settings.businessName,
    });

    openWhatsApp(client.phone, text);
  };

  const handleExportXlsx = () => {
    const header = [
      'رقم السند',
      'التاريخ',
      'العميل المستلم منه',
      'المبلغ المحصل (ج.م)',
      'طريقة السداد',
      'رقم المرجع / الإيصال',
      'بيان الاستلام',
      'الملاحظات',
    ];
    const data = filteredPayments.map((p) => {
      const client = clients.find((c) => c.id === p.clientId);
      return [
        p.receiptNumber || p.id,
        p.date,
        client?.name || '',
        p.amount,
        getMethodLabel(p.paymentMethod),
        p.referenceNumber || '',
        p.receivedFor || '',
        p.notes || '',
      ];
    });

    downloadXlsx(
      [
        {
          name: 'سندات القبض',
          rows: [
            ['سجل سندات القبض والتحصيلات'],
            ['المنشأة', settings.businessName],
            ['إجمالي المحصل', totalCollected],
            [],
            header,
            ...data,
          ],
        },
      ],
      `سجل_سندات_القبض_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4 no-print">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-emerald-700" />
              <span>سندات القبض والتحصيل</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              إصدار وطباعة سندات القبض لعمولات وسدادات العملاء وخصمها فوراً من أرصدتهم
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExportXlsx}
              className="py-2 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 border border-slate-300 transition-colors"
              title="تصدير سجل سندات القبض إلى Excel"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>تصدير Excel</span>
            </button>
            <button
              onClick={onOpenNewReceipt}
              className="py-2 px-4 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>إنشاء سند قبض جديد</span>
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث برقم السند أو العميل أو البيان..."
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

          <div className="flex items-center justify-between bg-emerald-50 px-3 py-2 rounded-lg border border-emerald-200">
            <span className="text-xs text-emerald-900 font-semibold">إجمالي المتحصلات:</span>
            <span className="font-mono font-bold text-emerald-950 text-sm tabular-nums">
              {formatCurrency(totalCollected)}
            </span>
          </div>
        </div>
      </div>

      {/* Receipts Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden no-print">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-3">رقم السند</th>
                <th className="py-3 px-3">التاريخ</th>
                <th className="py-3 px-3">العميل المستلم منه</th>
                <th className="py-3 px-3 text-left">المبلغ المحصل</th>
                <th className="py-3 px-3">طريقة السداد</th>
                <th className="py-3 px-3">رقم المرجع / الإيصال</th>
                <th className="py-3 px-3">بيان الاستلام</th>
                <th className="py-3 px-3 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPayments.length > 0 ? (
                filteredPayments.map((p) => {
                  const client = clients.find((c) => c.id === p.clientId);
                  const receiptNum = p.receiptNumber || `REC-${p.id.slice(-4)}`;

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-3 font-mono font-bold text-emerald-900">
                        {receiptNum}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-600">
                        {p.date}
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-900">
                        {client?.name || '-'}
                      </td>
                      <td className="py-3 px-3 text-left font-mono font-black text-slate-900 tabular-nums text-sm">
                        {formatCurrency(p.amount)}
                      </td>
                      <td className="py-3 px-3">
                        <span className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded text-[11px] font-medium">
                          {getMethodLabel(p.paymentMethod)}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-600">
                        {p.referenceNumber || '-'}
                      </td>
                      <td className="py-3 px-3 text-slate-600 max-w-[200px] truncate" title={p.receivedFor || p.notes}>
                        {p.receivedFor || p.notes || 'سداد تحت الحساب'}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {p.attachment && (
                            <button
                              onClick={() => setPreviewAttachment(p.attachment || null)}
                              className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded transition-colors"
                              title="عرض صورة إشعار السداد المرفقة"
                            >
                              <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
                            </button>
                          )}
                          <button
                            onClick={() => setSelectedThermalReceipt(p)}
                            className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-slate-100 rounded transition-colors"
                            title="طباعة إيصال كاشير حراري (80mm)"
                          >
                            <ReceiptText className="w-3.5 h-3.5 text-slate-700" />
                          </button>
                          <button
                            onClick={() => handlePrintReceipt(p)}
                            className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-slate-100 rounded transition-colors"
                            title="طباعة سند القبض A4"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleSendWhatsAppReceipt(p)}
                            className="p-1.5 text-slate-600 hover:text-emerald-600 hover:bg-emerald-50 rounded transition-colors"
                            title="إرسال سند القبض عبر الواتساب"
                          >
                            <Send className="w-3.5 h-3.5 text-emerald-600" />
                          </button>
                          <button
                            onClick={() => onEditReceipt?.(p)}
                            className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded transition-colors"
                            title="تعديل السند"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {canDelete && (
                            <button
                              onClick={() => onDeleteReceipt(p.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                              title="حذف السند"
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
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    لا توجد سندات قبض مسجلة
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Receipt Printable Modal */}
      {selectedReceipt && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full border border-slate-200 overflow-hidden my-8">
            <div className="flex items-center justify-between px-6 py-3 border-b border-slate-200 bg-slate-50">
              <span className="font-bold text-slate-900 text-sm">معاينة سند القبض الرسمي</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded text-xs font-semibold flex items-center gap-1"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة الآن</span>
                </button>
                <button
                  onClick={() => setSelectedReceipt(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6">
              <ReceiptVoucherBody
                receipt={selectedReceipt}
                clients={clients}
                settings={settings}
                getMethodLabel={getMethodLabel}
              />
            </div>
          </div>
        </div>
      )}

      {/* Thermal Receipt (80mm) Modal */}
      {selectedThermalReceipt && (
        <PrintableThermalReceipt
          payment={selectedThermalReceipt}
          client={clients.find((c) => c.id === selectedThermalReceipt.clientId)}
          settings={settings}
          onClose={() => setSelectedThermalReceipt(null)}
        />
      )}

      {/* Attachment Preview Modal */}
      {previewAttachment && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-2xl overflow-hidden shadow-2xl max-w-xl w-full border border-slate-200">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <span className="font-bold text-sm">صورة إشعار السداد المرفقة</span>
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
                alt="إشعار السداد"
                className="max-w-full max-h-[70vh] rounded-lg shadow-sm object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Hidden container specifically for Native Print (A5/A4 Voucher) */}
      {!selectedThermalReceipt && (
        <div className="hidden print:block">
          {selectedReceipt ? (
            <ReceiptVoucherBody
              receipt={selectedReceipt}
              clients={clients}
              settings={settings}
              getMethodLabel={getMethodLabel}
            />
          ) : filteredPayments.length > 0 ? (
            <ReceiptVoucherBody
              receipt={filteredPayments[0]}
              clients={clients}
              settings={settings}
              getMethodLabel={getMethodLabel}
            />
          ) : null}
        </div>
      )}
    </div>
  );
};

// Reusable official Voucher layout for preview and printing
const ReceiptVoucherBody: React.FC<{
  receipt: Payment;
  clients: Client[];
  settings: AppSettings;
  getMethodLabel: (method: Payment['paymentMethod']) => string;
}> = ({ receipt, clients, settings, getMethodLabel }) => {
  const client = clients.find((c) => c.id === receipt.clientId);
  const receiptNum = receipt.receiptNumber || `REC-${receipt.id.slice(-4)}`;

  return (
    <div className="bg-white border-2 border-slate-800 p-6 rounded-lg max-w-2xl mx-auto text-slate-900 text-xs">
      {/* Voucher Header */}
      <div className="flex items-start justify-between border-b-2 border-slate-800 pb-4 mb-4">
        <div className="flex items-center gap-3">
          <img
            src="/assets/aistudio/1793569829419_8167d103.jpg"
            alt="النور للحسابات"
            className="w-12 h-12 rounded-lg object-cover border border-slate-300 shadow-xs"
          />
          <div>
            <h1 className="text-base font-black text-slate-900">{settings.businessName}</h1>
            <p className="text-[11px] text-slate-600 mt-0.5">{settings.businessAddress}</p>
            <p className="text-[11px] text-slate-600 font-mono">هاتف: {settings.businessPhone}</p>
          </div>
        </div>

        <div className="text-left font-mono">
          <div className="text-base font-black bg-emerald-50 text-emerald-950 px-3 py-1 rounded border border-emerald-300 inline-block">
            سند قبض نقدية / تحويل
          </div>
          <div className="text-xs text-slate-700 font-bold mt-1">
            رقم السند: <span className="text-emerald-900">{receiptNum}</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            التاريخ: {receipt.date}
          </div>
        </div>
      </div>

      {/* Voucher Core Content */}
      <div className="space-y-4 py-2">
        <div className="flex items-center gap-2 border-b border-dashed border-slate-300 pb-2">
          <span className="font-bold text-slate-700 shrink-0">استلمنا من المكرم / السادة:</span>
          <span className="font-extrabold text-slate-950 text-sm flex-1">{client?.name || '-'}</span>
        </div>

        <div className="flex items-center gap-2 border-b border-dashed border-slate-300 pb-2">
          <span className="font-bold text-slate-700 shrink-0">مبلغ وقدره:</span>
          <span className="font-mono font-black text-emerald-950 text-base bg-slate-100 px-3 py-1 rounded border border-slate-300 tabular-nums">
            {formatCurrency(receipt.amount)}
          </span>
          <span className="text-xs text-slate-800 font-bold mr-2">
            ({numberToArabicWords(receipt.amount)})
          </span>
        </div>

        <div className="grid grid-cols-2 gap-4 border-b border-dashed border-slate-300 pb-2">
          <div>
            <span className="font-bold text-slate-700 ml-1">طريقة السداد:</span>
            <span className="font-semibold text-slate-900">{getMethodLabel(receipt.paymentMethod)}</span>
          </div>
          <div>
            <span className="font-bold text-slate-700 ml-1">رقم المرجع / الإيصال:</span>
            <span className="font-mono font-bold text-slate-900">{receipt.referenceNumber || 'نقدي'}</span>
          </div>
        </div>

        <div className="border-b border-dashed border-slate-300 pb-2">
          <span className="font-bold text-slate-700 ml-1">وذلك قيمة / نظير:</span>
          <span className="font-medium text-slate-900">
            {receipt.receivedFor || receipt.notes || 'سداد عمولة وتوريدات تجارية'}
          </span>
        </div>
      </div>

      {/* Signature & Stamp Section */}
      <div className="grid grid-cols-2 gap-8 pt-8 mt-4 text-center">
        <div>
          <p className="font-bold text-slate-700 mb-8">المستلم / المحاسب</p>
          <div className="border-b border-slate-400 w-36 mx-auto"></div>
        </div>
        <div>
          <p className="font-bold text-slate-700 mb-8">خاتم الشركة / الاعتماد</p>
          <div className="w-16 h-16 border-2 border-dashed border-slate-300 rounded-full mx-auto flex items-center justify-center text-[9px] text-slate-400">
            الختم
          </div>
        </div>
      </div>
    </div>
  );
};
