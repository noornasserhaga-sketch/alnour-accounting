import React, { useMemo, useState } from 'react';
import { Printer, Download, FileSpreadsheet, User, Calendar, Wallet, TrendingDown, TrendingUp, Send } from 'lucide-react';
import { AppSettings, Client, Invoice, Payment } from '../types';
import { buildAccountStatement } from '../utils/ledger';
import { formatCurrency, formatNumber, numberToArabicWords } from '../utils/formatters';
import { downloadXlsx } from '../utils/exporter';
import { openWhatsApp, buildStatementWhatsAppMessage } from '../utils/whatsapp';

interface StatementViewProps {
  clients: Client[];
  invoices: Invoice[];
  payments: Payment[];
  settings: AppSettings;
  initialClientId?: string;
}

const firstOfYear = () => `${new Date().getFullYear()}-01-01`;
const today = () => new Date().toISOString().slice(0, 10);

export const StatementView: React.FC<StatementViewProps> = ({
  clients,
  invoices,
  payments,
  settings,
  initialClientId,
}) => {
  const activeClients = clients.filter((c) => !c.archived);
  const [clientId, setClientId] = useState<string>(
    initialClientId || activeClients[0]?.id || ''
  );

  React.useEffect(() => {
    if (initialClientId) {
      setClientId(initialClientId);
    }
  }, [initialClientId]);
  const [from, setFrom] = useState<string>(firstOfYear());
  const [to, setTo] = useState<string>(today());

  const client = activeClients.find((c) => c.id === clientId) || activeClients[0];

  const statement = useMemo(() => {
    if (!client) return null;
    const inv = invoices.filter((i) => i.clientId === client.id);
    const pay = payments.filter((p) => p.clientId === client.id);
    return buildAccountStatement(client, inv, pay, from || '0000-01-01', to || '9999-12-31');
  }, [client, invoices, payments, from, to]);

  const handleExport = () => {
    if (!client || !statement) return;
    const rows: (string | number | null)[][] = [
      ['كشف حساب', client.name],
      ['الفترة', `${from} — ${to}`],
      ['الرصيد الافتتاحي', statement.openingBalance],
      [],
      ['التاريخ', 'النوع', 'المرجع', 'البيان', 'مدين (عليه)', 'دائن (له)', 'الرصيد'],
      ...statement.rows.map((r) => [
        r.date,
        r.type === 'invoice' ? 'فاتورة' : 'سند قبض',
        r.ref,
        r.description,
        r.debit || null,
        r.credit || null,
        r.running,
      ]),
      [],
      ['إجمالي المدين', statement.totalDebit],
      ['إجمالي الدائن', statement.totalCredit],
      ['الرصيد الختامي', statement.closingBalance],
    ];
    downloadXlsx([{ name: 'كشف الحساب', rows }], `كشف_حساب_${client.name}_${to}.xlsx`);
  };

  const handleSendWhatsApp = () => {
    if (!client || !statement) return;
    const msg = buildStatementWhatsAppMessage({
      clientName: client.name,
      totalInvoiced: statement.totalDebit,
      totalPaid: statement.totalCredit,
      balance: statement.closingBalance,
      businessName: settings.businessName,
    });
    openWhatsApp(client.phone, msg);
  };

  if (!client) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
        لا يوجد عملاء مسجلون بعد.
      </div>
    );
  }

  const balancePositive = (statement?.closingBalance || 0) >= 0;

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* أدوات التحكم */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs no-print">
        <div className="flex flex-col lg:flex-row lg:items-end gap-3">
          <div className="flex-1">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">العميل</label>
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 bg-white"
            >
              {activeClients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">من تاريخ</label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">إلى تاريخ</label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 tabular-nums"
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleExport}
              className="px-3 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              إكسل
            </button>
            <button
              onClick={handleSendWhatsApp}
              className="px-3 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center gap-1.5"
              title="إرسال ملخص كشف الحساب عبر الواتساب"
            >
              <Send className="w-3.5 h-3.5" />
              واتساب
            </button>
            <button
              onClick={() => window.print()}
              className="px-3 py-2 text-xs font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 border border-slate-300"
            >
              <Printer className="w-3.5 h-3.5" />
              طباعة
            </button>
          </div>
        </div>
      </div>

      {/* الكشف */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <User className="w-4 h-4 text-emerald-700" />
              كشف حساب: {client.name}
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              الفترة من {from} إلى {to}
            </p>
          </div>
          <div className="text-left">
            <div className="text-[10px] text-slate-500">الرصيد الختامي</div>
            <div
              className={`text-base font-black font-mono tabular-nums ${
                balancePositive ? 'text-rose-800' : 'text-emerald-800'
              }`}
            >
              {formatCurrency(Math.abs(statement?.closingBalance || 0))}
            </div>
            <div className="text-[10px] text-slate-500">
              {balancePositive ? 'مستحق على العميل' : 'رصيد دائن لصالح العميل'}
            </div>
          </div>
        </div>

        {/* ملخص */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 border-b border-slate-200 bg-white">
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
            <div className="text-[10px] text-slate-500 flex items-center gap-1">
              <Wallet className="w-3 h-3" /> الرصيد الافتتاحي
            </div>
            <div className="font-mono font-bold text-slate-900 text-sm tabular-nums">
              {formatNumber(Math.abs(statement?.openingBalance || 0))} ج.م
              {(statement?.openingBalance || 0) < 0 && (
                <span className="text-[10px] text-emerald-700 mr-1">(دائن)</span>
              )}
            </div>
          </div>
          <div className="bg-rose-50 border border-rose-200 rounded-lg p-2.5">
            <div className="text-[10px] text-rose-700 flex items-center gap-1">
              <TrendingUp className="w-3 h-3" /> إجمالي العمولات (مدين)
            </div>
            <div className="font-mono font-bold text-rose-900 text-sm tabular-nums">
              {formatNumber(statement?.totalDebit || 0)} ج.م
            </div>
          </div>
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
            <div className="text-[10px] text-emerald-700 flex items-center gap-1">
              <TrendingDown className="w-3 h-3" /> إجمالي المسدد (دائن)
            </div>
            <div className="font-mono font-bold text-emerald-900 text-sm tabular-nums">
              {formatNumber(statement?.totalCredit || 0)} ج.م
            </div>
          </div>
        </div>

        {/* جدول الحركة */}
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">التاريخ</th>
                <th className="py-2.5 px-3">النوع</th>
                <th className="py-2.5 px-3">المرجع</th>
                <th className="py-2.5 px-3">البيان</th>
                <th className="py-2.5 px-3 text-left">مدين</th>
                <th className="py-2.5 px-3 text-left">دائن</th>
                <th className="py-2.5 px-3 text-left bg-slate-200">الرصيد</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr className="bg-slate-50">
                <td className="py-2 px-3 font-mono text-slate-600" colSpan={6}>
                  رصيد افتتاحي
                </td>
                <td className="py-2 px-3 text-left font-mono font-bold tabular-nums">
                  {formatNumber(statement?.openingBalance || 0)}
                </td>
              </tr>
              {statement?.rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    لا توجد حركات في هذه الفترة
                  </td>
                </tr>
              )}
              {statement?.rows.map((r, idx) => (
                <tr key={idx} className="hover:bg-slate-50/70">
                  <td className="py-2 px-3 font-mono text-slate-600">{r.date}</td>
                  <td className="py-2 px-3">
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        r.type === 'invoice'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {r.type === 'invoice' ? 'فاتورة' : 'سند قبض'}
                    </span>
                  </td>
                  <td className="py-2 px-3 font-mono text-slate-700">{r.ref}</td>
                  <td className="py-2 px-3 text-slate-700 max-w-[22rem] truncate">{r.description}</td>
                  <td className="py-2 px-3 text-left font-mono tabular-nums text-rose-800">
                    {r.debit ? formatNumber(r.debit) : '—'}
                  </td>
                  <td className="py-2 px-3 text-left font-mono tabular-nums text-emerald-800">
                    {r.credit ? formatNumber(r.credit) : '—'}
                  </td>
                  <td className="py-2 px-3 text-left font-mono font-bold tabular-nums bg-slate-50">
                    {formatNumber(r.running)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-100 border-t-2 border-slate-300">
              <tr>
                <td colSpan={4} className="py-2.5 px-3 font-black text-slate-900">
                  الإجماليات
                </td>
                <td className="py-2.5 px-3 text-left font-mono font-black text-rose-900 tabular-nums">
                  {formatNumber(statement?.totalDebit || 0)}
                </td>
                <td className="py-2.5 px-3 text-left font-mono font-black text-emerald-900 tabular-nums">
                  {formatNumber(statement?.totalCredit || 0)}
                </td>
                <td className="py-2.5 px-3 text-left font-mono font-black tabular-nums">
                  {formatNumber(statement?.closingBalance || 0)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="p-3 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-600">
          <span className="font-bold">الرصيد الختامي بالحروف: </span>
          {numberToArabicWords(Math.abs(statement?.closingBalance || 0))}
        </div>
      </div>

      <p className="text-[11px] text-slate-400 text-center">
        {settings.businessName} — كشف حساب مُصدَّر إلكترونياً
      </p>
    </div>
  );
};
