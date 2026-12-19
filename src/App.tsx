import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  BarChart3,
  FileSpreadsheet,
  History,
  LogOut,
  Menu,
  Package,
  Receipt,
  X,
} from 'lucide-react';
import { BillHistoryView } from './components/BillHistoryView.tsx';
import { BillingView } from './components/BillingView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { StockManagementView } from './components/StockManagementView.tsx';
import {
  auth,
  db,
  handleFirestoreError,
  logOut,
  OperationType,
  signInWithGoogle,
} from './lib/firebase.ts';
import { ensureWorkspaceSettings } from './services/firestoreService.ts';
import {
  BUSINESS_INFO,
  type Bill,
  type Expense,
  type Product,
  type StockLog,
  type WorkspaceSettings,
} from './types.ts';

type ActivePage = 'dashboard' | 'stock' | 'billing' | 'bills';

const NAV_ITEMS: { id: ActivePage; label: string; icon: typeof BarChart3 }[] = [
  { id: 'dashboard', label: 'Business Dashboard', icon: BarChart3 },
  { id: 'stock', label: 'Stock Management', icon: Package },
  { id: 'billing', label: 'New Billing', icon: Receipt },
  { id: 'bills', label: 'Saved Bills', icon: FileSpreadsheet },
];

function WorkspaceShell() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [activePage, setActivePage] = useState<ActivePage>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [stockLogs, setStockLogs] = useState<StockLog[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [settings, setSettings] = useState<WorkspaceSettings | null>(null);
  const [dataLoading, setDataLoading] = useState(true);
  const [runtimeError, setRuntimeError] = useState<Error | null>(null);

  if (runtimeError) {
    throw runtimeError;
  }

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !uid) {
      setProducts([]);
      setStockLogs([]);
      setExpenses([]);
      setBills([]);
      setSettings(null);
      setDataLoading(false);
      return;
    }

    setDataLoading(true);
    ensureWorkspaceSettings(uid).catch((err) => {
      setRuntimeError(err instanceof Error ? err : new Error(String(err)));
    });

    const settingsUnsub = onSnapshot(
      doc(db, 'workspaceSettings', uid),
      (snap) => {
        if (snap.exists()) {
          setSettings(snap.data() as WorkspaceSettings);
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `workspaceSettings/${uid}`);
        } catch (e) {
          setRuntimeError(e as Error);
        }
      },
    );

    const productsQuery = query(
      collection(db, 'products'),
      where('ownerId', '==', uid),
      limit(100),
    );
    const productsUnsub = onSnapshot(
      productsQuery,
      (snap) => {
        setProducts(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Product));
        setDataLoading(false);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'products');
        } catch (e) {
          setRuntimeError(e as Error);
        }
      },
    );

    const logsQuery = query(
      collection(db, 'stockLogs'),
      where('ownerId', '==', uid),
      limit(200),
    );
    const logsUnsub = onSnapshot(
      logsQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as StockLog);
        list.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
        setStockLogs(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'stockLogs');
        } catch (e) {
          setRuntimeError(e as Error);
        }
      },
    );

    const expensesQuery = query(
      collection(db, 'expenses'),
      where('ownerId', '==', uid),
      limit(300),
    );
    const expensesUnsub = onSnapshot(
      expensesQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Expense);
        list.sort((a, b) => b.date.localeCompare(a.date));
        setExpenses(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'expenses');
        } catch (e) {
          setRuntimeError(e as Error);
        }
      },
    );

    const billsQuery = query(
      collection(db, 'bills'),
      where('ownerId', '==', uid),
      limit(300),
    );
    const billsUnsub = onSnapshot(
      billsQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Bill);
        list.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
        setBills(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'bills');
        } catch (e) {
          setRuntimeError(e as Error);
        }
      },
    );

    return () => {
      settingsUnsub();
      productsUnsub();
      logsUnsub();
      expensesUnsub();
      billsUnsub();
    };
  }, [authReady, uid]);

  async function handleSignIn() {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign in failed. Please try again.');
    } finally {
      setSigningIn(false);
    }
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-64 space-y-3">
          <div className="h-6 bg-slate-200 rounded animate-pulse" />
          <div className="h-4 bg-slate-200 rounded w-3/4 animate-pulse" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <div>
            <div className="text-xs font-semibold tracking-wider text-amber-700 uppercase">
              Business Management System
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mt-1">{BUSINESS_INFO.name}</h1>
            <p className="text-sm text-slate-500 mt-1">{BUSINESS_INFO.tagline}</p>
          </div>

          <div className="border-y border-slate-100 py-4 space-y-1.5 text-xs text-slate-600">
            <div>
              GSTIN: <span className="font-mono font-medium text-slate-900">{BUSINESS_INFO.gstin}</span>
            </div>
            <div>
              Contact: <span className="font-mono text-slate-900">{BUSINESS_INFO.phoneDisplay}</span>
            </div>
          </div>

          {authError && (
            <div className="bg-red-50 border border-red-200 text-red-800 px-3 py-2.5 rounded-lg text-xs">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={handleSignIn}
            className="w-full py-2.5 px-4 text-sm font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors"
          >
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>

          <p className="text-xs text-slate-400 text-center">
            All stock records, expenses, and customer bills are securely saved to your account.
          </p>
        </div>
      </div>
    );
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activePage)!;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-slate-900 text-slate-100 min-h-screen">
        <div className="px-6 py-6 border-b border-slate-800">
          <div className="text-lg font-bold tracking-tight text-white">{BUSINESS_INFO.name}</div>
          <div className="text-[11px] font-mono text-amber-300 mt-1">
            GSTIN: {BUSINESS_INFO.gstin}
          </div>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-4 py-4 border-t border-slate-800 text-xs text-slate-400 space-y-3">
          <div className="truncate">
            <div className="text-slate-200 font-medium truncate">
              {user.displayName || 'MM TRADER Admin'}
            </div>
            <div className="truncate text-[11px]">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={() => logOut()}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Header + Drawer */}
      <div className="no-print lg:hidden bg-slate-900 text-white px-4 py-3.5 flex items-center justify-between">
        <div>
          <div className="text-base font-bold">{BUSINESS_INFO.name}</div>
          <div className="text-[11px] font-mono text-amber-300">{BUSINESS_INFO.gstin}</div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className="p-2 text-slate-200 hover:text-white rounded-lg"
          aria-label="Toggle navigation menu"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileMenuOpen && (
        <div className="no-print lg:hidden bg-slate-900 text-slate-100 border-t border-slate-800 px-3 py-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActivePage(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg ${
                  active ? 'bg-amber-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => logOut()}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800 rounded-lg"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="no-print bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-lg font-semibold text-slate-900 truncate">{currentNav.label}</h1>
            <p className="text-xs text-slate-500 truncate">
              {BUSINESS_INFO.name} · Contact: {BUSINESS_INFO.phoneDisplay}
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            {activePage !== 'billing' && (
              <button
                type="button"
                onClick={() => setActivePage('billing')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Receipt className="w-3.5 h-3.5" />
                Create Bill
              </button>
            )}
            {activePage === 'billing' && (
              <button
                type="button"
                onClick={() => setActivePage('bills')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-200 bg-white text-slate-700 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <History className="w-3.5 h-3.5" />
                View Saved Bills
              </button>
            )}
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto print:p-0 print:max-w-none">
          {activePage === 'dashboard' && (
            <DashboardView
              uid={user.uid}
              products={products}
              bills={bills}
              expenses={expenses}
              onNavigateToStock={() => setActivePage('stock')}
              onNavigateToBilling={() => setActivePage('billing')}
            />
          )}

          {activePage === 'stock' && (
            <StockManagementView
              uid={user.uid}
              products={products}
              stockLogs={stockLogs}
              settings={settings}
              loading={dataLoading}
            />
          )}

          {activePage === 'billing' && (
            <BillingView
              uid={user.uid}
              products={products}
              settings={settings}
              onNavigateToStock={() => setActivePage('stock')}
            />
          )}

          {activePage === 'bills' && (
            <BillHistoryView
              uid={user.uid}
              bills={bills}
              loading={dataLoading}
              onCreateNewBill={() => setActivePage('billing')}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceShell />
    </ErrorBoundary>
  );
}
