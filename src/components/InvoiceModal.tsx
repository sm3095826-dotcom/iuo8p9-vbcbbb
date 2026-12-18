import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Edit3,
  MessageCircle,
  Package,
  Printer,
  RotateCcw,
  Share2,
  X,
} from 'lucide-react';
import { useERP } from '../contexts/ERPContext';
import { formatINR } from '../lib/costing';
import { buildWhatsAppShareUrl } from '../lib/exportUtils';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export const InvoiceModal: React.FC = () => {
  const {
    activeInvoiceId,
    setActiveInvoiceId,
    sales,
    customers,
    settings,
    can,
    processSaleReturn,
    updateSaleInvoice,
    notify,
  } = useERP();

  const [showReturnForm, setShowReturnForm] = useState(false);
  const [returnAmount, setReturnAmount] = useState('');
  const [returnNote, setReturnNote] = useState('');
  const [showEditForm, setShowEditForm] = useState(false);
  const [editNotes, setEditNotes] = useState('');
  const [editReceived, setEditReceived] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!activeInvoiceId) return null;
  const sale = sales.find((s) => s.id === activeInvoiceId);
  if (!sale) return null;

  const customer = customers.find((c) => c.id === sale.customerId);
  const invCfg = settings.invoice;
  const biz = settings.business;
  const sym = biz.currencySymbol || '₹';

  const handleDownloadPdf = () => {
    const format = invCfg.paperSize === 'A5' ? 'a5' : 'a4';
    const doc = new jsPDF({ format });
    doc.setFontSize(18);
    doc.setTextColor(0, 102, 255);
    doc.text(biz.shopName.toUpperCase(), 14, 18);

    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(biz.address, 14, 24);
    doc.text(`Phone: ${biz.phone}${invCfg.showGstin && biz.gstin ? ` | GSTIN: ${biz.gstin}` : ''}`, 14, 29);

    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(`${sale.isGst ? 'TAX INVOICE' : 'BILL / RECEIPT'}: ${sale.invoiceNo}`, 14, 38);
    doc.setFontSize(9);
    doc.text(`Date: ${sale.saleDate}`, 140, 38);
    doc.text(`Customer: ${sale.customerName} (${sale.customerMobile || ''})`, 14, 44);
    if (invCfg.showCustomerArea && sale.customerArea) {
      doc.text(`Area: ${sale.customerArea}`, 14, 49);
    }

    autoTable(doc, {
      startY: 54,
      head: [['Material', 'Qty', 'Unit', 'Rate', 'Total']],
      body: sale.items.map((item) => [
        item.productName,
        String(item.qty),
        item.unit,
        formatINR(item.rate, 'Rs. '),
        formatINR(item.total, 'Rs. '),
      ]),
      headStyles: { fillColor: [0, 102, 255], textColor: 255 },
      styles: { fontSize: 9 },
    });

    const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 110;
    doc.setFontSize(10);
    doc.text(`Subtotal: ${formatINR(sale.subtotal, 'Rs. ')}`, 14, finalY + 10);
    if ((sale.discount || 0) > 0) {
      doc.text(`Discount: -${formatINR(sale.discount || 0, 'Rs. ')}`, 14, finalY + 16);
    }
    if (sale.isGst && (sale.taxAmount || 0) > 0) {
      doc.text(`GST (${sale.taxRate}%): ${formatINR(sale.taxAmount || 0, 'Rs. ')}`, 14, finalY + 22);
    }
    doc.setFontSize(11);
    doc.text(`Grand Total: ${formatINR(sale.totalAmount, 'Rs. ')}`, 14, finalY + 29);
    doc.text(`Received (${sale.paymentMethod}): ${formatINR(sale.receivedAmount, 'Rs. ')}`, 14, finalY + 35);
    doc.text(`Balance Due: ${formatINR(sale.dueAmount, 'Rs. ')}`, 14, finalY + 41);

    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(invCfg.termsAndConditions, 14, finalY + 52, { maxWidth: 180 });
    doc.save(`${sale.invoiceNo}.pdf`);
  };

  const handleShareWhatsApp = () => {
    const msg =
      `*${biz.shopName}*\n` +
      `Invoice: ${sale.invoiceNo}\n` +
      `Date: ${sale.saleDate}\n` +
      `Customer: ${sale.customerName}\n` +
      `Items: ${sale.itemsSummary}\n` +
      `Total: ${formatINR(sale.totalAmount, sym)}\n` +
      `Paid (${sale.paymentMethod}): ${formatINR(sale.receivedAmount, sym)}\n` +
      `Balance Due: ${formatINR(sale.dueAmount, sym)}\n` +
      `${invCfg.footerText}`;
    window.open(buildWhatsAppShareUrl(msg, sale.customerMobile), '_blank', 'noopener,noreferrer');
  };

  const handleNativeShare = async () => {
    const text = `${biz.shopName} | ${sale.invoiceNo} | Total: ${formatINR(sale.totalAmount, sym)} | Due: ${formatINR(sale.dueAmount, sym)}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: sale.invoiceNo, text });
      } catch {
        // user cancelled share
      }
    } else {
      await navigator.clipboard?.writeText(text);
      notify('info', 'Invoice summary copied to clipboard.');
    }
  };

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(returnAmount);
    if (!amt || amt <= 0) return;
    setSubmitting(true);
    try {
      await processSaleReturn(sale.id, amt, returnNote);
      setShowReturnForm(false);
      setReturnAmount('');
      setReturnNote('');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Return failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await updateSaleInvoice(sale.id, {
        notes: editNotes,
        receivedAmount: Number(editReceived),
      });
      setShowEditForm(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 flex justify-center items-start">
      <div className="w-full max-w-2xl bg-[#F7F9FC] dark:bg-slate-950 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-4">
        {/* Top Action Bar */}
        <div className="flex items-center justify-between px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 no-print">
          <button
            onClick={() => setActiveInvoiceId(null)}
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="text-center">
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {sale.isGst ? 'Tax Invoice' : 'Sales Bill'}
            </div>
            <div className="text-[11px] text-slate-500">{biz.shopName} Register</div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => window.print()}
              title="Print Invoice"
              className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
            </button>
            <button
              onClick={handleDownloadPdf}
              title="Download PDF"
              className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              onClick={handleNativeShare}
              title="Share"
              className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setActiveInvoiceId(null)}
              className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Area (Matching Reference Invoice Card Design) */}
        <div
          className={`p-4 sm:p-6 space-y-4 print-only-area ${
            invCfg.paperSize === 'Thermal-80mm' ? 'max-w-sm mx-auto' : ''
          }`}
        >
          {/* Shop Header Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  className="text-xl font-extrabold tracking-tight"
                  style={{ color: invCfg.accentColor || '#0066FF' }}
                >
                  {biz.shopName.toUpperCase()}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{biz.address}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {biz.phone}
                  {invCfg.showGstin && biz.gstin ? ` · GSTIN: ${biz.gstin}` : ''}
                </p>
              </div>
              <div
                className={`text-xs font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                  sale.dueAmount === 0
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-red-50 text-red-700'
                }`}
              >
                {sale.dueAmount === 0 ? 'Paid in Full' : 'Credit Due'}
              </div>
            </div>

            <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-[11px] text-slate-500">Invoice No</div>
                <div className="text-sm font-bold text-slate-900 dark:text-white font-mono-tabular">
                  {sale.invoiceNo}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-500">Date</div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                  {sale.saleDate}
                </div>
              </div>
            </div>
          </div>

          {/* Customer Khata Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex items-center justify-center shrink-0">
                {sale.customerName
                  .split(' ')
                  .map((w) => w[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {sale.customerName}
                </div>
                <div className="text-xs text-slate-500 truncate">
                  {sale.customerMobile}
                  {invCfg.showCustomerArea && sale.customerArea ? ` · ${sale.customerArea}` : ''}
                </div>
              </div>
            </div>
            {invCfg.showKhataBalance && customer && (
              <div className="text-right shrink-0">
                <div className="text-[11px] text-slate-500">Account Khata</div>
                <div
                  className={`text-sm font-bold tabular-nums ${
                    customer.outstandingDue > 0 ? 'text-red-600' : 'text-emerald-600'
                  }`}
                >
                  {formatINR(customer.outstandingDue, sym)}
                </div>
              </div>
            )}
          </div>

          {/* Itemized Supplies Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
            <div className="text-sm font-bold text-slate-900 dark:text-white">Itemized Supplies</div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3 flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-200">
              <Package className="w-4 h-4 text-slate-500 shrink-0" />
              <span>{sale.itemsSummary}</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 text-left font-medium">Material</th>
                    <th className="py-2 text-right font-medium">Qty</th>
                    <th className="py-2 text-right font-medium">Rate</th>
                    <th className="py-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sale.items.map((item, i) => (
                    <tr key={`${item.productId}_${i}`}>
                      <td className="py-2.5 font-medium text-slate-900 dark:text-white">
                        {item.productName}
                      </td>
                      <td className="py-2.5 text-right text-slate-600 dark:text-slate-300 tabular-nums">
                        {item.qty} {item.unit}
                      </td>
                      <td className="py-2.5 text-right text-slate-600 dark:text-slate-300 tabular-nums">
                        {formatINR(item.rate, sym)}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-slate-900 dark:text-white tabular-nums">
                        {formatINR(item.total, sym)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-sm">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>{sale.isGst ? 'Subtotal' : 'Subtotal (Non-GST)'}</span>
                <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                  {formatINR(sale.subtotal, sym)}
                </span>
              </div>
              {(sale.discount || 0) > 0 && (
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Discount</span>
                  <span className="font-semibold text-emerald-600 tabular-nums">
                    -{formatINR(sale.discount || 0, sym)}
                  </span>
                </div>
              )}
              {sale.isGst && (sale.taxAmount || 0) > 0 && (
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>GST ({sale.taxRate}%)</span>
                  <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                    {formatINR(sale.taxAmount || 0, sym)}
                  </span>
                </div>
              )}
              {(sale.returnsTotal || 0) > 0 && (
                <div className="flex justify-between text-amber-700">
                  <span>Sales Returns</span>
                  <span className="font-semibold tabular-nums">
                    -{formatINR(sale.returnsTotal || 0, sym)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-slate-900 dark:text-white font-bold pt-1">
                <span>Total Amount</span>
                <span className="tabular-nums">{formatINR(sale.totalAmount, sym)}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Payment Method</span>
                <span className="font-medium text-slate-900 dark:text-white">{sale.paymentMethod}</span>
              </div>
              <div className="flex justify-between text-emerald-600 font-semibold">
                <span>Amount Received</span>
                <span className="tabular-nums">{formatINR(sale.receivedAmount, sym)}</span>
              </div>
              <div
                className={`flex justify-between font-bold ${
                  sale.dueAmount > 0 ? 'text-red-600' : 'text-emerald-600'
                }`}
              >
                <span>Balance Outstanding Due</span>
                <span className="tabular-nums">{formatINR(sale.dueAmount, sym)}</span>
              </div>
            </div>

            {sale.notes && (
              <div className="text-xs text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
                Note: {sale.notes}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row justify-between gap-4 text-[11px] text-slate-500">
              <div className="max-w-sm">{invCfg.termsAndConditions}</div>
              {invCfg.showSignature && (
                <div className="text-right pt-4 sm:pt-0">
                  <div className="border-t border-slate-300 dark:border-slate-700 pt-1 px-3 inline-block">
                    {invCfg.signatureLabel}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Interactive Actions (Hidden on Print) */}
          <div className="space-y-3 no-print">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                onClick={handleShareWhatsApp}
                className="h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp
              </button>
              <button
                onClick={handleDownloadPdf}
                className="h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Save PDF
              </button>
              {can('processReturn') && sale.status !== 'returned' && (
                <button
                  onClick={() => setShowReturnForm((v) => !v)}
                  className="h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-amber-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Return
                </button>
              )}
              {can('editSale') && (
                <button
                  onClick={() => {
                    setEditNotes(sale.notes || '');
                    setEditReceived(String(sale.receivedAmount));
                    setShowEditForm((v) => !v);
                  }}
                  className="h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" />
                  Edit Bill
                </button>
              )}
            </div>

            {showReturnForm && (
              <form
                onSubmit={handleReturnSubmit}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-200 p-4 space-y-3"
              >
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Process Customer Sales Return
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    required
                    min={1}
                    max={sale.totalAmount - (sale.returnsTotal || 0)}
                    value={returnAmount}
                    onChange={(e) => setReturnAmount(e.target.value)}
                    placeholder="Return Amount (₹)"
                    className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                  <input
                    type="text"
                    value={returnNote}
                    onChange={(e) => setReturnNote(e.target.value)}
                    placeholder="Reason (e.g. Unopened bags returned)"
                    className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Confirm Sales Return'}
                </button>
              </form>
            )}

            {showEditForm && (
              <form
                onSubmit={handleEditSubmit}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-blue-200 p-4 space-y-3"
              >
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Edit Invoice Payment / Notes
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    min={0}
                    max={sale.totalAmount}
                    value={editReceived}
                    onChange={(e) => setEditReceived(e.target.value)}
                    placeholder="Received Amount (₹)"
                    className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                  <input
                    type="text"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Invoice Notes"
                    className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {submitting ? 'Saving...' : 'Save Changes'}
                </button>
              </form>
            )}

            <button
              onClick={() => setActiveInvoiceId(null)}
              className="w-full h-11 rounded-xl bg-[#0066FF] hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Workspace
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
