import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Printer,
} from 'lucide-react';
import { useERP } from '../contexts/ERPContext';
import { useT } from '../i18n/translations';
import { calculateProfitLoss, formatINR } from '../lib/costing';
import { exportToCSV, exportToExcel, exportToPDF } from '../lib/exportUtils';

type ReportType =
  | 'daily_sales'
  | 'monthly_sales'
  | 'yearly_sales'
  | 'purchase_report'
  | 'profit_loss'
  | 'stock_report'
  | 'low_stock'
  | 'customer_due'
  | 'supplier_due'
  | 'expense_report'
  | 'payment_collection'
  | 'product_performance';

const REPORT_DEFS: { id: ReportType; label: string }[] = [
  { id: 'daily_sales', label: 'Daily Sales' },
  { id: 'monthly_sales', label: 'Monthly Sales' },
  { id: 'yearly_sales', label: 'Yearly Sales' },
  { id: 'purchase_report', label: 'Purchase Report' },
  { id: 'profit_loss', label: 'Profit & Loss' },
  { id: 'stock_report', label: 'Stock Report' },
  { id: 'low_stock', label: 'Low Stock Report' },
  { id: 'customer_due', label: 'Customer Due Report' },
  { id: 'supplier_due', label: 'Supplier Due Report' },
  { id: 'expense_report', label: 'Expense Report' },
  { id: 'payment_collection', label: 'Payment Collection' },
  { id: 'product_performance', label: 'Product Performance' },
];

export const ReportsAnalyticsView: React.FC = () => {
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
    can,
  } = useERP();

  const t = useT(language);
  const sym = settings.business.currencySymbol || '₹';

  const [reportType, setReportType] = useState<ReportType>('profit_loss');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [customerFilter, setCustomerFilter] = useState('All');
  const [supplierFilter, setSupplierFilter] = useState('All');
  const [methodFilter, setMethodFilter] = useState('All');

  const inDateRange = (d: string) => {
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    return true;
  };

  const filteredSales = useMemo(
    () =>
      sales.filter((s) => {
        if (!inDateRange(s.saleDate)) return false;
        if (customerFilter !== 'All' && s.customerId !== customerFilter) return false;
        if (methodFilter !== 'All' && s.paymentMethod !== methodFilter) return false;
        if (categoryFilter !== 'All') {
          const hasCat = s.items.some((it) => {
            const p = products.find((x) => x.id === it.productId);
            return p?.category === categoryFilter;
          });
          if (!hasCat) return false;
        }
        return true;
      }),
    [sales, dateFrom, dateTo, customerFilter, methodFilter, categoryFilter, products]
  );

  const filteredPurchases = useMemo(
    () =>
      purchases.filter((p) => {
        if (!inDateRange(p.purchaseDate)) return false;
        if (supplierFilter !== 'All' && p.supplierId !== supplierFilter) return false;
        if (methodFilter !== 'All' && p.paymentMethod !== methodFilter) return false;
        return true;
      }),
    [purchases, dateFrom, dateTo, supplierFilter, methodFilter]
  );

  const filteredExpenses = useMemo(
    () =>
      expenses.filter((e) => {
        if (!inDateRange(e.expenseDate)) return false;
        if (methodFilter !== 'All' && e.paymentMethod !== methodFilter) return false;
        return true;
      }),
    [expenses, dateFrom, dateTo, methodFilter]
  );

  const filteredPayments = useMemo(
    () =>
      payments.filter((p) => {
        if (!inDateRange(p.paymentDate)) return false;
        if (methodFilter !== 'All' && p.method !== methodFilter) return false;
        return true;
      }),
    [payments, dateFrom, dateTo, methodFilter]
  );

  const pnl = useMemo(
    () => calculateProfitLoss(filteredSales, filteredPurchases, filteredExpenses),
    [filteredSales, filteredPurchases, filteredExpenses]
  );

  // Build tabular dataset per report
  const reportTable = useMemo((): {
    title: string;
    headers: string[];
    rows: (string | number)[][];
    summaryLine: string;
  } => {
    switch (reportType) {
      case 'daily_sales': {
        const byDay = new Map<string, { bills: number; gross: number; paid: number; due: number }>();
        for (const s of filteredSales) {
          const cur = byDay.get(s.saleDate) || { bills: 0, gross: 0, paid: 0, due: 0 };
          cur.bills += 1;
          cur.gross += s.totalAmount;
          cur.paid += s.receivedAmount;
          cur.due += s.dueAmount;
          byDay.set(s.saleDate, cur);
        }
        const rows = Array.from(byDay.entries())
          .sort((a, b) => b[0].localeCompare(a[0]))
          .map(([d, v]) => [d, v.bills, v.gross, v.paid, v.due]);
        return {
          title: 'Daily Sales Report',
          headers: ['Date', 'Invoices', `Total Sales (${sym})`, `Received (${sym})`, `Due (${sym})`],
          rows,
          summaryLine: `${filteredSales.length} invoices · Total ${formatINR(pnl.grossSales, sym)}`,
        };
      }
      case 'monthly_sales': {
        const byMonth = new Map<string, { bills: number; gross: number; paid: number; due: number }>();
        for (const s of filteredSales) {
          const m = s.saleDate.slice(0, 7);
          const cur = byMonth.get(m) || { bills: 0, gross: 0, paid: 0, due: 0 };
          cur.bills += 1;
          cur.gross += s.totalAmount;
          cur.paid += s.receivedAmount;
          cur.due += s.dueAmount;
          byMonth.set(m, cur);
        }
        const rows = Array.from(byMonth.entries())
          .sort((a, b) => b[0].localeCompare(a[0]))
          .map(([m, v]) => [m, v.bills, v.gross, v.paid, v.due]);
        return {
          title: 'Monthly Sales Report',
          headers: ['Month', 'Invoices', `Sales (${sym})`, `Collected (${sym})`, `Credit Due (${sym})`],
          rows,
          summaryLine: `${rows.length} active months · Total ${formatINR(pnl.grossSales, sym)}`,
        };
      }
      case 'yearly_sales': {
        const byYear = new Map<string, { bills: number; gross: number; paid: number; due: number }>();
        for (const s of filteredSales) {
          const y = s.saleDate.slice(0, 4);
          const cur = byYear.get(y) || { bills: 0, gross: 0, paid: 0, due: 0 };
          cur.bills += 1;
          cur.gross += s.totalAmount;
          cur.paid += s.receivedAmount;
          cur.due += s.dueAmount;
          byYear.set(y, cur);
        }
        const rows = Array.from(byYear.entries())
          .sort((a, b) => b[0].localeCompare(a[0]))
          .map(([y, v]) => [y, v.bills, v.gross, v.paid, v.due]);
        return {
          title: 'Yearly Sales Summary',
          headers: ['Year', 'Invoices', `Total Sales (${sym})`, `Collected (${sym})`, `Due (${sym})`],
          rows,
          summaryLine: `FY ${settings.business.financialYear} · ${formatINR(pnl.grossSales, sym)}`,
        };
      }
      case 'purchase_report': {
        const rows = filteredPurchases.map((p) => [
          p.purchaseDate,
          p.billNo,
          p.supplierName,
          p.itemsSummary || '',
          p.totalAmount,
          p.paidAmount,
          p.dueAmount,
        ]);
        return {
          title: 'Supplier Purchase Report',
          headers: ['Date', 'Bill No', 'Supplier', 'Items', `Total (${sym})`, `Paid (${sym})`, `Due (${sym})`],
          rows,
          summaryLine: `${filteredPurchases.length} purchase bills · Total ${formatINR(pnl.totalPurchases, sym)}`,
        };
      }
      case 'profit_loss': {
        const rows: (string | number)[][] = [
          ['Gross Sales Revenue', pnl.grossSales],
          ['Less: Sales Returns', -pnl.salesReturns],
          ['Net Sales Revenue', pnl.netSales],
          ['Less: Cost of Goods Sold (COGS)', -pnl.cogs],
          ['Gross Profit (Trading Margin)', pnl.grossProfit],
          ['Less: Operating & Yard Expenses', -pnl.totalExpenses],
          ['Net Business Profit', pnl.netProfit],
        ];
        return {
          title: `Profit & Loss Statement (${settings.business.costingMethod === 'fifo' ? 'FIFO' : 'Weighted Avg'})`,
          headers: ['Account Head', `Amount (${sym})`],
          rows,
          summaryLine: `Net Profit: ${formatINR(pnl.netProfit, sym)} · Expenses: ${formatINR(pnl.totalExpenses, sym)}`,
        };
      }
      case 'stock_report': {
        const list = products.filter((p) => categoryFilter === 'All' || p.category === categoryFilter);
        const rows = list.map((p) => [
          p.code,
          p.name,
          p.category,
          p.unit,
          p.currentStock,
          p.avgCost || p.purchasePrice,
          Math.round(p.currentStock * (p.avgCost || p.purchasePrice)),
        ]);
        const val = list.reduce((s, p) => s + Math.round(p.currentStock * (p.avgCost || p.purchasePrice)), 0);
        return {
          title: 'Warehouse Stock Valuation Report',
          headers: ['Code', 'Product Name', 'Category', 'Unit', 'Qty', `Cost (${sym})`, `Stock Value (${sym})`],
          rows,
          summaryLine: `${list.length} SKUs · Total Valuation ${formatINR(val, sym)}`,
        };
      }
      case 'low_stock': {
        const list = products.filter((p) => p.currentStock <= p.minStock);
        const rows = list.map((p) => [
          p.code,
          p.name,
          p.category,
          p.currentStock,
          p.minStock,
          p.unit,
          p.supplierName || 'N/A',
        ]);
        return {
          title: 'Low Stock & Reorder Alert Report',
          headers: ['Code', 'Material', 'Category', 'Current', 'Min Alert', 'Unit', 'Supplier'],
          rows,
          summaryLine: `${list.length} materials require restocking`,
        };
      }
      case 'customer_due': {
        const list = customers.filter((c) => c.outstandingDue > 0);
        const total = list.reduce((s, c) => s + c.outstandingDue, 0);
        const rows = list.map((c) => [
          c.customerCode,
          c.name,
          c.mobile,
          c.area || '',
          c.totalSales,
          c.totalPayments,
          c.outstandingDue,
        ]);
        return {
          title: 'Customer Khata Due Report',
          headers: ['Code', 'Customer', 'Mobile', 'Area', `Billed (${sym})`, `Paid (${sym})`, `Due (${sym})`],
          rows,
          summaryLine: `${list.length} customers with pending dues · Total ${formatINR(total, sym)}`,
        };
      }
      case 'supplier_due': {
        const list = suppliers.filter((s) => s.outstandingDue > 0);
        const total = list.reduce((s, x) => s + x.outstandingDue, 0);
        const rows = list.map((s) => [
          s.supplierCode,
          s.name,
          s.contact,
          s.totalPurchases,
          s.totalPayments,
          s.outstandingDue,
        ]);
        return {
          title: 'Supplier Payables Report',
          headers: ['Code', 'Supplier', 'Contact', `Purchased (${sym})`, `Paid (${sym})`, `Payable (${sym})`],
          rows,
          summaryLine: `${list.length} suppliers payable · Total ${formatINR(total, sym)}`,
        };
      }
      case 'expense_report': {
        const rows = filteredExpenses.map((e) => [
          e.expenseDate,
          e.category,
          e.paymentMethod,
          e.description || '',
          e.amount,
        ]);
        return {
          title: 'Operating Expense Report',
          headers: ['Date', 'Category', 'Method', 'Description', `Amount (${sym})`],
          rows,
          summaryLine: `${filteredExpenses.length} entries · Total ${formatINR(pnl.totalExpenses, sym)}`,
        };
      }
      case 'payment_collection': {
        const rows = filteredPayments.map((p) => [
          p.paymentDate,
          p.partyType === 'customer' ? 'Customer Inflow' : 'Supplier Payout',
          p.partyName,
          p.paymentType.replace('_', ' '),
          p.method,
          p.referenceNo || '',
          p.amount,
        ]);
        return {
          title: 'Payment Collection & Settlement Ledger',
          headers: ['Date', 'Direction', 'Party Name', 'Type', 'Method', 'Ref', `Amount (${sym})`],
          rows,
          summaryLine: `${filteredPayments.length} payment transactions`,
        };
      }
      case 'product_performance': {
        const map = new Map<string, { name: string; unit: string; qty: number; rev: number; profit: number }>();
        for (const s of filteredSales) {
          for (const it of s.items) {
            const cur = map.get(it.productId) || {
              name: it.productName,
              unit: it.unit,
              qty: 0,
              rev: 0,
              profit: 0,
            };
            cur.qty += it.qty;
            cur.rev += it.total;
            cur.profit += it.total - it.qty * (it.costPerUnit || 0);
            map.set(it.productId, cur);
          }
        }
        const rows = Array.from(map.values())
          .sort((a, b) => b.rev - a.rev)
          .map((x) => [x.name, x.unit, x.qty, Math.round(x.rev), Math.round(x.profit)]);
        return {
          title: 'Product Sales & Margin Performance',
          headers: ['Material', 'Unit', 'Qty Sold', `Revenue (${sym})`, `Est. Profit (${sym})`],
          rows,
          summaryLine: `${rows.length} products sold in period`,
        };
      }
    }
  }, [
    reportType,
    filteredSales,
    filteredPurchases,
    filteredExpenses,
    filteredPayments,
    products,
    customers,
    suppliers,
    categoryFilter,
    pnl,
    sym,
    settings.business.financialYear,
    settings.business.costingMethod,
  ]);

  if (!can('viewReports')) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
        Your role does not have permission to view business reports.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Export Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">{t('reports')}</h2>
          <p className="text-xs text-slate-500">
            Real-time accounting reports across sales, purchases, COGS, stock & dues
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => exportToCSV(`hena_${reportType}.csv`, reportTable.headers, reportTable.rows)}
            className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {t('exportCsv')}
          </button>
          <button
            onClick={() => exportToExcel(`hena_${reportType}.xlsx`, reportTable.title, reportTable.headers, reportTable.rows)}
            className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            {t('exportExcel')}
          </button>
          <button
            onClick={() =>
              exportToPDF(
                `hena_${reportType}.pdf`,
                reportTable.title,
                `${settings.business.shopName} · ${reportTable.summaryLine}`,
                reportTable.headers,
                reportTable.rows
              )
            }
            className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-red-600" />
            {t('exportPdf')}
          </button>
          <button
            onClick={() => window.print()}
            className="h-9 px-3.5 rounded-xl bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            {t('print')}
          </button>
        </div>
      </div>

      {/* Report Selector Chips (12 Reports) */}
      <div className="flex flex-wrap gap-1.5 no-print">
        {REPORT_DEFS.map((r) => {
          if (r.id === 'profit_loss' && !can('viewProfit')) return null;
          const active = reportType === r.id;
          return (
            <button
              key={r.id}
              onClick={() => setReportType(r.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-slate-900 dark:bg-[#0066FF] text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
              }`}
            >
              {r.label}
            </button>
          );
        })}
      </div>

      {/* Multi-Criteria Filter Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 grid grid-cols-2 md:grid-cols-6 gap-2.5 items-end no-print">
        <div>
          <label className="text-[11px] font-semibold text-slate-500 block mb-1">From Date</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
          />
        </div>
        <div>
          <label className="text-[11px] font-semibold text-slate-500 block mb-1">To Date</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
          />
        </div>
        <div>
          <label className="text-[11px] font-semibold text-slate-500 block mb-1">Category</label>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
          >
            <option value="All">All Categories</option>
            {settings.catalogMeta.categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-[11px] font-semibold text-slate-500 block mb-1">Customer</label>
          <select
            value={customerFilter}
            onChange={(e) => setCustomerFilter(e.target.value)}
            className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
          >
            <option value="All">All Customers</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-[11px] font-semibold text-slate-500 block mb-1">Supplier</label>
          <select
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
            className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
          >
            <option value="All">All Suppliers</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="flex-1 h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
          >
            <option value="All">All Methods</option>
            <option value="Cash">Cash</option>
            <option value="UPI">UPI</option>
            <option value="Bank Transfer">Bank Transfer</option>
            <option value="Card">Card</option>
            <option value="Credit">Credit</option>
          </select>
          {(dateFrom || dateTo || categoryFilter !== 'All' || customerFilter !== 'All' || supplierFilter !== 'All' || methodFilter !== 'All') && (
            <button
              onClick={() => {
                setDateFrom('');
                setDateTo('');
                setCategoryFilter('All');
                setCustomerFilter('All');
                setSupplierFilter('All');
                setMethodFilter('All');
              }}
              title="Reset Filters"
              className="h-9 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
            >
              <Filter className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Profit & Loss KPI Strip when Profit & Loss selected */}
      {reportType === 'profit_loss' && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">Net Sales</div>
            <div className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {formatINR(pnl.netSales, sym)}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">COGS (Stock Cost)</div>
            <div className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {formatINR(pnl.cogs, sym)}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">Total Expenses</div>
            <div className="mt-1 text-xl font-extrabold text-red-600 tabular-nums">
              {formatINR(pnl.totalExpenses, sym)}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">Net Profit</div>
            <div className={`mt-1 text-xl font-extrabold tabular-nums ${pnl.netProfit >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
              {formatINR(pnl.netProfit, sym)}
            </div>
          </div>
        </div>
      )}

      {/* Report Data Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#0066FF]" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">{reportTable.title}</h3>
          </div>
          <span className="text-xs text-slate-500">{reportTable.summaryLine}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200/70 dark:border-slate-800">
                {reportTable.headers.map((h) => (
                  <th key={h} className="px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wide whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {reportTable.rows.length === 0 ? (
                <tr>
                  <td colSpan={reportTable.headers.length} className="px-4 py-10 text-center text-xs text-slate-500">
                    No records match the selected report filters.
                  </td>
                </tr>
              ) : (
                reportTable.rows.map((row, idx) => (
                  <tr
                    key={idx}
                    className={
                      settings.appearance.tableStyle === 'striped' && idx % 2 === 1
                        ? 'bg-slate-50/50 dark:bg-slate-800/30'
                        : ''
                    }
                  >
                    {row.map((cell, cIdx) => {
                      const isNumeric = typeof cell === 'number';
                      const isMoneyCol =
                        isNumeric &&
                        (reportTable.headers[cIdx]?.includes(sym) || reportType === 'profit_loss');
                      return (
                        <td
                          key={cIdx}
                          className={`px-4 ${settings.appearance.tableStyle === 'compact' ? 'py-2' : 'py-3'} text-xs sm:text-sm ${
                            isNumeric ? 'tabular-nums font-semibold' : 'text-slate-700 dark:text-slate-200'
                          } ${
                            reportType === 'profit_loss' && idx === reportTable.rows.length - 1
                              ? 'font-extrabold text-emerald-600'
                              : ''
                          }`}
                        >
                          {isMoneyCol ? formatINR(cell as number, sym) : cell}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
