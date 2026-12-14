import React, { useState } from 'react';
import { requestConfirm } from '../utils/uiRequests';
import { Users, Plus, Phone, CreditCard, FileText, Trash2, Edit2, CheckCircle2, UploadCloud, Archive, ArchiveRestore, Search, FileSpreadsheet } from 'lucide-react';
import { Client, Invoice, Payment } from '../types';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { getClientBalance } from '../utils/ledger';
import { downloadXlsx } from '../utils/exporter';

interface ClientsViewProps {
  clients: Client[];
  invoices: Invoice[];
  payments: Payment[];
  onAddClient: (clientData: Omit<Client, 'id' | 'createdAt'>) => void;
  onUpdateClient: (client: Client) => void;
  onDeleteClient: (id: string) => void;
  onArchiveClient: (id: string, archived: boolean) => void;
  onOpenPaymentModal: (clientId: string) => void;
  onSelectClientForClaim: (clientId: string) => void;
  onOpenStatement: (clientId: string) => void;
  onOpenCsvImport?: () => void;
  canManage: boolean;
  canDelete: boolean;
}

export const ClientsView: React.FC<ClientsViewProps> = ({
  clients,
  invoices,
  payments,
  onAddClient,
  onUpdateClient,
  onDeleteClient,
  onArchiveClient,
  onOpenPaymentModal,
  onSelectClientForClaim,
  onOpenStatement,
  onOpenCsvImport,
  canManage,
  canDelete,
}) => {
  const [showAddModal, setShowAddModal] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState('');
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [taxNumber, setTaxNumber] = useState('');
  const [defaultRate, setDefaultRate] = useState<number>(2.5);
  const [notes, setNotes] = useState('');

  const openAdd = () => {
    setEditingClient(null);
    setName('');
    setPhone('');
    setTaxNumber('');
    setDefaultRate(2.5);
    setNotes('');
    setShowAddModal(true);
  };

  const openEdit = (c: Client) => {
    setEditingClient(c);
    setName(c.name);
    setPhone(c.phone);
    setTaxNumber(c.taxNumber || '');
    setDefaultRate(c.defaultCommissionRate);
    setNotes(c.notes || '');
    setShowAddModal(true);
  };

  const handleExportClients = () => {
    const rows: (string | number | null)[][] = [
      ['الاسم', 'الهاتف', 'الرقم الضريبي', 'نسبة العمولة %', 'فواتير', 'إجمالي قبل الضريبة', 'إجمالي العمولة', 'المسدد', 'الرصيد', 'ملاحظات'],
      ...clients.map((c) => {
        const inv = invoices.filter((i) => i.clientId === c.id);
        const pay = payments.filter((p) => p.clientId === c.id);
        const bal = getClientBalance(inv, pay);
        return [
          c.name,
          c.phone,
          c.taxNumber || '',
          c.defaultCommissionRate,
          inv.length,
          inv.reduce((s2, i) => s2 + i.amountBeforeTax, 0),
          bal.totalCommission,
          bal.totalPaid,
          bal.balance,
          c.notes || '',
        ];
      }),
    ];
    downloadXlsx([{ name: 'العملاء', rows }], `سجل_العملاء_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    if (editingClient) {
      onUpdateClient({
        ...editingClient,
        name: name.trim(),
        phone: phone.trim() || '01000000000',
        taxNumber: taxNumber.trim(),
        defaultCommissionRate: defaultRate || 2.5,
        notes: notes.trim(),
      });
    } else {
      onAddClient({
        name: name.trim(),
        phone: phone.trim() || '01000000000',
        taxNumber: taxNumber.trim(),
        defaultCommissionRate: defaultRate || 2.5,
        notes: notes.trim(),
      });
    }

    setEditingClient(null);
    setName('');
    setPhone('');
    setTaxNumber('');
    setDefaultRate(2.5);
    setNotes('');
    setShowAddModal(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-emerald-700" />
            <span>العملاء</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            سجل العملاء ومتابعة الحسابات وتراكم الفواتير ونسب العمولة المسندة
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
          <div className="relative flex-1 sm:w-56">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث باسم العميل أو الهاتف..."
              className="w-full pl-3 pr-8 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5" />
          </div>
          {onOpenCsvImport && (
            <button
              onClick={onOpenCsvImport}
              className="py-2 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 border border-slate-300 whitespace-nowrap"
              title="استيراد عملاء من ملف Excel أو CSV"
            >
              <UploadCloud className="w-3.5 h-3.5 text-emerald-700" />
              استيراد
            </button>
          )}
          <button
            onClick={handleExportClients}
            className="py-2 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 border border-slate-300 whitespace-nowrap"
            title="تصدير سجل العملاء إكسل"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            تصدير
          </button>
          <button
            onClick={() => setShowArchived((v) => !v)}
            className={`py-2 px-3 text-xs font-semibold rounded-lg flex items-center gap-1.5 border whitespace-nowrap ${
              showArchived
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            المؤرشف ({clients.filter((c) => c.archived).length})
          </button>
          {canManage && (
            <button
              onClick={openAdd}
              className="py-2 px-4 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة عميل</span>
            </button>
          )}
        </div>
      </div>

      {/* Clients Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {clients
          .filter((c) => (showArchived ? true : !c.archived))
          .filter((c) => {
            const q = search.trim().toLowerCase();
            if (!q) return true;
            return (
              c.name.toLowerCase().includes(q) ||
              c.phone.toLowerCase().includes(q) ||
              (c.taxNumber || '').toLowerCase().includes(q)
            );
          })
          .map((c) => {
          const clientInvoices = invoices.filter((inv) => inv.clientId === c.id);
          const clientPayments = payments.filter((p) => p.clientId === c.id);
          const totalBeforeTax = clientInvoices.reduce((s, i) => s + i.amountBeforeTax, 0);
          const totalTax = clientInvoices.reduce((s, i) => s + i.taxAmount, 0);
          const bal = getClientBalance(clientInvoices, clientPayments);
          const totalCommission = bal.totalCommission;
          const totalPaid = bal.totalPaid;
          const balanceDue = bal.balance;

          return (
            <div
              key={c.id}
              className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 hover:border-emerald-300 transition-colors flex flex-col justify-between space-y-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-slate-900 text-sm leading-snug">
                    {c.name}
                    {c.archived && (
                      <span className="mr-1.5 text-[9px] font-bold bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded">
                        مؤرشف
                      </span>
                    )}
                  </h3>
                  <span className="text-[11px] font-mono bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded font-bold shrink-0">
                    نسبة {c.defaultCommissionRate}%
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-500 font-mono mt-1">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span>{c.phone}</span>
                </div>

                {c.notes && (
                  <p className="text-xs text-slate-500 mt-2 bg-slate-50 p-2 rounded border border-slate-100">
                    {c.notes}
                  </p>
                )}
              </div>

              {/* Financial Box */}
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">فواتير مسجلة:</span>
                  <span className="font-mono font-bold text-slate-800">
                    {clientInvoices.length} فاتورة
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">إجمالي قبل الضريبة:</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {formatCurrency(totalBeforeTax)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">إجمالي العمولة المستحقة:</span>
                  <span className="font-mono font-bold text-emerald-900 tabular-nums">
                    {formatCurrency(totalCommission)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">المسدد حتى الآن:</span>
                  <span className="font-mono text-emerald-700 font-semibold tabular-nums">
                    {formatCurrency(totalPaid)}
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200 text-slate-900 font-bold bg-white p-1.5 rounded">
                  <span>الرصيد:</span>
                  <span className={`font-mono text-sm tabular-nums ${balanceDue < 0 ? 'text-emerald-700' : 'text-emerald-900'}`}>
                    {formatCurrency(balanceDue)}
                  </span>
                </div>
                {bal.credit > 1 && (
                  <div className="text-[10px] font-semibold text-emerald-700">
                    رصيد دائن (دفعات زيادة): {formatCurrency(bal.credit)}
                  </div>
                )}
              </div>

              {/* Client Action Buttons */}
              <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100">
                <button
                  onClick={() => onSelectClientForClaim(c.id)}
                  className="flex-1 py-1.5 px-2 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg transition-colors flex items-center justify-center gap-1"
                >
                  <FileText className="w-3 h-3" />
                  كشف شهري
                </button>
                <button
                  onClick={() => onOpenStatement(c.id)}
                  className="flex-1 py-1.5 px-2 text-[11px] font-semibold bg-teal-50 hover:bg-teal-100 text-teal-800 rounded-lg transition-colors flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <FileText className="w-3 h-3" />
                  كشف فترة
                </button>
                <button
                  onClick={() => onOpenPaymentModal(c.id)}
                  className="flex-1 py-1.5 px-2 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors flex items-center justify-center gap-1"
                >
                  <CreditCard className="w-3 h-3" />
                  سداد
                </button>
              </div>

              {(canManage || canDelete) && (
                <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100">
                  {canManage && !c.archived && (
                    <button
                      onClick={() => openEdit(c)}
                      className="flex-1 py-1.5 px-2 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg flex items-center justify-center gap-1"
                    >
                      <Edit2 className="w-3 h-3" />
                      تعديل
                    </button>
                  )}
                  {canManage && (
                    <button
                      onClick={async () => {
                        if (c.archived) {
                          onArchiveClient(c.id, false);
                          return;
                        }
                        const ok = await requestConfirm({
                          title: 'أرشفة عميل',
                          message: `سيتم إخفاء العميل «${c.name}» من القوائم النشطة.`,
                          detail: 'فواتيره وسنداته تبقى محفوظة كما هي، ويمكنك استرجاعه في أي وقت.',
                          confirmLabel: 'أرشفة',
                        });
                        if (ok) onArchiveClient(c.id, true);
                      }}
                      className="flex-1 py-1.5 px-2 text-[11px] font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-lg flex items-center justify-center gap-1"
                    >
                      {c.archived ? <ArchiveRestore className="w-3 h-3" /> : <Archive className="w-3 h-3" />}
                      {c.archived ? 'إلغاء الأرشفة' : 'أرشفة'}
                    </button>
                  )}
                  {canDelete && (
                    <button
                      onClick={() => onDeleteClient(c.id)}
                      className="flex-1 py-1.5 px-2 text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg flex items-center justify-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      حذف
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add Client Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 p-6 space-y-4">
            <h3 className="font-bold text-slate-900 text-base">
              {editingClient ? 'تعديل بيانات العميل' : 'إضافة عميل جديد'}
            </h3>
            <form onSubmit={handleAddSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  اسم العميل / الشركة المستلمة <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: شركة النصر للمقاولات"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  رقم الهاتف / الواتساب <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01001234567 أو 201001234567"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  نسبة المحاسبة الافتراضية قبل الضريبة %
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={defaultRate}
                  onChange={(e) => setDefaultRate(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 font-mono"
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
                  placeholder="طريقة المحاسبة أو موقع العميل..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-sm transition-colors"
                >
                  {editingClient ? 'حفظ التعديلات' : 'حفظ العميل'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
