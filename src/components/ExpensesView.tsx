import React, { useState, useMemo } from 'react';
import {
  Expense,
  ExpenseCategory,
  IssuingCompany,
  AppSettings,
} from '../types';
import {
  Receipt,
  PlusCircle,
  Search,
  Filter,
  Download,
  Trash2,
  Edit2,
  Calendar,
  Building2,
  Image as ImageIcon,
  Printer,
  X,
  TrendingDown,
  Eye,
} from 'lucide-react';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { CATEGORY_LABELS } from './ExpenseModal';
import { downloadXlsx } from '../utils/exporter';

interface ExpensesViewProps {
  expenses: Expense[];
  companies: IssuingCompany[];
  onOpenNewExpense: () => void;
  onEditExpense: (expense: Expense) => void;
  onDeleteExpense: (id: string) => void;
  settings: AppSettings;
  canManage: boolean;
  canDelete: boolean;
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  expenses,
  companies,
  onOpenNewExpense,
  onEditExpense,
  onDeleteExpense,
  settings,
  canManage,
  canDelete,
}) => {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMonth, setFilterMonth] = useState(currentMonth);
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [previewAttachment, setPreviewAttachment] = useState<string | null>(null);

  const filteredExpenses = useMemo(() => {
    return expenses
      .filter((e) => {
        const matchSearch =
          e.expenseNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
          e.paidTo.toLowerCase().includes(searchQuery.toLowerCase()) ||
          e.description.toLowerCase().includes(searchQuery.toLowerCase());

        const matchMonth = filterMonth === 'all' || e.date.startsWith(filterMonth);
        const matchCategory = filterCategory === 'all' || e.category === filterCategory;

        return matchSearch && matchMonth && matchCategory;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [expenses, searchQuery, filterMonth, filterCategory]);

  const totalFilteredAmount = useMemo(() => {
    return filteredExpenses.reduce((s, e) => s + e.amount, 0);
  }, [filteredExpenses]);

  // تجميع حسب التصنيف
  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    filteredExpenses.forEach((e) => {
      map.set(e.category, (map.get(e.category) || 0) + e.amount);
    });
    return Array.from(map.entries())
      .map(([cat, amount]) => ({
        cat: cat as ExpenseCategory,
        label: CATEGORY_LABELS[cat as ExpenseCategory] || cat,
        amount,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [filteredExpenses]);

  const handleExportXlsx = () => {
    const header = [
      'رقم السند',
      'التاريخ',
      'التصنيف',
      'المبلغ (ج.م)',
      'المدفوع له',
      'طريقة الصرف',
      'البيان',
      'الشركة المرتبطة',
    ];

    const data = filteredExpenses.map((e) => {
      const comp = companies.find((c) => c.id === e.companyId)?.name || 'عام للمكتب';
      return [
        e.expenseNumber,
        e.date,
        CATEGORY_LABELS[e.category] || e.category,
        e.amount,
        e.paidTo,
        e.paymentMethod,
        e.description,
        comp,
      ];
    });

    downloadXlsx(
      [
        {
          name: 'المصروفات',
          rows: [
            ['سجل المصروفات وسندات الصرف'],
            ['المنشأة', settings.businessName],
            ['إجمالي المصروفات', totalFilteredAmount],
            [],
            header,
            ...data,
          ],
        },
      ],
      `سجل_المصروفات_${filterMonth}.xlsx`
    );
  };

  const methodLabel: Record<string, string> = {
    cash: 'نقداً في الخزينة',
    bank_transfer: 'تحويل بنكي',
    instapay: 'إنستاباي (InstaPay)',
    cheque: 'شيك بنكي',
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Stats */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <h2 className="text-xl font-black text-slate-900 flex items-center gap-2.5">
            <TrendingDown className="w-6 h-6 text-rose-600" />
            <span>سندات الصرف ومصروفات المكتب</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1 font-medium">
            متابعة حركة المنصرف والمصروفات العمومية والإدارية لحساب صافي الدخل الفعلي
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportXlsx}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors shadow-2xs"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>تصدير Excel</span>
          </button>

          {canManage && (
            <button
              onClick={onOpenNewExpense}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold transition-all shadow-xs"
            >
              <PlusCircle className="w-4 h-4" />
              <span>تسجيل سند صرف</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-xs font-bold text-slate-500 mb-1">إجمالي المصروفات المحددة</div>
          <div className="text-2xl font-black text-rose-700">
            {formatCurrency(totalFilteredAmount)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {filterMonth === 'all' ? 'جميع الأشهر' : `عن شهر ${filterMonth}`}
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-xs font-bold text-slate-500 mb-1">عدد سندات الصرف</div>
          <div className="text-2xl font-black text-slate-900">
            {filteredExpenses.length} <span className="text-xs font-bold text-slate-400">سند</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">سندات مسجلة ومقيدة بالخزينة</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-xs font-bold text-slate-500 mb-1">أعلى بند مصروفات</div>
          <div className="text-base font-black text-slate-800 truncate">
            {byCategory[0]?.label || 'لا توجد بيانات'}
          </div>
          <div className="text-[11px] text-rose-600 font-bold mt-1">
            {byCategory[0] ? formatCurrency(byCategory[0].amount) : '-'}
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          {/* Search */}
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="بحث بالرقم أو المستفيد أو البيان..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pr-9 pl-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:ring-2 focus:ring-rose-500 font-medium"
            />
          </div>

          {/* Month selector */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-slate-500">الشهر:</span>
            <input
              type="month"
              value={filterMonth === 'all' ? '' : filterMonth}
              onChange={(e) => setFilterMonth(e.target.value || 'all')}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 bg-white"
            />
            {filterMonth !== 'all' && (
              <button
                onClick={() => setFilterMonth('all')}
                className="text-[10px] text-slate-500 hover:text-slate-800 underline"
              >
                الكل
              </button>
            )}
          </div>

          {/* Category filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-slate-500">التصنيف:</span>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 bg-white"
            >
              <option value="all">جميع التصنيفات</option>
              {Object.entries(CATEGORY_LABELS).map(([cat, label]) => (
                <option key={cat} value={cat}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Expenses Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/80 text-slate-600 border-b border-slate-200 font-bold">
                <th className="py-3 px-4">رقم السند</th>
                <th className="py-3 px-4">التاريخ</th>
                <th className="py-3 px-4">التصنيف</th>
                <th className="py-3 px-4">المدفوع له</th>
                <th className="py-3 px-4">البيان</th>
                <th className="py-3 px-4">طريقة الصرف</th>
                <th className="py-3 px-4">المبلغ</th>
                <th className="py-3 px-4 text-center">المرفق</th>
                <th className="py-3 px-4 text-left">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    <Receipt className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    <p className="font-bold text-sm text-slate-500">لا توجد سندات صرف مطابقة</p>
                    <p className="text-xs text-slate-400 mt-1">
                      يمكنك تسجيل سند صرف جديد بالضغط على زر "تسجيل سند صرف"
                    </p>
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">
                      {exp.expenseNumber}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{exp.date}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[11px]">
                        {CATEGORY_LABELS[exp.category] || exp.category}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-800">{exp.paidTo}</td>
                    <td className="py-3 px-4 text-slate-600 max-w-xs truncate" title={exp.description}>
                      {exp.description}
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-[11px] text-slate-600">
                        {methodLabel[exp.paymentMethod] || exp.paymentMethod}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-black text-rose-700 text-sm">
                      {formatCurrency(exp.amount)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {exp.attachment ? (
                        <button
                          type="button"
                          onClick={() => setPreviewAttachment(exp.attachment || null)}
                          className="p-1 rounded-lg text-emerald-700 hover:bg-emerald-50 transition-colors"
                          title="عرض الصورة المرفقة"
                        >
                          <ImageIcon className="w-4 h-4" />
                        </button>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-left">
                      <div className="flex items-center justify-end gap-1">
                        {canManage && (
                          <button
                            onClick={() => onEditExpense(exp)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                            title="تعديل السند"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            onClick={() => onDeleteExpense(exp.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                            title="حذف السند"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Attachment Preview Modal */}
      {previewAttachment && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl overflow-hidden shadow-2xl max-w-2xl w-full border border-slate-200">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <span className="font-bold text-sm">معاينة المرفق</span>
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
                alt="مرفق السند"
                className="max-w-full max-h-[70vh] rounded-lg shadow-sm object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

