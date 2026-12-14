import React, { useState, useEffect } from 'react';
import { Expense, ExpenseCategory, IssuingCompany, AppSettings } from '../types';
import { X, Save, UploadCloud, Trash2, Receipt, Image as ImageIcon } from 'lucide-react';
import { formatCurrency } from '../utils/formatters';
import { readAndCompressAttachment } from '../utils/imageCompress';

interface ExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: Omit<Expense, 'id'>) => void;
  editingExpense?: Expense | null;
  companies: IssuingCompany[];
  settings: AppSettings;
  existingExpenseNumbers: string[];
}

export const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  rent: 'إيجار المكتب والمقرات',
  salaries: 'مرتبات وأجور ومكافآت',
  transport: 'مأموريات وانتقالات ضرائب',
  office: 'أدوات مكتبية ومطبوعات وورق',
  utilities: 'كهرباء وإنترنت وهاتف',
  hospitality: 'ضيافة وبوفيه ونظافة',
  gov_fees: 'رسوم حكومية وطوابع ودمغات',
  other: 'مصروفات عمومية أخرى',
};

export const ExpenseModal: React.FC<ExpenseModalProps> = ({
  isOpen,
  onClose,
  onSave,
  editingExpense,
  companies,
  settings,
  existingExpenseNumbers,
}) => {
  const [expenseNumber, setExpenseNumber] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState<ExpenseCategory>('other');
  const [amount, setAmount] = useState<number | ''>('');
  const [paidTo, setPaidTo] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'bank_transfer' | 'instapay' | 'cheque'>('cash');
  const [description, setDescription] = useState('');
  const [companyId, setCompanyId] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [attachment, setAttachment] = useState<string | undefined>(undefined);
  const [error, setError] = useState('');

  // توليد رقم تسلسلي تلقائي
  const generateExpenseNumber = () => {
    const prefix = settings.expensePrefix || 'EXP-';
    const year = new Date().getFullYear();
    let max = 0;
    const regex = new RegExp(`^${prefix}${year}-(\\d+)$`);
    existingExpenseNumbers.forEach((num) => {
      const match = num.match(regex);
      if (match) {
        const val = parseInt(match[1], 10);
        if (val > max) max = val;
      }
    });
    return `${prefix}${year}-${String(max + 1).padStart(3, '0')}`;
  };

  useEffect(() => {
    if (editingExpense) {
      setExpenseNumber(editingExpense.expenseNumber);
      setDate(editingExpense.date);
      setCategory(editingExpense.category);
      setAmount(editingExpense.amount);
      setPaidTo(editingExpense.paidTo);
      setPaymentMethod(editingExpense.paymentMethod);
      setDescription(editingExpense.description);
      setCompanyId(editingExpense.companyId || '');
      setNotes(editingExpense.notes || '');
      setAttachment(editingExpense.attachment);
    } else {
      setExpenseNumber(generateExpenseNumber());
      setDate(new Date().toISOString().slice(0, 10));
      setCategory('other');
      setAmount('');
      setPaidTo('');
      setPaymentMethod('cash');
      setDescription('');
      setCompanyId('');
      setNotes('');
      setAttachment(undefined);
    }
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingExpense, isOpen]);

  if (!isOpen) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readAndCompressAttachment(file);
      setAttachment(dataUrl);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل المرفق');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = expenseNumber.trim();
    if (!num) {
      setError('يرجى إدخال رقم سند الصرف');
      return;
    }
    if (existingExpenseNumbers.some((n) => n.trim().toLowerCase() === num.toLowerCase())) {
      setError(`رقم السند «${num}» مستخدم بالفعل في سند صرف آخر`);
      return;
    }
    if (!amount || Number(amount) <= 0) {
      setError('يرجى إدخال مبلغ المصروف بشكل صحيح');
      return;
    }
    if (!description.trim()) {
      setError('يرجى إدخال بيان أو تفاصيل المصروف');
      return;
    }

    onSave({
      expenseNumber: num,
      date,
      category,
      amount: Number(amount),
      paidTo: paidTo.trim() || 'جهة غير محددة',
      paymentMethod,
      description: description.trim(),
      companyId: companyId || undefined,
      notes: notes.trim() || undefined,
      attachment,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
        <div className="bg-gradient-to-r from-rose-900 via-rose-800 to-slate-900 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-rose-500/20 border border-rose-400/30 flex items-center justify-center text-rose-300">
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-base leading-tight">
                {editingExpense ? 'تعديل سند صرف مصروف' : 'تسجيل سند صرف ومصروف جديد'}
              </h3>
              <p className="text-xs text-rose-200 font-medium">سند صرف من خزينة المكتب</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-rose-200 hover:text-white hover:bg-rose-700/50 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-right">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs font-bold">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">رقم السند</label>
              <input
                type="text"
                required
                value={expenseNumber}
                onChange={(e) => setExpenseNumber(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-xs focus:ring-2 focus:ring-rose-500 font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">التاريخ</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-rose-500 font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">تصنيف المصروف</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-rose-500 font-bold bg-white"
              >
                {Object.entries(CATEGORY_LABELS).map(([cat, label]) => (
                  <option key={cat} value={cat}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">المبلغ (ج.م) *</label>
              <input
                type="number"
                step="any"
                min="0.01"
                required
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value === '' ? '' : parseFloat(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-black text-rose-700 focus:ring-2 focus:ring-rose-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">المدفوع له (المستفيد)</label>
              <input
                type="text"
                placeholder="مثال: شركة الكهرباء، المحامي، الموظف..."
                value={paidTo}
                onChange={(e) => setPaidTo(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-rose-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">طريقة الصرف</label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as 'cash' | 'bank_transfer' | 'instapay' | 'cheque')
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-rose-500 bg-white font-bold"
              >
                <option value="cash">نقداً من الخزينة</option>
                <option value="instapay">إنستاباي (InstaPay)</option>
                <option value="bank_transfer">تحويل بنكي</option>
                <option value="cheque">شيك بنكي</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">البيان والتفاصيل *</label>
            <input
              type="text"
              required
              placeholder="وذلك قيمة سداد..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-rose-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">خاص بشركة معينة (اختياري)</label>
            <select
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-rose-500 bg-white"
            >
              <option value="">مصروف عام للمكتب</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* صورة الإيصال أو المستند */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              إرفاق صورة الإيصال أو الفاتورة (اختياري)
            </label>
            {attachment ? (
              <div className="relative inline-block border border-slate-200 rounded-xl p-1 bg-slate-50">
                <img
                  src={attachment}
                  alt="مرفق السند"
                  className="w-28 h-20 object-cover rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => setAttachment(undefined)}
                  className="absolute -top-2 -right-2 bg-red-600 hover:bg-red-700 text-white p-1 rounded-full shadow-md"
                  title="حذف المرفق"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-slate-300 hover:border-rose-400 bg-slate-50 hover:bg-rose-50/50 cursor-pointer text-xs text-slate-600 transition-colors">
                <UploadCloud className="w-4 h-4 text-rose-600" />
                <span>اختر صورة الفاتورة أو إشعار التحويل (PNG / JPG)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 transition-colors"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold transition-all shadow-xs"
            >
              <Save className="w-4 h-4" />
              <span>حفظ السند</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

