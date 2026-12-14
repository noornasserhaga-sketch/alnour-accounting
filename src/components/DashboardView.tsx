import React, { useMemo } from 'react';
import {
  Receipt,
  Users,
  DollarSign,
  ArrowUpRight,
  UploadCloud,
  Calendar,
  FileSpreadsheet,
  Wallet,
  TrendingDown,
  MessageCircle,
  AlertTriangle,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import { Client, IssuingCompany, Invoice, Payment, Expense, AppSettings } from '../types';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { openWhatsApp, buildStatementWhatsAppMessage } from '../utils/whatsapp';

interface DashboardViewProps {
  clients: Client[];
  companies: IssuingCompany[];
  invoices: Invoice[];
  payments: Payment[];
  expenses?: Expense[];
  settings?: AppSettings;
  onOpenNewInvoice: () => void;
  onOpenNewPayment: (clientId?: string) => void;
  onSelectTab: (tab: string) => void;
  onOpenPdfImport?: () => void;
  onOpenCsvImport?: () => void;
  canRegister?: boolean;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  clients,
  companies,
  invoices,
  payments,
  expenses = [],
  settings,
  onOpenNewInvoice,
  onOpenNewPayment,
  onSelectTab,
  onOpenPdfImport,
  onOpenCsvImport,
  canRegister,
}) => {
  // Aggregate Metrics
  const totalVolumeBeforeTax = invoices.reduce((s, i) => s + i.amountBeforeTax, 0);
  const totalTaxAmount = invoices.reduce((s, i) => s + i.taxAmount, 0);
  const totalWithTax = invoices.reduce((s, i) => s + i.totalAmount, 0);
  const totalCommissionDue = invoices.reduce((s, i) => s + i.commissionAmount, 0);
  const totalPaid = payments.reduce((s, p) => s + p.amount, 0);
  const netOutstanding = Math.round((totalCommissionDue - totalPaid) * 100) / 100;

  // حركة الخزينة والمصروفات
  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
  const netTreasury = Math.round((totalPaid - totalExpenses) * 100) / 100;
  const netProfit = Math.round((totalCommissionDue - totalExpenses) * 100) / 100;

  // تحليل أعمار الديون للعملاء
  const overdueClients = useMemo(() => {
    const today = new Date();
    return clients
      .filter((c) => !c.archived)
      .map((c) => {
        const cInvs = invoices.filter((i) => i.clientId === c.id);
        const cPays = payments.filter((p) => p.clientId === c.id);
        const comm = cInvs.reduce((s, i) => s + i.commissionAmount, 0);
        const paid = cPays.reduce((s, p) => s + p.amount, 0);
        const balance = Math.round((comm - paid) * 100) / 100;

        if (balance <= 0) return null;

        // حساب أقدم فاتورة غير مسددة أو تاريخ آخر حركة
        const dates = cInvs
          .map((i) => new Date(i.date).getTime())
          .filter((t) => !isNaN(t));
        const oldestTime = dates.length > 0 ? Math.min(...dates) : today.getTime();
        const diffDays = Math.max(0, Math.floor((today.getTime() - oldestTime) / (1000 * 60 * 60 * 24)));

        return {
          client: c,
          balance,
          comm,
          paid,
          days: diffDays,
          status: diffDays > 60 ? 'overdue60' : diffDays > 30 ? 'overdue30' : 'normal',
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => b.balance - a.balance);
  }, [clients, invoices, payments]);

  const overdueUnder30 = overdueClients.filter((c) => c.days <= 30);
  const overdue30to60 = overdueClients.filter((c) => c.days > 30 && c.days <= 60);
  const overdueOver60 = overdueClients.filter((c) => c.days > 60);

  const handleSendWhatsAppReminder = (item: (typeof overdueClients)[0]) => {
    if (!item.client.phone) return;
    const msg = buildStatementWhatsAppMessage({
      clientName: item.client.name,
      totalInvoiced: item.comm,
      totalPaid: item.paid,
      balance: item.balance,
      businessName: settings?.businessName || 'مكتب النور لحسابات الضرائب',
    });
    openWhatsApp(item.client.phone, msg);
  };

  return (
    <div className="space-y-6">
      {/* Smart Onboarding Banner for PDF Import */}
      {onOpenPdfImport && (
        <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white p-5 rounded-2xl shadow-sm border border-emerald-800/40 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0 text-emerald-400">
              <UploadCloud className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-base flex items-center gap-2">
                <span>استيراد فواتير سابقة من ملفات PDF (منظومة الضرائب ETA)</span>
                <span className="text-[10px] bg-emerald-500/30 text-emerald-300 border border-emerald-400/30 px-2 py-0.5 rounded-full font-sans">
                  جديد
                </span>
              </h3>
              <p className="text-xs text-emerald-100/80 mt-0.5">
                اسحب فواتير عملائك السابقة بصيغة PDF لاستخراج بيانات العملاء والشركات والمبالغ وحساب العمولات قبل الضريبة تلقائياً.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenCsvImport && (
              <button
                onClick={onOpenCsvImport}
                className="whitespace-nowrap px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs border border-slate-700 shadow-md transition-all flex items-center gap-2"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                <span>استيراد Excel / CSV</span>
              </button>
            )}
            <button
              onClick={onOpenPdfImport}
              className="whitespace-nowrap px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl text-xs shadow-md transition-all flex items-center gap-2"
            >
              <UploadCloud className="w-4 h-4" />
              <span>استيراد ملفات PDF</span>
            </button>
          </div>
        </div>
      )}

      {/* KPI Cards Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Volume Before Tax */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>إجمالي فواتير (قبل الضريبة)</span>
            <Receipt className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold font-mono text-slate-900 tabular-nums">
            {formatCurrency(totalVolumeBeforeTax)}
          </div>
          <div className="text-[11px] text-slate-500">
            {invoices.length} فواتير مسجلة بالسيستم
          </div>
        </div>

        {/* Card 2: 14% VAT */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>إجمالي ضريبة ق.م 14%</span>
            <span className="text-[11px] font-mono font-bold bg-amber-50 text-amber-800 px-1.5 py-0.5 rounded">
              14%
            </span>
          </div>
          <div className="text-xl font-bold font-mono text-amber-800 tabular-nums">
            {formatCurrency(totalTaxAmount)}
          </div>
          <div className="text-[11px] text-slate-500">
            الإجمالي شامل الضريبة: {formatCurrency(totalWithTax)}
          </div>
        </div>

        {/* Card 3: Total Commission Due */}
        <div className="bg-white p-4 rounded-xl border border-emerald-200 shadow-xs bg-emerald-50/20 space-y-1">
          <div className="flex items-center justify-between text-emerald-900 text-xs font-semibold">
            <span>إجمالي عمولاتك المستحقة</span>
            <DollarSign className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-xl font-bold font-mono text-emerald-900 tabular-nums">
            {formatCurrency(totalCommissionDue)}
          </div>
          <div className="text-[11px] text-emerald-700">
            محسوبة فقط على القيمة قبل الضريبة
          </div>
        </div>

        {/* Card 4: Net Outstanding */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>المتبقي للتحصيل من العملاء</span>
            <span className="text-[11px] text-emerald-700 font-mono">
              تم تحصيل {formatCurrency(totalPaid)}
            </span>
          </div>
          <div className="text-xl font-bold font-mono text-slate-900 tabular-nums">
            {formatCurrency(netOutstanding)}
          </div>
          <div className="text-[11px] text-slate-500">
            {netOutstanding < 0
              ? `رصيد دائن للعملاء ${formatCurrency(Math.abs(netOutstanding))}`
              : `عبر ${clients.filter((c) => !c.archived).length} عملاء نشطين`}
          </div>
        </div>
      </div>

      {/* ----------------- حركة الخزينة وصافي أرباح المكتب ----------------- */}
      <div className="bg-gradient-to-r from-emerald-950 via-slate-900 to-slate-900 text-white rounded-2xl p-5 border border-emerald-800/40 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400">
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-white flex items-center gap-2">
                <span>حركة الخزينة وصافي أرباح المكتب</span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-2 py-0.5 rounded-full">
                  تدفق نقدي
                </span>
              </h3>
              <p className="text-[11px] text-slate-400">
                متابعة المقبوضات الفعلية والمصروفات العمومية لحساب صافي الربح الحقيقي
              </p>
            </div>
          </div>
          <button
            onClick={() => onSelectTab('expenses')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-emerald-300 border border-slate-700 transition-colors self-start sm:self-auto"
          >
            <span>إدارة المصروفات</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-right">
          <div className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/60">
            <span className="text-[11px] text-slate-400 block mb-0.5">المقبوض من العمولات</span>
            <span className="text-base sm:text-lg font-black text-emerald-400 font-mono">
              {formatCurrency(totalPaid)}
            </span>
          </div>
          <div className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/60">
            <span className="text-[11px] text-slate-400 block mb-0.5">إجمالي سندات الصرف</span>
            <span className="text-base sm:text-lg font-black text-rose-400 font-mono">
              {formatCurrency(totalExpenses)}
            </span>
          </div>
          <div className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/60">
            <span className="text-[11px] text-slate-400 block mb-0.5">رصيد الخزينة الحالي</span>
            <span
              className={`text-base sm:text-lg font-black font-mono ${
                netTreasury >= 0 ? 'text-teal-300' : 'text-amber-400'
              }`}
            >
              {formatCurrency(netTreasury)}
            </span>
          </div>
          <div className="bg-emerald-950/80 p-3 rounded-xl border border-emerald-500/30">
            <span className="text-[11px] text-emerald-300 font-bold block mb-0.5">صافي ربح النشاط</span>
            <span className="text-base sm:text-lg font-black text-emerald-200 font-mono">
              {formatCurrency(netProfit)}
            </span>
          </div>
        </div>
      </div>

      {/* ----------------- تقرير أعمار الديون والمطالبات المتأخرة ----------------- */}
      {overdueClients.length > 0 && (
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <span>أعمار ديون العملاء والتواصل السريع عبر واتساب</span>
                  <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-full">
                    {overdueClients.length} عميل مستحق
                  </span>
                </h3>
                <p className="text-xs text-slate-500">
                  تنبيهات فورية بالديون المتأخرة مع زر إرسال مطالبة مباشرة عبر WhatsApp بضغطة واحدة
                </p>
              </div>
            </div>

            {/* Quick stats by aging */}
            <div className="flex items-center gap-2 text-xs">
              <span className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold">
                &lt; 30 يوم: {overdueUnder30.length}
              </span>
              <span className="px-2 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-bold">
                30-60 يوم: {overdue30to60.length}
              </span>
              <span className="px-2 py-1 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 font-bold">
                &gt; 60 يوم: {overdueOver60.length}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50/80 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">العميل</th>
                  <th className="py-2.5 px-3">رقم الهاتف</th>
                  <th className="py-2.5 px-3 text-left">العمولة المستحقة</th>
                  <th className="py-2.5 px-3 text-left">المسدد</th>
                  <th className="py-2.5 px-3 text-left">المتبقي المطلوب</th>
                  <th className="py-2.5 px-3 text-center">عمر الدين</th>
                  <th className="py-2.5 px-3 text-center">إجراءات سريعة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overdueClients.slice(0, 6).map((item) => (
                  <tr key={item.client.id} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-3 font-bold text-slate-900">{item.client.name}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 dir-ltr text-right">
                      {item.client.phone || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-left font-mono text-slate-700">
                      {formatCurrency(item.comm)}
                    </td>
                    <td className="py-2.5 px-3 text-left font-mono text-emerald-700">
                      {formatCurrency(item.paid)}
                    </td>
                    <td className="py-2.5 px-3 text-left font-mono font-bold text-slate-900">
                      {formatCurrency(item.balance)}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          item.status === 'overdue60'
                            ? 'bg-rose-100 text-rose-800 border border-rose-200'
                            : item.status === 'overdue30'
                            ? 'bg-amber-100 text-amber-800 border border-amber-200'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {item.days} يوم
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {item.client.phone && (
                          <button
                            type="button"
                            onClick={() => handleSendWhatsAppReminder(item)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-[11px] transition-colors"
                            title="إرسال تذكير بالمطالبة عبر واتساب"
                          >
                            <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                            <span>واتساب</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenNewPayment(item.client.id)}
                          className="px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-[11px] transition-colors"
                          title="تسجيل سند قبض فوري"
                        >
                          تحصيل
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Egyptian Tax Calendar & Deadlines Alert Widget */}
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 text-white rounded-2xl p-5 border border-slate-700 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-emerald-400" />
            <h3 className="text-sm font-bold">أجندة المواعيد والالتزامات الضريبية الرسمية (ETA المصرية)</h3>
          </div>
          <span className="text-[11px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-2.5 py-0.5 rounded-full">
            محدث لعام {new Date().getFullYear()}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          {/* Card 1: Monthly VAT Return */}
          <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-200">إقرار ضريبة القيمة المضافة</span>
              <span className="text-[10px] bg-amber-400/20 text-amber-300 border border-amber-400/30 px-2 py-0.5 rounded font-bold">
                شهري
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              تقديم إقرار مبيعات ومشتريات الشهر السابق وسداد الضريبة المستحقة 14%.
            </p>
            <div className="text-[11px] font-semibold text-emerald-400 pt-1 flex items-center justify-between">
              <span>الموعد النهائي:</span>
              <span className="font-mono">نهاية الشهر الجاري</span>
            </div>
          </div>

          {/* Card 2: Withholding Tax Form 41 */}
          <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-200">نموذج 41 (خصم وتحصيل)</span>
              <span className="text-[10px] bg-blue-400/20 text-blue-300 border border-blue-400/30 px-2 py-0.5 rounded font-bold">
                ربع سنوي
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              توريد مبالغ الخصم تحت حساب الضريبة (1% توريدات / 3% خدمات) لمصلحة الضرائب.
            </p>
            <div className="text-[11px] font-semibold text-blue-300 pt-1 flex items-center justify-between">
              <span>المواعيد:</span>
              <span className="font-mono">نهاية يناير / أبريل / يوليو / أكتوبر</span>
            </div>
          </div>

          {/* Card 3: Annual Income Tax Return */}
          <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-200">إقرار ضريبة الدخل السنوي</span>
              <span className="text-[10px] bg-purple-400/20 text-purple-300 border border-purple-400/30 px-2 py-0.5 rounded font-bold">
                سنوي
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              تقديم الإقرار الضريبي السنوي لصافي أرباح المنشأة وحسابات الدخل.
            </p>
            <div className="text-[11px] font-semibold text-purple-300 pt-1 flex items-center justify-between">
              <span>الموعد:</span>
              <span className="font-mono">حتى 31 مارس (فردي) / 30 أبريل (شركات)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Client Accounts & Monthly Balances */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-700" />
                <span>أرصدة وتراكم حسابات العملاء هذا الشهر</span>
              </h3>
              <p className="text-xs text-slate-500">
                إجمالي ما أخذه كل عميل طول الشهر والمتبقي في حسابه
              </p>
            </div>
            <button
              onClick={() => onSelectTab('clients')}
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              عرض الكل
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">العميل</th>
                  <th className="py-2.5 px-3 text-center">النسبة</th>
                  <th className="py-2.5 px-3 text-left">فواتير قبل الضريبة</th>
                  <th className="py-2.5 px-3 text-left">العمولة</th>
                  <th className="py-2.5 px-3 text-left">المتبقي</th>
                  <th className="py-2.5 px-3 text-center">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {clients.map((c) => {
                  const clientInvs = invoices.filter((inv) => inv.clientId === c.id);
                  const clientPreTax = clientInvs.reduce((s, i) => s + i.amountBeforeTax, 0);
                  const clientComm = clientInvs.reduce((s, i) => s + i.commissionAmount, 0);
                  const clientPayments = payments
                    .filter((p) => p.clientId === c.id)
                    .reduce((s, p) => s + p.amount, 0);
                  const clientDue = Math.round((clientComm - clientPayments) * 100) / 100;

                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        <div>{c.name}</div>
                        <div className="text-[11px] font-normal text-slate-500 font-mono">
                          {c.phone}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-slate-600">
                        {c.defaultCommissionRate}%
                      </td>
                      <td className="py-2.5 px-3 text-left font-mono font-semibold text-slate-800 tabular-nums">
                        {formatCurrency(clientPreTax)}
                      </td>
                      <td className="py-2.5 px-3 text-left font-mono text-emerald-900 font-bold tabular-nums">
                        {formatCurrency(clientComm)}
                      </td>
                      <td className="py-2.5 px-3 text-left font-mono font-bold tabular-nums">
                        {clientDue < 0 ? (
                          <span className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded text-[11px]">
                            دائن: {formatCurrency(Math.abs(clientDue))}
                          </span>
                        ) : clientDue > 0 ? (
                          <span className="text-rose-700">
                            {formatCurrency(clientDue)}
                          </span>
                        ) : (
                          <span className="text-slate-500">0 ج.م</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          onClick={() => onOpenNewPayment(c.id)}
                          className="px-2.5 py-1 text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-800 rounded font-medium transition-colors"
                        >
                          سداد
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

      {/* Recent Invoices Table */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Receipt className="w-4 h-4 text-emerald-700" />
              <span>آخر الفواتير الصادرة المحتسبة بالسيستم</span>
            </h3>
            <p className="text-xs text-slate-500">
              كل فاتورة مضافة تظهر بسيريالها واسم الشركة المخرجة لها والعميل المستلم
            </p>
          </div>
          <button
            onClick={() => onSelectTab('invoices')}
            className="text-xs font-semibold text-emerald-700 hover:underline flex items-center gap-1"
          >
            <span>جميع الفواتير ({invoices.length})</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">سيريال الفاتورة</th>
                <th className="py-2.5 px-3">التاريخ</th>
                <th className="py-2.5 px-3">العميل المستلم</th>
                <th className="py-2.5 px-3">الشركة المخرجة للفاتورة</th>
                <th className="py-2.5 px-3 text-left">قبل الضريبة</th>
                <th className="py-2.5 px-3 text-left">الضريبة 14%</th>
                <th className="py-2.5 px-3 text-left">الإجمالي</th>
                <th className="py-2.5 px-3 text-center">النسبة</th>
                <th className="py-2.5 px-3 text-left bg-emerald-50 text-emerald-900 font-bold">
                  العمولة
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.slice(0, 5).map((inv) => {
                const client = clients.find((c) => c.id === inv.clientId);
                const company = companies.find((comp) => comp.id === inv.companyId);

                return (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                      {inv.invoiceNumber}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">
                      {inv.date}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900">
                      {client?.name || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">
                      {company?.name || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-left font-mono font-semibold text-slate-800 tabular-nums">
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
          </table>
        </div>
      </div>
    </div>
  );
};
