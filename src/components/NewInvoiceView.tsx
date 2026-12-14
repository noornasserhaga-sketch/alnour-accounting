import React, { useState, useEffect, useRef } from 'react';
import {
  PlusCircle,
  Calculator,
  Calendar,
  User,
  Building2,
  Hash,
  Sparkles,
  CheckCircle2,
  FileText,
  DollarSign,
  ArrowRight,
  UploadCloud,
  FileCheck,
  Trash2,
  Landmark,
  Image as ImageIcon,
} from 'lucide-react';
import { AppSettings, Client, IssuingCompany, Invoice } from '../types';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { parseEtaPdf } from '../utils/etaPdfParser';
import { nextInvoiceNumber } from '../utils/numbering';
import { readAndCompressAttachment } from '../utils/imageCompress';
import { useToast } from './ui/Toast';

interface NewInvoiceViewProps {
  clients: Client[];
  companies: IssuingCompany[];
  recentInvoices: Invoice[];
  onCreateInvoice: (invoiceData: Omit<Invoice, 'id' | 'createdAt'>) => void;
  onGoToInvoices: () => void;
  onOpenPdfImport?: () => void;
  onAddClient?: (clientData: Omit<Client, 'id' | 'createdAt'>) => string;
  onAddCompany?: (companyData: Omit<IssuingCompany, 'id'>) => string;
  settings: AppSettings;
  invoiceNumbers: string[];
}

export const NewInvoiceView: React.FC<NewInvoiceViewProps> = ({
  clients,
  companies,
  recentInvoices,
  onCreateInvoice,
  onGoToInvoices,
  onOpenPdfImport,
  onAddClient,
  onAddCompany,
  settings,
  invoiceNumbers,
}) => {
  const toast = useToast();
  const [invoiceNumber, setInvoiceNumber] = useState(() => {
    const existing = invoiceNumbers.map((n) => ({ id: '', invoiceNumber: n })) as unknown as Invoice[];
    return nextInvoiceNumber(existing, settings.invoicePrefix);
  });
  const [serialError, setSerialError] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [clientId, setClientId] = useState('');
  const [companyId, setCompanyId] = useState('');
  const [description, setDescription] = useState('');
  const [amountBeforeTax, setAmountBeforeTax] = useState<number>(1000000);
  const [taxRate, setTaxRate] = useState<number>(settings.defaultTaxRate || 14);
  const [commissionRate, setCommissionRate] = useState<number>(settings.defaultCommissionRate || 2.5);
  const [paidCommissionAmount, setPaidCommissionAmount] = useState<number>(0);
  const [withholdingTaxRate, setWithholdingTaxRate] = useState<number>(0);
  const [attachment, setAttachment] = useState<string | undefined>(undefined);
  const [notes, setNotes] = useState('');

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
  const [showSuccessNotice, setShowSuccessNotice] = useState(false);
  const [lastSavedSerial, setLastSavedSerial] = useState('');

  const singlePdfInputRef = useRef<HTMLInputElement>(null);
  const [isAutofilling, setIsAutofilling] = useState(false);
  const [autofillSuccess, setAutofillSuccess] = useState<string | null>(null);

  const handleSinglePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsAutofilling(true);
    try {
      const parsed = await parseEtaPdf(file, commissionRate || 2.5);
      setInvoiceNumber(parsed.invoiceNumber);
      setDate(parsed.date);
      setAmountBeforeTax(parsed.amountBeforeTax);
      setTaxRate(14);
      setDescription(parsed.description);

      // Match or create client
      let targetClientId = '';
      const matchedClient = clients.find(
        (c) =>
          (parsed.buyerTaxNumber && c.taxNumber === parsed.buyerTaxNumber) ||
          c.name.trim() === parsed.buyerName.trim()
      );
      if (matchedClient) {
        targetClientId = matchedClient.id;
        setCommissionRate(matchedClient.defaultCommissionRate);
      } else if (onAddClient && parsed.buyerName) {
        targetClientId = onAddClient({
          name: parsed.buyerName,
          phone: '01000000000',
          taxNumber: parsed.buyerTaxNumber,
          defaultCommissionRate: commissionRate || 2.5,
          notes: 'عميل مستورد من فاتورة PDF',
        });
      }
      if (targetClientId) setClientId(targetClientId);

      // Match or create company
      let targetCompanyId = '';
      const matchedCompany = companies.find(
        (comp) =>
          (parsed.sellerTaxNumber && comp.taxNumber === parsed.sellerTaxNumber) ||
          comp.name.trim() === parsed.sellerName.trim()
      );
      if (matchedCompany) {
        targetCompanyId = matchedCompany.id;
      } else if (onAddCompany && parsed.sellerName) {
        targetCompanyId = onAddCompany({
          name: parsed.sellerName,
          taxNumber: parsed.sellerTaxNumber,
          commercialRegister: 'سجل تجاري مصري',
          phone: '-',
          address: 'جمهورية مصر العربية',
        });
      }
      if (targetCompanyId) setCompanyId(targetCompanyId);

      setAutofillSuccess(
        `تم استخراج الفاتورة رقم (${parsed.invoiceNumber}) بمبلغ (${formatNumber(parsed.amountBeforeTax)} ج.م) وتعبئتها في النموذج فوراً!`
      );
      setTimeout(() => setAutofillSuccess(null), 6000);
    } catch (err: any) {
      toast.error('حدث خطأ أثناء قراءة ملف الـ PDF', { detail: err?.message || String(err) });
    } finally {
      setIsAutofilling(false);
      if (singlePdfInputRef.current) singlePdfInputRef.current.value = '';
    }
  };

  // Generate suggested serial only once on mount
  useEffect(() => {
    // لا نولّد سيريالاً عشوائياً — الترقيم تأتي من nextInvoiceNumber (تسلسلي)
    setClientId((prev) => prev || (clients.length > 0 ? clients[0].id : ''));
    if (clients.length > 0) {
      setCommissionRate((prev) => prev || clients[0].defaultCommissionRate);
    }
    setCompanyId((prev) => prev || (companies.length > 0 ? companies[0].id : ''));
  }, []);

  const resetForm = (justSaved?: string) => {
    // ترقيم تسلسلي تلقائي بعد حفظ الفاتورة (مع احتساب السيريال المحفوظ للتو)
    const all = [...invoiceNumbers, ...(justSaved ? [justSaved] : [])].map((n) => ({
      id: '',
      invoiceNumber: n,
    })) as unknown as Invoice[];
    setInvoiceNumber(nextInvoiceNumber(all, settings.invoicePrefix));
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
  };

  const handleClientChange = (cId: string) => {
    setClientId(cId);
    const selected = clients.find((c) => c.id === cId);
    if (selected) {
      setCommissionRate(selected.defaultCommissionRate);
    }
  };

  // Math calculations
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
    if (
      invoiceNumbers.some((n) => n.trim().toLowerCase() === invoiceNumber.trim().toLowerCase())
    ) {
      setSerialError(`السيريال «${invoiceNumber.trim()}» مستخدم بالفعل — يرجى اختيار رقم آخر`);
      return;
    }
    setSerialError('');
    if (!clientId) {
      toast.error('يرجى اختيار العميل');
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

    onCreateInvoice({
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

    const savedSerial = invoiceNumber.trim();
    setLastSavedSerial(savedSerial);
    setShowSuccessNotice(true);
    resetForm(savedSerial);
    setTimeout(() => {
      setShowSuccessNotice(false);
    }, 5000);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Hero Welcome & Invoicing Math Banner */}
      <div className="bg-gradient-to-r from-emerald-900 via-slate-900 to-slate-900 text-white rounded-2xl p-6 shadow-md border border-emerald-800/40">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="flex items-start gap-4 w-full">
            <img
              src="/assets/aistudio/1793569829419_8167d103.jpg"
              alt="النور للحسابات"
              className="w-16 h-16 rounded-xl object-cover shadow-md border-2 border-emerald-500/30 shrink-0 hidden sm:block"
            />
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="bg-emerald-800 text-emerald-200 text-xs px-2.5 py-0.5 rounded-full font-bold">
                  النور للحسابات
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-white">
                حساب فواتير العملاء على القيمة الأساسية قبل الضريبة
              </h1>
            </div>
          </div>
        </div>
      </div>

      {showSuccessNotice && (
        <div className="flex items-center justify-between bg-emerald-50 text-emerald-900 px-4 py-3 rounded-xl border border-emerald-200 text-xs font-semibold animate-fade-in shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>تم حفظ الفاتورة {lastSavedSerial} بنجاح وإضافتها لحساب العميل!</span>
          </div>
          <button
            onClick={onGoToInvoices}
            className="text-emerald-800 underline hover:text-emerald-950 font-bold"
          >
            عرض الفواتير
          </button>
        </div>
      )}

      {/* Hidden single PDF input */}
      <input
        ref={singlePdfInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={handleSinglePdfUpload}
      />

      {/* Success notification for PDF autofill */}
      {autofillSuccess && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 p-4 rounded-xl text-xs font-bold flex items-center justify-between gap-3 animate-fade-in shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
            <span>{autofillSuccess}</span>
          </div>
          <button
            onClick={() => setAutofillSuccess(null)}
            className="text-emerald-700 hover:text-emerald-900 underline"
          >
            إغلاق
          </button>
        </div>
      )}

      {/* Quick ETA PDF Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Action 1: Fill this form directly from single PDF */}
        <div
          onClick={() => singlePdfInputRef.current?.click()}
          className="p-4 rounded-2xl border-2 border-dashed border-emerald-400 bg-emerald-50/70 hover:bg-emerald-100/70 text-emerald-950 flex items-center justify-between transition-all shadow-2xs hover:shadow-xs cursor-pointer group text-right"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
              <FileCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="font-black text-xs sm:text-sm text-emerald-950 flex items-center gap-1.5">
                <span>ملء هذا النموذج فوراً من ملف PDF</span>
                {isAutofilling && (
                  <span className="text-[10px] text-emerald-700 animate-pulse">جاري القراءة...</span>
                )}
              </div>
              <div className="text-[11px] text-emerald-800/90 mt-0.5">
                اختر فاتورة واحدة لتعبئة السيريال والعميل والمبلغ تلقائياً
              </div>
            </div>
          </div>
          <span className="text-[11px] font-bold bg-white text-emerald-800 px-3 py-1.5 rounded-lg border border-emerald-300 shrink-0 shadow-2xs">
            {isAutofilling ? 'جاري الفحص...' : 'اختيار ملف PDF'}
          </span>
        </div>

        {/* Action 2: Bulk PDF Import */}
        {onOpenPdfImport && (
          <div
            onClick={onOpenPdfImport}
            className="p-4 rounded-2xl border-2 border-dashed border-slate-300 bg-white hover:bg-slate-50 text-slate-800 flex items-center justify-between transition-all shadow-2xs hover:shadow-xs cursor-pointer group text-right"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-800 text-white flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                <UploadCloud className="w-5 h-5" />
              </div>
              <div>
                <div className="font-black text-xs sm:text-sm text-slate-900">
                  استيراد مجمّع (عشرات الفواتير)
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  رفع جماعي لملفات PDF سابقة لجميع العملاء والشركات
                </div>
              </div>
            </div>
            <span className="text-[11px] font-bold bg-slate-100 text-slate-700 px-3 py-1.5 rounded-lg border border-slate-200 shrink-0">
              استيراد مجمّع
            </span>
          </div>
        )}
      </div>

      {/* Main Registration Form */}
      <form onSubmit={handleSubmit} className="bg-white p-6 sm:p-8 rounded-xl border border-slate-200 shadow-xs space-y-6">
        {/* Row 1: Serial & Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5">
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
                placeholder="INV-2026-0001"
                className={`w-full pl-3 pr-10 py-2.5 text-sm font-bold font-mono border rounded-lg focus:ring-2 tabular-nums bg-slate-50/50 ${
                  serialError
                    ? 'border-rose-400 focus:ring-rose-400 text-rose-900'
                    : 'border-slate-300 focus:ring-emerald-500 focus:border-emerald-500 text-slate-900'
                }`}
              />
              <Hash className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
            </div>
            {serialError && <p className="text-[11px] font-bold text-rose-700 mt-1">{serialError}</p>}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5">
              تاريخ الفاتورة <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full pl-3 pr-10 py-2.5 text-sm font-semibold font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 tabular-nums bg-slate-50/50"
              />
              <Calendar className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
            </div>
          </div>
        </div>

        {/* Row 2: Client & Company */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5">
              العميل المستلم (صاحب الحساب) <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <select
                required
                value={clientId}
                onChange={(e) => handleClientChange(e.target.value)}
                className="w-full pl-3 pr-10 py-2.5 text-sm font-semibold border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 bg-white"
              >
                <option value="" disabled>
                  اختر العميل...
                </option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (نسبة عمولته: {c.defaultCommissionRate}%)
                  </option>
                ))}
              </select>
              <User className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5">
              الشركة المخرجة للفاتورة <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <select
                required
                value={companyId}
                onChange={(e) => setCompanyId(e.target.value)}
                className="w-full pl-3 pr-10 py-2.5 text-sm font-semibold border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 bg-white"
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
              <Building2 className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Row 3: Description */}
        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1.5">
            بيان الفاتورة / أصناف التوريد
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="مثال: توريد كابلات كهربائية وقواطع ضغط عالي، حديد تسليح، خامات..."
            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        {/* Row 4: Calculation Card (The Heart of the System) */}
        <div className="p-5 bg-emerald-50/70 border border-emerald-200 rounded-2xl space-y-4">
          <div className="flex items-center justify-between border-b border-emerald-200/80 pb-3">
            <span className="text-sm font-black text-emerald-950 flex items-center gap-2">
              <Calculator className="w-4 h-4 text-emerald-700" />
              <span>معادلة الحساب والعمولة (تطبق على المبلغ قبل الضريبة)</span>
            </span>
            <span className="text-xs text-emerald-800 font-bold bg-white px-2.5 py-1 rounded-md border border-emerald-200">
              ضريبة ق.م: {validTaxRate}% | نسبة عمولتك: {validCommRate}%
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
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
                className="w-full px-3.5 py-2.5 text-base font-black text-emerald-950 border border-emerald-300 rounded-lg bg-white focus:ring-2 focus:ring-emerald-500 tabular-nums shadow-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                نسبة الضريبة %
              </label>
              <input
                type="number"
                step="0.5"
                value={taxRate}
                onChange={(e) => setTaxRate(parseFloat(e.target.value) || 0)}
                className="w-full px-3.5 py-2.5 text-sm font-bold border border-emerald-300 rounded-lg bg-white focus:ring-2 focus:ring-emerald-500 tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                نسبة عمولتك قبل الضريبة %
              </label>
              <input
                type="number"
                step="0.1"
                value={commissionRate}
                onChange={(e) => setCommissionRate(parseFloat(e.target.value) || 0)}
                className="w-full px-3.5 py-2.5 text-sm font-bold border border-emerald-300 rounded-lg bg-white focus:ring-2 focus:ring-emerald-500 tabular-nums"
              />
            </div>
          </div>

          {/* Results Summary Box */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-emerald-200 text-xs">
            <div className="bg-white p-3 rounded-xl border border-emerald-100 shadow-xs">
              <span className="text-slate-500 block mb-1">المبلغ قبل الضريبة</span>
              <span className="font-bold text-slate-900 text-sm tabular-nums">
                {formatCurrency(validBase)}
              </span>
            </div>

            <div className="bg-white p-3 rounded-xl border border-emerald-100 shadow-xs">
              <span className="text-slate-500 block mb-1">قيمة الضريبة ({validTaxRate}%)</span>
              <span className="font-bold text-amber-800 text-sm tabular-nums">
                {formatCurrency(taxAmount)}
              </span>
            </div>

            <div className="bg-white p-3 rounded-xl border border-emerald-100 shadow-xs">
              <span className="text-slate-500 block mb-1">الإجمالي شامل الضريبة</span>
              <span className="font-bold text-slate-900 text-sm tabular-nums">
                {formatCurrency(totalAmount)}
              </span>
            </div>

            <div className="bg-emerald-700 text-white p-3 rounded-xl shadow-xs">
              <span className="text-emerald-100 block mb-1 font-medium">عمولتك المستحقة</span>
              <span className="font-black text-white text-base tabular-nums">
                {formatCurrency(commissionAmount)}
              </span>
            </div>
          </div>
        </div>

        {/* Row: Withholding Tax (Form 41) & Document Attachment */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-50 rounded-2xl border border-slate-200">
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
              <Landmark className="w-3.5 h-3.5 text-blue-700" />
              <span>الخصم تحت حساب الضريبة (نموذج 41 ضرائب)</span>
            </label>
            <select
              value={withholdingTaxRate}
              onChange={(e) => setWithholdingTaxRate(parseFloat(e.target.value) || 0)}
              className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 bg-white font-bold"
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
            <label className="block text-xs font-bold text-slate-800 mb-1.5">
              إرفاق صورة الفاتورة / المستند الورقي (اختياري)
            </label>
            {attachment ? (
              <div className="relative inline-block border border-slate-200 rounded-lg p-1 bg-white">
                <img src={attachment} alt="الفاتورة" className="w-24 h-14 object-cover rounded" />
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
              <label className="flex items-center gap-2 px-3.5 py-2 rounded-lg border border-dashed border-slate-300 hover:border-emerald-500 bg-white cursor-pointer text-xs text-slate-600 transition-colors">
                <UploadCloud className="w-4 h-4 text-emerald-600" />
                <span>اختر صورة الفاتورة أو المستند (PNG / JPG)</span>
                <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
              </label>
            )}
          </div>
        </div>

        {/* Row 5: Advance payment & Notes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5">
              المسدد مقدماً من العمولة (إن وجد)
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={paidCommissionAmount || ''}
              onChange={(e) => setPaidCommissionAmount(parseFloat(e.target.value) || 0)}
              placeholder="0"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5">
              ملاحظات إضافية
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="شروط التسليم أو رقم أمر التوريد..."
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        {/* Submit Actions */}
        <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-slate-500">
            سيتم إضافة الفاتورة فوراً إلى الحساب التراكمي للعميل وكشف حسابه الشهري بالسيريال.
          </p>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => resetForm()}
              className="flex-1 sm:flex-initial px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200"
            >
              مسح وتفريغ الحقول
            </button>
            <button
              type="submit"
              className="flex-1 sm:flex-initial px-6 py-2.5 text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-sm transition-colors flex items-center justify-center gap-2"
            >
              <PlusCircle className="w-4 h-4" />
              <span>حفظ الفاتورة وإضافتها للعميل</span>
            </button>
          </div>
        </div>
      </form>

      {/* Recent Invoices Mini-Table */}
      {recentInvoices.length > 0 && (
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-emerald-700" />
              <span>آخر الفواتير المسجلة في النظام</span>
            </h3>
            <button
              onClick={onGoToInvoices}
              className="text-xs font-semibold text-emerald-700 hover:underline flex items-center gap-1"
            >
              <span>عرض سجل الفواتير الكامل</span>
              <ArrowRight className="w-3.5 h-3.5 rotate-180" />
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3">سيريال الفاتورة</th>
                  <th className="py-2 px-3">التاريخ</th>
                  <th className="py-2 px-3">العميل</th>
                  <th className="py-2 px-3 text-left">قبل الضريبة</th>
                  <th className="py-2 px-3 text-left">الضريبة 14%</th>
                  <th className="py-2 px-3 text-left">الإجمالي</th>
                  <th className="py-2 px-3 text-left bg-emerald-50 text-emerald-900 font-bold">
                    العمولة
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentInvoices.slice(0, 4).map((inv) => {
                  const client = clients.find((c) => c.id === inv.clientId);
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 font-mono font-bold text-slate-900">{inv.invoiceNumber}</td>
                      <td className="py-2 px-3 font-mono text-slate-600">{inv.date}</td>
                      <td className="py-2 px-3 font-medium text-slate-900">{client?.name || '-'}</td>
                      <td className="py-2 px-3 text-left font-mono font-semibold text-slate-900 tabular-nums">
                        {formatNumber(inv.amountBeforeTax)}
                      </td>
                      <td className="py-2 px-3 text-left font-mono text-slate-500 tabular-nums">
                        {formatNumber(inv.taxAmount)}
                      </td>
                      <td className="py-2 px-3 text-left font-mono text-slate-800 tabular-nums">
                        {formatNumber(inv.totalAmount)}
                      </td>
                      <td className="py-2 px-3 text-left font-mono font-bold text-emerald-900 bg-emerald-50/40 tabular-nums">
                        {formatNumber(inv.commissionAmount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
