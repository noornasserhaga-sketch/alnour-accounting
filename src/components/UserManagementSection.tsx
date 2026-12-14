import React, { useState } from 'react';
import {
  Users,
  Shield,
  UserCheck,
  User,
  Plus,
  KeyRound,
  Edit2,
  Trash2,
  CheckCircle2,
  X,
  Lock,
  Unlock,
  ShieldAlert,
} from 'lucide-react';
import { AppUser, UserRole, UserPermissions } from '../types';
import { DEFAULT_PERMISSIONS_BY_ROLE, PERMISSION_LABELS } from '../utils/security';
import { requestConfirm } from '../utils/uiRequests';
import { useToast } from './ui/Toast';

interface UserManagementSectionProps {
  users: AppUser[];
  currentUser: AppUser;
  onAddUser: (user: Omit<AppUser, 'id' | 'createdAt'>) => Promise<void> | void;
  onUpdateUser: (user: AppUser) => Promise<void> | void;
  onDeleteUser: (userId: string) => void;
  onSwitchUser: (user: AppUser) => void;
}

// مصدر واحد للصلاحيات الافتراضية (utils/security.ts)

export const UserManagementSection: React.FC<UserManagementSectionProps> = ({
  users,
  currentUser,
  onAddUser,
  onUpdateUser,
  onDeleteUser,
  onSwitchUser,
}) => {
  const toast = useToast();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [role, setRole] = useState<UserRole>('cashier');
  const [permissions, setPermissions] = useState<UserPermissions>(DEFAULT_PERMISSIONS_BY_ROLE.cashier);
  const [isActive, setIsActive] = useState(true);

  const handleOpenAdd = () => {
    setEditingUser(null);
    setName('');
    setUsername('');
    setPin('1234');
    setRole('cashier');
    setPermissions(DEFAULT_PERMISSIONS_BY_ROLE.cashier);
    setIsActive(true);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (user: AppUser) => {
    setEditingUser(user);
    setName(user.name);
    setUsername(user.username);
    // لا نعرض الرمز المشفّر في الحقل: فارغ = الإبقاء على الرمز الحالي كما هو
    setPin('');
    setRole(user.role);
    setPermissions(user.permissions);
    setIsActive(user.isActive);
    setIsModalOpen(true);
  };

  const handleRoleChange = (newRole: UserRole) => {
    setRole(newRole);
    setPermissions(DEFAULT_PERMISSIONS_BY_ROLE[newRole]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !username.trim()) {
      toast.warning('يرجى ملء الاسم واسم المستخدم');
      return;
    }

    if (editingUser) {
      onUpdateUser({
        ...editingUser,
        name: name.trim(),
        username: username.trim().toLowerCase(),
        // ترك الحقل فارغاً يعني "الاحتفاظ بالرمز الحالي" — إدخال رقم جديد يعيد تشفيره
        pin: pin.trim() || editingUser.pin,
        role,
        permissions,
        isActive,
      });
    } else {
      onAddUser({
        name: name.trim(),
        username: username.trim().toLowerCase(),
        pin: pin.trim() || '1234',
        role,
        permissions,
        isActive,
      });
    }

    setIsModalOpen(false);
  };

  const getRoleBadge = (userRole: UserRole) => {
    switch (userRole) {
      case 'admin':
        return {
          label: 'مدير عام (أدمن)',
          bg: 'bg-emerald-100 text-emerald-800 border-emerald-200',
          icon: Shield,
        };
      case 'cashier':
        return {
          label: 'كاشير',
          bg: 'bg-blue-100 text-blue-800 border-blue-200',
          icon: UserCheck,
        };
      case 'accountant':
        return {
          label: 'محاسب',
          bg: 'bg-purple-100 text-purple-800 border-purple-200',
          icon: User,
        };
    }
  };

  return (
    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-5">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-3 border-b border-slate-100">
        <div>
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-700" />
            <span>نظام إدارة المستخدمين والصلاحيات (الأدمن / الكاشير)</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            تحديد من يمكنه تسجيل الفواتير وسندات القبض، مع عزل صلاحيات الإعدادات والحذف لكبار المدراء فقط
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="py-2 px-3.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة مستخدم جديد</span>
        </button>
      </div>

      {/* Users List Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {users.map((u) => {
          const roleBadge = getRoleBadge(u.role);
          const Icon = roleBadge.icon;
          const isCurrent = u.id === currentUser.id;

          return (
            <div
              key={u.id}
              className={`p-4 rounded-xl border transition-all ${
                isCurrent
                  ? 'bg-emerald-50/40 border-emerald-300 ring-2 ring-emerald-500/20'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                      u.role === 'admin'
                        ? 'bg-emerald-800 text-emerald-200'
                        : u.role === 'cashier'
                        ? 'bg-blue-800 text-blue-200'
                        : 'bg-purple-800 text-purple-200'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-bold text-sm text-slate-900 flex items-center gap-2">
                      <span>{u.name}</span>
                      {isCurrent && (
                        <span className="text-[10px] bg-emerald-600 text-white px-2 py-0.5 rounded-full font-bold">
                          المسجل حالياً
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 font-mono flex items-center gap-2 mt-0.5">
                      <span>@{u.username}</span>
                      <span>•</span>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {u.pin ? 'رمز محفوظ (مشفّر)' : 'بدون رمز'}
                      </span>
                    </div>
                  </div>
                </div>

                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${roleBadge.bg}`}
                >
                  {roleBadge.label}
                </span>
              </div>

              {/* Permissions Pills */}
              <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap gap-1.5 text-[11px]">
                {u.permissions.canRegisterInvoices && (
                  <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-medium">
                    تسجيل فواتير
                  </span>
                )}
                {u.permissions.canIssueReceipts && (
                  <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-medium">
                    سندات قبض
                  </span>
                )}
                {u.permissions.canManageClients && (
                  <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-medium">
                    العملاء
                  </span>
                )}
                {u.permissions.canEditSettings && (
                  <span className="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded font-bold">
                    إعدادات النظام
                  </span>
                )}
                {u.permissions.canDeleteRecords && (
                  <span className="bg-rose-50 text-rose-800 border border-rose-200 px-2 py-0.5 rounded font-bold">
                    صلاحية الحذف
                  </span>
                )}
              </div>

              {/* Actions Footer */}
              <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
                <div>
                  {!isCurrent && (
                    <button
                      type="button"
                      onClick={() => onSwitchUser(u)}
                      className="text-emerald-700 hover:text-emerald-900 font-bold flex items-center gap-1"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>التبديل لهذا الحساب</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(u)}
                    className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
                    title="تعديل المستخدم"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>

                  {u.id !== 'user-admin' && (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await requestConfirm({
                          title: 'حذف مستخدم',
                          message: `هل أنت متأكد من حذف المستخدم «${u.name}»؟`,
                          detail: 'لن يستطيع الدخول للبرنامج بعد ذلك. سجلاته السابقة تبقى محفوظة.',
                          confirmLabel: 'حذف',
                          danger: true,
                        });
                        if (ok) onDeleteUser(u.id);
                      }}
                      className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                      title="حذف المستخدم"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit User Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in no-print">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-900 text-white p-5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-700/60 rounded-lg">
                  <Users className="w-5 h-5 text-emerald-300" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-white">
                    {editingUser ? 'تعديل بيانات المستخدم' : 'إضافة مستخدم جديد للنظام'}
                  </h3>
                  <p className="text-xs text-slate-300">
                    تحديد دور الموظف (أدمن أو كاشير) ورمز الـ PIN والصلاحيات
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    اسم الموظف / المستخدم <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="مثال: محمد علي (كاشير الوردية)"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    اسم الدخول (Username) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="مثال: cashier2"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    الدور الوظيفي <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={role}
                    onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                    className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 bg-white"
                  >
                    <option value="admin">مدير عام (أدمن - كافة الصلاحيات)</option>
                    <option value="cashier">كاشير (فواتير + سندات قبض)</option>
                    <option value="accountant">محاسب (فواتير + عملاء + تقارير)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    رمز PIN السريع (4 أرقام){' '}
                    {!editingUser && <span className="text-rose-500">*</span>}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required={!editingUser}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder={editingUser ? 'اتركه فارغاً للإبقاء على الرمز الحالي' : '1234'}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 font-mono font-bold tracking-wider"
                  />
                  {editingUser && (
                    <p className="text-[10px] text-slate-500 mt-1">
                      الرمز محفوظ مشفّراً — أدخل رقماً جديداً فقط إذا أردت تغييره.
                    </p>
                  )}
                </div>
              </div>

              {/* Permissions Checklist */}
              <div className="pt-2">
                <label className="block text-xs font-bold text-slate-800 mb-2">
                  الصلاحيات التفصيلية:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={permissions.canRegisterInvoices}
                      onChange={(e) =>
                        setPermissions({ ...permissions, canRegisterInvoices: e.target.checked })
                      }
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>تسجيل فواتير جديدة</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={permissions.canIssueReceipts}
                      onChange={(e) =>
                        setPermissions({ ...permissions, canIssueReceipts: e.target.checked })
                      }
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>إصدار سندات قبض وتحصيل</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={permissions.canManageClients}
                      onChange={(e) =>
                        setPermissions({ ...permissions, canManageClients: e.target.checked })
                      }
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>إضافة وتعديل العملاء</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={permissions.canManageCompanies}
                      onChange={(e) =>
                        setPermissions({ ...permissions, canManageCompanies: e.target.checked })
                      }
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>إدارة الشركات المصدرة</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={permissions.canViewReports}
                      onChange={(e) =>
                        setPermissions({ ...permissions, canViewReports: e.target.checked })
                      }
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>عرض التقارير وكشوف الحساب</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-amber-900">
                    <input
                      type="checkbox"
                      checked={permissions.canEditSettings}
                      onChange={(e) =>
                        setPermissions({ ...permissions, canEditSettings: e.target.checked })
                      }
                      className="rounded text-amber-600 focus:ring-amber-500"
                    />
                    <span>تعديل إعدادات البرنامج</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-rose-900">
                    <input
                      type="checkbox"
                      checked={permissions.canDeleteRecords}
                      onChange={(e) =>
                        setPermissions({ ...permissions, canDeleteRecords: e.target.checked })
                      }
                      className="rounded text-rose-600 focus:ring-rose-500"
                    />
                    <span>حذف الفواتير وسندات القبض</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors shadow-xs"
                >
                  {editingUser ? 'حفظ التعديلات' : 'إضافة المستخدم'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
