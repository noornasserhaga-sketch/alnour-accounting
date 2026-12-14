import React, { useState, useEffect } from 'react';
import { X, CreditCard, Calendar, Hash, FileText, CheckCircle2, UploadCloud, Trash2, Image as ImageIcon } from 'lucide-react';
import { AppSettings, Client, Payment } from '../types';
import { nextReceiptNumber } from '../utils/numbering';
import { readAndCompressAttachment } from '../utils/imageCompress';
import { useToast } from './ui/Toast';

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (paymentData: Omit<Payment, 'id'>) => void;
  clients: Client[];
  defaultClientId?: string;
  settings: AppSettings;
  /** أرقام السندات المستخدمة بالفعل لمنع التكرار */
  receipts: string[];
  /** سند موجود للتعديل (اختياري) */
  editingPayment?: Payment | null;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  onClose,
  onSave,
  clients,
  defaultClientId,
  settings,
  receipts,
  editingPayment,
}) => {
  const toast = useToast();
  const [clientId, setClientId] = useState('');
  const [amount, setAmount] = useState<number>(0);
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'bank_transfer' | 'instapay' | 'cheque'>('instapay');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [receivedFor, setReceivedFor] = useState('');
  const [notes, setNotes] = useState('');
  const [attachment, setAttachment] = useState<string | undefined>(undefined);
  const [receiptError, setReceiptError] = useState('');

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
    if (!isOpen) return;

    if (editingPayment) {
      setClientId(editingPayment.clientId);
      setAmount(editingPayment.amount);
      setDate(editingPayment.date);
      setPaymentMethod(editingPayment.paymentMethod);
      setReferenceNumber(editingPayment.referenceNumber || '');
      setReceiptNumber(editingPayment.receiptNumber || '');
      setReceivedFor(editingPayment.receivedFor || '');
      setNotes(editingPayment.notes || '');
      setAttachment(editingPayment.attachment);
      setReceiptError('');
      return;
    }

    if (defaultClientId) {
      setClientId(defaultClientId);
    } else if (clients.length > 0 && !clientId) {
      setClientId(clients[0].id);
    }
    // ترقيم تسلسلي تلقائي بدل الأرقام العشوائية
    const used = receipts.map((r) => ({ id: '', receiptNumber: r })) as unknown as Payment[];
    setReceiptNumber(nextReceiptNumber(used, settings.receiptPrefix));
    setReceivedFor('سداد عمولة وتوريدات تجارية');
    setAmount(0);
    setDate(new Date().toISOString().slice(0, 10));
    setReferenceNumber('');
    setNotes('');
    setAttachment(undefined);
    setReceiptError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultClientId, clients, isOpen, editingPayment]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) {
      toast.error('يرجى اختيار العميل');
      return;
    }
    if (!amount || amount <= 0) {
      toast.error('يرجى إدخال مبلغ صحيح للدفعة');
      return;
    }
    const serial = receiptNumber.trim();
    if (serial && receipts.some((r) => r.trim().toLowerCase() === serial.toLowerCase())) {
      setReceiptError(`رقم السند «${serial}» مستخدم بالفعل`);
      return;
    }
    setReceiptError('');

    onSave({
      clientId,
      amount,
      date,
      paymentMethod,
      referenceNumber: referenceNumber.trim() || `REF-${Math.floor(1000 + Math.random() * 9000)}`,
      receiptNumber: serial,
      receivedFor: receivedFor.trim() || 'سداد عمولة وتوريدات تجارية',
      notes: notes.trim(),
      attachment,
    });

    onClose();
    setAmount(0);
    setReferenceNumber('');
    setNotes('');
    setAttachment(undefined);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden my-8">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">تسجيل دفعة / سداد عمولة</h3>
              <p className="text-xs text-slate-500">خصم الدفعة مباشرة من رصيد العميل</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              العميل <span className="text-rose-500">*</span>
            </label>
            <select
              required
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 bg-white"
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              المبلغ المسدد (ج.م) <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              step="any"
              min="1"
              required
              value={amount || ''}
              onChange={(e) => setAmount(parseFloat(e.target.value) || 0)}
              placeholder="مثال: 25000"
              className="w-full px-3 py-2 text-base font-bold text-emerald-950 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 tabular-nums"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                تاريخ السداد
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                طريقة الدفع
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as any)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 bg-white"
              >
                <option value="instapay">إنستاباي (InstaPay)</option>
                <option value="bank_transfer">تحويل بنكي</option>
                <option value="cash">نقداً (كاش)</option>
                <option value="cheque">شيك بنكي</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                رقم سند القبض
              </label>
              <input
                type="text"
                value={receiptNumber}
                onChange={(e) => {
                  setReceiptNumber(e.target.value);
                  setReceiptError('');
                }}
                placeholder="REC-2026-001"
                className={`w-full px-3 py-2 text-xs border rounded-lg focus:ring-2 font-mono font-bold ${
                  receiptError
                    ? 'border-rose-400 focus:ring-rose-400 text-rose-800 bg-rose-50/40'
                    : 'border-slate-300 focus:ring-emerald-500 text-emerald-900'
                }`}
              />
              {receiptError && (
                <p className="text-[11px] font-semibold text-rose-700 mt-1">{receiptError}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                رقم المرجع / الإيصال
              </label>
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="مثال: TXN-998124"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              وذلك قيمة / نظير (بيان السند)
            </label>
            <input
              type="text"
              value={receivedFor}
              onChange={(e) => setReceivedFor(e.target.value)}
              placeholder="مثال: سداد عمولة فواتير التوريدات أو دفعة تحت الحساب"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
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
              placeholder="سداد عن شهر كذا أو عن فاتورة كذا..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* صورة إشعار التحويل أو الإيصال */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              إرفاق صورة إشعار التحويل أو إيصال إنستاباي (اختياري)
            </label>
            {attachment ? (
              <div className="relative inline-block border border-slate-200 rounded-xl p-1 bg-slate-50">
                <img
                  src={attachment}
                  alt="إشعار السداد"
                  className="w-24 h-16 object-cover rounded-lg"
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
              <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-300 hover:border-emerald-500 bg-slate-50 hover:bg-emerald-50/40 cursor-pointer text-xs text-slate-600 transition-colors">
                <UploadCloud className="w-4 h-4 text-emerald-600" />
                <span>اختر صورة إشعار التحويل (PNG / JPG)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            )}
          </div>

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
              className="px-5 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-sm transition-colors"
            >
              تسجيل السداد
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
