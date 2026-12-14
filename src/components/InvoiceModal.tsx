import React, { useState, useEffect } from 'react';
import { X, Calculator, Sparkles, Building2, User, Hash, Calendar, FileText, UploadCloud, Trash2, Landmark } from 'lucide-react';
import { Client, IssuingCompany, Invoice } from '../types';
import { formatCurrency } from '../utils/formatters';
import { AppSettings } from '../types';
import { nextInvoiceNumber } from '../utils/numbering';
import { readAndCompressAttachment } from '../utils/imageCompress';
import { useToast } from './ui/Toast';

interface InvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (invoiceData: Omit<Invoice, 'id' | 'createdAt'>) => void;
  clients: Client[];
  companies: IssuingCompany[];
  initialData?: Invoice | null;
  settings: AppSettings;
  /** كل السيريالات المستخدمة (لاستبعاد التكرار) */
  invoiceNumbers: string[];
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  isOpen,
  onClose,
  onSave,
  clients,
  companies,
  initialData,
  settings,
  invoiceNumbers,
}) => {
  const toast = useToast();
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [clientId, setClientId] = useState('');
  const [companyId, setCompanyId] = useState('');
  const [description, setDescription] = useState('');
  const [amountBeforeTax, setAmountBeforeTax] = useState<number>(1000000);
  const [taxRate, setTaxRate] = useState<number>(14);
  const [commissionRate, setCommissionRate] = useState<number>(2.5);
  const [paidCommissionAmount, setPaidCommissionAmount] = useState<number>(0);
  const [withholdingTaxRate, setWithholdingTaxRate] = useState<number>(0);
  const [attachment, setAttachment] = useState<string | undefined>(undefined);
  const [notes, setNotes] = useState('');
  const [serialError, setSerialError] = useState('');

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readAndCompressAttachment(file);
      setAttachment(dataUrl);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر تحميل المرفق');
    } finally {
      e.target.value = '';
    }
  };

  useEffect(() => {
    if (initialData) {
      setInvoiceNumber(initialData.invoiceNumber);
      setDate(initialData.date);
      setClientId(initialData.clientId);
      setCompanyId(initialData.companyId);
      setDescription(initialData.description);
      setAmountBeforeTax(initialData.amountBeforeTax);
      setTaxRate(initialData.taxRate);
      setCommissionRate(initialData.commissionRate);
      setPaidCommissionAmount(initialData.paidCommissionAmount);
      setWithholdingTaxRate(initialData.withholdingTaxRate || 0);
      setAttachment(initialData.attachment);
      setNotes(initialData.notes || '');
    } else {
      // Defaults
      // ترقيم تلقائي تسلسلي بدل الأرقام العشوائية
      const existing = invoiceNumbers.map((n) => ({
        id: '',
        invoiceNumber: n,
      })) as unknown as Invoice[];
      setInvoiceNumber(nextInvoiceNumber(existing, settings.invoicePrefix));
      setSerialError('');
      setDate(new Date().toISOString().split('T')[0]);
      if (clients.length > 0) {
        setClientId(clients[0].id);
        setCommissionRate(clients[0].defaultCommissionRate);
      }
      if (companies.length > 0) {
        setCompanyId(companies[0].id);
      }
      setAmountBeforeTax(1000000);
      setTaxRate(settings.defaultTaxRate || 14);
      setPaidCommissionAmount(0);
      setWithholdingTaxRate(0);
      setAttachment(undefined);
      setDescription('');
      setNotes('');
    }
  }, [initialData, isOpen, clients, companies]);

  const handleClientChange = (cId: string) => {
    setClientId(cId);
    const selected = clients.find((c) => c.id === cId);
    if (selected) {
      setCommissionRate(selected.defaultCommissionRate);
    }
  };

  // Calculations
  const validBase = isNaN(amountBeforeTax) || amountBeforeTax < 0 ? 0 : amountBeforeTax;
  const validTaxRate = isNaN(taxRate) ? 14 : taxRate;
  const validCommRate = isNaN(commissionRate) ? 0 : commissionRate;

  const taxAmount = Math.round(validBase * (validTaxRate / 100) * 100) / 100;
  const totalAmount = validBase + taxAmount;
  const commissionAmount = Math.round(validBase * (validCommRate / 100) * 100) / 100;
  const withholdingTaxAmount =
    withholdingTaxRate > 0 ? Math.round(validBase * (withholdingTaxRate / 100) * 100) / 100 : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoiceNumber.trim()) {
      setSerialError('يرجى إدخال سيريال أو رقم الفاتورة');
      return;
    }
    const dup = invoiceNumbers.some(
      (n) => n.trim().toLowerCase() === invoiceNumber.trim().toLowerCase()
    );
    if (dup) {
      setSerialError(`السيريال «${invoiceNumber.trim()}» مستخدم بالفعل في فاتورة أخرى`);
      return;
    }
    setSerialError('');
    if (!clientId) {
      toast.error('يرجى اختيار العميل المستلم');
      return;
    }
    if (!companyId) {
      toast.error('يرجى اختيار الشركة المخرجة للفاتورة');
      return;
    }
    if (validBase <= 0) {
      toast.error('يرجى إدخال مبلغ صحيح قبل الضريبة');
      return;
    }

    let status: 'paid' | 'partial' | 'unpaid' = 'unpaid';
    if (paidCommissionAmount >= commissionAmount && commissionAmount > 0) {
      status = 'paid';
    } else if (paidCommissionAmount > 0) {
      status = 'partial';
    }

    onSave({
      invoiceNumber: invoiceNumber.trim(),
      date,
      clientId,
      companyId,
      description: description.trim() || 'توريدات وبضائع تجارية',
      amountBeforeTax: validBase,
      taxRate: validTaxRate,
      taxAmount,
      totalAmount,
      commissionRate: validCommRate,
      commissionAmount,
      paidCommissionAmount,
      status,
      withholdingTaxRate: withholdingTaxRate > 0 ? withholdingTaxRate : undefined,
      withholdingTaxAmount: withholdingTaxAmount > 0 ? withholdingTaxAmount : undefined,
      attachment,
      notes: notes.trim(),
    });

    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full border border-slate-200 overflow-hidden my-8">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                {initialData ? 'تعديل بيانات الفاتورة' : 'تسجيل فاتورة جديدة وتطبيق الحسبة'}
              </h3>
              <p className="text-xs text-slate-500">
                الحساب التلقائي يتم على المبلغ قبل الضريبة مع إضافة ضريبة 14%
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Row 1: Invoice Serial & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                سيريال / رقم الفاتورة <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={invoiceNumber}
                  onChange={(e) => {
                    setInvoiceNumber(e.target.value);
                    setSerialError('');
                  }}
                  placeholder="مثال: INV-2026-8801"
                  className={`w-full pl-3 pr-9 py-2 text-sm border rounded-lg focus:ring-2 tabular-nums ${
                    serialError
                      ? 'border-rose-400 focus:ring-rose-400 bg-rose-50/40'
                      : 'border-slate-300 focus:ring-emerald-500 focus:border-emerald-500'
                  }`}
                />
                <Hash className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
              </div>
              {serialError ? (
                <p className="text-[11px] font-semibold text-rose-700 mt-1">{serialError}</p>
              ) : (
                <p className="text-[10px] text-slate-400 mt-1">يتم توليد السيريال تلقائياً ويمكن تعديله</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                تاريخ الفاتورة <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full pl-3 pr-9 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 tabular-nums"
                />
                <Calendar className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
              </div>
            </div>
          </div>

          {/* Row 2: Client & Issuing Company */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                العميل المستلم (صاحب الحساب) <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <select
                  required
                  value={clientId}
                  onChange={(e) => handleClientChange(e.target.value)}
                  className="w-full pl-3 pr-9 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 bg-white"
                >
                  <option value="" disabled>
                    اختر العميل...
                  </option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (نسبة {c.defaultCommissionRate}%)
                    </option>
                  ))}
                </select>
                <User className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                الشركة المخرجة للفاتورة <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <select
                  required
                  value={companyId}
                  onChange={(e) => setCompanyId(e.target.value)}
                  className="w-full pl-3 pr-9 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 bg-white"
                >
                  <option value="" disabled>
                    اختر الشركة المصدرة...
                  </option>
                  {companies.map((comp) => (
                    <option key={comp.id} value={comp.id}>
                      {comp.name}
                    </option>
                  ))}
                </select>
                <Building2 className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
              </div>
            </div>
          </div>

          {/* Row 3: Description */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              بيان الفاتورة / أصناف التوريد
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="مثال: توريد كابلات كهربائية، قواطع جهد، خامات..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            />
          </div>

          {/* Row 4: Calculation Matrix */}
          <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-700" />
                معادلة الحساب قبل الضريبة
              </span>
              <span className="text-xs text-emerald-700 font-medium">
                ضريبة ق.م: {validTaxRate}% | نسبة عمولتك: {validCommRate}%
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  المبلغ قبل الضريبة (ج.م) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={amountBeforeTax || ''}
                  onChange={(e) => setAmountBeforeTax(parseFloat(e.target.value) || 0)}
                  placeholder="1000000"
                  className="w-full px-3 py-2 text-base font-bold text-emerald-950 border border-emerald-300 rounded-lg bg-white focus:ring-2 focus:ring-emerald-500 tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  نسبة الضريبة %
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={taxRate}
                  onChange={(e) => setTaxRate(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-sm font-semibold border border-emerald-300 rounded-lg bg-white focus:ring-2 focus:ring-emerald-500 tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  نسبة عمولتك قبل الضريبة %
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={commissionRate}
                  onChange={(e) => setCommissionRate(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-sm font-semibold border border-emerald-300 rounded-lg bg-white focus:ring-2 focus:ring-emerald-500 tabular-nums"
                />
              </div>
            </div>

            {/* Calculated Results Summary Box */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-emerald-200/80 text-xs">
              <div className="bg-white p-2.5 rounded-lg border border-emerald-100">
                <span className="text-slate-500 block mb-0.5">قبل الضريبة</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {formatCurrency(validBase)}
                </span>
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-emerald-100">
                <span className="text-slate-500 block mb-0.5">قيمة الضريبة ({validTaxRate}%)</span>
                <span className="font-bold text-amber-800 tabular-nums">
                  {formatCurrency(taxAmount)}
                </span>
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-emerald-100">
                <span className="text-slate-500 block mb-0.5">إجمالي الفاتورة</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {formatCurrency(totalAmount)}
                </span>
              </div>
              <div className="bg-emerald-700 text-white p-2.5 rounded-lg shadow-xs">
                <span className="text-emerald-100 block mb-0.5">عمولتك المستحقة</span>
                <span className="font-extrabold text-white text-sm tabular-nums">
                  {formatCurrency(commissionAmount)}
                </span>
              </div>
            </div>
          </div>

          {/* Row: Withholding Tax (Form 41) & Document Attachment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5 text-blue-700" />
                <span>الخصم تحت حساب الضريبة (نموذج 41 ضرائب)</span>
              </label>
              <select
                value={withholdingTaxRate}
                onChange={(e) => setWithholdingTaxRate(parseFloat(e.target.value) || 0)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white font-bold"
              >
                <option value={0}>بدون خصم وتحصيل (0%)</option>
                <option value={1}>1% - توريدات وسلع ومشتريات</option>
                <option value={3}>3% - خدمات واستشارات وأعمال مهنية</option>
                <option value={0.5}>0.5% - مقاولات وأعمال تشييد</option>
                <option value={2}>2% - توكيلات تجارية وسمسرة</option>
              </select>
              {withholdingTaxRate > 0 && (
                <div className="text-[11px] font-bold text-blue-700 mt-1">
                  مبلغ الخصم المستقطع: {formatCurrency(withholdingTaxAmount)}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                إرفاق صورة الفاتورة / المستند (اختياري)
              </label>
              {attachment ? (
                <div className="relative inline-block border border-slate-200 rounded-lg p-1 bg-white">
                  <img src={attachment} alt="الفاتورة" className="w-20 h-14 object-cover rounded" />
                  <button
                    type="button"
                    onClick={() => setAttachment(undefined)}
                    className="absolute -top-1.5 -right-1.5 bg-red-600 text-white p-0.5 rounded-full shadow-xs"
                    title="حذف المرفق"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <label className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-dashed border-slate-300 hover:border-emerald-500 bg-white cursor-pointer text-xs text-slate-600 transition-colors">
                  <UploadCloud className="w-4 h-4 text-emerald-600" />
                  <span>اختر صورة الفاتورة (PNG / JPG)</span>
                  <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                </label>
              )}
            </div>
          </div>

          {/* Row 5: Notes & initial payment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                المسدد مقدماً من العمولة (إن وجد)
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={paidCommissionAmount || ''}
                onChange={(e) => setPaidCommissionAmount(parseFloat(e.target.value) || 0)}
                placeholder="0"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ملاحظات
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="أي شروط أو ملحوظات..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Modal Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-sm transition-colors flex items-center gap-2"
            >
              <span>{initialData ? 'حفظ التعديلات' : 'إضافة الفاتورة وتحديث الحساب'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
