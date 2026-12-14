import React, { useRef } from 'react';
import {
  Shield,
  UserCheck,
  User,
  UploadCloud,
  Lock,
  PlusCircle,
  FilePlus2,
  Receipt,
  Users,
  Building2,
  Wallet,
  CalendarDays,
  BookOpen,
  Landmark,
  History,
  LayoutDashboard,
  Settings,
  TrendingDown,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  RefreshCw,
} from 'lucide-react';
import { AppUser } from '../types';
import { can, ROLE_LABELS } from '../utils/security';
import { TabKey } from '../App';
import { SyncStatus } from '../store/StoreContext';

interface NavItem {
  key: TabKey;
  label: string;
  icon: React.ReactNode;
  visible: boolean;
}

interface HeaderProps {
  currentTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
  onOpenNewInvoice: () => void;
  currentUser: AppUser;
  onOpenSwitchUser: () => void;
  onOpenPdfImport?: () => void;
  onLock: () => void;
  businessName?: string;
  syncStatus?: SyncStatus;
  onSyncNow?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  onSelectTab,
  onOpenNewInvoice,
  currentUser,
  onOpenSwitchUser,
  onOpenPdfImport,
  onLock,
  businessName,
  syncStatus = 'local',
  onSyncNow,
}) => {
  const navScrollRef = useRef<HTMLDivElement>(null);

  const scrollNav = (direction: 'left' | 'right') => {
    if (!navScrollRef.current) return;
    const amount = direction === 'left' ? -220 : 220;
    navScrollRef.current.scrollBy({ left: amount, behavior: 'smooth' });
  };

  const nav: NavItem[] = [
    {
      key: 'new-invoice',
      label: 'تسجيل فاتورة جديدة',
      icon: <FilePlus2 className="w-3.5 h-3.5 shrink-0" />,
      visible: can(currentUser, 'canRegisterInvoices'),
    },
    {
      key: 'invoices',
      label: 'سجل الفواتير',
      icon: <Receipt className="w-3.5 h-3.5 shrink-0" />,
      visible: can(currentUser, 'canRegisterInvoices') || can(currentUser, 'canViewReports'),
    },
    {
      key: 'clients',
      label: 'العملاء',
      icon: <Users className="w-3.5 h-3.5 shrink-0" />,
      visible: can(currentUser, 'canManageClients') || can(currentUser, 'canViewReports'),
    },
    {
      key: 'companies',
      label: 'الشركات',
      icon: <Building2 className="w-3.5 h-3.5 shrink-0" />,
      visible: can(currentUser, 'canManageCompanies') || can(currentUser, 'canViewReports'),
    },
    {
      key: 'receipts',
      label: 'سند قبض',
      icon: <Wallet className="w-3.5 h-3.5 shrink-0" />,
      visible: can(currentUser, 'canIssueReceipts'),
    },
    {
      key: 'expenses',
      label: 'سند صرف',
      icon: <TrendingDown className="w-3.5 h-3.5 shrink-0" />,
      visible: can(currentUser, 'canManageExpenses') || can(currentUser, 'canViewReports'),
    },
    {
      key: 'claims',
      label: 'الكشوفات الشهرية',
      icon: <CalendarDays className="w-3.5 h-3.5 shrink-0" />,
      visible: can(currentUser, 'canViewReports') || can(currentUser, 'canIssueReceipts'),
    },
    {
      key: 'statement',
      label: 'كشف حساب',
      icon: <BookOpen className="w-3.5 h-3.5 shrink-0" />,
      visible: can(currentUser, 'canViewReports'),
    },
    {
      key: 'tax-report',
      label: 'إقرار الضريبة',
      icon: <Landmark className="w-3.5 h-3.5 shrink-0" />,
      visible: can(currentUser, 'canViewReports'),
    },
    {
      key: 'audit-log',
      label: 'سجل العمليات',
      icon: <History className="w-3.5 h-3.5 shrink-0" />,
      visible: can(currentUser, 'canViewReports'),
    },
    {
      key: 'dashboard',
      label: 'لوحة المتابعة',
      icon: <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />,
      visible: true,
    },
    {
      key: 'settings',
      label: 'الإعدادات',
      icon: <Settings className="w-3.5 h-3.5 shrink-0" />,
      visible: can(currentUser, 'canEditSettings'),
    },
  ];

  const visibleNav = nav.filter((n) => n.visible);

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200/90 shadow-2xs no-print select-none">
      {/* ----------------- المستوى الأول: الهوية والأدوات الرئيسية ----------------- */}
      <div className="bg-white">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3 h-14">
            {/* الشعار واسم البرنامج */}
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onSelectTab('dashboard')}
                className="flex items-center gap-2.5 text-right group focus:outline-hidden"
                title="الانتقال إلى لوحة المتابعة"
              >
                <div className="relative">
                  <img
                    src="/assets/aistudio/1793569829419_8167d103.jpg"
                    alt="النور للحسابات"
                    className="w-9 h-9 rounded-lg object-cover shadow-2xs border border-emerald-800/20 group-hover:scale-105 transition-transform"
                  />
                  <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full"></span>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-black text-sm sm:text-base text-slate-900 group-hover:text-emerald-700 transition-colors leading-tight">
                      النور لحسابات الضرائب
                    </span>
                    <span className="hidden md:inline-flex text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/70">
                      مصلحة الضرائب المصرية
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 font-medium leading-tight">
                    {businessName || 'منظومة حسابات وإقرارات الضرائب'}
                  </div>
                </div>
              </button>
            </div>

            {/* الأزرار العلوية ومربع المستخدم */}
            <div className="flex items-center gap-2 shrink-0">
              {/* زر سريع لتسجيل فاتورة جديدة */}
              {can(currentUser, 'canRegisterInvoices') && (
                <button
                  type="button"
                  onClick={onOpenNewInvoice}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs transition-all shadow-2xs hover:shadow-xs"
                  title="تسجيل فاتورة جديدة فوراً"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">فاتورة جديدة</span>
                </button>
              )}

              {/* زر استيراد PDF */}
              {onOpenPdfImport && (
                <button
                  type="button"
                  onClick={onOpenPdfImport}
                  className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-xs transition-all shadow-2xs"
                  title="استيراد فواتير سابقة من ملفات PDF لمنظومة الضرائب المصرية"
                >
                  <UploadCloud className="w-3.5 h-3.5 text-emerald-700" />
                  <span className="hidden md:inline">استيراد PDF</span>
                </button>
              )}

              {/* مؤشر المزامنة مع قاعدة البيانات */}
              {onSyncNow && (
                <button
                  type="button"
                  onClick={onSyncNow}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-colors shadow-2xs ${
                    syncStatus === 'connected'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                      : syncStatus === 'syncing'
                      ? 'bg-sky-50 border-sky-200 text-sky-800'
                      : syncStatus === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                  title={
                    syncStatus === 'connected'
                      ? 'متصل بقاعدة البيانات المشتركة — اضغط للمزامنة الآن'
                      : syncStatus === 'syncing'
                      ? 'جاري المزامنة مع السيرفر...'
                      : syncStatus === 'error'
                      ? 'تعذر الاتصال بالسيرفر — اضغط لإعادة المحاولة'
                      : 'وضع محلي — اضبط رابط السيرفر من الإعدادات للمزامنة بين الأجهزة'
                  }
                >
                  {syncStatus === 'syncing' ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-600" />
                  ) : syncStatus === 'connected' ? (
                    <Cloud className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <CloudOff className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  <span className="hidden xl:inline">
                    {syncStatus === 'connected'
                      ? 'متصل بقاعدة البيانات'
                      : syncStatus === 'syncing'
                      ? 'جاري المزامنة'
                      : syncStatus === 'error'
                      ? 'خطأ مزامنة'
                      : 'حفظ محلي'}
                  </span>
                </button>
              )}

              {/* زر قفل البرنامج */}
              <button
                type="button"
                onClick={onLock}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs transition-colors shadow-2xs"
                title="قفل البرنامج فوراً (Ctrl+L)"
              >
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                <span className="hidden lg:inline">قفل</span>
              </button>

              {/* زر تبديل المستخدم */}
              <button
                type="button"
                onClick={onOpenSwitchUser}
                className="flex items-center gap-2 pr-1.5 pl-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 transition-colors text-right shadow-2xs"
                title="تبديل المستخدم الحالي"
              >
                <div
                  className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                    currentUser.role === 'admin'
                      ? 'bg-emerald-800 text-emerald-100'
                      : currentUser.role === 'cashier'
                      ? 'bg-blue-800 text-blue-100'
                      : 'bg-purple-800 text-purple-100'
                  }`}
                >
                  {currentUser.role === 'admin' ? (
                    <Shield className="w-4 h-4" />
                  ) : currentUser.role === 'cashier' ? (
                    <UserCheck className="w-4 h-4" />
                  ) : (
                    <User className="w-4 h-4" />
                  )}
                </div>
                <div className="hidden sm:block text-right">
                  <div className="text-xs font-bold text-slate-900 leading-tight">
                    {currentUser.name}
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium">
                    {ROLE_LABELS[currentUser.role]} • تبديل
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ----------------- المستوى الثاني: شريط التبويبات والشاشات ----------------- */}
      <div className="bg-slate-50/90 border-t border-slate-200/70 backdrop-blur-xs">
        <div className="max-w-7xl mx-auto px-2 sm:px-4 lg:px-8">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollNav('right')}
              className="hidden lg:flex p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 shrink-0 transition-colors"
              title="تمرير لليمين"
              aria-label="تمرير لليمين"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <nav
              ref={navScrollRef}
              className="flex items-center gap-1 sm:gap-1.5 py-1.5 overflow-x-auto no-scrollbar scroll-smooth flex-1"
            >
              {visibleNav.map((n) => {
                const active = currentTab === n.key;
                return (
                  <button
                    key={n.key}
                    type="button"
                    onClick={() => onSelectTab(n.key)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all shrink-0 select-none ${
                      active
                        ? 'bg-emerald-700 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white hover:shadow-2xs border border-transparent hover:border-slate-200/70'
                    }`}
                  >
                    <span className={active ? 'text-white' : 'text-slate-400'}>
                      {n.icon}
                    </span>
                    <span>{n.label}</span>
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={() => scrollNav('left')}
              className="hidden lg:flex p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 shrink-0 transition-colors"
              title="تمرير لليسار"
              aria-label="تمرير لليسار"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
