import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  INITIAL_CLIENTS,
  INITIAL_COMPANIES,
  INITIAL_INVOICES,
  INITIAL_PAYMENTS,
  INITIAL_SETTINGS,
  INITIAL_USERS,
} from '../data/initialData';
import { AppSettings, AppUser, Client, Invoice, IssuingCompany, Payment, Expense, AuditAction, AuditEntry } from '../types';
import { syncAllInvoices } from '../utils/ledger';
import { hashPin, isHashed } from '../utils/security';
import { saveBackupFile } from '../utils/desktop';
import { loadPersistent, savePersistent, requestPersistentStorage } from '../utils/storageDb';
import {
  checkServerHealth,
  fetchRemoteStatus,
  fetchRemoteStore,
  getEffectiveServerUrl,
  pushRemoteBulk,
  pushRemoteKey,
} from '../utils/remoteSync';

const KEYS = {
  companies: 'app_companies',
  clients: 'app_clients',
  invoices: 'app_invoices',
  payments: 'app_payments',
  settings: 'app_settings',
  users: 'app_users',
  currentUser: 'app_current_user',
  autoBackup: 'app_last_autobackup',
  locked: 'app_locked',
  backupIndex: 'app_backup_index',
  auditLogs: 'app_audit_logs',
  expenses: 'app_expenses',
};

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn('تعذر حفظ البيانات', key, e);
  }
}

export interface BackupPayload {
  version: string;
  exportedAt: string;
  settings: AppSettings;
  users: AppUser[];
  companies: IssuingCompany[];
  clients: Client[];
  invoices: Invoice[];
  payments: Payment[];
  expenses?: Expense[];
  auditLogs?: AuditEntry[];
}

export type SyncStatus = 'local' | 'syncing' | 'connected' | 'error';

export interface Store {
  companies: IssuingCompany[];
  clients: Client[];
  invoices: Invoice[];
  payments: Payment[];
  expenses: Expense[];
  settings: AppSettings;
  users: AppUser[];
  currentUser: AppUser | null;
  isLocked: boolean;
  auditLogs: AuditEntry[];
}

interface StoreApi extends Store {
  syncStatus: SyncStatus;
  lastSyncAt: string | null;
  syncError: string | null;
  syncNow: () => Promise<{ ok: boolean; message: string }>;
  /* invoices */
  saveInvoice: (data: Omit<Invoice, 'id' | 'createdAt'>, editingId?: string) => Invoice;
  deleteInvoice: (id: string) => Invoice | null;
  restoreInvoice: (inv: Invoice, index?: number) => void;

  /* payments */
  savePayment: (data: Omit<Payment, 'id'>, editingId?: string) => Payment;
  deletePayment: (id: string) => Payment | null;
  restorePayment: (p: Payment, index?: number) => void;

  /* expenses */
  saveExpense: (data: Omit<Expense, 'id'>, editingId?: string) => Expense;
  deleteExpense: (id: string) => Expense | null;
  restoreExpense: (exp: Expense, index?: number) => void;

  /* clients */
  addClient: (data: Omit<Client, 'id' | 'createdAt'>) => string;
  updateClient: (client: Client) => void;
  deleteClient: (id: string) => { deleted: { invoices: Invoice[]; payments: Payment[] }; client: Client } | null;
  restoreClient: (client: Client, invoices?: Invoice[], payments?: Payment[]) => void;
  setClientArchived: (id: string, archived: boolean) => void;

  /* companies */
  addCompany: (data: Omit<IssuingCompany, 'id'>) => string;
  updateCompany: (company: IssuingCompany) => void;
  deleteCompany: (id: string) => { company: IssuingCompany; index: number } | null;
  restoreCompany: (company: IssuingCompany, index?: number) => void;

  /* settings & users */
  saveSettings: (settings: AppSettings) => void;
  addUser: (data: Omit<AppUser, 'id' | 'createdAt'>) => Promise<void>;
  updateUser: (user: AppUser) => Promise<void>;
  deleteUser: (userId: string) => void;
  switchUser: (user: AppUser) => void;
  lock: () => void;
  unlock: (user: AppUser) => void;

  /* audit log */
  logAudit: (action: AuditAction, details: string, targetId?: string) => void;
  clearAuditLogs: () => void;

  /* danger zone */
  resetToDemo: () => void;
  clearAllData: () => void;
  exportBackup: () => BackupPayload;
  importBackup: (data: Partial<BackupPayload>) => void;
  autoBackup: () => Promise<void>;
}

const StoreContext = createContext<StoreApi | null>(null);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [companies, setCompanies] = useState<IssuingCompany[]>(() => load(KEYS.companies, INITIAL_COMPANIES));
  const [clients, setClients] = useState<Client[]>(() => load(KEYS.clients, INITIAL_CLIENTS));
  const [invoices, setInvoices] = useState<Invoice[]>(() => load(KEYS.invoices, INITIAL_INVOICES));
  const [payments, setPayments] = useState<Payment[]>(() => load(KEYS.payments, INITIAL_PAYMENTS));
  const [expenses, setExpenses] = useState<Expense[]>(() => load(KEYS.expenses, []));
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>(() => load(KEYS.auditLogs, []));
  const [settings, setSettings] = useState<AppSettings>(() => {
    const s = load<AppSettings>(KEYS.settings, INITIAL_SETTINGS);
    if (!s.businessName || s.businessName === 'مكتب المحاسبة ووساطة الفواتير التجارية') {
      return { ...s, businessName: 'النور للحسابات' };
    }
    return s;
  });
  const [users, setUsers] = useState<AppUser[]>(() => load(KEYS.users, INITIAL_USERS));
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => load(KEYS.currentUser, INITIAL_USERS[0]));
  const [isHydrated, setIsHydrated] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const remoteRevisions = useRef<Record<string, number>>({});
  const skipNextPushKeys = useRef<Set<string>>(new Set());
  const syncEnabledRef = useRef<boolean>(false);
  /**
   * القفل: تُحفظ الحالة حتى لا يستطيع أحد تجاوز شاشة الدخول بإعادة تحميل الصفحة.
   * عند أول تشغيل (لا يوجد مستخدم محفوظ) أو وجود رمز PIN نفتح الشاشة تلقائياً.
   */
  const [isLocked, setIsLocked] = useState<boolean>(() => {
    if (localStorage.getItem(KEYS.locked) === '1') return true;
    const hadUser = !!localStorage.getItem(KEYS.currentUser);
    const u = load<AppUser | null>(KEYS.currentUser, null);
    return !hadUser || !!u?.pin;
  });

  /* ---------- التحميل من IndexedDB + الترحيل التلقائي + تشفير PIN ---------- */
  const migrated = useRef(false);
  useEffect(() => {
    if (migrated.current) return;
    migrated.current = true;

    (async () => {
      try {
        void requestPersistentStorage();
        const [
          dbCompanies,
          dbClients,
          dbInvoices,
          dbPayments,
          dbExpenses,
          dbAuditLogs,
          dbSettings,
          dbUsers,
          dbCurrentUser,
        ] = await Promise.all([
          loadPersistent<IssuingCompany[]>(KEYS.companies, INITIAL_COMPANIES),
          loadPersistent<Client[]>(KEYS.clients, INITIAL_CLIENTS),
          loadPersistent<Invoice[]>(KEYS.invoices, INITIAL_INVOICES),
          loadPersistent<Payment[]>(KEYS.payments, INITIAL_PAYMENTS),
          loadPersistent<Expense[]>(KEYS.expenses, []),
          loadPersistent<AuditEntry[]>(KEYS.auditLogs, []),
          loadPersistent<AppSettings>(KEYS.settings, INITIAL_SETTINGS),
          loadPersistent<AppUser[]>(KEYS.users, INITIAL_USERS),
          loadPersistent<AppUser | null>(KEYS.currentUser, INITIAL_USERS[0]),
        ]);

        const normalizedSettings =
          !dbSettings.businessName || dbSettings.businessName === 'مكتب المحاسبة ووساطة الفواتير التجارية'
            ? { ...dbSettings, businessName: 'النور للحسابات' }
            : dbSettings;

        // تشفير أي رمز PIN مخزّن كنص صريح
        const plain = dbUsers.filter((u) => u.pin && !isHashed(u.pin));
        const finalUsers =
          plain.length === 0
            ? dbUsers
            : await Promise.all(
                dbUsers.map(async (u) =>
                  u.pin && !isHashed(u.pin) ? { ...u, pin: await hashPin(u.pin, u.id) } : u
                )
              );

        const finalCurrent = dbCurrentUser
          ? finalUsers.find((u) => u.id === dbCurrentUser.id) || dbCurrentUser
          : finalUsers[0] || null;

        setCompanies(dbCompanies);
        setClients(dbClients);
        setInvoices(syncAllInvoices(dbInvoices, dbPayments));
        setPayments(dbPayments);
        setExpenses(dbExpenses);
        setAuditLogs(dbAuditLogs);
        setSettings(normalizedSettings);
        setUsers(finalUsers);
        setCurrentUser(finalCurrent);

        // محاولة المزامنة الأولية مع قاعدة البيانات المشتركة (إن وُجد سيرفر)
        if (getEffectiveServerUrl()) {
          const health = await checkServerHealth();
          if (health.ok) {
            const remote = await fetchRemoteStore();
            if (remote.ok && remote.data) {
              const keysCount = Object.keys(remote.data).length;
              if (keysCount > 0) {
                const rComp = (remote.data[KEYS.companies] as IssuingCompany[]) || dbCompanies;
                const rCli = (remote.data[KEYS.clients] as Client[]) || dbClients;
                const rPay = (remote.data[KEYS.payments] as Payment[]) || dbPayments;
                const rInvRaw = (remote.data[KEYS.invoices] as Invoice[]) || dbInvoices;
                const rInv = syncAllInvoices(rInvRaw, rPay);
                const rExp = (remote.data[KEYS.expenses] as Expense[]) || dbExpenses;
                const rAudit = (remote.data[KEYS.auditLogs] as AuditEntry[]) || dbAuditLogs;
                const rSet = (remote.data[KEYS.settings] as AppSettings) || normalizedSettings;
                const rUsers = (remote.data[KEYS.users] as AppUser[]) || finalUsers;

                [
                  KEYS.companies,
                  KEYS.clients,
                  KEYS.invoices,
                  KEYS.payments,
                  KEYS.expenses,
                  KEYS.auditLogs,
                  KEYS.settings,
                  KEYS.users,
                ].forEach((k) => skipNextPushKeys.current.add(k));

                setCompanies(rComp);
                setClients(rCli);
                setPayments(rPay);
                setInvoices(rInv);
                setExpenses(rExp);
                setAuditLogs(rAudit);
                setSettings(rSet);
                setUsers(rUsers);
                if (finalCurrent) {
                  const matched = rUsers.find((u) => u.id === finalCurrent.id);
                  if (matched) setCurrentUser(matched);
                }

                if (remote.revisions) {
                  Object.entries(remote.revisions).forEach(([k, m]) => {
                    remoteRevisions.current[k] = m.revision;
                  });
                }
              } else {
                // أول تشغيل على قاعدة بيانات فارغة: نرفع البيانات الحالية إليها
                const bulk = await pushRemoteBulk({
                  [KEYS.companies]: dbCompanies,
                  [KEYS.clients]: dbClients,
                  [KEYS.invoices]: syncAllInvoices(dbInvoices, dbPayments),
                  [KEYS.payments]: dbPayments,
                  [KEYS.expenses]: dbExpenses,
                  [KEYS.auditLogs]: dbAuditLogs,
                  [KEYS.settings]: normalizedSettings,
                  [KEYS.users]: finalUsers,
                });
                if (bulk.ok && bulk.revisions) {
                  Object.entries(bulk.revisions).forEach(([k, m]) => {
                    remoteRevisions.current[k] = m.revision;
                  });
                }
              }
              syncEnabledRef.current = true;
              setSyncStatus('connected');
              setLastSyncAt(new Date().toISOString());
              setSyncError(null);
            } else if (remote.status === 401) {
              setSyncStatus('error');
              setSyncError(remote.error || 'مفتاح المزامنة غير صحيح');
            }
          }
        }
      } finally {
        setIsHydrated(true);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- المزامنة مع السيرفر ---------- */
  const pushKeyToRemote = useCallback(async (key: string, value: unknown) => {
    if (skipNextPushKeys.current.has(key)) {
      skipNextPushKeys.current.delete(key);
      return;
    }
    if (!syncEnabledRef.current) return;
    setSyncStatus('syncing');
    const res = await pushRemoteKey(key, value);
    if (res.ok) {
      if (res.revision) remoteRevisions.current[key] = res.revision;
      setSyncStatus('connected');
      setLastSyncAt(new Date().toISOString());
      setSyncError(null);
    } else {
      setSyncStatus('error');
      setSyncError(res.error || 'تعذر مزامنة التعديل مع السيرفر');
    }
  }, []);

  const syncNow = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const url = getEffectiveServerUrl();
    if (!url) {
      syncEnabledRef.current = false;
      setSyncStatus('local');
      setSyncError(null);
      return { ok: false, message: 'لم يتم تحديد رابط السيرفر' };
    }

    setSyncStatus('syncing');
    const health = await checkServerHealth();
    if (!health.ok) {
      setSyncStatus('error');
      setSyncError(health.error);
      return { ok: false, message: health.error };
    }

    const remote = await fetchRemoteStore();
    if (!remote.ok) {
      setSyncStatus('error');
      setSyncError(remote.error || 'فشل جلب البيانات من السيرفر');
      return { ok: false, message: remote.error || 'فشل جلب البيانات' };
    }

    const data = remote.data || {};
    if (Object.keys(data).length === 0) {
      const snap = latest.current;
      const bulk = await pushRemoteBulk({
        [KEYS.companies]: snap.companies,
        [KEYS.clients]: snap.clients,
        [KEYS.invoices]: snap.invoices,
        [KEYS.payments]: snap.payments,
        [KEYS.expenses]: snap.expenses,
        [KEYS.auditLogs]: snap.auditLogs,
        [KEYS.settings]: snap.settings,
        [KEYS.users]: snap.users,
      });
      if (!bulk.ok) {
        setSyncStatus('error');
        setSyncError(bulk.error || 'فشل رفع البيانات للسيرفر');
        return { ok: false, message: bulk.error || 'فشل رفع البيانات' };
      }
      if (bulk.revisions) {
        Object.entries(bulk.revisions).forEach(([k, m]) => {
          remoteRevisions.current[k] = m.revision;
        });
      }
      syncEnabledRef.current = true;
      setSyncStatus('connected');
      setLastSyncAt(new Date().toISOString());
      setSyncError(null);
      return { ok: true, message: `تم ربط قاعدة البيانات (${health.data.dbType}) ورفع البيانات بنجاح` };
    }

    // تطبيق البيانات الأحدث من قاعدة البيانات المشتركة
    const rComp = (data[KEYS.companies] as IssuingCompany[]) || [];
    const rCli = (data[KEYS.clients] as Client[]) || [];
    const rPay = (data[KEYS.payments] as Payment[]) || [];
    const rInv = syncAllInvoices((data[KEYS.invoices] as Invoice[]) || [], rPay);
    const rExp = (data[KEYS.expenses] as Expense[]) || [];
    const rAudit = (data[KEYS.auditLogs] as AuditEntry[]) || [];
    const rSet = (data[KEYS.settings] as AppSettings) || INITIAL_SETTINGS;
    const rUsers = (data[KEYS.users] as AppUser[]) || INITIAL_USERS;

    [
      KEYS.companies,
      KEYS.clients,
      KEYS.invoices,
      KEYS.payments,
      KEYS.expenses,
      KEYS.auditLogs,
      KEYS.settings,
      KEYS.users,
    ].forEach((k) => skipNextPushKeys.current.add(k));

    setCompanies(rComp);
    setClients(rCli);
    setPayments(rPay);
    setInvoices(rInv);
    setExpenses(rExp);
    setAuditLogs(rAudit);
    setSettings(rSet);
    setUsers(rUsers);

    if (remote.revisions) {
      Object.entries(remote.revisions).forEach(([k, m]) => {
        remoteRevisions.current[k] = m.revision;
      });
    }

    syncEnabledRef.current = true;
    setSyncStatus('connected');
    setLastSyncAt(new Date().toISOString());
    setSyncError(null);
    return { ok: true, message: `تمت المزامنة مع قاعدة البيانات (${health.data.dbType}) بنجاح` };
  }, []);

  /* ---------- استطلاع التحديثات من الأجهزة الأخرى كل 25 ثانية وعند التركيز ---------- */
  useEffect(() => {
    if (!isHydrated) return;
    const checkUpdates = async () => {
      if (!syncEnabledRef.current) return;
      const st = await fetchRemoteStatus();
      if (!st.ok || !st.revisions) return;
      const hasNewer = Object.entries(st.revisions).some(
        ([k, meta]) => meta.revision > (remoteRevisions.current[k] || 0)
      );
      if (hasNewer) {
        await syncNow();
      }
    };
    const timer = window.setInterval(() => void checkUpdates(), 25000);
    const onFocus = () => void checkUpdates();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [isHydrated, syncNow]);

  /* ---------- الحفظ التلقائي في IndexedDB + المزامنة السحابية ---------- */
  const handlePersistError = useCallback(() => {
    setStorageError('تعذر حفظ البيانات في التخزين المحلي للمتصفح. يرجى تصدير نسخة احتياطية فوراً.');
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    void savePersistent(KEYS.companies, companies, handlePersistError);
    void pushKeyToRemote(KEYS.companies, companies);
  }, [companies, isHydrated, handlePersistError, pushKeyToRemote]);

  useEffect(() => {
    if (!isHydrated) return;
    void savePersistent(KEYS.clients, clients, handlePersistError);
    void pushKeyToRemote(KEYS.clients, clients);
  }, [clients, isHydrated, handlePersistError, pushKeyToRemote]);

  // إعادة حساب "المسدد/الحالة" لكل فاتورة بعد أي تغيير في السندات أو الفواتير
  const syncInvoices = useCallback(
    (nextInvoices: Invoice[], nextPayments: Payment[]) =>
      syncAllInvoices(nextInvoices, nextPayments),
    []
  );

  useEffect(() => {
    if (!isHydrated) return;
    // نبقي الفواتير متزامنة مع السندات بعد أي تغيير في السندات
    setInvoices((prev) => {
      const synced = syncInvoices(prev, payments);
      const changed = synced.some((s, i) => {
        const p = prev[i];
        return p && (p.paidCommissionAmount !== s.paidCommissionAmount || p.status !== s.status);
      });
      return changed ? synced : prev;
    });
    void savePersistent(KEYS.payments, payments, handlePersistError);
    void pushKeyToRemote(KEYS.payments, payments);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payments, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    void savePersistent(KEYS.expenses, expenses, handlePersistError);
    void pushKeyToRemote(KEYS.expenses, expenses);
  }, [expenses, isHydrated, handlePersistError, pushKeyToRemote]);

  useEffect(() => {
    if (!isHydrated) return;
    void savePersistent(KEYS.invoices, invoices, handlePersistError);
    void pushKeyToRemote(KEYS.invoices, invoices);
  }, [invoices, isHydrated, handlePersistError, pushKeyToRemote]);

  useEffect(() => {
    if (!isHydrated) return;
    void savePersistent(KEYS.settings, settings, handlePersistError);
    void pushKeyToRemote(KEYS.settings, settings);
  }, [settings, isHydrated, handlePersistError, pushKeyToRemote]);

  useEffect(() => {
    if (!isHydrated) return;
    void savePersistent(KEYS.users, users, handlePersistError);
    void pushKeyToRemote(KEYS.users, users);
  }, [users, isHydrated, handlePersistError, pushKeyToRemote]);

  useEffect(() => {
    if (!isHydrated) return;
    void savePersistent(KEYS.auditLogs, auditLogs, handlePersistError);
    void pushKeyToRemote(KEYS.auditLogs, auditLogs);
  }, [auditLogs, isHydrated, handlePersistError, pushKeyToRemote]);

  useEffect(() => {
    if (!isHydrated) return;
    if (currentUser) void savePersistent(KEYS.currentUser, currentUser, handlePersistError);
  }, [currentUser, isHydrated, handlePersistError]);

  useEffect(() => {
    try {
      localStorage.setItem(KEYS.locked, isLocked ? '1' : '0');
    } catch {}
  }, [isLocked]);

  /* ---------- سجل العمليات والتدقيق (Audit Log) ---------- */
  const logAudit = useCallback(
    (action: AuditAction, details: string, targetId?: string) => {
      const entry: AuditEntry = {
        id: `audit-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        timestamp: new Date().toISOString(),
        userId: currentUser?.id || 'sys',
        userName: currentUser?.name || 'مستخدم النظام',
        userRole: currentUser?.role || 'admin',
        action,
        details,
        targetId,
      };
      setAuditLogs((prev) => [entry, ...prev.slice(0, 999)]);
    },
    [currentUser]
  );

  const clearAuditLogs = useCallback(() => {
    setAuditLogs([]);
  }, []);

  /* ---------- نسخة احتياطية تلقائية يومية ---------- */
  const lastAutoBackup = useRef<string>('');
  /**
   * مرجع دائم لأحدث حالة: النسخة الاحتياطية التلقائية تُستدعى من مؤثّر
   * يعمل مرة واحدة، فأي closure قديم سيحمل بيانات أول رسم (قبل الترحيل).
   */
  const latest = useRef({ settings, users, companies, clients, invoices, payments, expenses, auditLogs });
  latest.current = { settings, users, companies, clients, invoices, payments, expenses, auditLogs };

  const autoBackup = useCallback(async () => {
    const today = new Date().toISOString().slice(0, 10);
    if (lastAutoBackup.current === today) return;
    lastAutoBackup.current = today;
    try {
      const snap = latest.current;
      const payload: BackupPayload = {
        version: '2.1',
        exportedAt: new Date().toISOString(),
        settings: snap.settings,
        users: snap.users,
        companies: snap.companies,
        clients: snap.clients,
        invoices: snap.invoices,
        payments: snap.payments,
        expenses: snap.expenses,
        auditLogs: snap.auditLogs,
      };
      // داخل سطح المكتب تُحفظ بهدوء في مجلد النسخ الاحتياطية بدون أي نوافذ
      const res = await saveBackupFile(
        `نسخة_تلقائية_${today}_${new Date().toTimeString().slice(0, 5).replace(':', '')}.json`,
        JSON.stringify(payload),
        snap.settings.customBackupDir
      );
      if (res.ok) localStorage.setItem(KEYS.autoBackup, today);
    } catch (e) {
      console.warn('auto backup failed', e);
    }
  }, []);

  useEffect(() => {
    lastAutoBackup.current = localStorage.getItem(KEYS.autoBackup) || '';
  }, []);

  /* ---------- الفواتير ---------- */
  const saveInvoice = useCallback(
    (data: Omit<Invoice, 'id' | 'createdAt'>, editingId?: string): Invoice => {
      let saved: Invoice;
      if (editingId) {
        let updated: Invoice | null = null;
        setInvoices((prev) => {
          const next = prev.map((i) => {
            if (i.id === editingId) {
              updated = { ...i, ...data };
              return updated;
            }
            return i;
          });
          return syncInvoices(next, payments);
        });
        saved = (updated || { ...data, id: editingId, createdAt: new Date().toISOString() }) as Invoice;
        logAudit('edit_invoice', `تعديل فاتورة ${saved.invoiceNumber} بمبلغ ${saved.amountBeforeTax.toLocaleString('en-US')} ج.م`, saved.id);
        return saved;
      }
      saved = { ...data, id: `inv-${Date.now()}`, createdAt: new Date().toISOString() } as Invoice;
      setInvoices((prev) => syncInvoices([saved, ...prev], payments));
      logAudit('create_invoice', `تسجيل فاتورة جديدة ${saved.invoiceNumber} بمبلغ ${saved.amountBeforeTax.toLocaleString('en-US')} ج.م`, saved.id);
      return saved;
    },
    [payments, syncInvoices, logAudit]
  );

  const deleteInvoice = useCallback(
    (id: string): Invoice | null => {
      const target = invoices.find((i) => i.id === id) || null;
      if (!target) return null;
      setInvoices((prev) => {
        const remaining = prev.filter((i) => i.id !== id);
        return syncInvoices(remaining, payments);
      });
      logAudit('delete_invoice', `حذف فاتورة رقم ${target.invoiceNumber}`, id);
      return target;
    },
    [invoices, payments, syncInvoices, logAudit]
  );

  const restoreInvoice = useCallback(
    (inv: Invoice, index = 0) => {
      setInvoices((prev) => {
        const next = [...prev];
        next.splice(Math.min(index, next.length), 0, inv);
        return syncInvoices(next, payments);
      });
      logAudit('create_invoice', `استرجاع فاتورة محذوفة ${inv.invoiceNumber}`, inv.id);
    },
    [payments, syncInvoices, logAudit]
  );

  /* ---------- السندات ---------- */
  const savePayment = useCallback(
    (data: Omit<Payment, 'id'>, editingId?: string): Payment => {
      if (editingId) {
        const updated: Payment = { ...(payments.find((p) => p.id === editingId) as Payment), ...data };
        setPayments((prev) => prev.map((p) => (p.id === editingId ? updated : p)));
        logAudit('edit_receipt', `تعديل سند قبض ${updated.receiptNumber || updated.id} بقيمة ${updated.amount.toLocaleString('en-US')} ج.م`, updated.id);
        return updated;
      }
      const created: Payment = {
        ...data,
        id: `pay-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };
      setPayments((prev) => [created, ...prev]);
      logAudit('create_receipt', `إصدار سند قبض ${created.receiptNumber || created.id} بقيمة ${created.amount.toLocaleString('en-US')} ج.م`, created.id);
      return created;
    },
    [payments, logAudit]
  );

  const deletePayment = useCallback(
    (id: string): Payment | null => {
      const target = payments.find((p) => p.id === id) || null;
      if (!target) return null;
      setPayments((prev) => prev.filter((p) => p.id !== id));
      logAudit('delete_receipt', `حذف سند قبض رقم ${target.receiptNumber || target.id}`, id);
      return target;
    },
    [payments, logAudit]
  );

  const restorePayment = useCallback(
    (p: Payment, index = 0) => {
      setPayments((prev) => {
        const next = [...prev];
        next.splice(Math.min(index, next.length), 0, p);
        return next;
      });
      logAudit('create_receipt', `استرجاع سند قبض محذوف ${p.receiptNumber || p.id}`, p.id);
    },
    [logAudit]
  );

  /* ---------- سندات الصرف والمصروفات ---------- */
  const saveExpense = useCallback(
    (data: Omit<Expense, 'id'>, editingId?: string): Expense => {
      if (editingId) {
        const updated: Expense = { ...(expenses.find((e) => e.id === editingId) as Expense), ...data };
        setExpenses((prev) => prev.map((e) => (e.id === editingId ? updated : e)));
        logAudit('edit_expense', `تعديل سند صرف ${updated.expenseNumber} بقيمة ${updated.amount.toLocaleString('en-US')} ج.م`, updated.id);
        return updated;
      }
      const created: Expense = {
        ...data,
        id: `exp-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };
      setExpenses((prev) => [created, ...prev]);
      logAudit('create_expense', `تسجيل سند صرف ${created.expenseNumber} بقيمة ${created.amount.toLocaleString('en-US')} ج.م`, created.id);
      return created;
    },
    [expenses, logAudit]
  );

  const deleteExpense = useCallback(
    (id: string): Expense | null => {
      const target = expenses.find((e) => e.id === id) || null;
      if (!target) return null;
      setExpenses((prev) => prev.filter((e) => e.id !== id));
      logAudit('delete_expense', `حذف سند صرف رقم ${target.expenseNumber}`, id);
      return target;
    },
    [expenses, logAudit]
  );

  const restoreExpense = useCallback(
    (exp: Expense, index = 0) => {
      setExpenses((prev) => {
        const next = [...prev];
        next.splice(Math.min(index, next.length), 0, exp);
        return next;
      });
      logAudit('create_expense', `استرجاع سند صرف محذوف ${exp.expenseNumber}`, exp.id);
    },
    [logAudit]
  );

  /* ---------- العملاء ---------- */
  const addClient = useCallback(
    (data: Omit<Client, 'id' | 'createdAt'>): string => {
      const id = `client-${Date.now()}`;
      const client: Client = {
        ...data,
        id,
        defaultCommissionRate: data.defaultCommissionRate || settings.defaultCommissionRate,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      setClients((prev) => [...prev, client]);
      logAudit('create_client', `إضافة عميل جديد: ${client.name}`, id);
      return id;
    },
    [settings.defaultCommissionRate, logAudit]
  );

  const updateClient = useCallback(
    (client: Client) => {
      setClients((prev) => prev.map((c) => (c.id === client.id ? client : c)));
      logAudit('edit_client', `تعديل بيانات العميل: ${client.name}`, client.id);
    },
    [logAudit]
  );

  const deleteClient = useCallback(
    (id: string) => {
      const client = clients.find((c) => c.id === id);
      if (!client) return null;
      const removedInvoices = invoices.filter((i) => i.clientId === id);
      const removedPayments = payments.filter((p) => p.clientId === id);
      setClients((prev) => prev.filter((c) => c.id !== id));
      setInvoices((prev) => prev.filter((i) => i.clientId !== id));
      setPayments((prev) => prev.filter((p) => p.clientId !== id));
      logAudit('delete_client', `حذف العميل: ${client.name} ومرتكزاته`, id);
      return { deleted: { invoices: removedInvoices, payments: removedPayments }, client };
    },
    [clients, invoices, payments, logAudit]
  );

  const restoreClient = useCallback(
    (client: Client, inv: Invoice[] = [], pay: Payment[] = []) => {
      setClients((prev) => (prev.some((c) => c.id === client.id) ? prev : [...prev, client]));
      if (inv.length) setInvoices((prev) => [...inv, ...prev]);
      if (pay.length) setPayments((prev) => [...pay, ...prev]);
      logAudit('create_client', `استرجاع العميل المحذوف: ${client.name}`, client.id);
    },
    [logAudit]
  );

  const setClientArchived = useCallback(
    (id: string, archived: boolean) => {
      const client = clients.find((c) => c.id === id);
      setClients((prev) => prev.map((c) => (c.id === id ? { ...c, archived } : c)));
      logAudit('archive_client', `${archived ? 'أرشفة' : 'إلغاء أرشفة'} العميل: ${client?.name || id}`, id);
    },
    [clients, logAudit]
  );

  /* ---------- الشركات ---------- */
  const addCompany = useCallback(
    (data: Omit<IssuingCompany, 'id'>): string => {
      const id = `comp-${Date.now()}`;
      setCompanies((prev) => [...prev, { id, ...data }]);
      logAudit('create_company', `إضافة شركة مصدرة جديدة: ${data.name}`, id);
      return id;
    },
    [logAudit]
  );

  const updateCompany = useCallback(
    (company: IssuingCompany) => {
      setCompanies((prev) => prev.map((c) => (c.id === company.id ? company : c)));
      logAudit('edit_company', `تعديل بيانات الشركة المصدرة: ${company.name}`, company.id);
    },
    [logAudit]
  );

  const deleteCompany = useCallback(
    (id: string) => {
      const index = companies.findIndex((c) => c.id === id);
      if (index < 0) return null;
      const company = companies[index];
      setCompanies((prev) => prev.filter((c) => c.id !== id));
      logAudit('delete_company', `حذف الشركة المصدرة: ${company.name}`, id);
      return { company, index };
    },
    [companies, logAudit]
  );

  const restoreCompany = useCallback(
    (company: IssuingCompany, index = 9999) => {
      setCompanies((prev) => {
        if (prev.some((c) => c.id === company.id)) return prev;
        const next = [...prev];
        next.splice(Math.min(index, next.length), 0, company);
        return next;
      });
      logAudit('create_company', `استرجاع الشركة المصدرة: ${company.name}`, company.id);
    },
    [logAudit]
  );

  /* ---------- الإعدادات والمستخدمون ---------- */
  const saveSettings = useCallback(
    (s: AppSettings) => {
      setSettings(s);
      logAudit('save_settings', `تحديث إعدادات المنشأة: ${s.businessName}`);
    },
    [logAudit]
  );

  const addUser = useCallback(
    async (data: Omit<AppUser, 'id' | 'createdAt'>) => {
      const id = `user-${Date.now()}`;
      const pin = data.pin ? await hashPin(data.pin, id) : '';
      const user: AppUser = { ...data, pin, id, createdAt: new Date().toISOString().slice(0, 10) };
      setUsers((prev) => [...prev, user]);
    },
    []
  );

  const updateUser = useCallback(async (user: AppUser) => {
    const pin = user.pin && !isHashed(user.pin) ? await hashPin(user.pin, user.id) : user.pin;
    const next = { ...user, pin };
    setUsers((prev) => prev.map((u) => (u.id === next.id ? next : u)));
    setCurrentUser((cur) => (cur && cur.id === next.id ? next : cur));
  }, []);

  const deleteUser = useCallback(
    (userId: string) => {
      setUsers((prev) => {
        const remaining = prev.filter((u) => u.id !== userId);
        setCurrentUser((cur) => {
          if (cur && cur.id === userId) {
            return remaining[0] || null;
          }
          return cur;
        });
        return remaining;
      });
    },
    []
  );

  const switchUser = useCallback((user: AppUser) => {
    setCurrentUser(user);
    setIsLocked(false);
  }, []);

  const lock = useCallback(() => setIsLocked(true), []);

  const unlock = useCallback((user: AppUser) => {
    setCurrentUser(user);
    setIsLocked(false);
  }, []);

  /* ---------- النسخ الاحتياطي ---------- */
  const exportBackup = useCallback(
    (): BackupPayload => ({
      version: '2.1',
      exportedAt: new Date().toISOString(),
      settings,
      users,
      companies,
      clients,
      invoices,
      payments,
      expenses,
      auditLogs,
    }),
    [settings, users, companies, clients, invoices, payments, expenses, auditLogs]
  );

  const importBackup = useCallback(
    (data: Partial<BackupPayload>) => {
      if (data.companies) setCompanies(data.companies);
      if (data.clients) setClients(data.clients);
      if (data.invoices) setInvoices(data.invoices);
      if (data.payments) setPayments(data.payments);
      if (data.expenses) setExpenses(data.expenses);
      if (data.settings) setSettings(data.settings);
      if (data.auditLogs && Array.isArray(data.auditLogs)) setAuditLogs(data.auditLogs);
      if (data.users && data.users.length) {
        setUsers(data.users);
        setCurrentUser(data.users[0]);
        setIsLocked(true);
      }
      logAudit('backup_restore', `استعادة نسخة احتياطية من ملف خارجي بنجاح`);
    },
    [logAudit]
  );

  const resetToDemo = useCallback(() => {
    setCompanies(INITIAL_COMPANIES);
    setClients(INITIAL_CLIENTS);
    setInvoices(INITIAL_INVOICES);
    setPayments(INITIAL_PAYMENTS);
    setExpenses([]);
    setSettings(INITIAL_SETTINGS);
    setUsers(INITIAL_USERS);
    setCurrentUser(INITIAL_USERS[0]);
    logAudit('save_settings', 'إعادة تعيين البيانات للوضع التجريبي');
  }, [logAudit]);

  const clearAllData = useCallback(() => {
    setCompanies([]);
    setClients([]);
    setInvoices([]);
    setPayments([]);
    setExpenses([]);
    logAudit('save_settings', 'تفريغ جميع بيانات البرنامج');
  }, [logAudit]);

  const api = useMemo<StoreApi>(
    () => ({
      syncStatus,
      lastSyncAt,
      syncError,
      syncNow,
      companies,
      clients,
      invoices,
      payments,
      expenses,
      settings,
      users,
      currentUser,
      isLocked,
      auditLogs,
      logAudit,
      clearAuditLogs,
      saveInvoice,
      deleteInvoice,
      restoreInvoice,
      savePayment,
      deletePayment,
      restorePayment,
      saveExpense,
      deleteExpense,
      restoreExpense,
      addClient,
      updateClient,
      deleteClient,
      restoreClient,
      setClientArchived,
      addCompany,
      updateCompany,
      deleteCompany,
      restoreCompany,
      saveSettings,
      addUser,
      updateUser,
      deleteUser,
      switchUser,
      lock,
      unlock,
      resetToDemo,
      clearAllData,
      exportBackup,
      importBackup,
      autoBackup,
    }),
    [
      syncStatus,
      lastSyncAt,
      syncError,
      syncNow,
      companies,
      clients,
      invoices,
      payments,
      expenses,
      settings,
      users,
      currentUser,
      isLocked,
      auditLogs,
      logAudit,
      clearAuditLogs,
      saveInvoice,
      deleteInvoice,
      restoreInvoice,
      savePayment,
      deletePayment,
      restorePayment,
      saveExpense,
      deleteExpense,
      restoreExpense,
      addClient,
      updateClient,
      deleteClient,
      restoreClient,
      setClientArchived,
      addCompany,
      updateCompany,
      deleteCompany,
      restoreCompany,
      saveSettings,
      addUser,
      updateUser,
      deleteUser,
      switchUser,
      lock,
      unlock,
      resetToDemo,
      clearAllData,
      exportBackup,
      importBackup,
      autoBackup,
    ]
  );

  if (!isHydrated) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 font-sans" dir="rtl">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm px-8 py-6 text-center space-y-2">
          <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-bold text-slate-800">جاري تحميل قاعدة البيانات...</p>
        </div>
      </div>
    );
  }

  return (
    <StoreContext.Provider value={api}>
      {storageError && (
        <div className="bg-rose-700 text-white text-xs font-bold px-4 py-2 text-center flex items-center justify-center gap-3 no-print" dir="rtl">
          <span>{storageError}</span>
          <button
            type="button"
            onClick={() => setStorageError(null)}
            className="underline text-rose-100 hover:text-white"
          >
            إخفاء
          </button>
        </div>
      )}
      {children}
    </StoreContext.Provider>
  );
};

export function useStore(): StoreApi {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
