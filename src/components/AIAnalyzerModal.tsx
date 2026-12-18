import React, { useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  FileSpreadsheet,
  Loader2,
  PackagePlus,
  Receipt,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useERP } from '../contexts/ERPContext';
import { authFetch } from '../lib/firebase';
import { formatINR } from '../lib/costing';
import type { PurchasePrefillData } from './SuppliersPurchasesView';
import type { ExpensePrefillData } from './PaymentsExpensesView';

interface BillOcrResult {
  supplierOrVendor: string;
  invoiceOrBillNo: string;
  date?: string;
  suggestedExpenseCategory?: string;
  items: { name: string; quantity: number; unit: string; rate: number; amount: number }[];
  taxAmount?: number;
  totalAmount: number;
  summaryNote: string;
}

interface MaterialInspectResult {
  materialName: string;
  brand: string;
  category: string;
  unit: string;
  estimatedQuantity: number;
  conditionAssessment: string;
  suggestedDescription: string;
}

interface AIAnalyzerModalProps {
  isOpen: boolean;
  initialMode?: 'bill_ocr' | 'material_inspect';
  onClose: () => void;
  onApplyToPurchase: (prefill: PurchasePrefillData) => void;
  onApplyToExpense: (prefill: ExpensePrefillData) => void;
  onCreateProductFromAi: (data: MaterialInspectResult) => void;
}

async function compressImageToBase64(file: File): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        const maxDim = 1400;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        resolve({
          base64: dataUrl.replace(/^data:image\/\w+;base64,/, ''),
          mimeType: 'image/jpeg',
          previewUrl: dataUrl,
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const AIAnalyzerModal: React.FC<AIAnalyzerModalProps> = ({
  isOpen,
  initialMode = 'bill_ocr',
  onClose,
  onApplyToPurchase,
  onApplyToExpense,
  onCreateProductFromAi,
}) => {
  const { settings } = useERP();
  const sym = settings.business.currencySymbol || '₹';

  const [mode, setMode] = useState<'bill_ocr' | 'material_inspect'>(initialMode);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [imageBase64, setImageBase64] = useState<string>('');
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [customHint, setCustomHint] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [billResult, setBillResult] = useState<BillOcrResult | null>(null);
  const [materialResult, setMaterialResult] = useState<MaterialInspectResult | null>(null);

  if (!isOpen) return null;

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBillResult(null);
    setMaterialResult(null);
    try {
      const compressed = await compressImageToBase64(file);
      setPreviewUrl(compressed.previewUrl);
      setImageBase64(compressed.base64);
      setMimeType(compressed.mimeType);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process image');
    }
  };

  const handleAnalyze = async () => {
    if (!imageBase64) {
      setError('Upload or capture a photo first.');
      return;
    }
    setAnalyzing(true);
    setError(null);
    setBillResult(null);
    setMaterialResult(null);

    try {
      const resp = await authFetch('/api/ai/analyze-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType,
          mode,
          customHint: customHint.trim() || undefined,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(json.error || `Analysis failed (${resp.status})`);
      }
      if (json.mode === 'bill_ocr') {
        setBillResult(json.result as BillOcrResult);
      } else {
        setMaterialResult(json.result as MaterialInspectResult);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image analysis failed');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto no-print">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-8">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#0066FF] flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                AI Photo & Bill Analyzer
              </h3>
              <p className="text-xs text-slate-500">
                Scan supplier bills, transport challans, expense receipts, or warehouse stock photos
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('bill_ocr');
                setMaterialResult(null);
              }}
              className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                mode === 'bill_ocr' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              Supplier Bill / Receipt OCR
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('material_inspect');
                setBillResult(null);
              }}
              className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                mode === 'material_inspect' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Material / Yard Inspection
            </button>
          </div>

          {/* Image Upload Zone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <label className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#0066FF] rounded-2xl p-4 flex flex-col items-center justify-center text-center min-h-[190px] cursor-pointer transition-colors bg-slate-50/50 dark:bg-slate-800/30">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Uploaded preview"
                  className="max-h-44 rounded-xl object-contain"
                />
              ) : (
                <>
                  <Upload className="w-8 h-8 text-[#0066FF] mb-2" />
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Click to upload or take photo
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    JPG, PNG or WebP · Auto-compressed
                  </div>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => handleFileChange(e.target.files?.[0])}
                className="hidden"
              />
            </label>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">
                  Optional Context Hint
                </label>
                <input
                  type="text"
                  value={customHint}
                  onChange={(e) => setCustomHint(e.target.value)}
                  placeholder={
                    mode === 'bill_ocr'
                      ? 'e.g. Ultratech cement challan or diesel bill'
                      : 'e.g. Count cement bags or check rebar rust'
                  }
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
                />
              </div>

              <button
                type="button"
                disabled={analyzing || !imageBase64}
                onClick={handleAnalyze}
                className="w-full h-11 rounded-xl text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: settings.appearance.primaryColor }}
              >
                {analyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Analyzing Image...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Analyze Photo
                  </>
                )}
              </button>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                {mode === 'bill_ocr'
                  ? 'Extracts vendor name, bill number, line items, quantities, rates, and total amount for 1-click entry.'
                  : 'Identifies building material category, brand, unit, visible quantity estimate, and storage condition.'}
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Bill OCR Results */}
          {billResult && (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {billResult.supplierOrVendor || 'Detected Vendor'}
                  </div>
                  <div className="text-xs text-slate-500">
                    Bill: {billResult.invoiceOrBillNo || 'N/A'} · Date: {billResult.date || 'Today'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-extrabold text-emerald-700 tabular-nums">
                    {formatINR(billResult.totalAmount || 0, sym)}
                  </div>
                  {billResult.taxAmount ? (
                    <div className="text-[11px] text-slate-500">Tax: {formatINR(billResult.taxAmount, sym)}</div>
                  ) : null}
                </div>
              </div>

              {billResult.items?.length > 0 && (
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {billResult.items.map((it, idx) => (
                    <div key={idx} className="px-3 py-2 flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {it.name} ({it.quantity} {it.unit} @ {formatINR(it.rate, sym)})
                      </span>
                      <span className="font-bold tabular-nums">{formatINR(it.amount, sym)}</span>
                    </div>
                  ))}
                </div>
              )}

              <p className="text-xs text-slate-600 dark:text-slate-300">{billResult.summaryNote}</p>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onApplyToPurchase({
                      supplierName: billResult.supplierOrVendor,
                      billNo: billResult.invoiceOrBillNo,
                      purchaseDate: billResult.date || new Date().toISOString().slice(0, 10),
                      taxAmount: billResult.taxAmount || 0,
                      notes: billResult.summaryNote,
                      items: (billResult.items || []).map((i) => ({
                        name: i.name,
                        qty: i.quantity,
                        rate: i.rate,
                        unit: i.unit,
                      })),
                    });
                    onClose();
                  }}
                  className="px-4 py-2 rounded-xl bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Apply to New Purchase
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onApplyToExpense({
                      category: billResult.suggestedExpenseCategory || 'Transport',
                      amount: billResult.totalAmount || 0,
                      expenseDate: billResult.date || new Date().toISOString().slice(0, 10),
                      description: `${billResult.supplierOrVendor || ''} · ${billResult.summaryNote || ''}`.trim(),
                    });
                    onClose();
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  Apply to Expense
                </button>
              </div>
            </div>
          )}

          {/* Material Inspection Results */}
          {materialResult && (
            <div className="rounded-2xl border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {materialResult.materialName}
                  </div>
                  <div className="text-xs text-slate-500">
                    {materialResult.category} · {materialResult.brand || 'Standard Brand'}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 text-xs font-bold text-[#0066FF] tabular-nums">
                  Est. {materialResult.estimatedQuantity} {materialResult.unit}
                </span>
              </div>
              <div className="text-xs text-slate-700 dark:text-slate-300 space-y-1">
                <div>
                  <strong>Condition:</strong> {materialResult.conditionAssessment}
                </div>
                <div>
                  <strong>Description:</strong> {materialResult.suggestedDescription}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onCreateProductFromAi(materialResult);
                  onClose();
                }}
                className="px-4 py-2 rounded-xl bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <PackagePlus className="w-3.5 h-3.5" />
                Add as Material in Catalog
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
