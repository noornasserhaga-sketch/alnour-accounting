import React from 'react';
import { Payment, Client, AppSettings } from '../types';
import { formatCurrency, formatNumber, numberToArabicWords } from '../utils/formatters';
import { Printer, X, CheckCircle2 } from 'lucide-react';

interface PrintableThermalReceiptProps {
  payment: Payment;
  client?: Client;
  settings: AppSettings;
  onClose: () => void;
}

export const PrintableThermalReceipt: React.FC<PrintableThermalReceiptProps> = ({
  payment,
  client,
  settings,
  onClose,
}) => {
  const methodLabel: Record<string, string> = {
    cash: 'نقداً في الخزينة',
    bank_transfer: 'تحويل بنكي',
    instapay: 'إنستاباي (InstaPay)',
    cheque: 'شيك بنكي',
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto print:static print:bg-white print:p-0 print:block">
      <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden border border-slate-200 print:shadow-none print:border-none print:max-w-none print:rounded-none">
        {/* Header Controls */}
        <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between no-print">
          <div className="flex items-center gap-2">
            <Printer className="w-4 h-4 text-emerald-400" />
            <span className="font-bold text-sm">معاينة إيصال الكاشير (80mm)</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة</span>
            </button>
            <button
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 80mm Slip Body */}
        <div className="p-5 bg-white text-slate-900 font-sans text-right max-h-[80vh] overflow-y-auto print:max-h-none print:p-0">
          <div className="max-w-[80mm] mx-auto border border-dashed border-slate-300 p-4 rounded-xl print:border-none print:p-1">
            {/* Business Logo & Name */}
            <div className="text-center pb-3 border-b border-dashed border-slate-300 space-y-1">
              <h2 className="font-black text-base text-slate-900 leading-tight">
                {settings.businessName || 'النور لحسابات الضرائب'}
              </h2>
              <p className="text-[11px] text-slate-500">إيصال استلام نقدية وسند قبض</p>
              {settings.businessPhone && (
                <p className="text-[10px] text-slate-500 dir-ltr">{settings.businessPhone}</p>
              )}
            </div>

            {/* Receipt Meta */}
            <div className="py-2.5 border-b border-dashed border-slate-300 text-xs space-y-1">
              <div className="flex justify-between items-center">
                <span className="text-slate-500">رقم السند:</span>
                <span className="font-mono font-bold text-slate-900">{payment.receiptNumber || payment.id}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">التاريخ:</span>
                <span className="font-bold text-slate-800">{payment.date}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">طريقة السداد:</span>
                <span className="font-bold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded text-[11px]">
                  {methodLabel[payment.paymentMethod] || payment.paymentMethod}
                </span>
              </div>
            </div>

            {/* Client Info */}
            <div className="py-2.5 border-b border-dashed border-slate-300 text-xs space-y-1">
              <div className="text-slate-500 text-[11px]">المستلم من السيد/ة:</div>
              <div className="font-extrabold text-slate-900 text-sm">
                {client?.name || 'عميل غير مسجل'}
              </div>
              {client?.phone && (
                <div className="text-[10px] text-slate-500 dir-ltr text-right">{client.phone}</div>
              )}
            </div>

            {/* Amount Box */}
            <div className="my-3 p-3 bg-slate-50 rounded-lg text-center border border-slate-200">
              <div className="text-[11px] text-slate-500 mb-0.5">المبلغ المدفوع</div>
              <div className="text-xl font-black text-emerald-700">
                {formatNumber(payment.amount)} <span className="text-xs font-bold text-slate-600">ج.م</span>
              </div>
              <div className="text-[10px] text-slate-600 font-medium mt-1 leading-tight">
                {numberToArabicWords(payment.amount)}
              </div>
            </div>

            {/* Statement */}
            <div className="py-2 border-b border-dashed border-slate-300 text-xs space-y-1">
              <span className="text-slate-500 text-[11px]">وذلك سداداً عن:</span>
              <p className="text-slate-800 font-medium leading-relaxed text-xs">
                {payment.receivedFor || payment.notes || 'سداد عمولة حسابات ضريبية'}
              </p>
            </div>

            {/* Signatures */}
            <div className="pt-4 pb-2 text-center space-y-3">
              <div className="flex justify-between text-[11px] font-bold text-slate-600 px-2">
                <span>توقيع الكاشير / المحاسب</span>
                <span>ختم المكتب</span>
              </div>
              <div className="h-9 flex items-center justify-center text-[10px] text-slate-400">
                ...............................................
              </div>
              <div className="text-[10px] text-slate-400 pt-1 border-t border-dotted border-slate-200">
                شكراً لتعاملكم وثقتكم الغالية
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

