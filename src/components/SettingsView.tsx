import React, { useState } from 'react';
import {
  Settings,
  Building,
  Percent,
  Download,
  Upload,
  RotateCcw,
  Trash2,
  Check,
  Save,
  ShieldCheck,
  Folder,
  FolderOpen,
  Cloud,
  RefreshCw,
} from 'lucide-react';
import { AppSettings, Client, IssuingCompany, Invoice, Payment, AppUser } from '../types';
import { UserManagementSection } from './UserManagementSection';
import { requestConfirm } from '../utils/uiRequests';
import { useToast } from './ui/Toast';
import { pickBackupFolder, isDesktop } from '../utils/desktop';
import { useStore } from '../store/StoreContext';
import {
  checkServerHealth,
  getEffectiveServerUrl,
  getEffectiveSupabaseConfig,
  getSyncConfig,
  saveSyncConfig,
  SyncMode,
} from '../utils/remoteSync';

interface SettingsViewProps {
  settings: AppSettings;
  onSaveSettings: (newSettings: AppSettings) => void;
  onResetToDemo: () => void;
  onClearAllData: () => void;
  allData: {
    companies: IssuingCompany[];
    clients: Client[];
    invoices: Invoice[];
    payments: Payment[];
    users?: AppUser[];
  };
  onRestoreData: (restoredData: {
    companies?: IssuingCompany[];
    clients?: Client[];
    invoices?: Invoice[];
    payments?: Payment[];
    settings?: AppSettings;
    users?: AppUser[];
  }) => void;
  users: AppUser[];
  currentUser: AppUser;
  onAddUser: (user: Omit<AppUser, 'id' | 'createdAt'>) => void;
  onUpdateUser: (user: AppUser) => void;
  onDeleteUser: (userId: string) => void;
  onSwitchUser: (user: AppUser) => void;
  /** تصدير نسخة احتياطية (يُنفَّذ من الطبقة العليا) */
  onExportBackup: () => void;
  canManageUsers: boolean;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onSaveSettings,
  onResetToDemo,
  onClearAllData,
  allData,
  onRestoreData,
  users,
  currentUser,
  onAddUser,
  onUpdateUser,
  onDeleteUser,
  onSwitchUser,
  onExportBackup,
  canManageUsers,
}) => {
  const toast = useToast();
  const { syncStatus, lastSyncAt, syncError, syncNow } = useStore();
  const [formData, setFormData] = useState<AppSettings>(settings);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const initialSyncCfg = getSyncConfig();
  const effectiveSb = getEffectiveSupabaseConfig();
  const [syncMode, setSyncMode] = useState<SyncMode>(
    initialSyncCfg.mode === 'auto' && effectiveSb.url ? 'supabase' : initialSyncCfg.mode
  );
  const [supabaseUrl, setSupabaseUrl] = useState(initialSyncCfg.supabaseUrl || effectiveSb.url);
  const [supabaseAnonKey, setSupabaseAnonKey] = useState(
    initialSyncCfg.supabaseAnonKey || effectiveSb.anonKey
  );
  const [serverUrl, setServerUrl] = useState(initialSyncCfg.serverUrl);
  const [syncKey, setSyncKey] = useState(initialSyncCfg.syncKey);
  const [testingSync, setTestingSync] = useState(false);

  const handleSaveAndSync = async () => {
    saveSyncConfig({
      mode: syncMode,
      serverUrl,
      syncKey,
      supabaseUrl,
      supabaseAnonKey,
    });
    setTestingSync(true);
    try {
      if (syncMode === 'supabase') {
        const health = await checkServerHealth(supabaseUrl.trim(), supabaseAnonKey.trim());
        if (!health.ok) {
          toast.error('تعذر الاتصال بـ Supabase', { detail: health.error });
          return;
        }
      } else {
        const targetUrl = serverUrl.trim() || getEffectiveServerUrl();
        if (!targetUrl) {
          toast.info('تم حفظ الإعدادات — أدخل رابط السيرفر أو بيانات Supabase لتفعيل المزامنة.');
          return;
        }
        const health = await checkServerHealth(targetUrl, syncKey.trim());
        if (!health.ok) {
          toast.error('تعذر الاتصال بالسيرفر', { detail: health.error });
          return;
        }
      }
      const res = await syncNow();
      if (res.ok) {
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    } finally {
      setTestingSync(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(formData);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const handleExportBackup = () => {
    onExportBackup();
  };

  const handleSelectCustomBackupFolder = async () => {
    const folder = await pickBackupFolder();
    if (folder) {
      const next = { ...formData, customBackupDir: folder };
      setFormData(next);
      onSaveSettings(next);
      toast.success('تم تعيين مجلد النسخ الاحتياطية المخصص بنجاح!', { detail: folder });
    }
  };

  const handleClearCustomBackupFolder = () => {
    const next = { ...formData, customBackupDir: undefined };
    setFormData(next);
    onSaveSettings(next);
    toast.info('تمت استعادة مسار مجلد النسخ التلقائي الافتراضي للبرنامج.');
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(event.target?.result as string);
      } catch {
        toast.error('الملف غير صالح أو تالف.');
        return;
      }
      const ok = await requestConfirm({
        title: 'استعادة نسخة احتياطية',
        message: 'سيتم استبدال البيانات الحالية ببيانات النسخة المختارة.',
        detail: 'يُنصح بتصدير نسخة من البيانات الحالية أولاً. لا يمكن التراجع عن هذه الخطوة.',
        confirmLabel: 'استعادة',
        danger: true,
      });
      if (!ok) return;
      try {
        onRestoreData(parsed as never);
        const st = (parsed as { settings?: AppSettings })?.settings;
        if (st) {
          setFormData(st);
        }
        toast.success('تمت استعادة النسخة الاحتياطية بنجاح!');
      } catch {
        toast.error('تعذّر استعادة البيانات — الملف غير متوافق.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Page Header */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Settings className="w-5 h-5 text-emerald-700" />
            <span>إعدادات البرنامج والنظام المحاسبي</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            تخصيص بيانات المكتب، نسب الضرائب والعمولات الافتراضية، والنسخ الاحتياطي للبيانات
          </p>
        </div>

        {savedSuccess && (
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200 animate-fade-in">
            <Check className="w-4 h-4" />
            <span>تم حفظ الإعدادات بنجاح!</span>
          </div>
        )}
      </div>

      {/* Section: User Management & Roles (Admin & Cashier) */}
      <UserManagementSection
        users={users}
        currentUser={currentUser}
        onAddUser={onAddUser}
        onUpdateUser={onUpdateUser}
        onDeleteUser={onDeleteUser}
        onSwitchUser={onSwitchUser}
      />

      {/* Main Settings Form */}
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Business Identity */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2 pb-2 border-b border-slate-100">
            <Building className="w-4 h-4 text-emerald-700" />
            <span>بيانات المكتب / المنشأة (تظهر في الترويسة وسندات القبض والكشوفات)</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                اسم المكتب / التاجر
              </label>
              <input
                type="text"
                required
                value={formData.businessName}
                onChange={(e) => setFormData({ ...formData, businessName: e.target.value })}
                placeholder="مثال: مكتب الأمانة للمحاسبة والتوريدات"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                رقم الهاتف / الواتساب
              </label>
              <input
                type="text"
                required
                value={formData.businessPhone}
                onChange={(e) => setFormData({ ...formData, businessPhone: e.target.value })}
                placeholder="مثال: 01001234567"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 font-mono"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">
                العنوان والمدينة
              </label>
              <input
                type="text"
                value={formData.businessAddress}
                onChange={(e) => setFormData({ ...formData, businessAddress: e.target.value })}
                placeholder="مثال: القاهرة - التجمع الخامس"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Financial Defaults */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2 pb-2 border-b border-slate-100">
            <Percent className="w-4 h-4 text-emerald-700" />
            <span>المعايير والنسب المالية الافتراضية</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                نسبة ضريبة القيمة المضافة الافتراضية %
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                required
                value={formData.defaultTaxRate}
                onChange={(e) => setFormData({ ...formData, defaultTaxRate: parseFloat(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 font-mono tabular-nums"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                افتراضي مصر 14%
              </span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                نسبة العمولة الافتراضية قبل الضريبة %
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                required
                value={formData.defaultCommissionRate}
                onChange={(e) => setFormData({ ...formData, defaultCommissionRate: parseFloat(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 font-mono tabular-nums"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                تطبق تلقائياً عند إضافة عملاء جدد
              </span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                العملة
              </label>
              <input
                type="text"
                required
                value={formData.currency}
                onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 font-mono"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="py-2.5 px-6 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-2 shadow-sm"
            >
              <Save className="w-4 h-4" />
              <span>حفظ الإعدادات</span>
            </button>
          </div>
        </div>
      </form>

      {/* Section 3: Data Management & Backup */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2 pb-2 border-b border-slate-100">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          <span>النسخ الاحتياطي وإدارة بيانات البرنامج</span>
        </h3>

        <p className="text-xs text-slate-500">
          يمكنك حفظ نسخة احتياطية كاملة من جميع فواتيرك وعملائك وسندات القبض لاستعادتها في أي وقت أو نقلها لجهاز آخر:
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            onClick={handleExportBackup}
            className="p-4 border border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 rounded-xl text-right transition-colors flex items-center justify-between"
          >
            <div>
              <div className="font-bold text-xs text-emerald-950 flex items-center gap-1.5">
                <Download className="w-4 h-4 text-emerald-700" />
                <span>تصدير نسخة احتياطية (JSON)</span>
              </div>
              <div className="text-[11px] text-emerald-800 mt-1">
                تحميل جميع الفواتير والعملاء وسندات القبض في ملف واحد
              </div>
            </div>
          </button>

          <label className="p-4 border border-slate-200 bg-slate-50 hover:bg-slate-100 rounded-xl text-right transition-colors flex items-center justify-between cursor-pointer">
            <div>
              <div className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                <Upload className="w-4 h-4 text-slate-700" />
                <span>استيراد نسخة احتياطية</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                استرجاع ملف نسخة احتياطية محفوظ مسبقاً
              </div>
            </div>
            <input
              type="file"
              accept=".json"
              onChange={handleImportBackup}
              className="hidden"
            />
          </label>
        </div>

        {/* Custom Backup Directory (Electron Desktop) */}
        {isDesktop() && (
          <div className="p-4 border border-blue-200 bg-blue-50/40 rounded-xl space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="font-bold text-xs text-blue-950 flex items-center gap-1.5">
                  <FolderOpen className="w-4 h-4 text-blue-700" />
                  <span>مجلد النسخ الاحتياطي التلقائي المخصص (Google Drive / قرص خارجي)</span>
                </div>
                <div className="text-[11px] text-blue-800 mt-1">
                  {formData.customBackupDir ? (
                    <span className="font-mono text-slate-800 dir-ltr inline-block bg-white px-2 py-0.5 rounded border border-blue-200">
                      {formData.customBackupDir}
                    </span>
                  ) : (
                    'المسار الافتراضي: مجلد بيانات البرنامج الداخلي (backups)'
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectCustomBackupFolder}
                  className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold transition-colors shadow-2xs"
                >
                  {formData.customBackupDir ? 'تغيير المجلد' : 'اختيار مجلد خارجي'}
                </button>
                {formData.customBackupDir && (
                  <button
                    type="button"
                    onClick={handleClearCustomBackupFolder}
                    className="px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-800 bg-white border border-slate-200 rounded-lg"
                  >
                    استعادة الافتراضي
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Multi-Device Server & Database Sync */}
        <div className="p-4 border border-emerald-200 bg-emerald-50/40 rounded-xl space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="font-bold text-xs text-emerald-950 flex items-center gap-1.5">
                <Cloud className="w-4 h-4 text-emerald-700" />
                <span>الربط بقاعدة البيانات المشتركة (الموبايل + الويب + الديسكتوب)</span>
              </div>
              <p className="text-[11px] text-emerald-800 mt-0.5">
                {isDesktop()
                  ? 'أدخل رابط السيرفر المرفوع عليه البرنامج لمزامنة الفواتير والعملاء لحظياً مع الويب والموبايل.'
                  : 'عند فتح الموقع من نفس السيرفر يتم الربط تلقائياً، أو يمكنك إدخال رابط سيرفر خارجي مخصص.'}
              </p>
            </div>
            <span
              className={`text-[11px] font-bold px-2.5 py-1 rounded-full border self-start sm:self-auto ${
                syncStatus === 'connected'
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                  : syncStatus === 'error'
                  ? 'bg-rose-100 text-rose-700 border-rose-300'
                  : 'bg-slate-100 text-slate-600 border-slate-300'
              }`}
            >
              {syncStatus === 'connected'
                ? 'متصل بقاعدة البيانات'
                : syncStatus === 'syncing'
                ? 'جاري المزامنة...'
                : syncStatus === 'error'
                ? 'تعذر الاتصال'
                : 'وضع محلي فقط'}
            </span>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              onClick={() => setSyncMode('supabase')}
              className={`px-3 py-1.5 rounded-lg font-bold border transition-colors ${
                syncMode === 'supabase' || (syncMode === 'auto' && !!supabaseUrl)
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              Supabase مباشرة (GitHub Pages / Vercel)
            </button>
            <button
              type="button"
              onClick={() => setSyncMode('server')}
              className={`px-3 py-1.5 rounded-lg font-bold border transition-colors ${
                syncMode === 'server'
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              خادم Node.js مخصص (server.mjs)
            </button>
          </div>

          {syncMode === 'supabase' || (syncMode === 'auto' && !!supabaseUrl) ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  رابط مشروع Supabase (Project URL)
                </label>
                <input
                  type="url"
                  dir="ltr"
                  value={supabaseUrl}
                  onChange={(e) => setSupabaseUrl(e.target.value)}
                  placeholder="https://xxxxxxxxxxxx.supabase.co"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white font-mono focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  مفتاح Supabase (anon / public key)
                </label>
                <input
                  type="password"
                  dir="ltr"
                  value={supabaseAnonKey}
                  onChange={(e) => setSupabaseAnonKey(e.target.value)}
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white font-mono focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  رابط السيرفر (Server URL)
                </label>
                <input
                  type="url"
                  dir="ltr"
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  placeholder={isDesktop() ? 'https://your-domain.com' : window.location.origin}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white font-mono focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  مفتاح المزامنة (اختياري — API_SYNC_KEY)
                </label>
                <input
                  type="password"
                  dir="ltr"
                  value={syncKey}
                  onChange={(e) => setSyncKey(e.target.value)}
                  placeholder="اتركه فارغاً إذا لم تضبطه في .env"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white font-mono focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="text-[11px] text-slate-600">
              {syncError ? (
                <span className="text-rose-700 font-semibold">{syncError}</span>
              ) : lastSyncAt ? (
                <span>آخر مزامنة ناجحة: {new Date(lastSyncAt).toLocaleString('ar-EG')}</span>
              ) : (
                <span>يعمل الآن على التخزين المحلي حتى يتم الاتصال بالسيرفر</span>
              )}
            </div>
            <button
              type="button"
              disabled={testingSync}
              onClick={handleSaveAndSync}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${testingSync ? 'animate-spin' : ''}`} />
              <span>{testingSync ? 'جاري الاتصال...' : 'حفظ الاتصال ومزامنة الآن'}</span>
            </button>
          </div>
        </div>

        {/* Danger Zone */}
        <div className="pt-4 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onResetToDemo}
            className="py-2 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>استعادة البيانات التجريبية الأولية</span>
          </button>

          <button
            type="button"
            onClick={onClearAllData}
            className="py-2 px-3 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>تصفير ومسح كافة البيانات للبدء من الصفر</span>
          </button>
        </div>
      </div>
    </div>
  );
};
