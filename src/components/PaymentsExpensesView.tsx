import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Camera,
  Check,
  Edit3,
  Paperclip,
  Plus,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useERP } from '../contexts/ERPContext';
import { useT } from '../i18n/translations';
import { formatINR } from '../lib/costing';
import type { Expense } from '../types/erp';

export interface ExpensePrefillData {
  category?: string;
  amount?: number;
  expenseDate?: string;
  description?: string;
}

interface PaymentsExpensesViewProps {
  initialMode: 'payments' | 'expenses';
  onOpenAiReceiptScan: () => void;
  prefillExpense?: ExpensePrefillData | null;
  onClearExpensePrefill?: () => void;
}

export const PaymentsExpensesView: React.FC<PaymentsExpensesViewProps> = ({
  initialMode,
  onOpenAiReceiptScan,
  prefillExpense,
  onClearExpensePrefill,
}) => {
  const {
    settings,
    language,
    customers,
    suppliers,
    payments,
    expenses,
    sales,
    purchases,
    recordCustomerPayment,
    recordSupplierPayment,
    saveExpense,
    deleteExpense,
    setSelectedCustomerId,
    setActiveSection,
    can,
    notify,
  } = useERP();

  const t = useT(language);
  const sym = settings.business.currencySymbol || '₹';

  const [tab, setTab] = useState<'payments' | 'expenses'>(initialMode);
  useEffect(() => {
    setTab(initialMode);
  }, [initialMode]);

  // Unified payment form
  const [partyType, setPartyType] = useState<'customer' | 'supplier'>('customer');
  const [partyId, setPartyId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payType, setPayType] = useState<'due_collection' | 'advance' | 'refund' | 'purchase_payment'>('due_collection');
  const [payMethod, setPayMethod] = useState('Cash');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payNote, setPayNote] = useState('');
  const [savingPay, setSavingPay] = useState(false);
  const [payFilter, setPayFilter] = useState<'all' | 'customer' | 'supplier'>('all');

  // Expense state
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Partial<Expense>>({});
  const [savingExpense, setSavingExpense] = useState(false);
  const [expSearch, setExpSearch] = useState('');
  const [expCategoryFilter, setExpCategoryFilter] = useState('All');

  useEffect(() => {
    if (partyType === 'customer') {
      const firstDue = customers.find((c) => c.outstandingDue > 0) || customers[0];
      if (firstDue) setPartyId(firstDue.id);
      setPayType('due_collection');
    } else {
      const firstSup = suppliers.find((s) => s.outstandingDue > 0) || suppliers[0];
      if (firstSup) setPartyId(firstSup.id);
      setPayType('purchase_payment');
    }
  }, [partyType, customers, suppliers]);

  useEffect(() => {
    if (!prefillExpense) return;
    setTab('expenses');
    setEditingExpense({
      category: prefillExpense.category || settings.catalogMeta.expenseCategories[0] || 'Other Expenses',
      amount: prefillExpense.amount || 0,
      expenseDate: prefillExpense.expenseDate || new Date().toISOString().slice(0, 10),
      paymentMethod: 'Cash',
      description: prefillExpense.description || '',
      customFields: {},
    });
    setShowExpenseModal(true);
    onClearExpensePrefill?.();
  }, [prefillExpense, settings.catalogMeta.expenseCategories, onClearExpensePrefill]);

  const totalCustomerInflow = useMemo(
    () =>
      payments
        .filter((p) => p.partyType === 'customer' && p.paymentType !== 'refund')
        .reduce((s, p) => s + p.amount, 0),
    [payments]
  );

  const totalSupplierOutflow = useMemo(
    () =>
      payments
        .filter((p) => p.partyType === 'supplier' && p.paymentType !== 'refund')
        .reduce((s, p) => s + p.amount, 0),
    [payments]
  );

  const pendingCustomerDue = useMemo(
    () => customers.reduce((s, c) => s + Math.max(0, c.outstandingDue), 0),
    [customers]
  );

  const pendingSupplierDue = useMemo(
    () => suppliers.reduce((s, x) => s + Math.max(0, x.outstandingDue), 0),
    [suppliers]
  );

  const filteredPayments = useMemo(() => {
    if (payFilter === 'all') return payments;
    return payments.filter((p) => p.partyType === payFilter);
  }, [payments, payFilter]);

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!can('recordPayments')) {
      notify('error', 'Permission denied: cannot record payments.');
      return;
    }
    const amt = Number(payAmount);
    if (!partyId || !amt || amt <= 0) {
      notify('error', 'Select a party and enter a valid amount.');
      return;
    }
    setSavingPay(true);
    try {
      if (partyType === 'customer') {
        await recordCustomerPayment({
          customerId: partyId,
          amount: amt,
          method: payMethod,
          paymentType: payType === 'advance' || payType === 'refund' ? payType : 'due_collection',
          note: payNote.trim() || undefined,
          paymentDate: payDate,
        });
      } else {
        await recordSupplierPayment({
          supplierId: partyId,
          amount: amt,
          method: payMethod,
          paymentType: payType === 'advance' ? 'advance' : 'purchase_payment',
          note: payNote.trim() || undefined,
          paymentDate: payDate,
        });
      }
      setPayAmount('');
      setPayNote('');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Payment failed');
    } finally {
      setSavingPay(false);
    }
  };

  // Expense calculations
  const totalExpenses = useMemo(() => expenses.reduce((s, e) => s + e.amount, 0), [expenses]);

  const filteredExpenses = useMemo(() => {
    const q = expSearch.trim().toLowerCase();
    return expenses.filter((e) => {
      if (expCategoryFilter !== 'All' && e.category !== expCategoryFilter) return false;
      if (!q) return true;
      return (
        e.category.toLowerCase().includes(q) ||
        (e.description || '').toLowerCase().includes(q) ||
        e.paymentMethod.toLowerCase().includes(q)
      );
    });
  }, [expenses, expSearch, expCategoryFilter]);

  const expenseByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of expenses) {
      map.set(e.category, (map.get(e.category) || 0) + e.amount);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [expenses]);

  const openNewExpense = () => {
    setEditingExpense({
      category: settings.catalogMeta.expenseCategories[0] || 'Other Expenses',
      amount: 0,
      expenseDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'Cash',
      description: '',
      attachmentName: '',
      customFields: {},
    });
    setShowExpenseModal(true);
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingExpense(true);
    try {
      await saveExpense(editingExpense);
      setShowExpenseModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save expense');
    } finally {
      setSavingExpense(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {tab === 'payments' ? t('payments') : t('expenses')}
          </h2>
          <p className="text-xs text-slate-500">
            {tab === 'payments'
              ? 'Customer Khata collections, supplier payouts, advances & due settlements'
              : 'Shop rent, transport, loading/unloading labour & yard operating costs'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {tab === 'expenses' && can('useAiScanner') && (
            <button
              onClick={onOpenAiReceiptScan}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-[#0066FF]" />
              Scan Receipt
            </button>
          )}
          <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
            <button
              onClick={() => setTab('payments')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'payments' ? 'bg-slate-900 dark:bg-[#0066FF] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Payments & Dues
            </button>
            <button
              onClick={() => setTab('expenses')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'expenses' ? 'bg-slate-900 dark:bg-[#0066FF] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Expenses ({expenses.length})
            </button>
          </div>
        </div>
      </div>

      {tab === 'payments' ? (
        <div className="space-y-5">
          {/* 4 Summary KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500">Customer Collections</div>
              <div className="mt-1 text-xl font-extrabold text-emerald-600 tabular-nums sensitive-figure">
                {formatINR(totalCustomerInflow, sym)}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500">Customer Pending Dues</div>
              <div className="mt-1 text-xl font-extrabold text-red-600 tabular-nums sensitive-figure">
                {formatINR(pendingCustomerDue, sym)}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500">Supplier Payouts</div>
              <div className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white tabular-nums sensitive-figure">
                {formatINR(totalSupplierOutflow, sym)}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500">Supplier Payables</div>
              <div className="mt-1 text-xl font-extrabold text-red-600 tabular-nums sensitive-figure">
                {formatINR(pendingSupplierDue, sym)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Quick Payment / Due Entry Form */}
            <form
              onSubmit={handleSubmitPayment}
              className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4 h-fit"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Record Payment</h3>
                <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setPartyType('customer')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      partyType === 'customer' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    From Customer
                  </button>
                  <button
                    type="button"
                    onClick={() => setPartyType('supplier')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      partyType === 'supplier' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    To Supplier
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">
                  {partyType === 'customer' ? 'Select Customer' : 'Select Supplier'}
                </label>
                <select
                  value={partyId}
                  onChange={(e) => setPartyId(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold"
                >
                  {partyType === 'customer'
                    ? customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} (Due {formatINR(c.outstandingDue, sym)})
                        </option>
                      ))
                    : suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} (Due {formatINR(s.outstandingDue, sym)})
                        </option>
                      ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">Amount ({sym}) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="5000"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">Payment Type</label>
                  <select
                    value={payType}
                    onChange={(e) => setPayType(e.target.value as typeof payType)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                  >
                    {partyType === 'customer' ? (
                      <>
                        <option value="due_collection">Due Collection</option>
                        <option value="advance">Advance Deposit</option>
                        <option value="refund">Customer Refund</option>
                      </>
                    ) : (
                      <>
                        <option value="purchase_payment">Bill Settlement</option>
                        <option value="advance">Supplier Advance</option>
                      </>
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">Method</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Card">Card</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">Date</label>
                  <input
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
                  />
                </div>
              </div>

              <input
                type="text"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="Payment note / UTR / receipt ref..."
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
              />

              <button
                type="submit"
                disabled={savingPay || !can('recordPayments')}
                className="w-full h-11 rounded-xl text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: settings.appearance.primaryColor }}
              >
                <Check className="w-4 h-4" />
                {savingPay ? 'Saving...' : 'Save Payment Transaction'}
              </button>
            </form>

            {/* Right: Due Bills Queue & Payment Ledger */}
            <div className="lg:col-span-7 space-y-4">
              {/* Outstanding Invoices Quick List */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Pending Customer Dues ({customers.filter((c) => c.outstandingDue > 0).length})
                  </h3>
                  <button
                    onClick={() => setActiveSection('customers')}
                    className="text-xs font-semibold text-[#0066FF] cursor-pointer"
                  >
                    Open Khata Register
                  </button>
                </div>
                <div className="flex gap-2 overflow-x-auto no-scrollbar py-1">
                  {customers
                    .filter((c) => c.outstandingDue > 0)
                    .slice(0, 8)
                    .map((c) => (
                      <button
                        key={c.id}
                        onClick={() => {
                          setSelectedCustomerId(c.id);
                          setActiveSection('customers');
                        }}
                        className="shrink-0 px-3 py-2 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-blue-300 text-left cursor-pointer"
                      >
                        <div className="text-xs font-bold text-slate-900 dark:text-white">{c.name}</div>
                        <div className="text-xs font-extrabold text-red-600 tabular-nums mt-0.5">
                          {formatINR(c.outstandingDue, sym)}
                        </div>
                      </button>
                    ))}
                </div>
                <div className="mt-2 text-[11px] text-slate-500">
                  {sales.filter((s) => s.dueAmount > 0).length} unpaid customer bills ·{' '}
                  {purchases.filter((p) => p.dueAmount > 0).length} unpaid supplier bills
                </div>
              </div>

              {/* Payment Transaction History */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Payment History</h3>
                  <div className="flex gap-1">
                    {(['all', 'customer', 'supplier'] as const).map((f) => (
                      <button
                        key={f}
                        onClick={() => setPayFilter(f)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize cursor-pointer ${
                          payFilter === f ? 'bg-slate-900 text-white dark:bg-[#0066FF]' : 'bg-slate-100 dark:bg-slate-800 text-slate-600'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto">
                  {filteredPayments.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-500">No payments recorded yet.</div>
                  ) : (
                    filteredPayments.map((p) => {
                      const isInflow = p.partyType === 'customer' && p.paymentType !== 'refund';
                      return (
                        <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                isInflow ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'
                              }`}
                            >
                              {isInflow ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {p.partyName}
                              </div>
                              <div className="text-xs text-slate-500 truncate">
                                {p.paymentDate} · {p.method} · {p.paymentType.replace('_', ' ')}
                                {p.referenceNo ? ` · ${p.referenceNo}` : ''}
                              </div>
                            </div>
                          </div>
                          <div
                            className={`text-sm font-bold tabular-nums shrink-0 ${
                              isInflow ? 'text-emerald-600' : 'text-red-600'
                            }`}
                          >
                            {isInflow ? '+' : '-'}
                            {formatINR(p.amount, sym)}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ---------------- EXPENSES MODULE ---------------- */
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-500">Total Recorded Expenses</div>
                <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums sensitive-figure mt-1">
                  {formatINR(totalExpenses, sym)}
                </div>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Banknote className="w-5 h-5" />
              </div>
            </div>

            <div className="md:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4">
              <div className="text-xs font-semibold text-slate-500 mb-2">Expense Breakdown by Category</div>
              <div className="flex flex-wrap gap-2">
                {expenseByCategory.length === 0 ? (
                  <span className="text-xs text-slate-400">No expenses logged yet.</span>
                ) : (
                  expenseByCategory.map(([cat, amt]) => (
                    <button
                      key={cat}
                      onClick={() => setExpCategoryFilter(expCategoryFilter === cat ? 'All' : cat)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold tabular-nums cursor-pointer ${
                        expCategoryFilter === cat
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-[#0066FF]'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {cat}: {formatINR(amt, sym)}
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Search & Add Expense */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={expSearch}
                  onChange={(e) => setExpSearch(e.target.value)}
                  placeholder="Search expense note or category..."
                  className="w-full h-10 pl-10 pr-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </div>
              <select
                value={expCategoryFilter}
                onChange={(e) => setExpCategoryFilter(e.target.value)}
                className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold"
              >
                <option value="All">All Categories</option>
                {settings.catalogMeta.expenseCategories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            {can('manageExpenses') && (
              <button
                onClick={openNewExpense}
                className="h-10 px-4 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: settings.appearance.primaryColor }}
              >
                <Plus className="w-4 h-4" />
                Add Expense
              </button>
            )}
          </div>

          {/* Expense Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {filteredExpenses.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No expenses match your filter.</div>
            ) : (
              filteredExpenses.map((exp) => (
                <div key={exp.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                      <Wallet className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {exp.category}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {exp.expenseDate} · {exp.paymentMethod}
                        {exp.description ? ` · ${exp.description}` : ''}
                        {exp.attachmentName ? ` · ${exp.attachmentName}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-sm font-extrabold text-red-600 tabular-nums">
                      -{formatINR(exp.amount, sym)}
                    </div>
                    {can('manageExpenses') && (
                      <button
                        onClick={() => {
                          setEditingExpense({ ...exp });
                          setShowExpenseModal(true);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    )}
                    {can('deleteRecords') && (
                      <button
                        onClick={() => deleteExpense(exp.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Expense Modal */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveExpense}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingExpense.id ? 'Edit Expense' : 'Record Expense'}
              </h3>
              <button type="button" onClick={() => setShowExpenseModal(false)} className="text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Category *</label>
              <select
                value={editingExpense.category || ''}
                onChange={(e) => setEditingExpense((x) => ({ ...x, category: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                {settings.catalogMeta.expenseCategories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Amount ({sym}) *</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={editingExpense.amount ?? 0}
                  onChange={(e) => setEditingExpense((x) => ({ ...x, amount: Number(e.target.value) }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Date</label>
                <input
                  type="date"
                  value={editingExpense.expenseDate || ''}
                  onChange={(e) => setEditingExpense((x) => ({ ...x, expenseDate: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Payment Method</label>
              <select
                value={editingExpense.paymentMethod || 'Cash'}
                onChange={(e) => setEditingExpense((x) => ({ ...x, paymentMethod: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Card">Card</option>
              </select>
            </div>

            {/* Custom Expense Fields */}
            {settings.forms.expenseFields
              .filter((f) => f.visible)
              .map((f) => (
                <div key={f.id}>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">{f.label}</label>
                  <input
                    value={String(editingExpense.customFields?.[f.id] ?? '')}
                    placeholder={f.placeholder}
                    onChange={(e) =>
                      setEditingExpense((x) => ({
                        ...x,
                        customFields: { ...(x.customFields || {}), [f.id]: e.target.value },
                      }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
              ))}

            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Description</label>
              <textarea
                rows={2}
                value={editingExpense.description || ''}
                onChange={(e) => setEditingExpense((x) => ({ ...x, description: e.target.value }))}
                placeholder="e.g. Unloading labour or diesel fuel for tipper"
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>

            <label className="h-10 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 flex items-center gap-2 text-xs text-slate-500 cursor-pointer">
              <Paperclip className="w-3.5 h-3.5" />
              <span className="truncate">{editingExpense.attachmentName || 'Attach receipt image filename'}</span>
              <input
                type="file"
                accept="image/*,.pdf"
                onChange={(e) => setEditingExpense((x) => ({ ...x, attachmentName: e.target.files?.[0]?.name || '' }))}
                className="hidden"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowExpenseModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingExpense}
                className="px-5 py-2 rounded-xl bg-[#0066FF] text-white text-xs font-semibold cursor-pointer"
              >
                {savingExpense ? 'Saving...' : 'Save Expense'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
