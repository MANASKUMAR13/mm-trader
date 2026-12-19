import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { addExpense, removeExpense } from '../services/firestoreService.ts';
import {
  PRODUCT_CATEGORIES,
  type Bill,
  type Expense,
  type Product,
} from '../types.ts';
import {
  formatDisplayDate,
  formatINR,
  formatINRCompact,
  formatNumber,
  getTodayISO,
} from '../utils/formatters.ts';

interface DashboardViewProps {
  uid: string;
  products: Product[];
  bills: Bill[];
  expenses: Expense[];
  onNavigateToStock: () => void;
  onNavigateToBilling: () => void;
}

const EXPENSE_CATEGORIES = [
  'Transport & Freight',
  'Godown & Rent',
  'Loading / Labour',
  'Electricity & Utilities',
  'Staff & Office',
  'Miscellaneous',
];

function startOfWeekISO(): string {
  const now = new Date();
  const day = now.getDay();
  const diff = day === 0 ? 6 : day - 1; // Monday start
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diff);
  const y = monday.getFullYear();
  const m = String(monday.getMonth() + 1).padStart(2, '0');
  const d = String(monday.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function startOfMonthISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

export function DashboardView({
  uid,
  products,
  bills,
  expenses,
  onNavigateToStock,
  onNavigateToBilling,
}: DashboardViewProps) {
  const [chartMode, setChartMode] = useState<'today' | 'weekly' | 'monthly'>('today');

  // Expense form state
  const [expDate, setExpDate] = useState(getTodayISO());
  const [expCategory, setExpCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [savingExp, setSavingExp] = useState(false);
  const [expError, setExpError] = useState<string | null>(null);
  const [expSuccess, setExpSuccess] = useState<string | null>(null);

  const metrics = useMemo(() => {
    const todayISO = getTodayISO();
    const weekStart = startOfWeekISO();
    const monthStart = startOfMonthISO();

    const todayBills = bills.filter((b) => b.invoiceDate === todayISO);
    const todaySales = todayBills.reduce((sum, b) => sum + b.grandTotal, 0);
    const todayExpensesList = expenses.filter((e) => e.date === todayISO);
    const todayExpenses = todayExpensesList.reduce((sum, e) => sum + e.amount, 0);

    const weeklyBills = bills.filter((b) => b.invoiceDate >= weekStart);
    const weeklySales = weeklyBills.reduce((sum, b) => sum + b.grandTotal, 0);

    const monthlyBills = bills.filter((b) => b.invoiceDate >= monthStart);
    const monthlySales = monthlyBills.reduce((sum, b) => sum + b.grandTotal, 0);

    const totalRevenue = bills.reduce((sum, b) => sum + b.grandTotal, 0);

    const weeklyExpenses = expenses
      .filter((e) => e.date >= weekStart)
      .reduce((sum, e) => sum + e.amount, 0);

    const monthlyExpenses = expenses
      .filter((e) => e.date >= monthStart)
      .reduce((sum, e) => sum + e.amount, 0);

    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);

    const totalStockValue = products.reduce(
      (sum, p) => sum + p.quantity * p.purchasePrice,
      0,
    );
    const totalStockUnits = products.reduce((sum, p) => sum + p.quantity, 0);
    const lowStockProducts = products.filter((p) => p.quantity <= p.minStockAlert);

    return {
      todayISO,
      todayBills,
      todaySales,
      todayExpenses,
      weeklyBillsCount: weeklyBills.length,
      weeklySales,
      monthlyBillsCount: monthlyBills.length,
      monthlySales,
      totalRevenue,
      weeklyExpenses,
      monthlyExpenses,
      totalExpenses,
      totalTransactions: bills.length,
      totalStockValue,
      totalStockUnits,
      lowStockProducts,
    };
  }, [bills, expenses, products]);

  // Weekly 7-day breakdown & Monthly 6-month breakdown
  const chartRows = useMemo(() => {
    if (chartMode === 'weekly') {
      const rows: { label: string; key: string; sales: number; expenses: number; billsCount: number }[] = [];
      const today = new Date();
      for (let i = 6; i >= 0; i--) {
        const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate(),
        ).padStart(2, '0')}`;
        const label = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' });
        const dayBills = bills.filter((b) => b.invoiceDate === iso);
        const sales = dayBills.reduce((s, b) => s + b.grandTotal, 0);
        const dayExp = expenses
          .filter((e) => e.date === iso)
          .reduce((s, e) => s + e.amount, 0);
        rows.push({ label, key: iso, sales, expenses: dayExp, billsCount: dayBills.length });
      }
      return rows;
    }

    const rows: { label: string; key: string; sales: number; expenses: number; billsCount: number }[] = [];
    const today = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const prefix = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
      const monthBills = bills.filter((b) => b.invoiceDate.startsWith(prefix));
      const sales = monthBills.reduce((s, b) => s + b.grandTotal, 0);
      const monthExp = expenses
        .filter((e) => e.date.startsWith(prefix))
        .reduce((s, e) => s + e.amount, 0);
      rows.push({ label, key: prefix, sales, expenses: monthExp, billsCount: monthBills.length });
    }
    return rows;
  }, [chartMode, bills, expenses]);

  const maxChartVal = useMemo(() => {
    const m = Math.max(
      1,
      ...chartRows.map((r) => Math.max(r.sales, r.expenses)),
    );
    return m;
  }, [chartRows]);

  const stockByCategory = useMemo(() => {
    return PRODUCT_CATEGORIES.map((cat) => {
      const list = products.filter((p) => p.category === cat);
      const qty = list.reduce((s, p) => s + p.quantity, 0);
      const val = list.reduce((s, p) => s + p.quantity * p.purchasePrice, 0);
      return { category: cat, count: list.length, qty, val };
    });
  }, [products]);

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(expAmount);
    if (!expDesc.trim()) {
      setExpError('Please enter an expense description.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setExpError('Please enter a valid expense amount greater than 0.');
      return;
    }
    setSavingExp(true);
    setExpError(null);
    setExpSuccess(null);
    try {
      await addExpense(uid, {
        date: expDate,
        description: expDesc,
        category: expCategory,
        amount: amt,
      });
      setExpDesc('');
      setExpAmount('');
      setExpSuccess('Daily expense recorded.');
    } catch (err) {
      setExpError(err instanceof Error ? err.message : 'Failed to record expense.');
    } finally {
      setSavingExp(false);
    }
  }

  async function handleDeleteExpense(id: string) {
    try {
      await removeExpense(id);
    } catch (err) {
      setExpError(err instanceof Error ? err.message : 'Failed to delete expense.');
    }
  }

  return (
    <div className="space-y-6">
      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setChartMode('today')}
          className={`text-left bg-white border rounded-xl p-5 transition-colors hover:border-slate-400 ${
            chartMode === 'today' ? 'border-slate-900 ring-1 ring-slate-900/10' : 'border-slate-200'
          }`}
        >
          <div className="text-xs font-medium text-slate-500">Today&apos;s Sales</div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1.5">
            {formatINR(metrics.todaySales)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {metrics.todayBills.length} bill{metrics.todayBills.length === 1 ? '' : 's'} today
          </div>
        </button>

        <button
          type="button"
          onClick={() => setChartMode('weekly')}
          className={`text-left bg-white border rounded-xl p-5 transition-colors hover:border-slate-400 ${
            chartMode === 'weekly' ? 'border-slate-900 ring-1 ring-slate-900/10' : 'border-slate-200'
          }`}
        >
          <div className="text-xs font-medium text-slate-500">Weekly Sales</div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1.5">
            {formatINR(metrics.weeklySales)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {metrics.weeklyBillsCount} bill{metrics.weeklyBillsCount === 1 ? '' : 's'} this week
          </div>
        </button>

        <button
          type="button"
          onClick={() => setChartMode('monthly')}
          className={`text-left bg-white border rounded-xl p-5 transition-colors hover:border-slate-400 ${
            chartMode === 'monthly' ? 'border-slate-900 ring-1 ring-slate-900/10' : 'border-slate-200'
          }`}
        >
          <div className="text-xs font-medium text-slate-500">Monthly Sales</div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1.5">
            {formatINR(metrics.monthlySales)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {metrics.monthlyBillsCount} bill{metrics.monthlyBillsCount === 1 ? '' : 's'} this month
          </div>
        </button>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Total Transactions</div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-1.5">
            {metrics.totalTransactions}
            <span className="text-xs font-sans font-normal text-slate-500 ml-1.5">bills</span>
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Stock Valuation: <span className="font-mono text-slate-700">{formatINRCompact(metrics.totalStockValue)}</span>
          </div>
        </div>
      </div>

      {/* Main Split: Sales & Expenses Graph/Table + Available Stock Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left 8 cols: Sales & Expenses Performance Chart + Table */}
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Sales &amp; Expenses Overview
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Compare invoice revenue against business expenses
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              <button
                type="button"
                onClick={() => setChartMode('today')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  chartMode === 'today'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setChartMode('weekly')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  chartMode === 'weekly'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Weekly (7 Days)
              </button>
              <button
                type="button"
                onClick={() => setChartMode('monthly')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  chartMode === 'monthly'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Monthly (6 Months)
              </button>
            </div>
          </div>

          {chartMode === 'today' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-y border-slate-100 py-4">
                <div>
                  <div className="text-xs text-slate-500">
                    Sales · {formatDisplayDate(metrics.todayISO)}
                  </div>
                  <div className="text-xl font-bold font-mono text-slate-900 mt-0.5">
                    {formatINR(metrics.todaySales)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Today&apos;s Expenses</div>
                  <div className="text-xl font-bold font-mono text-amber-700 mt-0.5">
                    {formatINR(metrics.todayExpenses)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Net Today</div>
                  <div
                    className={`text-xl font-bold font-mono mt-0.5 ${
                      metrics.todaySales - metrics.todayExpenses >= 0
                        ? 'text-emerald-700'
                        : 'text-red-700'
                    }`}
                  >
                    {formatINR(metrics.todaySales - metrics.todayExpenses)}
                  </div>
                </div>
              </div>

              {metrics.todayBills.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <p className="text-sm text-slate-500">
                    No sales recorded today ({formatDisplayDate(metrics.todayISO)}).
                  </p>
                  <button
                    type="button"
                    onClick={onNavigateToBilling}
                    className="inline-flex items-center justify-center px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors"
                  >
                    Create First Bill Today
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-y border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-2.5 px-3">Invoice No</th>
                        <th className="py-2.5 px-3">Customer</th>
                        <th className="py-2.5 px-3">Items</th>
                        <th className="py-2.5 px-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {metrics.todayBills.map((bill) => (
                        <tr key={bill.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                            {bill.invoiceNumber}
                          </td>
                          <td className="py-2.5 px-3 text-slate-800">{bill.customerName}</td>
                          <td className="py-2.5 px-3 text-xs text-slate-600 max-w-[220px] truncate">
                            {bill.itemsSummary}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                            {formatINR(bill.grandTotal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-slate-200 bg-slate-50 font-semibold text-sm">
                        <td className="py-2.5 px-3" colSpan={3}>
                          Total Today ({metrics.todayBills.length}{' '}
                          {metrics.todayBills.length === 1 ? 'bill' : 'bills'})
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-900 whitespace-nowrap">
                          {formatINR(metrics.todaySales)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Bar Chart */}
              <div className="pt-2">
                <div className="flex items-center gap-5 text-xs text-slate-600 mb-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-slate-900 inline-block" />
                    Sales Revenue
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-amber-600 inline-block" />
                    Business Expenses
                  </span>
                </div>

                <div className="grid grid-cols-7 sm:grid-cols-6 md:grid-cols-7 gap-3 items-end h-44 border-b border-slate-200 pb-2">
                  {chartRows.map((row) => {
                    const salesHeight = Math.max(4, Math.round((row.sales / maxChartVal) * 140));
                    const expHeight = Math.max(4, Math.round((row.expenses / maxChartVal) * 140));
                    return (
                      <div key={row.key} className="flex flex-col items-center justify-end h-full">
                        <div className="flex items-end gap-1 h-36">
                          <div
                            title={`Sales: ${formatINR(row.sales)}`}
                            style={{ height: `${row.sales > 0 ? salesHeight : 3}px` }}
                            className={`w-3.5 sm:w-4 rounded-t ${
                              row.sales > 0 ? 'bg-slate-900' : 'bg-slate-200'
                            }`}
                          />
                          <div
                            title={`Expenses: ${formatINR(row.expenses)}`}
                            style={{ height: `${row.expenses > 0 ? expHeight : 3}px` }}
                            className={`w-3.5 sm:w-4 rounded-t ${
                              row.expenses > 0 ? 'bg-amber-600' : 'bg-slate-200'
                            }`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="grid grid-cols-7 sm:grid-cols-6 md:grid-cols-7 gap-3 mt-2 text-center">
                  {chartRows.map((row) => (
                    <div key={row.key} className="text-[11px] font-medium text-slate-500 truncate">
                      {row.label}
                    </div>
                  ))}
                </div>
              </div>

              {/* Tabular Sales & Expense Breakdown */}
              <div className="overflow-x-auto pt-2">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-3">Period</th>
                      <th className="py-2.5 px-3 text-right">Bills</th>
                      <th className="py-2.5 px-3 text-right">Sales</th>
                      <th className="py-2.5 px-3 text-right">Expenses</th>
                      <th className="py-2.5 px-3 text-right">Net Difference</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {chartRows.map((row) => {
                      const net = row.sales - row.expenses;
                      return (
                        <tr key={row.key} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-medium text-slate-800">{row.label}</td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                            {row.billsCount}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-900">
                            {formatINR(row.sales)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-amber-700">
                            {formatINR(row.expenses)}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono font-semibold ${
                              net >= 0 ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {formatINR(net)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Right 4 cols: Available Stock Summary */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Available Stock Summary</h3>
              <button
                type="button"
                onClick={onNavigateToStock}
                className="text-xs font-medium text-amber-700 hover:text-amber-800"
              >
                Manage Stock →
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {formatNumber(metrics.totalStockUnits)} total units across {products.length} products
            </p>

            <div className="mt-4 divide-y divide-slate-100 border-y border-slate-100">
              {stockByCategory.map((row) => (
                <div key={row.category} className="py-3 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{row.category}</div>
                    <div className="text-xs text-slate-500">{row.count} products</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-mono font-semibold text-slate-900">
                      {formatNumber(row.qty)} units
                    </div>
                    <div className="text-xs font-mono text-slate-500">{formatINR(row.val)}</div>
                  </div>
                </div>
              ))}
            </div>

            {metrics.lowStockProducts.length > 0 && (
              <div className="mt-4">
                <div className="text-xs font-semibold text-red-700 mb-2">
                  Low Stock Alerts ({metrics.lowStockProducts.length})
                </div>
                <ul className="space-y-1.5 text-xs">
                  {metrics.lowStockProducts.slice(0, 5).map((p) => (
                    <li key={p.id} className="flex items-center justify-between text-slate-700">
                      <span className="truncate pr-2">{p.name}</span>
                      <span className="font-mono font-semibold text-red-700 whitespace-nowrap">
                        {formatNumber(p.quantity)} {p.unit}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onNavigateToBilling}
            className="w-full py-2.5 px-4 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            Create Customer Bill
          </button>
        </div>
      </div>

      {/* Daily Business Expenses Section */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Add Expense Form */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-base font-semibold text-slate-900">Add Daily Business Expense</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Record transport, loading, rent, or miscellaneous shop expenses.
          </p>

          {expError && (
            <div className="mt-3 bg-red-50 border border-red-200 text-red-800 px-3 py-2 rounded-lg text-xs">
              {expError}
            </div>
          )}
          {expSuccess && (
            <div className="mt-3 bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-2 rounded-lg text-xs">
              {expSuccess}
            </div>
          )}

          <form onSubmit={handleAddExpense} className="mt-4 space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
              <input
                type="text"
                required
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                placeholder="e.g. Truck unloading freight charges"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount (₹)</label>
              <input
                type="number"
                min="1"
                step="any"
                required
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={savingExp}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors"
            >
              <Plus className="w-4 h-4" />
              {savingExp ? 'Saving...' : 'Save Daily Expense'}
            </button>
          </form>
        </div>

        {/* Recent Expenses Table */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Recent Business Expenses</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Permanent ledger of recorded daily expenses
              </p>
            </div>
            <span className="text-xs font-mono font-medium text-slate-600">
              Total: {formatINR(metrics.totalExpenses)}
            </span>
          </div>

          {expenses.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No business expenses recorded yet. Use the form on the left to log your first expense.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 px-3 text-right w-12">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {formatDisplayDate(exp.date)}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900">{exp.description}</div>
                        <div className="text-xs text-slate-500">{exp.category}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {formatINR(exp.amount)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteExpense(exp.id)}
                          title="Delete expense"
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
