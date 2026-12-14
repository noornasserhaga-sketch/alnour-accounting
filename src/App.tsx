import React, { useEffect, useRef, useState } from 'react';
import { StoreProvider, useStore } from './store/StoreContext';
import { ToastProvider, useToast } from './components/ui/Toast';
import { ConfirmProvider } from './components/ui/ConfirmProvider';
import { requestConfirm, requestDelete } from './utils/uiRequests';
import { can } from './utils/security';
import { saveBackupFile } from './utils/desktop';

import { NewInvoiceView } from './components/NewInvoiceView';
import { Header } from './components/Header';
import { DashboardView } from './components/DashboardView';
import { InvoicesView } from './components/InvoicesView';
import { MonthlyClaimsView } from './components/MonthlyClaimsView';
import { ClientsView } from './components/ClientsView';
import { CompaniesView } from './components/CompaniesView';
import { ReceiptsView } from './components/ReceiptsView';
import { SettingsView } from './components/SettingsView';
import { InvoiceModal } from './components/InvoiceModal';
import { PaymentModal } from './components/PaymentModal';
import { UserSwitchModal } from './components/UserSwitchModal';
import { PdfImportModal } from './components/PdfImportModal';
import { LockScreen } from './components/LockScreen';
import { StatementView } from './components/StatementView';
import { TaxReportView } from './components/TaxReportView';
import { AuditLogView } from './components/AuditLogView';
import { CsvImportModal } from './components/CsvImportModal';
import { ExpensesView } from './components/ExpensesView';
import { ExpenseModal } from './components/ExpenseModal';
import { Invoice, Payment, Expense } from './types';

export type TabKey =
  | 'new-invoice'
  | 'invoices'
  | 'clients'
  | 'companies'
  | 'receipts'
  | 'expenses'
  | 'dashboard'
  | 'settings'
  | 'claims'
  | 'statement'
  | 'tax-report'
  | 'audit-log';

/** مدة القفل التلقائي عند الخمول (بالدقائق) */
const IDLE_LOCK_MINUTES = 15;

function Shell() {
  const store = useStore();
  const toast = useToast();
  const { currentUser, isLocked } = store;

  const [currentTab, setCurrentTab] = useState<TabKey>('new-invoice');
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [activePaymentClientId, setActivePaymentClientId] = useState<string | undefined>(undefined);
  const [editingPayment, setEditingPayment] = useState<Payment | null>(null);
  const [selectedClaimClientId, setSelectedClaimClientId] = useState<string | undefined>(undefined);
  const [statementClientId, setStatementClientId] = useState<string | undefined>(undefined);
  const [isPdfImportModalOpen, setIsPdfImportModalOpen] = useState(false);
  const [isCsvImportModalOpen, setIsCsvImportModalOpen] = useState(false);
  const [isUserSwitchModalOpen, setIsUserSwitchModalOpen] = useState(false);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  /* ---------- الصلاحيات: حماية التبويبات ---------- */
  const allowedTabs: Record<TabKey, boolean> = {
    'new-invoice': can(currentUser, 'canRegisterInvoices'),
    invoices: can(currentUser, 'canRegisterInvoices') || can(currentUser, 'canViewReports'),
    clients: can(currentUser, 'canManageClients') || can(currentUser, 'canViewReports'),
    companies: can(currentUser, 'canManageCompanies') || can(currentUser, 'canViewReports'),
    receipts: can(currentUser, 'canIssueReceipts'),
    expenses: can(currentUser, 'canManageExpenses') || can(currentUser, 'canViewReports'),
    dashboard: true,
    claims: can(currentUser, 'canViewReports') || can(currentUser, 'canIssueReceipts'),
    statement: can(currentUser, 'canViewReports'),
    'tax-report': can(currentUser, 'canViewReports'),
    'audit-log': can(currentUser, 'canViewReports'),
    settings: can(currentUser, 'canEditSettings'),
  };

  useEffect(() => {
    if (!allowedTabs[currentTab]) {
      const fallback = (Object.keys(allowedTabs) as TabKey[]).find((t) => allowedTabs[t]) || 'dashboard';
      setCurrentTab(fallback);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id]);

  /* ---------- القفل التلقائي عند الخمول ---------- */
  const idleTimer = useRef<number | null>(null);

  useEffect(() => {
    if (isLocked) return;
    const reset = () => {
      if (idleTimer.current) window.clearTimeout(idleTimer.current);
      idleTimer.current = window.setTimeout(() => {
        store.lock();
        toast.info('تم قفل البرنامج تلقائياً لعدم الاستخدام', {
          detail: 'أدخل رمز الدخول للمتابعة من حيث توقفت.',
        });
      }, IDLE_LOCK_MINUTES * 60 * 1000);
    };
    const events: (keyof WindowEventMap)[] = ['mousedown', 'keydown', 'mousemove', 'touchstart', 'wheel'];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => {
      events.forEach((e) => window.removeEventListener(e, reset));
      if (idleTimer.current) window.clearTimeout(idleTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLocked]);

  /* ---------- اختصارات ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Ctrl+L = قفل
      if (e.ctrlKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        store.lock();
      }
      // Ctrl+Alt+N = فاتورة جديدة
      if (e.ctrlKey && e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        if (can(currentUser, 'canRegisterInvoices')) setCurrentTab('new-invoice');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [store, currentUser]);

  /* ---------- الإجراءات ---------- */
  const guard = (permission: Parameters<typeof can>[1], action: string): boolean => {
    if (can(currentUser, permission)) return true;
    toast.error('لا تملك صلاحية لهذا الإجراء', {
      detail: `${action} — راجع المدير العام لمنحك الصلاحية.`,
    });
    return false;
  };

  const handleOpenNewInvoice = () => {
    if (!guard('canRegisterInvoices', 'تسجيل فاتورة')) return;
    setEditingInvoice(null);
    setIsInvoiceModalOpen(true);
  };

  const handleEditInvoice = (inv: Invoice) => {
    if (!guard('canRegisterInvoices', 'تعديل فاتورة')) return;
    setEditingInvoice(inv);
    setIsInvoiceModalOpen(true);
  };

  const handleSaveInvoice = (data: Omit<Invoice, 'id' | 'createdAt'>) => {
    const saved = store.saveInvoice(data, editingInvoice?.id);
    toast.success(editingInvoice ? 'تم تحديث الفاتورة بنجاح' : 'تم حفظ الفاتورة بنجاح', {
      detail: `سيريال: ${saved.invoiceNumber} — عمولة: ${saved.commissionAmount.toLocaleString('en-US')} ج.م`,
    });
    setEditingInvoice(null);
  };

  const handleDeleteInvoice = async (id: string) => {
    if (!guard('canDeleteRecords', 'حذف فاتورة')) return;
    const inv = store.invoices.find((i) => i.id === id);
    const ok = await requestDelete(`الفاتورة ${inv?.invoiceNumber || ''}`, 'لا يمكن التراجع بعد التأكيد إلا من زر التراجع في التنبيه.');
    if (!ok) return;
    const removed = store.deleteInvoice(id);
    if (removed) {
      toast.warning('تم حذف الفاتورة', {
        detail: removed.invoiceNumber,
        undoLabel: 'تراجع',
        onUndo: () => store.restoreInvoice(removed),
      });
    }
  };

  const handleOpenPaymentModal = (clientId?: string) => {
    if (!guard('canIssueReceipts', 'إصدار سند قبض')) return;
    setActivePaymentClientId(clientId);
    setIsPaymentModalOpen(true);
  };

  const handleDeleteReceipt = async (id: string) => {
    if (!guard('canDeleteRecords', 'حذف سند قبض')) return;
    const p = store.payments.find((x) => x.id === id);
    const ok = await requestDelete(`السند ${p?.receiptNumber || ''}`, 'سيتم إعادة حساب المسدد على فواتير العميل تلقائياً.');
    if (!ok) return;
    const removed = store.deletePayment(id);
    if (removed) {
      toast.warning('تم حذف السند', {
        detail: removed.receiptNumber,
        undoLabel: 'تراجع',
        onUndo: () => store.restorePayment(removed),
      });
    }
  };

  const handleAddClient = (data: Parameters<typeof store.addClient>[0]): string => {
    const id = store.addClient(data);
    toast.success('تم إضافة العميل');
    return id;
  };

  const handleDeleteClient = async (id: string) => {
    if (!guard('canDeleteRecords', 'حذف عميل')) return;
    const client = store.clients.find((c) => c.id === id);
    if (!client) return;
    const invCount = store.invoices.filter((i) => i.clientId === id).length;
    const payCount = store.payments.filter((p) => p.clientId === id).length;

    if (invCount > 0 || payCount > 0) {
      const ok = await requestConfirm({
        title: 'العميل لديه تعاملات مسجلة',
        message: `العميل «${client.name}» لديه ${invCount} فاتورة و${payCount} سند قبض.`,
        detail:
          'الأفضل «أرشفة» العميل لإخفائه من القوائم مع الاحتفاظ بسجلاته. الحذف سيمسح كل فواتيره وسنداته (يمكن التراجع فوراً).',
        confirmLabel: 'حذف كل السجلات',
        danger: true,
        requireText: 'حذف',
      });
      if (!ok) return;
    } else {
      const ok = await requestDelete(`العميل «${client.name}»`);
      if (!ok) return;
    }

    const result = store.deleteClient(id);
    if (result) {
      toast.warning('تم حذف العميل وسجلاته', {
        detail: `${result.deleted.invoices.length} فاتورة و${result.deleted.payments.length} سند`,
        undoLabel: 'تراجع',
        onUndo: () => store.restoreClient(result.client, result.deleted.invoices, result.deleted.payments),
      });
    }
  };

  const handleSelectClientForClaim = (clientId: string) => {
    setSelectedClaimClientId(clientId);
    setCurrentTab('claims');
  };

  const handleOpenStatement = (clientId: string) => {
    if (!guard('canViewReports', 'عرض كشف حساب')) return;
    setStatementClientId(clientId);
    setCurrentTab('statement');
  };

  const handleOpenExpenseModal = () => {
    if (!guard('canManageExpenses', 'تسجيل سند صرف')) return;
    setEditingExpense(null);
    setIsExpenseModalOpen(true);
  };

  const handleEditExpense = (expense: Expense) => {
    if (!guard('canManageExpenses', 'تعديل سند صرف')) return;
    setEditingExpense(expense);
    setIsExpenseModalOpen(true);
  };

  const handleDeleteExpense = async (id: string) => {
    if (!guard('canDeleteRecords', 'حذف سند صرف')) return;
    const ok = await requestDelete('سند الصرف');
    if (!ok) return;
    const removed = store.deleteExpense(id);
    if (removed) {
      toast.warning('تم حذف سند الصرف', {
        detail: removed.expenseNumber,
        undoLabel: 'تراجع',
        onUndo: () => store.restoreExpense(removed),
      });
    }
  };

  const handlePdfImportConfirm = (payload: {
    newClients: Parameters<typeof store.addClient>[0][];
    newCompanies: Parameters<typeof store.addCompany>[0][];
    newInvoices: Omit<Invoice, 'id' | 'createdAt'>[];
  }) => {
    payload.newClients.forEach((c) => store.addClient(c));
    payload.newCompanies.forEach((c) => store.addCompany(c));
    payload.newInvoices.forEach((i) => store.saveInvoice(i));
    toast.success('تم استيراد الفواتير', {
      detail: `${payload.newInvoices.length} فاتورة — ${payload.newClients.length} عميل جديد — ${payload.newCompanies.length} شركة جديدة`,
    });
  };

  /* ---------- شاشة القفل ---------- */
  if (isLocked || !currentUser) {
    return (
      <LockScreen
        users={store.users}
        businessName={store.settings.businessName}
        lastUser={currentUser}
        onUnlock={store.unlock}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <Header
        currentTab={currentTab}
        onSelectTab={(t) => setCurrentTab(t as TabKey)}
        onOpenNewInvoice={handleOpenNewInvoice}
        currentUser={currentUser}
        onOpenSwitchUser={() => setIsUserSwitchModalOpen(true)}
        onOpenPdfImport={can(currentUser, 'canRegisterInvoices') ? () => setIsPdfImportModalOpen(true) : undefined}
        onLock={store.lock}
        businessName={store.settings.businessName}
        syncStatus={store.syncStatus}
        onSyncNow={async () => {
          const res = await store.syncNow();
          if (res.ok) {
            toast.success(res.message);
          } else {
            toast.info(res.message, {
              detail: 'لتفعيل المزامنة بين الموبايل والويب والديسكتوب، افتح الإعدادات ← المزامنة والاتصال بالسيرفر.',
            });
          }
        }}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {currentTab === 'new-invoice' && (
          <NewInvoiceView
            clients={store.clients.filter((c) => !c.archived)}
            companies={store.companies}
            recentInvoices={store.invoices}
            onCreateInvoice={handleSaveInvoice}
            onGoToInvoices={() => setCurrentTab('invoices')}
            onOpenPdfImport={() => setIsPdfImportModalOpen(true)}
            onAddClient={handleAddClient}
            onAddCompany={store.addCompany}
            settings={store.settings}
            invoiceNumbers={store.invoices.map((i) => i.invoiceNumber)}
          />
        )}

        {currentTab === 'dashboard' && (
          <DashboardView
            clients={store.clients}
            companies={store.companies}
            invoices={store.invoices}
            payments={store.payments}
            expenses={store.expenses}
            settings={store.settings}
            onOpenNewInvoice={handleOpenNewInvoice}
            onOpenNewPayment={handleOpenPaymentModal}
            onSelectTab={(t) => setCurrentTab(t as TabKey)}
            onOpenPdfImport={can(currentUser, 'canRegisterInvoices') ? () => setIsPdfImportModalOpen(true) : undefined}
            onOpenCsvImport={can(currentUser, 'canRegisterInvoices') ? () => setIsCsvImportModalOpen(true) : undefined}
            canRegister={can(currentUser, 'canRegisterInvoices')}
          />
        )}

        {currentTab === 'invoices' && (
          <InvoicesView
            invoices={store.invoices}
            clients={store.clients}
            companies={store.companies}
            onOpenNewInvoice={handleOpenNewInvoice}
            onEditInvoice={handleEditInvoice}
            onDeleteInvoice={handleDeleteInvoice}
            onOpenPdfImport={() => setIsPdfImportModalOpen(true)}
            onOpenCsvImport={() => setIsCsvImportModalOpen(true)}
            settings={store.settings}
            canDelete={can(currentUser, 'canDeleteRecords')}
          />
        )}

        {currentTab === 'clients' && (
          <ClientsView
            clients={store.clients}
            invoices={store.invoices}
            payments={store.payments}
            onAddClient={handleAddClient}
            onUpdateClient={store.updateClient}
            onDeleteClient={handleDeleteClient}
            onArchiveClient={store.setClientArchived}
            onOpenPaymentModal={handleOpenPaymentModal}
            onSelectClientForClaim={handleSelectClientForClaim}
            onOpenStatement={handleOpenStatement}
            onOpenCsvImport={() => setIsCsvImportModalOpen(true)}
            canManage={can(currentUser, 'canManageClients')}
            canDelete={can(currentUser, 'canDeleteRecords')}
          />
        )}

        {currentTab === 'companies' && (
          <CompaniesView
            companies={store.companies}
            invoices={store.invoices}
            onAddCompany={store.addCompany}
            onUpdateCompany={store.updateCompany}
            onDeleteCompany={async (id) => {
              if (!guard('canDeleteRecords', 'حذف شركة')) return;
              const used = store.invoices.filter((i) => i.companyId === id).length;
              const ok = await requestConfirm({
                title: 'حذف الشركة المصدرة',
                message:
                  used > 0
                    ? `هذه الشركة مرتبطة بـ ${used} فاتورة. ستبقى الفواتير لكن بدون اسم شركة.`
                    : 'لم يتم استخدام هذه الشركة في أي فاتورة.',
                confirmLabel: 'حذف الشركة',
                danger: true,
              });
              if (!ok) return;
              const removed = store.deleteCompany(id);
              if (removed) {
                toast.warning('تم حذف الشركة', {
                  detail: removed.company.name,
                  undoLabel: 'تراجع',
                  onUndo: () => store.restoreCompany(removed.company, removed.index),
                });
              }
            }}
            canManage={can(currentUser, 'canManageCompanies')}
            canDelete={can(currentUser, 'canDeleteRecords')}
          />
        )}

        {currentTab === 'receipts' && (
          <ReceiptsView
            payments={store.payments}
            clients={store.clients}
            settings={store.settings}
            onOpenNewReceipt={() => handleOpenPaymentModal()}
            onDeleteReceipt={handleDeleteReceipt}
            onEditReceipt={(p) => {
              setEditingPayment(p);
              setIsPaymentModalOpen(true);
            }}
            canDelete={can(currentUser, 'canDeleteRecords')}
          />
        )}

        {currentTab === 'expenses' && (
          <ExpensesView
            expenses={store.expenses}
            companies={store.companies}
            onOpenNewExpense={handleOpenExpenseModal}
            onEditExpense={handleEditExpense}
            onDeleteExpense={handleDeleteExpense}
            settings={store.settings}
            canManage={can(currentUser, 'canManageExpenses')}
            canDelete={can(currentUser, 'canDeleteRecords')}
          />
        )}

        {currentTab === 'statement' && (
          <StatementView
            clients={store.clients}
            invoices={store.invoices}
            payments={store.payments}
            settings={store.settings}
            initialClientId={statementClientId}
          />
        )}

        {currentTab === 'tax-report' && (
          <TaxReportView
            invoices={store.invoices}
            clients={store.clients}
            companies={store.companies}
            settings={store.settings}
          />
        )}

        {currentTab === 'audit-log' && (
          <AuditLogView
            auditLogs={store.auditLogs}
            onClearLogs={store.clearAuditLogs}
            canClear={currentUser?.role === 'admin'}
          />
        )}

        {currentTab === 'settings' && (
          <SettingsView
            settings={store.settings}
            onSaveSettings={(s) => {
              store.saveSettings(s);
              toast.success('تم حفظ الإعدادات');
            }}
            onResetToDemo={async () => {
              const ok = await requestConfirm({
                title: 'استعادة البيانات التجريبية',
                message: 'سيتم استبدال كل بياناتك الحالية بالبيانات التجريبية الأولية.',
                confirmLabel: 'استعادة',
                danger: true,
              });
              if (!ok) return;
              store.resetToDemo();
              toast.info('تم استعادة البيانات التجريبية');
            }}
            onClearAllData={async () => {
              const ok = await requestConfirm({
                title: 'مسح كل البيانات',
                message: 'سيتم مسح جميع الفواتير والعملاء والسندات نهائياً.',
                detail: 'ننصح بتصدير نسخة احتياطية أولاً من نفس الشاشة.',
                confirmLabel: 'مسح نهائي',
                danger: true,
                requireText: 'مسح',
              });
              if (!ok) return;
              store.clearAllData();
              toast.warning('تم مسح البيانات — يمكنك البدء من الصفر');
            }}
            allData={{
              companies: store.companies,
              clients: store.clients,
              invoices: store.invoices,
              payments: store.payments,
              users: store.users,
            }}
            onRestoreData={(d) => {
              store.importBackup(d);
              toast.success('تم استعادة النسخة الاحتياطية');
            }}
            onExportBackup={async () => {
              const payload = store.exportBackup();
              const res = await saveBackupFile(
                `نسخة_احتياطية_النور_${new Date().toISOString().slice(0, 10)}.json`,
                JSON.stringify(payload, null, 2),
                store.settings.customBackupDir
              );
              toast.success('تم تصدير النسخة الاحتياطية', {
                detail: res.path
                  ? `حُفظت في: ${res.path}`
                  : 'تم تنزيل الملف في مجلد التنزيلات',
              });
            }}
            users={store.users}
            currentUser={currentUser}
            onAddUser={store.addUser}
            onUpdateUser={store.updateUser}
            onDeleteUser={store.deleteUser}
            onSwitchUser={store.switchUser}
            canManageUsers={can(currentUser, 'canEditSettings')}
          />
        )}

        {currentTab === 'claims' && (
          <MonthlyClaimsView
            clients={store.clients.filter((c) => !c.archived)}
            companies={store.companies}
            invoices={store.invoices}
            payments={store.payments}
            settings={store.settings}
            initialClientId={selectedClaimClientId}
            onOpenPaymentModal={handleOpenPaymentModal}
            onOpenNewInvoice={handleOpenNewInvoice}
          />
        )}
      </main>

      <InvoiceModal
        isOpen={isInvoiceModalOpen}
        onClose={() => {
          setIsInvoiceModalOpen(false);
          setEditingInvoice(null);
        }}
        onSave={handleSaveInvoice}
        clients={store.clients.filter((c) => !c.archived)}
        companies={store.companies}
        initialData={editingInvoice}
        settings={store.settings}
        invoiceNumbers={store.invoices.filter((i) => i.id !== editingInvoice?.id).map((i) => i.invoiceNumber)}
      />

      <PaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => {
          setIsPaymentModalOpen(false);
          setEditingPayment(null);
        }}
        onSave={(data) => {
          const p = store.savePayment(data, editingPayment?.id);
          toast.success(editingPayment ? 'تم تعديل السند' : 'تم تسجيل السند وتحديث المسدد تلقائياً', {
            detail: p.receiptNumber,
          });
          setEditingPayment(null);
        }}
        editingPayment={editingPayment}
        clients={store.clients.filter((c) => !c.archived)}
        defaultClientId={activePaymentClientId}
        settings={store.settings}
        receipts={store.payments
          .filter((p) => p.id !== editingPayment?.id)
          .map((p) => p.receiptNumber || '')}
      />

      <ExpenseModal
        isOpen={isExpenseModalOpen}
        onClose={() => {
          setIsExpenseModalOpen(false);
          setEditingExpense(null);
        }}
        onSave={(data) => {
          const exp = store.saveExpense(data, editingExpense?.id);
          toast.success(editingExpense ? 'تم تعديل سند الصرف' : 'تم تسجيل سند الصرف بالخزينة', {
            detail: exp.expenseNumber,
          });
          setEditingExpense(null);
        }}
        editingExpense={editingExpense}
        companies={store.companies}
        settings={store.settings}
        existingExpenseNumbers={store.expenses
          .filter((e) => e.id !== editingExpense?.id)
          .map((e) => e.expenseNumber)}
      />

      <UserSwitchModal
        isOpen={isUserSwitchModalOpen}
        onClose={() => setIsUserSwitchModalOpen(false)}
        users={store.users}
        currentUser={currentUser}
        onSelectUser={store.switchUser}
      />

      <PdfImportModal
        isOpen={isPdfImportModalOpen}
        onClose={() => setIsPdfImportModalOpen(false)}
        clients={store.clients}
        companies={store.companies}
        existingInvoices={store.invoices}
        settings={store.settings}
        onConfirmImport={handlePdfImportConfirm}
        onGoToInvoices={() => setCurrentTab('invoices')}
      />

      <CsvImportModal
        isOpen={isCsvImportModalOpen}
        onClose={() => setIsCsvImportModalOpen(false)}
        clients={store.clients}
        companies={store.companies}
        existingInvoices={store.invoices}
        onImportClients={(newClients) => {
          newClients.forEach((c) => store.addClient(c));
          toast.success(`تم استيراد ${newClients.length} عميل من ملف Excel/CSV`);
        }}
        onImportInvoices={(newInvoices) => {
          newInvoices.forEach((i) => store.saveInvoice(i));
          toast.success(`تم استيراد ${newInvoices.length} فاتورة من ملف Excel/CSV`);
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <ToastProvider>
        <ConfirmProvider>
          <AppBootstrap />
        </ConfirmProvider>
      </ToastProvider>
    </StoreProvider>
  );
}

/** تشغيل النسخة الاحتياطية التلقائية ثم عرض الواجهة */
function AppBootstrap() {
  const store = useStore();
  useEffect(() => {
    // نسخة احتياطية تلقائية مرة كل يوم (تُنزَّل في مجلد التنزيلات)
    // بعد 10 ثوانٍ من الفتح — بدون فتح أي نافذة
    const t = setTimeout(() => void store.autoBackup(), 10000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <Shell />;
}
