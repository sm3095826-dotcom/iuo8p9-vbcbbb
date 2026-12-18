import React, { useMemo, useState } from 'react';
import {
  Barcode,
  Check,
  FileText,
  Minus,
  Plus,
  Receipt,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useERP } from '../contexts/ERPContext';
import { useT } from '../i18n/translations';
import { formatINR } from '../lib/costing';
import type { LineItem, PaymentMethod } from '../types/erp';

export const SalesPOSView: React.FC = () => {
  const {
    settings,
    language,
    products,
    customers,
    sales,
    can,
    createSale,
    saveCustomer,
    setActiveInvoiceId,
    trackRecentViewed,
    notify,
  } = useERP();

  const t = useT(language);
  const sym = settings.business.currencySymbol || '₹';

  const [tab, setTab] = useState<'new' | 'history'>('new');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(customers[0]?.id || '');
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustMobile, setNewCustMobile] = useState('');
  const [newCustArea, setNewCustArea] = useState('Rampur Bus Stand');

  const [productSearch, setProductSearch] = useState('');
  const [items, setItems] = useState<LineItem[]>([]);
  const [discount, setDiscount] = useState('0');
  const [isGst, setIsGst] = useState(settings.business.gstEnabledByDefault);
  const [taxRate, setTaxRate] = useState(String(settings.business.defaultGstRate || 18));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [receivedInput, setReceivedInput] = useState('');
  const [saleDate, setSaleDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [historySearch, setHistorySearch] = useState('');

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  const matchingProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    const list = products.filter((p) => p.status === 'active');
    if (!q) return list.slice(0, 6);
    return list
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          (p.barcode || '').toLowerCase() === q ||
          (p.brand || '').toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [products, productSearch]);

  const subtotal = useMemo(() => Math.round(items.reduce((acc, i) => acc + i.total, 0)), [items]);
  const discountNum = Math.max(0, Number(discount) || 0);
  const taxable = Math.max(0, subtotal - discountNum);
  const taxNum = isGst ? Math.round((taxable * (Number(taxRate) || 0)) / 100) : 0;
  const totalPayable = taxable + taxNum;
  const receivedNum =
    paymentMethod === 'Credit'
      ? 0
      : receivedInput === ''
      ? totalPayable
      : Math.max(0, Number(receivedInput) || 0);
  const pendingDue = Math.max(0, totalPayable - receivedNum);

  const addProductLine = (prodId: string) => {
    const prod = products.find((p) => p.id === prodId);
    if (!prod) return;
    setItems((prev) => {
      const idx = prev.findIndex((x) => x.productId === prod.id);
      if (idx >= 0) {
        const next = [...prev];
        const qty = next[idx].qty + 1;
        next[idx] = { ...next[idx], qty, total: Math.round(qty * next[idx].rate) };
        return next;
      }
      return [
        ...prev,
        {
          productId: prod.id,
          productName: prod.name,
          code: prod.code,
          unit: prod.unit,
          qty: 1,
          rate: prod.sellingPrice,
          costPerUnit: prod.avgCost || prod.purchasePrice,
          total: prod.sellingPrice,
        },
      ];
    });
    setProductSearch('');
  };

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = productSearch.trim().toLowerCase();
    if (!q) return;
    const exact = products.find(
      (p) => (p.barcode || '').toLowerCase() === q || p.code.toLowerCase() === q
    );
    if (exact) {
      addProductLine(exact.id);
    } else if (matchingProducts.length === 1) {
      addProductLine(matchingProducts[0].id);
    }
  };

  const updateLine = (idx: number, patch: Partial<LineItem>) => {
    setItems((prev) => {
      const next = [...prev];
      const merged = { ...next[idx], ...patch };
      merged.total = Math.round(Math.max(0, merged.qty) * Math.max(0, merged.rate));
      next[idx] = merged;
      return next;
    });
  };

  const handleQuickAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim()) return;
    try {
      const created = await saveCustomer({
        name: newCustName.trim(),
        mobile: newCustMobile.trim() || '+91 00000 00000',
        area: newCustArea.trim() || 'Rampur Bus Stand',
      });
      setSelectedCustomerId(created.id);
      setShowNewCustomer(false);
      setNewCustName('');
      setNewCustMobile('');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create customer');
    }
  };

  const handleCompleteSale = async () => {
    if (!can('createSale')) {
      notify('error', 'You do not have permission to create sales.');
      return;
    }
    if (!selectedCustomerId) {
      notify('error', 'Select or add a customer first.');
      return;
    }
    if (items.length === 0) {
      notify('error', 'Add at least one building material.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await createSale({
        customerId: selectedCustomerId,
        items,
        discount: discountNum,
        taxRate: isGst ? Number(taxRate) || 0 : 0,
        isGst,
        receivedAmount: receivedNum,
        paymentMethod,
        notes,
        saleDate,
        customFields: customValues,
      });
      setItems([]);
      setDiscount('0');
      setReceivedInput('');
      setNotes('');
      setCustomValues({});
      trackRecentViewed({
        id: created.id,
        type: 'invoice',
        title: created.invoiceNo,
        subtitle: `${created.customerName} · ${formatINR(created.totalAmount, sym)}`,
        targetSection: 'sales',
      });
      setActiveInvoiceId(created.id);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to record sale');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredSales = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return sales;
    return sales.filter(
      (s) =>
        s.invoiceNo.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        (s.itemsSummary || '').toLowerCase().includes(q)
    );
  }, [sales, historySearch]);

  const paymentMethods: PaymentMethod[] = ['UPI', 'Cash', 'Bank Transfer', 'Card', 'Credit', 'Other'];

  return (
    <div className="space-y-5">
      {/* Top Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">{t('newSale')}</h2>
          <p className="text-xs text-slate-500">Fast counter billing with automatic stock & Khata sync</p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <button
            onClick={() => setTab('new')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'new' ? 'bg-slate-900 dark:bg-[#0066FF] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Counter POS
          </button>
          <button
            onClick={() => setTab('history')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'history' ? 'bg-slate-900 dark:bg-[#0066FF] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Invoices ({sales.length})
          </button>
        </div>
      </div>

      {tab === 'new' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: Customer + Materials Entry */}
          <div className="lg:col-span-7 space-y-4">
            {/* Customer / Khata Card */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 tracking-wide">CUSTOMER / KHATA</span>
                <button
                  onClick={() => setShowNewCustomer((v) => !v)}
                  className="text-xs font-semibold text-[#0066FF] inline-flex items-center gap-1 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Add New Customer
                </button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="flex-1 h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white"
                >
                  <option value="">Select contractor or walk-in customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.area || c.mobile}
                    </option>
                  ))}
                </select>
                {selectedCustomer && (
                  <div className="text-right shrink-0 px-2">
                    <div className="text-sm font-bold text-red-600 tabular-nums">
                      {formatINR(selectedCustomer.outstandingDue, sym)}
                    </div>
                    <div className="text-[11px] text-slate-500">Khata Due</div>
                  </div>
                )}
              </div>

              {showNewCustomer && (
                <form onSubmit={handleQuickAddCustomer} className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    required
                    value={newCustName}
                    onChange={(e) => setNewCustName(e.target.value)}
                    placeholder="Customer Name"
                    className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs bg-transparent"
                  />
                  <input
                    value={newCustMobile}
                    onChange={(e) => setNewCustMobile(e.target.value)}
                    placeholder="Mobile (+91...)"
                    className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs bg-transparent"
                  />
                  <div className="flex gap-1.5">
                    <input
                      value={newCustArea}
                      onChange={(e) => setNewCustArea(e.target.value)}
                      placeholder="Area"
                      className="flex-1 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs bg-transparent"
                    />
                    <button
                      type="submit"
                      className="px-3 h-10 rounded-xl bg-[#0066FF] text-white text-xs font-semibold cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Materials / Line Items Card */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 tracking-wide">
                  MATERIALS / LINE ITEMS
                </span>
                <span className="text-xs font-semibold text-[#0066FF]">{items.length} Items Added</span>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  onKeyDown={handleBarcodeEnter}
                  placeholder="Search material name, code, or scan barcode + Enter..."
                  className="w-full h-11 pl-10 pr-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:border-[#0066FF]"
                />
                <Barcode className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
              </div>

              {/* Quick Pick Product Suggestions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {matchingProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addProductLine(p.id)}
                    className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 text-left transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {p.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Stock: <span className={p.currentStock <= p.minStock ? 'text-red-600 font-semibold' : 'text-emerald-600 font-semibold'}>{p.currentStock} {p.unit}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0 ml-2">
                      <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatINR(p.sellingPrice, sym)}
                      </div>
                      <div className="text-[10px] text-[#0066FF] font-semibold">+ Add</div>
                    </div>
                  </button>
                ))}
              </div>

              {/* Added Cart Lines */}
              {items.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                  {items.map((item, idx) => (
                    <div key={`${item.productId}_${idx}`} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {item.productName}
                        </div>
                        <div className="text-xs text-slate-500">
                          {item.code} · {item.unit}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                          <button
                            type="button"
                            onClick={() => updateLine(idx, { qty: Math.max(1, item.qty - 1) })}
                            className="w-8 h-8 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            min={0.1}
                            step="any"
                            value={item.qty}
                            onChange={(e) => updateLine(idx, { qty: Number(e.target.value) || 0 })}
                            className="w-14 h-8 text-center text-xs font-bold bg-transparent outline-none tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => updateLine(idx, { qty: item.qty + 1 })}
                            className="w-8 h-8 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <select
                          value={item.unit}
                          onChange={(e) => updateLine(idx, { unit: e.target.value })}
                          className="h-8 px-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
                        >
                          {settings.catalogMeta.units.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>

                        <input
                          type="number"
                          disabled={!can('overridePrice')}
                          value={item.rate}
                          onChange={(e) => updateLine(idx, { rate: Number(e.target.value) || 0 })}
                          title={can('overridePrice') ? 'Edit unit rate' : 'Rate locked (Admin permission required)'}
                          className="w-20 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs font-semibold text-right tabular-nums disabled:opacity-60"
                        />

                        <div className="w-20 text-right text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                          {formatINR(item.total, sym)}
                        </div>

                        <button
                          type="button"
                          onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Total Payable + Payment & Settlement */}
          <div className="lg:col-span-5 space-y-4">
            {/* Total Payable Summary (Matching Reference Card) */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-slate-500">{t('totalPayable')}</div>
                  <div className="text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {formatINR(totalPayable, sym)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 tabular-nums">
                    Subtotal: {formatINR(subtotal, sym)} · {isGst ? `GST (${taxRate}%): ${formatINR(taxNum, sym)}` : 'No GST added'}
                  </div>
                </div>
                {pendingDue > 0 && (
                  <span className="px-2.5 py-1 rounded-full bg-red-50 text-red-700 text-xs font-semibold tabular-nums">
                    Due: {formatINR(pendingDue, sym)}
                  </span>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Discount ({sym})</label>
                  <input
                    type="number"
                    min={0}
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Invoice Mode</label>
                  <button
                    type="button"
                    onClick={() => setIsGst((v) => !v)}
                    className={`w-full h-9 px-2.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                      isGst
                        ? 'border-blue-500 bg-blue-50 text-[#0066FF]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {isGst ? `GST ${taxRate}%` : 'Non-GST'}
                  </button>
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Sale Date</label>
                  <input
                    type="date"
                    value={saleDate}
                    onChange={(e) => setSaleDate(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
                  />
                </div>
              </div>

              {isGst && (
                <div className="mt-2.5 flex items-center gap-2">
                  <span className="text-xs text-slate-500">GST %:</span>
                  {[5, 12, 18, 28].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setTaxRate(String(r))}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                        Number(taxRate) === r
                          ? 'bg-[#0066FF] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {r}%
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Payment & Settlement Card */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
              <div className="text-xs font-bold text-slate-500 tracking-wide">
                PAYMENT & SETTLEMENT
              </div>

              <div className="grid grid-cols-3 gap-2">
                {paymentMethods.map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => {
                      setPaymentMethod(method);
                      if (method === 'Credit') setReceivedInput('0');
                    }}
                    className={`h-10 px-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap truncate ${
                      paymentMethod === method
                        ? 'text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                    }`}
                    style={
                      paymentMethod === method
                        ? { backgroundColor: settings.appearance.primaryColor }
                        : undefined
                    }
                  >
                    {method}
                  </button>
                ))}
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                  {t('receivedAmount')}
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-500 font-semibold">
                    {sym}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={totalPayable}
                    value={paymentMethod === 'Credit' ? '0' : receivedInput}
                    placeholder={String(totalPayable)}
                    onChange={(e) => setReceivedInput(e.target.value)}
                    disabled={paymentMethod === 'Credit'}
                    className="w-full h-11 pl-8 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-bold tabular-nums"
                  />
                </div>
              </div>

              {/* Dynamic Custom Form Fields */}
              {settings.forms.saleFields
                .filter((f) => f.visible)
                .sort((a, b) => a.order - b.order)
                .map((field) => (
                  <div key={field.id}>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      {field.label} {field.required && <span className="text-red-500">*</span>}
                    </label>
                    {field.type === 'select' ? (
                      <select
                        value={customValues[field.id] || ''}
                        onChange={(e) =>
                          setCustomValues((prev) => ({ ...prev, [field.id]: e.target.value }))
                        }
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
                      >
                        <option value="">Select...</option>
                        {(field.options || []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                        value={customValues[field.id] || ''}
                        placeholder={field.placeholder}
                        onChange={(e) =>
                          setCustomValues((prev) => ({ ...prev, [field.id]: e.target.value }))
                        }
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
                      />
                    )}
                  </div>
                ))}

              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Order / delivery notes (optional)"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
              />

              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-slate-500">{t('pendingDue')}</span>
                <span
                  className={`font-bold tabular-nums ${
                    pendingDue > 0 ? 'text-red-600' : 'text-emerald-600'
                  }`}
                >
                  {formatINR(pendingDue, sym)}
                </span>
              </div>

              <button
                type="button"
                disabled={submitting || items.length === 0}
                onClick={handleCompleteSale}
                className="w-full h-12 rounded-xl text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer"
                style={{ backgroundColor: settings.appearance.primaryColor }}
              >
                <Receipt className="w-4 h-4" />
                {submitting ? 'Generating Invoice...' : t('generateInvoice')}
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Sales History / Invoice Search */
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search by invoice #, customer name, or material..."
              className="w-full h-10 pl-10 pr-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
            {historySearch && (
              <button
                onClick={() => setHistorySearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredSales.map((s) => (
              <button
                key={s.id}
                onClick={() => setActiveInvoiceId(s.id)}
                className="w-full flex items-center justify-between gap-3 py-3.5 px-2 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-xl text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-[#0066FF] flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {s.invoiceNo} · {s.customerName}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {s.saleDate} · {s.paymentMethod} · {s.itemsSummary}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatINR(s.totalAmount, sym)}
                  </div>
                  <div
                    className={`text-xs font-semibold tabular-nums ${
                      s.dueAmount > 0 ? 'text-red-600' : 'text-emerald-600'
                    }`}
                  >
                    {s.dueAmount > 0 ? `Due ${formatINR(s.dueAmount, sym)}` : 'Paid'}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
