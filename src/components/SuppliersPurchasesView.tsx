import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  Edit3,
  MessageCircle,
  Minus,
  Package,
  Paperclip,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShoppingCart,
  Trash2,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { useERP } from '../contexts/ERPContext';
import { useT } from '../i18n/translations';
import { computeWeightedAvgOnPurchase, formatINR } from '../lib/costing';
import { buildWhatsAppShareUrl } from '../lib/exportUtils';
import type { LineItem, PurchaseBill, Supplier } from '../types/erp';

export interface PurchasePrefillData {
  supplierName?: string;
  billNo?: string;
  purchaseDate?: string;
  taxAmount?: number;
  notes?: string;
  items?: { name: string; qty: number; rate: number; unit?: string }[];
}

interface SuppliersPurchasesViewProps {
  initialMode: 'suppliers' | 'purchases';
  onOpenAiBillScan: () => void;
  prefillPurchase?: PurchasePrefillData | null;
  onClearPrefill?: () => void;
}

export const SuppliersPurchasesView: React.FC<SuppliersPurchasesViewProps> = ({
  initialMode,
  onOpenAiBillScan,
  prefillPurchase,
  onClearPrefill,
}) => {
  const {
    settings,
    language,
    products,
    suppliers,
    purchases,
    payments,
    createPurchase,
    processPurchaseReturn,
    saveSupplier,
    deleteSupplier,
    recordSupplierPayment,
    can,
    notify,
  } = useERP();

  const t = useT(language);
  const sym = settings.business.currencySymbol || '₹';

  const [tab, setTab] = useState<'new_purchase' | 'history' | 'suppliers'>(
    initialMode === 'suppliers' ? 'suppliers' : 'new_purchase'
  );

  useEffect(() => {
    if (initialMode === 'suppliers') {
      setTab('suppliers');
    } else if (tab === 'suppliers') {
      setTab('new_purchase');
    }
  }, [initialMode]);

  // Supplier modal & detail state
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Partial<Supplier>>({});
  const [savingSupplier, setSavingSupplier] = useState(false);

  // Supplier payment state
  const [payAmount, setPayAmount] = useState('');
  const [payType, setPayType] = useState<'purchase_payment' | 'advance'>('purchase_payment');
  const [payMethod, setPayMethod] = useState('Bank Transfer');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payBillId, setPayBillId] = useState('');
  const [payNote, setPayNote] = useState('');
  const [savingPay, setSavingPay] = useState(false);

  // New purchase entry state
  const [purSupplierId, setPurSupplierId] = useState<string>(suppliers[0]?.id || '');
  const [purBillNo, setPurBillNo] = useState(`PUR-2026-${String(purchases.length + 903)}`);
  const [purDate, setPurDate] = useState(new Date().toISOString().slice(0, 10));
  const [purProductSearch, setPurProductSearch] = useState('');
  const [purItems, setPurItems] = useState<LineItem[]>([]);
  const [purDiscount, setPurDiscount] = useState('0');
  const [purTaxAmount, setPurTaxAmount] = useState('0');
  const [purPaidInput, setPurPaidInput] = useState('');
  const [purMethod, setPurMethod] = useState('Bank Transfer');
  const [purAttachment, setPurAttachment] = useState('');
  const [purNotes, setPurNotes] = useState('');
  const [purCustomValues, setPurCustomValues] = useState<Record<string, string>>({});
  const [savingPurchase, setSavingPurchase] = useState(false);

  // Quick supplier add inside purchase form
  const [showQuickSup, setShowQuickSup] = useState(false);
  const [qSupName, setQSupName] = useState('');
  const [qSupContact, setQSupContact] = useState('');

  // Purchase history & return modal
  const [historySearch, setHistorySearch] = useState('');
  const [returnTarget, setReturnTarget] = useState<PurchaseBill | null>(null);
  const [returnAmt, setReturnAmt] = useState('');
  const [returnNote, setReturnNote] = useState('');

  // Apply AI Bill Scan prefill when supplied
  useEffect(() => {
    if (!prefillPurchase) return;
    setTab('new_purchase');
    if (prefillPurchase.billNo) setPurBillNo(prefillPurchase.billNo);
    if (prefillPurchase.purchaseDate) setPurDate(prefillPurchase.purchaseDate);
    if (prefillPurchase.taxAmount !== undefined) setPurTaxAmount(String(prefillPurchase.taxAmount));
    if (prefillPurchase.notes) setPurNotes(prefillPurchase.notes);

    if (prefillPurchase.supplierName) {
      const targetName = prefillPurchase.supplierName.toLowerCase();
      const matchedSup = suppliers.find(
        (s) => s.name.toLowerCase().includes(targetName) || targetName.includes(s.name.toLowerCase())
      );
      if (matchedSup) {
        setPurSupplierId(matchedSup.id);
      } else {
        setShowQuickSup(true);
        setQSupName(prefillPurchase.supplierName);
      }
    }

    if (prefillPurchase.items && prefillPurchase.items.length > 0) {
      const mapped: LineItem[] = [];
      for (const aiItem of prefillPurchase.items) {
        const q = aiItem.name.toLowerCase();
        const matchProd = products.find(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            q.includes(p.name.toLowerCase().split(' ')[0]) ||
            p.code.toLowerCase() === q
        );
        if (matchProd) {
          const qty = Math.max(1, Number(aiItem.qty) || 1);
          const rate = Number(aiItem.rate) || matchProd.purchasePrice;
          mapped.push({
            productId: matchProd.id,
            productName: matchProd.name,
            code: matchProd.code,
            unit: aiItem.unit || matchProd.unit,
            qty,
            rate,
            costPerUnit: rate,
            total: Math.round(qty * rate),
          });
        }
      }
      if (mapped.length > 0) {
        setPurItems(mapped);
      }
    }
    onClearPrefill?.();
  }, [prefillPurchase, suppliers, products, onClearPrefill]);

  useEffect(() => {
    if (!purSupplierId && suppliers.length > 0) {
      setPurSupplierId(suppliers[0].id);
    }
  }, [suppliers, purSupplierId]);

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === selectedSupplierId) || null,
    [suppliers, selectedSupplierId]
  );

  const matchingProducts = useMemo(() => {
    const q = purProductSearch.trim().toLowerCase();
    const list = products.filter((p) => p.status === 'active');
    if (!q) return list.slice(0, 6);
    return list
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          (p.brand || '').toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [products, purProductSearch]);

  const purSubtotal = useMemo(() => Math.round(purItems.reduce((s, i) => s + i.total, 0)), [purItems]);
  const purDiscountNum = Math.max(0, Number(purDiscount) || 0);
  const purTaxNum = Math.max(0, Number(purTaxAmount) || 0);
  const purTotalPayable = Math.max(0, purSubtotal - purDiscountNum + purTaxNum);
  const purPaidNum = purPaidInput === '' ? purTotalPayable : Math.max(0, Number(purPaidInput) || 0);
  const purDue = Math.max(0, purTotalPayable - purPaidNum);

  const addPurchaseLine = (productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    setPurItems((prev) => {
      const idx = prev.findIndex((x) => x.productId === prod.id);
      if (idx >= 0) {
        const next = [...prev];
        const qty = next[idx].qty + 10;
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
          qty: 10,
          rate: prod.purchasePrice,
          costPerUnit: prod.purchasePrice,
          total: Math.round(10 * prod.purchasePrice),
        },
      ];
    });
    setPurProductSearch('');
  };

  const updatePurchaseLine = (idx: number, patch: Partial<LineItem>) => {
    setPurItems((prev) => {
      const next = [...prev];
      const merged = { ...next[idx], ...patch };
      merged.costPerUnit = merged.rate;
      merged.total = Math.round(Math.max(0, merged.qty) * Math.max(0, merged.rate));
      next[idx] = merged;
      return next;
    });
  };

  const handleQuickAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qSupName.trim()) return;
    try {
      const created = await saveSupplier({
        name: qSupName.trim(),
        contact: qSupContact.trim() || '+91 00000 00000',
      });
      setPurSupplierId(created.id);
      setShowQuickSup(false);
      setQSupName('');
      setQSupContact('');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create supplier');
    }
  };

  const handleSubmitPurchase = async () => {
    if (!can('createPurchase')) {
      notify('error', 'You do not have permission to record purchases.');
      return;
    }
    if (!purSupplierId) {
      notify('error', 'Please select or add a supplier.');
      return;
    }
    if (purItems.length === 0) {
      notify('error', 'Add at least one purchased material.');
      return;
    }
    setSavingPurchase(true);
    try {
      await createPurchase({
        supplierId: purSupplierId,
        billNo: purBillNo,
        items: purItems,
        discount: purDiscountNum,
        taxAmount: purTaxNum,
        paidAmount: purPaidNum,
        paymentMethod: purMethod,
        purchaseDate: purDate,
        attachmentName: purAttachment,
        notes: purNotes,
        customFields: purCustomValues,
      });
      setPurItems([]);
      setPurDiscount('0');
      setPurTaxAmount('0');
      setPurPaidInput('');
      setPurAttachment('');
      setPurNotes('');
      setPurCustomValues({});
      setPurBillNo(`PUR-2026-${String(purchases.length + 904)}`);
      setTab('history');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save purchase');
    } finally {
      setSavingPurchase(false);
    }
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSupplier(true);
    try {
      await saveSupplier(editingSupplier);
      setShowSupplierModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save supplier');
    } finally {
      setSavingSupplier(false);
    }
  };

  const handleRecordSupplierPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplier) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) {
      notify('error', 'Enter a valid payment amount.');
      return;
    }
    setSavingPay(true);
    try {
      await recordSupplierPayment({
        supplierId: selectedSupplier.id,
        amount: amt,
        method: payMethod,
        paymentType: payType,
        purchaseId: payBillId || undefined,
        note: payNote.trim() || undefined,
        paymentDate: payDate,
      });
      setPayAmount('');
      setPayBillId('');
      setPayNote('');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Payment failed');
    } finally {
      setSavingPay(false);
    }
  };

  const handleShareSupplierStatement = (sup: Supplier) => {
    const msg = [
      `*${settings.business.shopName} — Supplier Ledger*`,
      `Supplier: ${sup.name}`,
      `Total Purchases: ${formatINR(sup.totalPurchases, sym)}`,
      `Total Paid: ${formatINR(sup.totalPayments, sym)}`,
      `Payable Due: ${formatINR(sup.outstandingDue, sym)}`,
    ].join('\n');
    window.open(buildWhatsAppShareUrl(msg, sup.contact), '_blank', 'noopener,noreferrer');
  };

  const filteredPurchases = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return purchases;
    return purchases.filter(
      (p) =>
        p.billNo.toLowerCase().includes(q) ||
        p.supplierName.toLowerCase().includes(q) ||
        (p.itemsSummary || '').toLowerCase().includes(q)
    );
  }, [purchases, historySearch]);

  const totalSupplierDue = useMemo(
    () => suppliers.reduce((s, x) => s + Math.max(0, x.outstandingDue), 0),
    [suppliers]
  );

  // ---------------- SUPPLIER DETAIL STATEMENT VIEW ----------------
  if (selectedSupplier) {
    const supBills = purchases.filter((p) => p.supplierId === selectedSupplier.id);
    const supPays = payments.filter((p) => p.partyType === 'supplier' && p.partyId === selectedSupplier.id);

    return (
      <div className="space-y-5 max-w-4xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 no-print">
          <button
            onClick={() => setSelectedSupplierId(null)}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <span className="w-9 h-9 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center">
              <ArrowLeft className="w-4 h-4" />
            </span>
            Supplier Statement
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              onClick={() => handleShareSupplierStatement(selectedSupplier)}
              className="h-9 px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp
            </button>
            {can('manageSuppliers') && (
              <button
                onClick={() => {
                  setEditingSupplier({ ...selectedSupplier });
                  setShowSupplierModal(true);
                }}
                className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit
              </button>
            )}
            {can('deleteRecords') && (
              <button
                onClick={async () => {
                  await deleteSupplier(selectedSupplier.id);
                  setSelectedSupplierId(null);
                }}
                className="h-9 px-3 rounded-xl border border-red-200 text-red-600 text-xs font-semibold inline-flex items-center cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#0066FF] flex items-center justify-center shrink-0">
              <Truck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">{selectedSupplier.name}</h2>
              <p className="text-xs text-slate-500">
                {selectedSupplier.supplierCode} · {selectedSupplier.contact}
                {selectedSupplier.address ? ` · ${selectedSupplier.address}` : ''}
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <div className="text-[11px] text-slate-500">Payable Due</div>
              <div className={`mt-1 text-lg font-extrabold tabular-nums ${selectedSupplier.outstandingDue > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                {formatINR(selectedSupplier.outstandingDue, sym)}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <div className="text-[11px] text-slate-500">Total Purchases</div>
              <div className="mt-1 text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                {formatINR(selectedSupplier.totalPurchases, sym)}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <div className="text-[11px] text-slate-500">Total Paid</div>
              <div className="mt-1 text-lg font-extrabold text-emerald-600 tabular-nums">
                {formatINR(selectedSupplier.totalPayments, sym)}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <div className="text-[11px] text-slate-500">Advance Credit</div>
              <div className="mt-1 text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                {formatINR(selectedSupplier.advanceBalance || 0, sym)}
              </div>
            </div>
          </div>
        </div>

        {/* Supplier Payout Form */}
        {can('recordPayments') && (
          <form
            onSubmit={handleRecordSupplierPay}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-3 no-print"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Record Supplier Payment</h3>
              <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setPayType('purchase_payment')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    payType === 'purchase_payment' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white' : 'text-slate-500'
                  }`}
                >
                  Bill Settlement
                </button>
                <button
                  type="button"
                  onClick={() => setPayType('advance')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    payType === 'advance' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white' : 'text-slate-500'
                  }`}
                >
                  Advance
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Amount ({sym}) *</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder={String(selectedSupplier.outstandingDue || 10000)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Date</label>
                <input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {supBills.filter((b) => b.dueAmount > 0).length > 0 && (
                <select
                  value={payBillId}
                  onChange={(e) => setPayBillId(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                >
                  <option value="">General Supplier Account</option>
                  {supBills
                    .filter((b) => b.dueAmount > 0)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.billNo} (Due {formatINR(b.dueAmount, sym)})
                      </option>
                    ))}
                </select>
              )}
              <input
                type="text"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="Payment note / UTR reference..."
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingPay}
                className="h-10 px-5 rounded-xl bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {savingPay ? 'Saving...' : 'Record Payout'}
              </button>
            </div>
          </form>
        )}

        {/* Supplier Bills & Payment History */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Purchase Bills ({supBills.length})</h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {supBills.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">No purchase bills yet.</div>
              ) : (
                supBills.map((b) => (
                  <div key={b.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">{b.billNo}</div>
                      <div className="text-slate-500 truncate">{b.purchaseDate} · {b.itemsSummary}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold tabular-nums">{formatINR(b.totalAmount, sym)}</div>
                      <div className={b.dueAmount > 0 ? 'text-red-600 tabular-nums' : 'text-emerald-600'}>
                        {b.dueAmount > 0 ? `Due ${formatINR(b.dueAmount, sym)}` : 'Paid'}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Supplier Payments ({supPays.length})</h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {supPays.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">No payouts recorded yet.</div>
              ) : (
                supPays.map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white">{p.method}</div>
                      <div className="text-slate-500 truncate">{p.paymentDate} · {p.note}</div>
                    </div>
                    <div className="font-bold text-emerald-600 tabular-nums shrink-0">
                      {formatINR(p.amount, sym)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {tab === 'suppliers' ? t('suppliers') : t('purchases')}
          </h2>
          <p className="text-xs text-slate-500">
            Stock-in procurement, weighted average cost updates & distributor dues
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {can('useAiScanner') && tab === 'new_purchase' && (
            <button
              onClick={onOpenAiBillScan}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-[#0066FF]" />
              Scan Supplier Bill
            </button>
          )}
          <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
            <button
              onClick={() => setTab('new_purchase')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'new_purchase' ? 'bg-slate-900 dark:bg-[#0066FF] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              New Purchase
            </button>
            <button
              onClick={() => setTab('history')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'history' ? 'bg-slate-900 dark:bg-[#0066FF] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Bills ({purchases.length})
            </button>
            <button
              onClick={() => setTab('suppliers')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'suppliers' ? 'bg-slate-900 dark:bg-[#0066FF] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Suppliers ({suppliers.length})
            </button>
          </div>
        </div>
      </div>

      {tab === 'new_purchase' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Supplier & Material Lines */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 tracking-wide">SUPPLIER / DISTRIBUTOR</span>
                <button
                  onClick={() => setShowQuickSup((v) => !v)}
                  className="text-xs font-semibold text-[#0066FF] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Supplier
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={purSupplierId}
                  onChange={(e) => setPurSupplierId(e.target.value)}
                  className="sm:col-span-2 h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold"
                >
                  <option value="">Select supplier...</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · Due {formatINR(s.outstandingDue, sym)}
                    </option>
                  ))}
                </select>
                <input
                  value={purBillNo}
                  onChange={(e) => setPurBillNo(e.target.value)}
                  placeholder="Supplier Bill No"
                  className="h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-semibold"
                />
              </div>

              {showQuickSup && (
                <form onSubmit={handleQuickAddSupplier} className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    required
                    value={qSupName}
                    onChange={(e) => setQSupName(e.target.value)}
                    placeholder="Supplier Name"
                    className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs bg-transparent"
                  />
                  <input
                    value={qSupContact}
                    onChange={(e) => setQSupContact(e.target.value)}
                    placeholder="Contact Phone"
                    className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs bg-transparent"
                  />
                  <button
                    type="submit"
                    className="h-10 rounded-xl bg-[#0066FF] text-white text-xs font-semibold cursor-pointer"
                  >
                    Save Supplier
                  </button>
                </form>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 tracking-wide">PURCHASED MATERIALS</span>
                <span className="text-xs font-semibold text-[#0066FF]">{purItems.length} Lines</span>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={purProductSearch}
                  onChange={(e) => setPurProductSearch(e.target.value)}
                  placeholder="Search material to restock..."
                  className="w-full h-10 pl-10 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {matchingProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addPurchaseLine(p.id)}
                    className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-blue-400 text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{p.name}</div>
                      <div className="text-[11px] text-slate-500">In stock: {p.currentStock} {p.unit}</div>
                    </div>
                    <div className="text-right shrink-0 ml-2">
                      <div className="text-xs font-bold tabular-nums">{formatINR(p.purchasePrice, sym)}</div>
                      <div className="text-[10px] text-[#0066FF] font-semibold">+ Restock</div>
                    </div>
                  </button>
                ))}
              </div>

              {purItems.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                  {purItems.map((item, idx) => {
                    const orig = products.find((p) => p.id === item.productId);
                    const previewAvg = orig
                      ? computeWeightedAvgOnPurchase(orig.currentStock, orig.avgCost, item.qty, item.rate)
                      : item.rate;
                    return (
                      <div key={`${item.productId}_${idx}`} className="py-3 space-y-1.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{item.productName}</div>
                            <div className="text-[11px] text-slate-500">
                              New Avg Cost Preview: {formatINR(previewAvg, sym)} / {item.unit}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg">
                              <button
                                type="button"
                                onClick={() => updatePurchaseLine(idx, { qty: Math.max(1, item.qty - 5) })}
                                className="w-7 h-8 flex items-center justify-center cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <input
                                type="number"
                                min={1}
                                step="any"
                                value={item.qty}
                                onChange={(e) => updatePurchaseLine(idx, { qty: Number(e.target.value) || 0 })}
                                className="w-14 h-8 text-center text-xs font-bold bg-transparent tabular-nums"
                              />
                              <button
                                type="button"
                                onClick={() => updatePurchaseLine(idx, { qty: item.qty + 5 })}
                                className="w-7 h-8 flex items-center justify-center cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                            <input
                              type="number"
                              value={item.rate}
                              onChange={(e) => updatePurchaseLine(idx, { rate: Number(e.target.value) || 0 })}
                              title="Purchase Rate"
                              className="w-20 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs font-semibold text-right tabular-nums"
                            />
                            <div className="w-20 text-right text-sm font-bold tabular-nums">
                              {formatINR(item.total, sym)}
                            </div>
                            <button
                              type="button"
                              onClick={() => setPurItems((prev) => prev.filter((_, i) => i !== idx))}
                              className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right: Purchase Settlement */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
              <div>
                <div className="text-xs text-slate-500">Net Purchase Bill</div>
                <div className="text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {formatINR(purTotalPayable, sym)}
                </div>
                <div className="text-xs text-slate-500 mt-1 tabular-nums">
                  Subtotal: {formatINR(purSubtotal, sym)} · Tax: {formatINR(purTaxNum, sym)}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Discount ({sym})</label>
                  <input
                    type="number"
                    min={0}
                    value={purDiscount}
                    onChange={(e) => setPurDiscount(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">GST / Tax ({sym})</label>
                  <input
                    type="number"
                    min={0}
                    value={purTaxAmount}
                    onChange={(e) => setPurTaxAmount(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Bill Date</label>
                  <input
                    type="date"
                    value={purDate}
                    onChange={(e) => setPurDate(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">Paid to Supplier ({sym})</label>
                  <input
                    type="number"
                    min={0}
                    max={purTotalPayable}
                    value={purPaidInput}
                    placeholder={String(purTotalPayable)}
                    onChange={(e) => setPurPaidInput(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">Payment Method</label>
                  <select
                    value={purMethod}
                    onChange={(e) => setPurMethod(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                  >
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Credit">Credit</option>
                  </select>
                </div>
              </div>

              {/* Custom Purchase Fields */}
              {settings.forms.purchaseFields
                .filter((f) => f.visible)
                .sort((a, b) => a.order - b.order)
                .map((f) => (
                  <div key={f.id}>
                    <label className="text-xs font-medium text-slate-600 block mb-1">{f.label}</label>
                    <input
                      value={purCustomValues[f.id] || ''}
                      placeholder={f.placeholder}
                      onChange={(e) => setPurCustomValues((p) => ({ ...p, [f.id]: e.target.value }))}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
                    />
                  </div>
                ))}

              <div className="flex items-center gap-2">
                <label className="flex-1 h-10 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 flex items-center gap-2 text-xs text-slate-500 cursor-pointer">
                  <Paperclip className="w-3.5 h-3.5" />
                  <span className="truncate">{purAttachment || 'Attach supplier bill / challan filename'}</span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => setPurAttachment(e.target.files?.[0]?.name || '')}
                    className="hidden"
                  />
                </label>
              </div>

              <input
                type="text"
                value={purNotes}
                onChange={(e) => setPurNotes(e.target.value)}
                placeholder="Truck / unloading remarks (optional)"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
              />

              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-slate-500">Supplier Balance Due</span>
                <span className={`font-bold tabular-nums ${purDue > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                  {formatINR(purDue, sym)}
                </span>
              </div>

              <button
                type="button"
                disabled={savingPurchase || purItems.length === 0}
                onClick={handleSubmitPurchase}
                className="w-full h-12 rounded-xl text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: settings.appearance.primaryColor }}
              >
                <ShoppingCart className="w-4 h-4" />
                {savingPurchase ? 'Updating Stock...' : 'Record Purchase & Add Stock'}
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search bill #, supplier, or material..."
              className="w-full h-10 pl-10 pr-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredPurchases.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">No purchase bills recorded.</div>
            ) : (
              filteredPurchases.map((p) => (
                <div key={p.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                      <Package className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {p.billNo} · {p.supplierName}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {p.purchaseDate} · {p.itemsSummary}
                        {p.returnsTotal ? ` · Returned ${formatINR(p.returnsTotal, sym)}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="text-sm font-bold tabular-nums">{formatINR(p.totalAmount, sym)}</div>
                      <div className={`text-xs font-semibold tabular-nums ${p.dueAmount > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                        {p.dueAmount > 0 ? `Due ${formatINR(p.dueAmount, sym)}` : 'Paid'}
                      </div>
                    </div>
                    {can('processReturn') && p.status !== 'returned' && (
                      <button
                        onClick={() => {
                          setReturnTarget(p);
                          setReturnAmt(String(p.totalAmount - (p.returnsTotal || 0)));
                        }}
                        title="Purchase Return"
                        className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Return
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <Wallet className="w-6 h-6" />
              </div>
              <div>
                <div className="text-xs text-slate-500">Total Supplier Payables</div>
                <div className="text-2xl font-extrabold text-red-600 tabular-nums mt-0.5">
                  {formatINR(totalSupplierDue, sym)}
                </div>
              </div>
            </div>
            {can('manageSuppliers') && (
              <button
                onClick={() => {
                  setEditingSupplier({ name: '', contact: '', address: '', notes: '' });
                  setShowSupplierModal(true);
                }}
                className="h-10 px-4 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: settings.appearance.primaryColor }}
              >
                <Plus className="w-4 h-4" />
                Add Supplier
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {suppliers.map((sup) => (
              <button
                key={sup.id}
                onClick={() => setSelectedSupplierId(sup.id)}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 flex items-center justify-between gap-3 hover:border-blue-300 text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-blue-50 text-[#0066FF] font-bold flex items-center justify-center shrink-0">
                    <Truck className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{sup.name}</div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">
                      {sup.contact} · {sup.supplierCode}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className={`text-base font-extrabold tabular-nums ${sup.outstandingDue > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                    {formatINR(sup.outstandingDue, sym)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {sup.outstandingDue > 0 ? 'Payable' : 'Settled'}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Add / Edit Supplier Modal */}
      {showSupplierModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSupplier}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingSupplier.id ? 'Edit Supplier' : 'Add Supplier'}
              </h3>
              <button type="button" onClick={() => setShowSupplierModal(false)} className="text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Supplier Name *</label>
              <input
                required
                value={editingSupplier.name || ''}
                onChange={(e) => setEditingSupplier((s) => ({ ...s, name: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Contact Phone *</label>
              <input
                required
                value={editingSupplier.contact || ''}
                onChange={(e) => setEditingSupplier((s) => ({ ...s, contact: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Warehouse / Office Address</label>
              <input
                value={editingSupplier.address || ''}
                onChange={(e) => setEditingSupplier((s) => ({ ...s, address: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Notes</label>
              <textarea
                rows={2}
                value={editingSupplier.notes || ''}
                onChange={(e) => setEditingSupplier((s) => ({ ...s, notes: e.target.value }))}
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSupplierModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingSupplier}
                className="px-5 py-2 rounded-xl bg-[#0066FF] text-white text-xs font-semibold cursor-pointer"
              >
                {savingSupplier ? 'Saving...' : 'Save Supplier'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Purchase Return Modal */}
      {returnTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-3 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Purchase Return ({returnTarget.billNo})
            </h3>
            <input
              type="number"
              value={returnAmt}
              onChange={(e) => setReturnAmt(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-bold"
            />
            <input
              type="text"
              value={returnNote}
              onChange={(e) => setReturnNote(e.target.value)}
              placeholder="Reason for supplier return..."
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setReturnTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  await processPurchaseReturn(returnTarget.id, Number(returnAmt) || 0, returnNote);
                  setReturnTarget(null);
                }}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Return
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
