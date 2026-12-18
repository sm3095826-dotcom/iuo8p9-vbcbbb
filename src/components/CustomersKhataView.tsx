import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Edit3,
  MessageCircle,
  Phone,
  Plus,
  Printer,
  Search,
  Trash2,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { useERP } from '../contexts/ERPContext';
import { useT } from '../i18n/translations';
import { formatINR } from '../lib/costing';
import { buildWhatsAppShareUrl } from '../lib/exportUtils';
import type { Customer } from '../types/erp';

export const CustomersKhataView: React.FC = () => {
  const {
    settings,
    language,
    customers,
    sales,
    payments,
    selectedCustomerId,
    setSelectedCustomerId,
    setActiveInvoiceId,
    saveCustomer,
    deleteCustomer,
    recordCustomerPayment,
    trackRecentViewed,
    can,
    notify,
  } = useERP();

  const t = useT(language);
  const sym = settings.business.currencySymbol || '₹';

  const [filterMode, setFilterMode] = useState<'all' | 'dues'>('all');
  const [search, setSearch] = useState('');
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Partial<Customer>>({});
  const [savingCustomer, setSavingCustomer] = useState(false);

  // Receipt entry form inside customer detail
  const [showReceiptForm, setShowReceiptForm] = useState(true);
  const [receiptAmount, setReceiptAmount] = useState('');
  const [receiptType, setReceiptType] = useState<'due_collection' | 'advance' | 'refund'>('due_collection');
  const [receiptMethod, setReceiptMethod] = useState('Cash');
  const [receiptDate, setReceiptDate] = useState(new Date().toISOString().slice(0, 10));
  const [receiptInvoiceId, setReceiptInvoiceId] = useState('');
  const [receiptNote, setReceiptNote] = useState('');
  const [savingReceipt, setSavingReceipt] = useState(false);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  const totalOutstandingKhata = useMemo(
    () => customers.reduce((sum, c) => sum + Math.max(0, c.outstandingDue), 0),
    [customers]
  );

  const customersWithDuesCount = useMemo(
    () => customers.filter((c) => c.outstandingDue > 0).length,
    [customers]
  );

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (filterMode === 'dues' && c.outstandingDue <= 0) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.mobile.toLowerCase().includes(q) ||
        (c.area || '').toLowerCase().includes(q) ||
        c.customerCode.toLowerCase().includes(q)
      );
    });
  }, [customers, filterMode, search]);

  // Group customers by Area (matching reference Khata Register screenshot)
  const groupedByArea = useMemo(() => {
    const map = new Map<string, Customer[]>();
    for (const c of filteredCustomers) {
      const areaKey = (c.area || 'Other Area').trim().toUpperCase();
      const list = map.get(areaKey) || [];
      list.push(c);
      map.set(areaKey, list);
    }
    return Array.from(map.entries());
  }, [filteredCustomers]);

  const customerInvoices = useMemo(() => {
    if (!selectedCustomer) return [];
    return sales.filter((s) => s.customerId === selectedCustomer.id);
  }, [sales, selectedCustomer]);

  const customerPayments = useMemo(() => {
    if (!selectedCustomer) return [];
    return payments.filter((p) => p.partyType === 'customer' && p.partyId === selectedCustomer.id);
  }, [payments, selectedCustomer]);

  const ledgerEntries = useMemo(() => {
    if (!selectedCustomer) return [];
    type LedgerRow = {
      id: string;
      date: string;
      title: string;
      subtitle: string;
      amount: number;
      isDebit: boolean;
      invoiceId?: string;
    };
    const rows: LedgerRow[] = [];
    for (const s of customerInvoices) {
      rows.push({
        id: `inv_${s.id}`,
        date: s.saleDate,
        title: `${s.invoiceNo} · Material Bill`,
        subtitle: `${s.itemsSummary || 'Materials'} · ${s.paymentStatus}`,
        amount: s.totalAmount,
        isDebit: true,
        invoiceId: s.id,
      });
    }
    for (const p of customerPayments) {
      rows.push({
        id: `pay_${p.id}`,
        date: p.paymentDate,
        title:
          p.paymentType === 'refund'
            ? 'Refund Issued'
            : p.paymentType === 'advance'
            ? 'Advance Deposit'
            : 'Receipt (জমা)',
        subtitle: `${p.method}${p.referenceNo ? ` · ${p.referenceNo}` : ''}${p.note ? ` · ${p.note}` : ''}`,
        amount: p.amount,
        isDebit: p.paymentType === 'refund',
      });
    }
    return rows.sort((a, b) => b.date.localeCompare(a.date));
  }, [selectedCustomer, customerInvoices, customerPayments]);

  const openAddCustomer = () => {
    setEditingCustomer({
      name: '',
      mobile: '',
      area: 'Rampur Bazar',
      address: '',
      previousBalance: 0,
      notes: '',
      customFields: {},
    });
    setShowCustomerModal(true);
  };

  const openEditCustomer = (c: Customer) => {
    setEditingCustomer({ ...c });
    setShowCustomerModal(true);
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCustomer(true);
    try {
      await saveCustomer(editingCustomer);
      setShowCustomerModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save customer');
    } finally {
      setSavingCustomer(false);
    }
  };

  const handleSaveReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    const amt = Number(receiptAmount);
    if (!amt || amt <= 0) {
      notify('error', 'Enter a valid receipt amount.');
      return;
    }
    setSavingReceipt(true);
    try {
      await recordCustomerPayment({
        customerId: selectedCustomer.id,
        amount: amt,
        method: receiptMethod,
        paymentType: receiptType,
        invoiceId: receiptInvoiceId || undefined,
        note: receiptNote.trim() || undefined,
        paymentDate: receiptDate,
      });
      setReceiptAmount('');
      setReceiptInvoiceId('');
      setReceiptNote('');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save receipt');
    } finally {
      setSavingReceipt(false);
    }
  };

  const handleShareStatementWhatsApp = (cust: Customer) => {
    const lines = [
      `*${settings.business.shopName} — Khata Statement*`,
      `Customer: ${cust.name} (${cust.area || 'N/A'})`,
      `Total Billed: ${formatINR(cust.totalSales, sym)}`,
      `Total Paid: ${formatINR(cust.totalPayments, sym)}`,
      `*Outstanding Khata Due: ${formatINR(cust.outstandingDue, sym)}*`,
      cust.advanceBalance ? `Advance Balance: ${formatINR(cust.advanceBalance, sym)}` : '',
      ``,
      `Please settle your balance at ${settings.business.shopName}, ${settings.business.address}.`,
    ]
      .filter(Boolean)
      .join('\n');
    const url = buildWhatsAppShareUrl(lines, cust.mobile);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // ---------------- CUSTOMER DETAIL & RECEIPT VIEW ----------------
  if (selectedCustomer) {
    const dueInvoices = customerInvoices.filter((s) => s.dueAmount > 0);
    const initialLetter = selectedCustomer.name.charAt(0).toUpperCase() || 'C';

    return (
      <div className="space-y-5 max-w-4xl mx-auto">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 no-print">
          <button
            onClick={() => setSelectedCustomerId(null)}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 cursor-pointer"
          >
            <span className="w-9 h-9 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center">
              <ArrowLeft className="w-4 h-4" />
            </span>
            Khata Ledger
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => window.print()}
              className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Statement
            </button>
            <button
              onClick={() => handleShareStatementWhatsApp(selectedCustomer)}
              className="h-9 px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Share Statement
            </button>
            {can('manageCustomers') && (
              <button
                onClick={() => openEditCustomer(selectedCustomer)}
                className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit
              </button>
            )}
            {can('deleteRecords') && (
              <button
                onClick={async () => {
                  await deleteCustomer(selectedCustomer.id);
                  setSelectedCustomerId(null);
                }}
                className="h-9 px-3 rounded-xl border border-red-200 text-red-600 text-xs font-semibold inline-flex items-center cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Customer Summary Header Card */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 font-extrabold text-lg flex items-center justify-center shrink-0">
                {initialLetter}
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  {selectedCustomer.name}
                </h2>
                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3 h-3" /> {selectedCustomer.mobile}
                  </span>
                  <span>·</span>
                  <span>{selectedCustomer.area || 'Rampur'}</span>
                  <span>·</span>
                  <span>{selectedCustomer.customerCode}</span>
                </div>
              </div>
            </div>

            {can('recordPayments') && (
              <button
                onClick={() => setShowReceiptForm((v) => !v)}
                className="h-10 px-4 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 no-print cursor-pointer"
                style={{ backgroundColor: settings.appearance.primaryColor }}
              >
                <Wallet className="w-4 h-4" />
                {t('recordReceipt')}
              </button>
            )}
          </div>

          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <div className="text-[11px] text-slate-500">Outstanding Due</div>
              <div
                className={`mt-1 text-lg font-extrabold tabular-nums ${
                  selectedCustomer.outstandingDue > 0 ? 'text-red-600' : 'text-emerald-600'
                }`}
              >
                {formatINR(selectedCustomer.outstandingDue, sym, 2)}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <div className="text-[11px] text-slate-500">Total Billed</div>
              <div className="mt-1 text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                {formatINR(selectedCustomer.totalSales, sym)}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <div className="text-[11px] text-slate-500">Total Paid</div>
              <div className="mt-1 text-lg font-extrabold text-emerald-600 tabular-nums">
                {formatINR(selectedCustomer.totalPayments, sym)}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <div className="text-[11px] text-slate-500">Total Invoices</div>
              <div className="mt-1 text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                {customerInvoices.length} Bills
              </div>
            </div>
          </div>
        </div>

        {/* Record Receipt (জমা) Expandable Card */}
        {showReceiptForm && can('recordPayments') && (
          <form
            onSubmit={handleSaveReceipt}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-blue-200/80 dark:border-slate-700 p-5 space-y-4 no-print"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {t('recordReceipt')}
              </h3>
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                {(
                  [
                    { id: 'due_collection', label: 'Due Collection' },
                    { id: 'advance', label: 'Advance' },
                    { id: 'refund', label: 'Refund' },
                  ] as const
                ).map((rt) => (
                  <button
                    key={rt.id}
                    type="button"
                    onClick={() => setReceiptType(rt.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      receiptType === rt.id
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    {rt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">
                  Amount Received ({sym}) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={receiptAmount}
                  onChange={(e) => setReceiptAmount(e.target.value)}
                  placeholder={String(selectedCustomer.outstandingDue || 5000)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-bold tabular-nums"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">
                  Payment Method
                </label>
                <select
                  value={receiptMethod}
                  onChange={(e) => setReceiptMethod(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Card">Card</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">
                  Receipt Date
                </label>
                <input
                  type="date"
                  value={receiptDate}
                  onChange={(e) => setReceiptDate(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {dueInvoices.length > 0 && receiptType === 'due_collection' && (
                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">
                    Link to Pending Invoice (Optional)
                  </label>
                  <select
                    value={receiptInvoiceId}
                    onChange={(e) => setReceiptInvoiceId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  >
                    <option value="">General Khata Settlement</option>
                    {dueInvoices.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNo} (Due {formatINR(inv.dueAmount, sym)})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className={dueInvoices.length > 0 && receiptType === 'due_collection' ? '' : 'sm:col-span-2'}>
                <label className="text-xs font-semibold text-slate-600 block mb-1">
                  Receipt Note
                </label>
                <input
                  type="text"
                  value={receiptNote}
                  onChange={(e) => setReceiptNote(e.target.value)}
                  placeholder="e.g. Paid via Subhash Babu at Rampur counter"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="submit"
                disabled={savingReceipt}
                className="h-11 px-5 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                style={{ backgroundColor: settings.appearance.primaryColor }}
              >
                <Check className="w-4 h-4" />
                {savingReceipt ? 'Saving...' : t('savePayment')}
              </button>
            </div>
          </form>
        )}

        {/* Transaction Ledger & Contractor Profile */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Transaction Ledger
              </h3>
              <span className="text-xs text-slate-500">{ledgerEntries.length} entries</span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {selectedCustomer.previousBalance ? (
                <div className="py-3 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-slate-700 dark:text-slate-300">
                      Opening / Previous Khata Balance
                    </div>
                    <div className="text-slate-500">Brought forward balance</div>
                  </div>
                  <div className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                    {formatINR(selectedCustomer.previousBalance, sym)}
                  </div>
                </div>
              ) : null}

              {ledgerEntries.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  No invoices or payments recorded yet.
                </div>
              ) : (
                ledgerEntries.map((row) => (
                  <div
                    key={row.id}
                    onClick={() => (row.invoiceId ? setActiveInvoiceId(row.invoiceId) : undefined)}
                    className={`py-3 flex items-center justify-between gap-3 ${
                      row.invoiceId ? 'cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40 -mx-2 px-2 rounded-xl' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          row.isDebit ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'
                        }`}
                      >
                        {row.isDebit ? (
                          <ArrowUpRight className="w-4 h-4" />
                        ) : (
                          <ArrowDownLeft className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {row.title}
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          {row.date} · {row.subtitle}
                        </div>
                      </div>
                    </div>
                    <div
                      className={`text-sm font-bold tabular-nums shrink-0 ${
                        row.isDebit ? 'text-red-600' : 'text-emerald-600'
                      }`}
                    >
                      {row.isDebit ? `+${formatINR(row.amount, sym)}` : `-${formatINR(row.amount, sym)}`}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Contractor / Customer Profile */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-3 h-fit">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Contractor Profile
            </h3>
            <div className="text-xs space-y-2.5 text-slate-600 dark:text-slate-300">
              <div>
                <div className="text-slate-400">Address</div>
                <div className="font-medium text-slate-900 dark:text-white mt-0.5">
                  {selectedCustomer.address || 'Not provided'}
                </div>
              </div>
              {selectedCustomer.advanceBalance ? (
                <div>
                  <div className="text-slate-400">Advance Credit Balance</div>
                  <div className="font-bold text-emerald-600 tabular-nums mt-0.5">
                    {formatINR(selectedCustomer.advanceBalance, sym)}
                  </div>
                </div>
              ) : null}
              {settings.forms.customerFields
                .filter((f) => f.visible && selectedCustomer.customFields?.[f.id])
                .map((f) => (
                  <div key={f.id}>
                    <div className="text-slate-400">{f.label}</div>
                    <div className="font-medium text-slate-900 dark:text-white mt-0.5">
                      {String(selectedCustomer.customFields?.[f.id])}
                    </div>
                  </div>
                ))}
              {selectedCustomer.notes && (
                <div>
                  <div className="text-slate-400">Notes</div>
                  <div className="mt-0.5">{selectedCustomer.notes}</div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- KHATA REGISTER LIST VIEW (Matches Reference) ----------------
  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">{t('customers')}</h2>
          <p className="text-xs text-slate-500">
            Area-wise contractor & retail Khata balances
          </p>
        </div>
        {can('manageCustomers') && (
          <button
            onClick={openAddCustomer}
            className="h-10 px-4 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: settings.appearance.primaryColor }}
          >
            <UserPlus className="w-4 h-4" />
            Add Customer
          </button>
        )}
      </div>

      {/* Total Outstanding Khata Card (Matching Reference Screen) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/50 text-red-600 flex items-center justify-center shrink-0">
            <Wallet className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Total Outstanding Khata</div>
            <div className="text-2xl sm:text-3xl font-extrabold text-red-600 tabular-nums sensitive-figure mt-0.5">
              {formatINR(totalOutstandingKhata, sym, 2)}
            </div>
          </div>
        </div>
        <span className="px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0 tabular-nums">
          {customersWithDuesCount} with dues
        </span>
      </div>

      {/* Filter Toggle & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setFilterMode('all')}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              filterMode === 'all'
                ? 'bg-slate-900 dark:bg-[#0066FF] text-white'
                : 'bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {t('allClients')} ({customers.length})
          </button>
          <button
            onClick={() => setFilterMode('dues')}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              filterMode === 'dues'
                ? 'bg-slate-900 dark:bg-[#0066FF] text-white'
                : 'bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {t('duesOnly')} ({customersWithDuesCount})
          </button>
        </div>

        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, or area..."
            className="w-full h-10 pl-10 pr-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm outline-none focus:border-[#0066FF]"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Area-Grouped Client Cards */}
      {groupedByArea.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
          No customers match the current filter.
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByArea.map(([areaName, list]) => (
            <div key={areaName} className="space-y-2">
              <div className="text-[11px] font-bold text-slate-500 tracking-wider px-1">
                {areaName}
              </div>
              <div className="space-y-2">
                {list.map((cust) => {
                  const hasDue = cust.outstandingDue > 0;
                  return (
                    <button
                      key={cust.id}
                      onClick={() => {
                        setSelectedCustomerId(cust.id);
                        trackRecentViewed({
                          id: cust.id,
                          type: 'customer',
                          title: cust.name,
                          subtitle: `${cust.area || ''} · Due ${formatINR(cust.outstandingDue, sym)}`,
                          targetSection: 'customers',
                        });
                      }}
                      className="w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 flex items-center justify-between gap-3 hover:border-blue-300 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className={`w-11 h-11 rounded-2xl font-bold text-sm flex items-center justify-center shrink-0 ${
                            hasDue
                              ? 'bg-red-50 text-red-600'
                              : 'bg-emerald-50 text-emerald-600'
                          }`}
                        >
                          {cust.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {cust.name}
                          </div>
                          <div className="text-xs text-slate-500 truncate mt-0.5">
                            {cust.mobile} · {cust.area || 'Rampur'}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`text-base font-extrabold tabular-nums ${
                            hasDue ? 'text-red-600' : 'text-emerald-600'
                          }`}
                        >
                          {formatINR(cust.outstandingDue, sym, 2)}
                        </div>
                        <div
                          className={`text-[11px] font-semibold ${
                            hasDue ? 'text-red-600' : 'text-emerald-600'
                          }`}
                        >
                          {hasDue ? 'Due' : 'Clear'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Customer Modal */}
      {showCustomerModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveCustomer}
            className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingCustomer.id ? 'Edit Customer' : 'Add New Customer'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCustomerModal(false)}
                className="p-1.5 rounded-lg text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-slate-600 block mb-1">
                  Customer / Contractor Name *
                </label>
                <input
                  required
                  value={editingCustomer.name || ''}
                  onChange={(e) => setEditingCustomer((c) => ({ ...c, name: e.target.value }))}
                  placeholder="e.g. Subhash Mandal"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">
                  Mobile Number *
                </label>
                <input
                  required
                  value={editingCustomer.mobile || ''}
                  onChange={(e) => setEditingCustomer((c) => ({ ...c, mobile: e.target.value }))}
                  placeholder="+91 98301 23456"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">
                  Area / Locality
                </label>
                <input
                  value={editingCustomer.area || ''}
                  onChange={(e) => setEditingCustomer((c) => ({ ...c, area: e.target.value }))}
                  placeholder="Rampur Bazar, Deganga, Haroa..."
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-slate-600 block mb-1">
                  Full Address
                </label>
                <input
                  value={editingCustomer.address || ''}
                  onChange={(e) => setEditingCustomer((c) => ({ ...c, address: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>

              {!editingCustomer.id && (
                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">
                    Previous / Opening Due ({sym})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingCustomer.previousBalance ?? 0}
                    onChange={(e) =>
                      setEditingCustomer((c) => ({ ...c, previousBalance: Number(e.target.value) }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
              )}

              {/* Dynamic Customer Custom Fields */}
              {settings.forms.customerFields
                .filter((f) => f.visible)
                .sort((a, b) => a.order - b.order)
                .map((f) => (
                  <div key={f.id}>
                    <label className="text-xs font-semibold text-slate-600 block mb-1">
                      {f.label}
                    </label>
                    {f.type === 'select' ? (
                      <select
                        value={String(editingCustomer.customFields?.[f.id] ?? '')}
                        onChange={(e) =>
                          setEditingCustomer((c) => ({
                            ...c,
                            customFields: { ...(c.customFields || {}), [f.id]: e.target.value },
                          }))
                        }
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                      >
                        <option value="">Select...</option>
                        {(f.options || []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}
                        value={String(editingCustomer.customFields?.[f.id] ?? '')}
                        placeholder={f.placeholder}
                        onChange={(e) =>
                          setEditingCustomer((c) => ({
                            ...c,
                            customFields: { ...(c.customFields || {}), [f.id]: e.target.value },
                          }))
                        }
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                      />
                    )}
                  </div>
                ))}

              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-slate-600 block mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={editingCustomer.notes || ''}
                  onChange={(e) => setEditingCustomer((c) => ({ ...c, notes: e.target.value }))}
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCustomerModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCustomer}
                className="px-5 py-2 rounded-xl bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {savingCustomer ? 'Saving...' : 'Save Customer'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
