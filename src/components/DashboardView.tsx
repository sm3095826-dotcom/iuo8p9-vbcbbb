import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  Package,
  PackagePlus,
  Plus,
  Receipt,
  SlidersHorizontal,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { useERP } from '../contexts/ERPContext';
import { useT } from '../i18n/translations';
import { calculateProfitLoss, formatINR } from '../lib/costing';
import type { DashboardWidgetConfig } from '../types/erp';

type DateRangeMode = 'today' | '7d' | 'month' | 'year' | 'all';

export const DashboardView: React.FC<{ onQuickPurchase: () => void }> = ({ onQuickPurchase }) => {
  const {
    settings,
    language,
    products,
    customers,
    suppliers,
    sales,
    purchases,
    payments,
    expenses,
    setActiveSection,
    setSelectedCustomerId,
    setSelectedProductId,
    setActiveInvoiceId,
    updateSettingsSection,
    isAdminUser,
    can,
  } = useERP();

  const t = useT(language);
  const sym = settings.business.currencySymbol || '₹';
  const [dateRange, setDateRange] = useState<DateRangeMode>(settings.dashboard.defaultDateRange || 'month');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [draftWidgets, setDraftWidgets] = useState<DashboardWidgetConfig[]>(settings.dashboard.widgets);
  const [graphTab, setGraphTab] = useState<'all' | 'sales' | 'purchases' | 'profit'>('all');

  const todayStr = new Date().toISOString().slice(0, 10);
  const monthPrefix = todayStr.slice(0, 7);
  const yearPrefix = todayStr.slice(0, 4);

  const inRange = (dateStr?: string) => {
    if (!dateStr) return false;
    if (customStart && customEnd) return dateStr >= customStart && dateStr <= customEnd;
    if (dateRange === 'today') return dateStr === todayStr;
    if (dateRange === '7d') {
      const cutoff = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
      return dateStr >= cutoff;
    }
    if (dateRange === 'month') return dateStr.startsWith(monthPrefix);
    if (dateRange === 'year') return dateStr.startsWith(yearPrefix);
    return true;
  };

  const metrics = useMemo(() => {
    const todaySalesList = sales.filter((s) => s.status !== 'cancelled' && s.saleDate === todayStr);
    const todayPurchasesList = purchases.filter((p) => p.status !== 'cancelled' && p.purchaseDate === todayStr);
    const todayExpensesList = expenses.filter((e) => e.expenseDate === todayStr);

    const monthSalesList = sales.filter((s) => s.status !== 'cancelled' && s.saleDate?.startsWith(monthPrefix));
    const monthPurchasesList = purchases.filter((p) => p.status !== 'cancelled' && p.purchaseDate?.startsWith(monthPrefix));
    const monthExpensesList = expenses.filter((e) => e.expenseDate?.startsWith(monthPrefix));

    const rangeSalesList = sales.filter((s) => s.status !== 'cancelled' && inRange(s.saleDate));
    const rangePurchasesList = purchases.filter((p) => p.status !== 'cancelled' && inRange(p.purchaseDate));
    const rangeExpensesList = expenses.filter((e) => inRange(e.expenseDate));

    const todayPL = calculateProfitLoss(todaySalesList, todayPurchasesList, todayExpensesList);
    const monthPL = calculateProfitLoss(monthSalesList, monthPurchasesList, monthExpensesList);
    const rangePL = calculateProfitLoss(rangeSalesList, rangePurchasesList, rangeExpensesList);

    const totalStockValue = products.reduce(
      (sum, p) => sum + Math.max(0, p.currentStock) * (p.avgCost || p.purchasePrice || 0),
      0
    );
    const totalCustomerDue = customers.reduce((sum, c) => sum + Math.max(0, c.outstandingDue || 0), 0);
    const pendingKhataCount = customers.filter((c) => c.outstandingDue > 0).length;
    const totalSupplierDue = suppliers.reduce((sum, s) => sum + Math.max(0, s.outstandingDue || 0), 0);
    const lowStockList = products.filter((p) => p.status === 'active' && p.currentStock <= p.minStock);

    return {
      todaySales: todayPL.netSales,
      todayPurchases: todayPL.totalPurchases,
      todayProfit: todayPL.netProfit,
      monthlySales: monthPL.netSales,
      monthlyPurchases: monthPL.totalPurchases,
      monthlyProfit: monthPL.netProfit,
      rangeSales: rangePL.netSales,
      rangePurchases: rangePL.totalPurchases,
      rangeProfit: rangePL.netProfit,
      rangeExpenses: rangePL.totalExpenses,
      totalStockValue: Math.round(totalStockValue),
      totalCustomerDue: Math.round(totalCustomerDue),
      pendingKhataCount,
      totalSupplierDue: Math.round(totalSupplierDue),
      lowStockList,
    };
  }, [sales, purchases, expenses, products, customers, suppliers, todayStr, monthPrefix, dateRange, customStart, customEnd]);

  // 7-day chart buckets
  const chartData = useMemo(() => {
    const days: { date: string; label: string; sales: number; purchases: number; profit: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const iso = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      const dSales = sales.filter((s) => s.status !== 'cancelled' && s.saleDate === iso);
      const dPur = purchases.filter((p) => p.status !== 'cancelled' && p.purchaseDate === iso);
      const dExp = expenses.filter((e) => e.expenseDate === iso);
      const pl = calculateProfitLoss(dSales, dPur, dExp);
      days.push({
        date: iso,
        label,
        sales: pl.netSales,
        purchases: pl.totalPurchases,
        profit: Math.max(0, pl.netProfit),
      });
    }
    return days;
  }, [sales, purchases, expenses]);

  const maxChartVal = useMemo(
    () => Math.max(1000, ...chartData.flatMap((d) => [d.sales, d.purchases, d.profit])),
    [chartData]
  );

  const topProducts = useMemo(() => {
    const map: Record<string, { id: string; name: string; unit: string; qty: number; revenue: number }> = {};
    for (const s of sales) {
      if (s.status === 'cancelled') continue;
      for (const item of s.items || []) {
        if (!map[item.productId]) {
          map[item.productId] = { id: item.productId, name: item.productName, unit: item.unit, qty: 0, revenue: 0 };
        }
        map[item.productId].qty += item.qty;
        map[item.productId].revenue += item.total;
      }
    }
    return Object.values(map).sort((a, b) => b.revenue - a.revenue).slice(0, 5);
  }, [sales]);

  const recentCustomerPayments = useMemo(
    () => payments.filter((p) => p.partyType === 'customer').slice(0, 5),
    [payments]
  );

  const activeWidgets = useMemo(
    () => [...(editMode ? draftWidgets : settings.dashboard.widgets)].sort((a, b) => a.order - b.order),
    [editMode, draftWidgets, settings.dashboard.widgets]
  );

  const isWidgetVisible = (id: DashboardWidgetConfig['id']) =>
    activeWidgets.find((w) => w.id === id)?.visible ?? true;

  const moveWidget = (index: number, dir: -1 | 1) => {
    const sorted = [...draftWidgets].sort((a, b) => a.order - b.order);
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= sorted.length) return;
    const tempOrder = sorted[index].order;
    sorted[index] = { ...sorted[index], order: sorted[targetIdx].order };
    sorted[targetIdx] = { ...sorted[targetIdx], order: tempOrder };
    setDraftWidgets(sorted);
  };

  const handleSaveLayout = async () => {
    await updateSettingsSection('dashboard', {
      defaultDateRange: dateRange,
      widgets: draftWidgets,
    });
    setEditMode(false);
  };

  const cardRadius =
    settings.appearance.cardStyle === 'flat'
      ? 'rounded-2xl border border-slate-200 dark:border-slate-800'
      : settings.appearance.cardStyle === 'bordered'
      ? 'rounded-2xl border border-slate-200 dark:border-slate-800 shadow-none'
      : 'rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs';

  const rangeHeadlineLabel =
    dateRange === 'today'
      ? t('todaySales')
      : dateRange === 'month'
      ? t('monthlySales')
      : dateRange === '7d'
      ? 'Last 7 Days Sales'
      : dateRange === 'year'
      ? 'This Year Sales'
      : 'All Time Sales';

  return (
    <div className="space-y-6">
      {/* Top Hero Strip + Date Filters & Customize Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {rangeHeadlineLabel}
          </div>
          <div className="text-3xl lg:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight tabular-nums sensitive-figure mt-0.5">
            {formatINR(metrics.rangeSales, sym)}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Date Range Segmented Pill */}
          <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
            {(
              [
                { id: 'today', label: 'Daily View' },
                { id: '7d', label: '7D' },
                { id: 'month', label: 'Monthly View' },
                { id: 'year', label: 'Year' },
                { id: 'all', label: 'All' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => {
                  setDateRange(opt.id);
                  setCustomStart('');
                  setCustomEnd('');
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  dateRange === opt.id && !customStart
                    ? 'text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                style={
                  dateRange === opt.id && !customStart
                    ? { backgroundColor: settings.appearance.primaryColor }
                    : undefined
                }
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="hidden xl:flex items-center gap-1.5">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
          </div>

          {isAdminUser && (
            <button
              onClick={() => {
                if (editMode) handleSaveLayout();
                else {
                  setDraftWidgets(settings.dashboard.widgets);
                  setEditMode(true);
                }
              }}
              className={`h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                editMode
                  ? 'bg-emerald-600 text-white border-emerald-700'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
              }`}
            >
              {editMode ? <Check className="w-3.5 h-3.5" /> : <SlidersHorizontal className="w-3.5 h-3.5" />}
              {editMode ? t('saveLayout') : t('customizeDashboard')}
            </button>
          )}
        </div>
      </div>

      {/* Inline Widget Customizer Drawer */}
      {editMode && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-blue-200 dark:border-blue-900 p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Customize Dashboard Widgets
              </h3>
              <p className="text-xs text-slate-500">
                Show/hide widgets, change their size, or reorder layout, then click Save Layout.
              </p>
            </div>
            <button
              onClick={() => setEditMode(false)}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {activeWidgets.map((w, idx) => (
              <div
                key={w.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    onClick={() =>
                      setDraftWidgets((prev) =>
                        prev.map((x) => (x.id === w.id ? { ...x, visible: !x.visible } : x))
                      )
                    }
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      w.visible ? 'bg-blue-100 text-[#0066FF]' : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    {w.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                    {w.label}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <select
                    value={w.size}
                    onChange={(e) =>
                      setDraftWidgets((prev) =>
                        prev.map((x) =>
                          x.id === w.id ? { ...x, size: e.target.value as 'sm' | 'md' | 'lg' } : x
                        )
                      )
                    }
                    className="text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1 py-0.5"
                  >
                    <option value="sm">SM</option>
                    <option value="md">MD</option>
                    <option value="lg">LG</option>
                  </select>
                  <button
                    onClick={() => moveWidget(idx, -1)}
                    className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => moveWidget(idx, 1)}
                    className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Primary Two-Card Summary (Exact Reference Visual Match: Customer Dues + Warehouse Stock) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {isWidgetVisible('kpi_customer_due') && (
          <button
            onClick={() => setActiveSection('customers')}
            className={`${cardRadius} bg-white dark:bg-slate-900 p-4 text-left hover:border-slate-300 transition-colors cursor-pointer`}
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('customerDues')}
            </div>
            <div className="mt-1 text-xl lg:text-2xl font-bold text-red-600 tabular-nums sensitive-figure">
              {formatINR(metrics.totalCustomerDue, sym)}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {metrics.pendingKhataCount} pending khata
            </div>
          </button>
        )}

        {isWidgetVisible('kpi_stock_value') && (
          <button
            onClick={() => setActiveSection('inventory')}
            className={`${cardRadius} bg-white dark:bg-slate-900 p-4 text-left hover:border-slate-300 transition-colors cursor-pointer`}
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('warehouseStock')}
            </div>
            <div className="mt-1 text-xl lg:text-2xl font-bold text-slate-900 dark:text-white tabular-nums sensitive-figure">
              {formatINR(metrics.totalStockValue, sym)}
            </div>
            <div className="mt-1 text-xs text-red-600 font-medium">
              {metrics.lowStockList.length} low stock items
            </div>
          </button>
        )}

        {isWidgetVisible('kpi_profit') && can('viewProfit') && (
          <button
            onClick={() => setActiveSection('reports')}
            className={`${cardRadius} bg-white dark:bg-slate-900 p-4 text-left hover:border-slate-300 transition-colors cursor-pointer`}
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {dateRange === 'today' ? "Today's Profit" : 'Net Profit (Period)'}
            </div>
            <div
              className={`mt-1 text-xl lg:text-2xl font-bold tabular-nums sensitive-figure ${
                metrics.rangeProfit >= 0 ? 'text-emerald-600' : 'text-red-600'
              }`}
            >
              {formatINR(metrics.rangeProfit, sym)}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Today: {formatINR(metrics.todayProfit, sym)} · Month: {formatINR(metrics.monthlyProfit, sym)}
            </div>
          </button>
        )}

        {isWidgetVisible('kpi_purchases') && (
          <button
            onClick={() => setActiveSection('suppliers')}
            className={`${cardRadius} bg-white dark:bg-slate-900 p-4 text-left hover:border-slate-300 transition-colors cursor-pointer`}
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Purchases & Supplier Due
            </div>
            <div className="mt-1 text-xl lg:text-2xl font-bold text-slate-900 dark:text-white tabular-nums sensitive-figure">
              {formatINR(metrics.rangePurchases, sym)}
            </div>
            <div className="mt-1 text-xs text-red-600 font-medium tabular-nums">
              Payable: {formatINR(metrics.totalSupplierDue, sym)}
            </div>
          </button>
        )}
      </div>

      {/* Quick Action Bar (Reference Design Match: New Sale / Stock / Khata + Purchase) */}
      <div className={`${cardRadius} bg-white dark:bg-slate-900 p-2.5 grid grid-cols-3 lg:grid-cols-5 gap-2.5`}>
        <button
          onClick={() => setActiveSection('sales')}
          className="flex flex-col items-center justify-center py-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer"
        >
          <Receipt className="w-5 h-5 text-[#0066FF]" />
          <span className="mt-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">{t('newSale')}</span>
        </button>
        <button
          onClick={() => setActiveSection('inventory')}
          className="flex flex-col items-center justify-center py-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
        >
          <PackagePlus className="w-5 h-5 text-emerald-600" />
          <span className="mt-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">{t('stock')}</span>
        </button>
        <button
          onClick={() => setActiveSection('customers')}
          className="flex flex-col items-center justify-center py-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors cursor-pointer"
        >
          <Users className="w-5 h-5 text-amber-600" />
          <span className="mt-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">{t('khata')}</span>
        </button>
        <button
          onClick={onQuickPurchase}
          className="hidden lg:flex flex-col items-center justify-center py-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors cursor-pointer"
        >
          <Plus className="w-5 h-5 text-indigo-600" />
          <span className="mt-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">{t('quickPurchase')}</span>
        </button>
        <button
          onClick={() => setActiveSection('expenses')}
          className="hidden lg:flex flex-col items-center justify-center py-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
        >
          <Wallet className="w-5 h-5 text-rose-600" />
          <span className="mt-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">{t('expenses')}</span>
        </button>
      </div>

      {/* Extended KPI Strip: Today vs Month + Expenses + Entity Counts */}
      {(isWidgetVisible('kpi_sales') || isWidgetVisible('kpi_expenses') || isWidgetVisible('kpi_counts')) && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {isWidgetVisible('kpi_sales') && (
            <>
              <div className={`${cardRadius} bg-white dark:bg-slate-900 p-3.5`}>
                <div className="text-[11px] text-slate-500">Today&apos;s Sales</div>
                <div className="mt-1 text-base font-bold text-slate-900 dark:text-white tabular-nums sensitive-figure">
                  {formatINR(metrics.todaySales, sym)}
                </div>
              </div>
              <div className={`${cardRadius} bg-white dark:bg-slate-900 p-3.5`}>
                <div className="text-[11px] text-slate-500">Today&apos;s Purchases</div>
                <div className="mt-1 text-base font-bold text-slate-900 dark:text-white tabular-nums sensitive-figure">
                  {formatINR(metrics.todayPurchases, sym)}
                </div>
              </div>
              <div className={`${cardRadius} bg-white dark:bg-slate-900 p-3.5`}>
                <div className="text-[11px] text-slate-500">Monthly Purchases</div>
                <div className="mt-1 text-base font-bold text-slate-900 dark:text-white tabular-nums sensitive-figure">
                  {formatINR(metrics.monthlyPurchases, sym)}
                </div>
              </div>
            </>
          )}
          {isWidgetVisible('kpi_expenses') && (
            <div className={`${cardRadius} bg-white dark:bg-slate-900 p-3.5`}>
              <div className="text-[11px] text-slate-500">Period Expenses</div>
              <div className="mt-1 text-base font-bold text-rose-600 tabular-nums sensitive-figure">
                {formatINR(metrics.rangeExpenses, sym)}
              </div>
            </div>
          )}
          {isWidgetVisible('kpi_counts') && (
            <>
              <div className={`${cardRadius} bg-white dark:bg-slate-900 p-3.5`}>
                <div className="text-[11px] text-slate-500">Customers · Suppliers</div>
                <div className="mt-1 text-base font-bold text-slate-900 dark:text-white tabular-nums">
                  {customers.length} · {suppliers.length}
                </div>
              </div>
              <div className={`${cardRadius} bg-white dark:bg-slate-900 p-3.5`}>
                <div className="text-[11px] text-slate-500">Total Products</div>
                <div className="mt-1 text-base font-bold text-slate-900 dark:text-white tabular-nums">
                  {products.length} SKUs
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Main Content Grid: Chart + Low Stock + Recent Billing */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Trend Chart + Recent Billing */}
        <div className="lg:col-span-7 space-y-5">
          {isWidgetVisible('chart_sales_purchase_profit') && (
            <div className={`${cardRadius} bg-white dark:bg-slate-900 p-5`}>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#0066FF]" />
                    7-Day Sales, Purchases & Profit
                  </h3>
                  <p className="text-xs text-slate-500">Live figures from database transactions</p>
                </div>
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                  {(['all', 'sales', 'purchases', 'profit'] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setGraphTab(tab)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize cursor-pointer ${
                        graphTab === tab
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              {/* Clean Responsive SVG Bar Chart */}
              <div className="h-52 flex items-end justify-between gap-2 pt-4">
                {chartData.map((d) => {
                  const sH = Math.round((d.sales / maxChartVal) * 100);
                  const pH = Math.round((d.purchases / maxChartVal) * 100);
                  const prH = Math.round((d.profit / maxChartVal) * 100);
                  return (
                    <div key={d.date} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                      <div className="w-full flex items-end justify-center gap-1 h-40">
                        {(graphTab === 'all' || graphTab === 'sales') && (
                          <div
                            title={`Sales: ${formatINR(d.sales, sym)}`}
                            className="w-2.5 sm:w-3.5 rounded-t-md bg-[#0066FF] transition-all"
                            style={{ height: `${Math.max(4, sH)}%` }}
                          />
                        )}
                        {(graphTab === 'all' || graphTab === 'purchases') && (
                          <div
                            title={`Purchases: ${formatINR(d.purchases, sym)}`}
                            className="w-2.5 sm:w-3.5 rounded-t-md bg-slate-300 dark:bg-slate-600 transition-all"
                            style={{ height: `${Math.max(4, pH)}%` }}
                          />
                        )}
                        {(graphTab === 'all' || graphTab === 'profit') && can('viewProfit') && (
                          <div
                            title={`Profit: ${formatINR(d.profit, sym)}`}
                            className="w-2.5 sm:w-3.5 rounded-t-md bg-emerald-500 transition-all"
                            style={{ height: `${Math.max(4, prH)}%` }}
                          />
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500 tabular-nums">{d.label}</span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#0066FF]" /> Sales
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-slate-300 dark:bg-slate-600" /> Purchases
                </span>
                {can('viewProfit') && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" /> Net Profit
                  </span>
                )}
              </div>
            </div>
          )}

          {isWidgetVisible('widget_recent_sales') && (
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {t('recentBilling')}
                </h3>
                <button
                  onClick={() => setActiveSection('sales')}
                  className="text-xs font-semibold text-[#0066FF] hover:underline cursor-pointer"
                >
                  + {t('quickSale')}
                </button>
              </div>
              <div className={`${cardRadius} bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800`}>
                {sales.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No invoices recorded yet. Create your first counter sale.
                  </div>
                ) : (
                  sales.slice(0, 6).map((s) => (
                    <button
                      key={s.id}
                      onClick={() => setActiveInvoiceId(s.id)}
                      className="w-full flex items-center justify-between gap-3 p-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-[#0066FF] flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {s.customerName}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {s.invoiceNo} · {s.itemsSummary || `${s.items?.length || 0} items`}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums sensitive-figure">
                          {formatINR(s.totalAmount, sym)}
                        </div>
                        <div
                          className={`text-xs font-medium tabular-nums ${
                            s.dueAmount > 0 ? 'text-red-600' : 'text-emerald-600'
                          }`}
                        >
                          {s.dueAmount > 0 ? `Due ${formatINR(s.dueAmount, sym)}` : t('paidInFull')}
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Low Stock Alerts + Top Products + Recent Purchases & Collections */}
        <div className="lg:col-span-5 space-y-5">
          {isWidgetVisible('widget_low_stock') && (
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {t('lowStockAlerts')}
                </h3>
                <button
                  onClick={() => setActiveSection('inventory')}
                  className="text-xs font-semibold text-[#0066FF] hover:underline cursor-pointer"
                >
                  {t('viewCatalog')}
                </button>
              </div>
              <div className={`${cardRadius} bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800`}>
                {metrics.lowStockList.length === 0 ? (
                  <div className="p-5 text-center text-xs text-emerald-600 font-medium">
                    All inventory materials are above minimum alert levels.
                  </div>
                ) : (
                  metrics.lowStockList.slice(0, 5).map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        setSelectedProductId(p.id);
                        setActiveSection('inventory');
                      }}
                      className="w-full flex items-center justify-between gap-3 p-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 flex items-center justify-center shrink-0">
                          <AlertTriangle className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {p.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {p.code} · Min {p.minStock} {p.unit}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-bold text-red-600 tabular-nums">
                          {p.currentStock} {p.unit}
                        </div>
                        <div className="text-[11px] font-medium text-red-600">Restock Needed</div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {isWidgetVisible('widget_top_products') && (
            <div className={`${cardRadius} bg-white dark:bg-slate-900 p-4`}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                  Top-Selling Materials
                </h3>
                <button
                  onClick={() => setActiveSection('reports')}
                  className="text-xs text-[#0066FF] font-medium inline-flex items-center gap-0.5 cursor-pointer"
                >
                  Report <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
              <div className="space-y-2.5">
                {topProducts.length === 0 ? (
                  <div className="text-xs text-slate-500 py-3 text-center">No sales volume recorded yet</div>
                ) : (
                  topProducts.map((tp) => (
                    <div key={tp.id} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <Package className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{tp.name}</span>
                      </div>
                      <span className="text-slate-600 dark:text-slate-300 font-semibold tabular-nums shrink-0 ml-2">
                        {tp.qty} {tp.unit} · {formatINR(tp.revenue, sym)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {isWidgetVisible('widget_recent_payments') && (
            <div className={`${cardRadius} bg-white dark:bg-slate-900 p-4`}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Recent Customer Collections
                </h3>
                <button
                  onClick={() => setActiveSection('payments')}
                  className="text-xs text-[#0066FF] font-medium inline-flex items-center gap-0.5 cursor-pointer"
                >
                  All <ChevronRight className="w-3 h-3" />
                </button>
              </div>
              <div className="space-y-2">
                {recentCustomerPayments.length === 0 ? (
                  <div className="text-xs text-slate-500 py-2 text-center">No collections logged</div>
                ) : (
                  recentCustomerPayments.map((pay) => (
                    <div key={pay.id} className="flex items-center justify-between text-xs py-1 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                      <div>
                        <div className="font-semibold text-slate-800 dark:text-slate-200">{pay.partyName}</div>
                        <div className="text-[11px] text-slate-500">{pay.paymentDate} · {pay.method}</div>
                      </div>
                      <span className="font-bold text-emerald-600 tabular-nums sensitive-figure">
                        +{formatINR(pay.amount, sym)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {isWidgetVisible('widget_recent_purchases') && (
            <div className={`${cardRadius} bg-white dark:bg-slate-900 p-4`}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Recent Purchases
                </h3>
                <button
                  onClick={() => setActiveSection('purchases')}
                  className="text-xs text-[#0066FF] font-medium inline-flex items-center gap-0.5 cursor-pointer"
                >
                  View <ChevronRight className="w-3 h-3" />
                </button>
              </div>
              <div className="space-y-2">
                {purchases.length === 0 ? (
                  <div className="text-xs text-slate-500 py-2 text-center">No purchases logged</div>
                ) : (
                  purchases.slice(0, 4).map((pur) => (
                    <div key={pur.id} className="flex items-center justify-between text-xs py-1 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">{pur.supplierName}</div>
                        <div className="text-[11px] text-slate-500 truncate">{pur.billNo} · {pur.purchaseDate}</div>
                      </div>
                      <div className="text-right shrink-0 ml-2">
                        <div className="font-bold text-slate-900 dark:text-white tabular-nums">{formatINR(pur.totalAmount, sym)}</div>
                        <div className={`text-[11px] ${pur.dueAmount > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                          {pur.dueAmount > 0 ? `Due ${formatINR(pur.dueAmount, sym)}` : 'Paid'}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
