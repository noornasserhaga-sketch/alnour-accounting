import React, { useState, useMemo } from 'react';
import { Shield, Clock, User, Filter, Search, Trash2, Calendar, FileText, CheckCircle2, AlertTriangle, ArrowUpDown, FileSpreadsheet } from 'lucide-react';
import { AuditEntry, UserRole } from '../types';
import { ROLE_LABELS } from '../utils/security';
import { downloadCsv, downloadXlsx } from '../utils/exporter';

interface AuditLogViewProps {
  auditLogs: AuditEntry[];
  onClearLogs?: () => void;
  canClear?: boolean;
}

const ACTION_LABELS: Record<string, { label: string; color: string }> = {
  create_invoice: { label: 'إنشاء فاتورة', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  edit_invoice: { label: 'تعديل فاتورة', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  delete_invoice: { label: 'حذف فاتورة', color: 'bg-rose-50 text-rose-700 border-rose-200' },
  create_receipt: { label: 'إصدار سند قبض', color: 'bg-teal-50 text-teal-700 border-teal-200' },
  edit_receipt: { label: 'تعديل سند قبض', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  delete_receipt: { label: 'حذف سند قبض', color: 'bg-rose-50 text-rose-700 border-rose-200' },
  create_client: { label: 'إضافة عميل', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  edit_client: { label: 'تعديل عميل', color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  delete_client: { label: 'حذف عميل', color: 'bg-rose-50 text-rose-700 border-rose-200' },
  archive_client: { label: 'أرشفة عميل', color: 'bg-slate-100 text-slate-700 border-slate-300' },
  create_company: { label: 'إضافة شركة', color: 'bg-purple-50 text-purple-700 border-purple-200' },
  edit_company: { label: 'تعديل شركة', color: 'bg-purple-50 text-purple-700 border-purple-200' },
  delete_company: { label: 'حذف شركة', color: 'bg-rose-50 text-rose-700 border-rose-200' },
  save_settings: { label: 'تعديل إعدادات', color: 'bg-slate-100 text-slate-700 border-slate-200' },
  backup_export: { label: 'تصدير نسخة احتياطية', color: 'bg-sky-50 text-sky-700 border-sky-200' },
  backup_restore: { label: 'استعادة نسخة احتياطية', color: 'bg-orange-50 text-orange-700 border-orange-200' },
  import_pdf: { label: 'استيراد فواتير PDF', color: 'bg-cyan-50 text-cyan-700 border-cyan-200' },
  import_csv: { label: 'استيراد من إكسل', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  create_expense: { label: 'تسجيل سند صرف', color: 'bg-amber-50 text-amber-800 border-amber-200' },
  edit_expense: { label: 'تعديل سند صرف', color: 'bg-yellow-50 text-yellow-800 border-yellow-200' },
  delete_expense: { label: 'حذف سند صرف', color: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export const AuditLogView: React.FC<AuditLogViewProps> = ({ auditLogs, onClearLogs, canClear }) => {
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [userFilter, setUserFilter] = useState('');

  const usersList = useMemo(() => {
    const map = new Map<string, string>();
    auditLogs.forEach((l) => map.set(l.userId, l.userName));
    return Array.from(map.entries());
  }, [auditLogs]);

  const filteredLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      const matchSearch =
        !search ||
        log.details.toLowerCase().includes(search.toLowerCase()) ||
        log.userName.toLowerCase().includes(search.toLowerCase());
      const matchAction = !actionFilter || log.action === actionFilter;
      const matchUser = !userFilter || log.userId === userFilter;
      return matchSearch && matchAction && matchUser;
    });
  }, [auditLogs, search, actionFilter, userFilter]);

  const handleExportCSV = () => {
    const rows = [
      ['التاريخ والوقت', 'المستخدم', 'الدور', 'نوع الإجراء', 'التفاصيل', 'معرف السجل'],
      ...filteredLogs.map((l) => [
        new Date(l.timestamp).toLocaleString('ar-EG'),
        l.userName,
        ROLE_LABELS[l.userRole as UserRole] || l.userRole,
        ACTION_LABELS[l.action]?.label || l.action,
        l.details,
        l.targetId || '-',
      ]),
    ];
    downloadCsv(rows, `سجل_العمليات_والتدقيق_${new Date().toISOString().slice(0, 10)}.csv`);
  };

  const handleExportXlsx = () => {
    const rows: (string | number | null)[][] = [
      ['سجل العمليات والرقابة (Audit Log)'],
      ['تاريخ التصدير', new Date().toISOString().slice(0, 10)],
      ['إجمالي الحركات المسجلة', filteredLogs.length],
      [],
      ['التاريخ والوقت', 'المستخدم', 'الدور', 'نوع الإجراء', 'التفاصيل', 'معرف السجل'],
      ...filteredLogs.map((l) => [
        new Date(l.timestamp).toLocaleString('ar-EG'),
        l.userName,
        ROLE_LABELS[l.userRole as UserRole] || l.userRole,
        ACTION_LABELS[l.action]?.label || l.action,
        l.details,
        l.targetId || '-',
      ]),
    ];
    downloadXlsx([{ name: 'سجل العمليات', rows }], `سجل_العمليات_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Shield className="w-5 h-5 text-emerald-700" />
            <span>سجل الرقابة والعمليات (Audit Log)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            سجل تدقيق غير قابل للتلاعب يوثق كافة حركات الإنشاء والتعديل والحذف والاستعادة واسم المستخدم المنفذ
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportXlsx}
            className="px-3.5 py-2 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg flex items-center gap-1.5 transition-colors"
            title="تصدير السجل إلى Excel"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>تصدير Excel</span>
          </button>
          <button
            onClick={handleExportCSV}
            className="px-3 py-2 text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg flex items-center gap-1.5 transition-colors"
          >
            <FileText className="w-4 h-4" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث في العمليات والتفاصيل..."
            className="w-full pr-9 pl-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
        >
          <option value="">جميع أنواع العمليات</option>
          {Object.entries(ACTION_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>

        <select
          value={userFilter}
          onChange={(e) => setUserFilter(e.target.value)}
          className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
        >
          <option value="">جميع المستخدمين</option>
          {usersList.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">الوقت والتاريخ</th>
                <th className="py-3 px-4">المستخدم</th>
                <th className="py-3 px-4">نوع العملية</th>
                <th className="py-3 px-4">تفاصيل الحركة</th>
                <th className="py-3 px-4">المعرف</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    لا توجد عمليات مسجلة تطابق معايير البحث.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const actionMeta = ACTION_LABELS[log.action] || {
                    label: log.action,
                    color: 'bg-slate-100 text-slate-700 border-slate-200',
                  };
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleString('ar-EG')}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-bold text-slate-800">{log.userName}</div>
                        <div className="text-[10px] text-slate-400">
                          {ROLE_LABELS[log.userRole as UserRole] || log.userRole}
                        </div>
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${actionMeta.color}`}
                        >
                          {actionMeta.label}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 font-medium">{log.details}</td>
                      <td className="py-2.5 px-4 font-mono text-[10px] text-slate-400">
                        {log.targetId ? log.targetId.slice(-8) : '-'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

