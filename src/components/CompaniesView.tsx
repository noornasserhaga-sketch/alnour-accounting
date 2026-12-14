import React, { useState } from 'react';
import { Building2, Plus, Phone, FileText, MapPin, Receipt, Pencil, Trash2, X, Search, FileSpreadsheet } from 'lucide-react';
import { IssuingCompany, Invoice } from '../types';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { downloadXlsx } from '../utils/exporter';

interface CompaniesViewProps {
  companies: IssuingCompany[];
  invoices: Invoice[];
  onAddCompany: (companyData: Omit<IssuingCompany, 'id'>) => string;
  onUpdateCompany: (company: IssuingCompany) => void;
  onDeleteCompany: (id: string) => void;
  canManage: boolean;
  canDelete: boolean;
}

export const CompaniesView: React.FC<CompaniesViewProps> = ({
  companies,
  invoices,
  onAddCompany,
  onUpdateCompany,
  onDeleteCompany,
  canManage,
  canDelete,
}) => {
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [taxNumber, setTaxNumber] = useState('');
  const [commercialRegister, setCommercialRegister] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');

  const openAdd = () => {
    setEditingId(null);
    setName('');
    setTaxNumber('');
    setCommercialRegister('');
    setPhone('');
    setAddress('');
    setShowAddModal(true);
  };

  const openEdit = (comp: IssuingCompany) => {
    setEditingId(comp.id);
    setName(comp.name);
    setTaxNumber(comp.taxNumber || '');
    setCommercialRegister(comp.commercialRegister || '');
    setPhone(comp.phone || '');
    setAddress(comp.address || '');
    setShowAddModal(true);
  };

  const handleExportCompanies = () => {
    const rows: (string | number | null)[][] = [
      ['اسم الشركة', 'الرقم الضريبي', 'السجل التجاري', 'الهاتف', 'العنوان', 'عدد الفواتير', 'إجمالي قبل الضريبة', 'إجمالي الضريبة', 'الإجمالي شامل الضريبة', 'إجمالي العمولات'],
      ...companies.map((c) => {
        const compInvs = invoices.filter((i) => i.companyId === c.id);
        const bTax = compInvs.reduce((s, i) => s + i.amountBeforeTax, 0);
        const tax = compInvs.reduce((s, i) => s + i.taxAmount, 0);
        const wTax = compInvs.reduce((s, i) => s + i.totalAmount, 0);
        const comm = compInvs.reduce((s, i) => s + i.commissionAmount, 0);
        return [
          c.name,
          c.taxNumber || '',
          c.commercialRegister || '',
          c.phone || '',
          c.address || '',
          compInvs.length,
          bTax,
          tax,
          wTax,
          comm,
        ];
      }),
    ];
    downloadXlsx([{ name: 'الشركات', rows }], `سجل_الشركات_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    if (editingId) {
      const original = companies.find((c) => c.id === editingId);
      onUpdateCompany({
        id: editingId,
        name: name.trim(),
        taxNumber: taxNumber.trim(),
        commercialRegister: commercialRegister.trim(),
        phone: phone.trim(),
        address: address.trim(),
        ...(original?.id ? {} : {}),
      });
    } else {
      onAddCompany({
        name: name.trim(),
        taxNumber: taxNumber.trim(),
        commercialRegister: commercialRegister.trim(),
        phone: phone.trim(),
        address: address.trim(),
      });
    }

    setEditingId(null);
    setName('');
    setTaxNumber('');
    setCommercialRegister('');
    setPhone('');
    setAddress('');
    setShowAddModal(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-emerald-700" />
            <span>الشركات</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            الشركات التي تصدر الفواتير لعملائك وتظهر بأسمائها في السندات والكشوفات
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-56">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث باسم الشركة أو الرقم الضريبي..."
              className="w-full pl-3 pr-8 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5" />
          </div>
          <button
            onClick={handleExportCompanies}
            className="py-2 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 border border-slate-300 transition-colors whitespace-nowrap"
            title="تصدير سجل الشركات إلى Excel"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>تصدير</span>
          </button>
          {canManage && (
            <button
              onClick={openAdd}
              className="py-2 px-4 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة شركة</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {companies
          .filter((comp) => {
            const q = search.trim().toLowerCase();
            if (!q) return true;
            return (
              comp.name.toLowerCase().includes(q) ||
              (comp.taxNumber || '').toLowerCase().includes(q) ||
              (comp.commercialRegister || '').toLowerCase().includes(q)
            );
          })
          .map((comp) => {
          const compInvoices = invoices.filter((inv) => inv.companyId === comp.id);
          const totalBeforeTax = compInvoices.reduce((s, i) => s + i.amountBeforeTax, 0);
          const totalTax = compInvoices.reduce((s, i) => s + i.taxAmount, 0);
          const totalWithTax = compInvoices.reduce((s, i) => s + i.totalAmount, 0);
          const totalCommission = compInvoices.reduce((s, i) => s + i.commissionAmount, 0);

          return (
            <div
              key={comp.id}
              className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 hover:border-emerald-300 transition-colors flex flex-col justify-between space-y-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-slate-900 text-sm leading-snug">
                    {comp.name}
                  </h3>
                  <span className="text-[11px] font-mono bg-slate-100 text-slate-700 px-2 py-0.5 rounded shrink-0">
                    {compInvoices.length} فواتير
                  </span>
                </div>

                <div className="mt-2 space-y-1 text-xs text-slate-500">
                  <div className="flex justify-between font-mono">
                    <span>البطاقة الضريبية:</span>
                    <span className="font-bold text-slate-800">{comp.taxNumber || 'غير مسجلة'}</span>
                  </div>
                  <div className="flex justify-between font-mono">
                    <span>السجل التجاري:</span>
                    <span className="text-slate-700">{comp.commercialRegister || 'غير مسجل'}</span>
                  </div>
                  {comp.phone && (
                    <div className="flex justify-between font-mono">
                      <span>الهاتف:</span>
                      <span className="text-slate-700">{comp.phone}</span>
                    </div>
                  )}
                  {comp.address && (
                    <div className="flex items-start gap-1 text-[11px] pt-1 text-slate-500">
                      <MapPin className="w-3 h-3 text-slate-400 shrink-0 mt-0.5" />
                      <span className="truncate">{comp.address}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Financial Box */}
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">إجمالي الصادر قبل الضريبة:</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {formatCurrency(totalBeforeTax)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">ضريبة 14% مخرجة:</span>
                  <span className="font-mono text-amber-800 tabular-nums">
                    {formatCurrency(totalTax)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">الإجمالي شامل الضريبة:</span>
                  <span className="font-mono text-slate-800 tabular-nums">
                    {formatCurrency(totalWithTax)}
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200 text-emerald-900 font-bold bg-emerald-50/60 p-1.5 rounded">
                  <span>عمولاتك المحققة منها:</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(totalCommission)}
                  </span>
                </div>
              </div>

              {(canManage || canDelete) && (
                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                  <button
            onClick={handleExportCompanies}
            className="py-2 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 border border-slate-300 transition-colors whitespace-nowrap"
            title="تصدير سجل الشركات إلى Excel"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>تصدير</span>
          </button>
          {canManage && (
                    <button
                      onClick={() => openEdit(comp)}
                      className="flex-1 py-1.5 px-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg flex items-center justify-center gap-1"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      تعديل
                    </button>
                  )}
                  {canDelete && (
                    <button
                      onClick={() => onDeleteCompany(comp.id)}
                      className="py-1.5 px-2 text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg flex items-center justify-center gap-1"
                      title="حذف الشركة"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {showAddModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-base">
                {editingId ? 'تعديل بيانات الشركة المصدرة' : 'إضافة شركة مصدرة للفواتير'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  اسم الشركة المخرجة للفاتورة <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: شركة الأمل للتوريدات ش.م.م"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  رقم البطاقة الضريبية
                </label>
                <input
                  type="text"
                  value={taxNumber}
                  onChange={(e) => setTaxNumber(e.target.value)}
                  placeholder="مثال: 492-817-302"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  رقم السجل التجاري
                </label>
                <input
                  type="text"
                  value={commercialRegister}
                  onChange={(e) => setCommercialRegister(e.target.value)}
                  placeholder="مثال: 108422"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  العنوان أو المنطقة الصناعية
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="مثال: المنطقة الصناعية، العاشر من رمضان"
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
                  حفظ الشركة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
