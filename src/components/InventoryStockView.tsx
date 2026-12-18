import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Camera,
  Check,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Package,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useERP } from '../contexts/ERPContext';
import { useT } from '../i18n/translations';
import { formatINR } from '../lib/costing';
import { exportToCSV, exportToExcel } from '../lib/exportUtils';
import type { Product } from '../types/erp';

export const InventoryStockView: React.FC<{ onOpenAiScan: () => void }> = ({ onOpenAiScan }) => {
  const {
    settings,
    language,
    products,
    suppliers,
    stockLedger,
    selectedProductId,
    setSelectedProductId,
    adjustStock,
    saveProduct,
    deleteProduct,
    duplicateProduct,
    importProductsBulk,
    trackRecentViewed,
    can,
    notify,
  } = useERP();

  const t = useT(language);
  const sym = settings.business.currencySymbol || '₹';

  const [search, setSearch] = useState('');
  const [filterChip, setFilterChip] = useState<string>('All Items');
  const [detailTab, setDetailTab] = useState<'warehouse' | 'ledger'>('warehouse');
  const [adjDelta, setAdjDelta] = useState('+100');
  const [adjNote, setAdjNote] = useState('');
  const [adjSubmitting, setAdjSubmitting] = useState(false);

  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Partial<Product>>({});
  const [savingProduct, setSavingProduct] = useState(false);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || null,
    [products, selectedProductId]
  );

  const productLedger = useMemo(() => {
    if (!selectedProduct) return [];
    return stockLedger.filter((l) => l.productId === selectedProduct.id);
  }, [stockLedger, selectedProduct]);

  const lowStockCount = useMemo(
    () => products.filter((p) => p.status === 'active' && p.currentStock <= p.minStock).length,
    [products]
  );

  const totalStockValue = useMemo(
    () =>
      Math.round(
        products.reduce(
          (sum, p) => sum + Math.max(0, p.currentStock) * (p.avgCost || p.purchasePrice || 0),
          0
        )
      ),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (filterChip === 'Low Stock' && p.currentStock > p.minStock) return false;
      if (filterChip === 'Out of Stock' && p.currentStock > 0) return false;
      if (
        filterChip !== 'All Items' &&
        filterChip !== 'Low Stock' &&
        filterChip !== 'Out of Stock' &&
        p.category !== filterChip
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
      );
    });
  }, [products, search, filterChip]);

  const openNewProduct = () => {
    setEditingProduct({
      name: '',
      code: `MAT-${String(products.length + 1).padStart(3, '0')}`,
      category: settings.catalogMeta.categories[0] || 'Cement',
      brand: settings.catalogMeta.brands[0] || '',
      unit: settings.catalogMeta.units[0] || 'Bag',
      purchasePrice: 0,
      sellingPrice: 0,
      wholesalePrice: 0,
      retailPrice: 0,
      openingStock: 0,
      currentStock: 0,
      minStock: 20,
      maxStock: 500,
      taxRate: settings.business.defaultGstRate,
      status: 'active',
      customFields: {},
    });
    setShowProductForm(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingProduct({ ...p });
    setShowProductForm(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    try {
      await saveProduct(editingProduct);
      setShowProductForm(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save product');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleAdjustmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    const val = Number(adjDelta);
    if (!val || !Number.isFinite(val)) {
      notify('error', 'Enter a valid signed quantity like +100 or -5.');
      return;
    }
    setAdjSubmitting(true);
    try {
      await adjustStock(selectedProduct.id, val, adjNote);
      setAdjNote('');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Adjustment failed');
    } finally {
      setAdjSubmitting(false);
    }
  };

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) {
      notify('error', 'CSV file must have a header row and at least one product row.');
      return;
    }
    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const rows = lines.slice(1).map((line) => {
      const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => {
        obj[h] = cols[i] || '';
      });
      return {
        name: obj.name || obj['product name'] || 'Imported Material',
        code: obj.code || obj['product code'] || '',
        category: obj.category || 'Other Materials',
        brand: obj.brand || '',
        unit: obj.unit || 'Piece',
        purchasePrice: Number(obj.purchaseprice || obj['purchase price'] || 0),
        sellingPrice: Number(obj.sellingprice || obj['selling price'] || 0),
        currentStock: Number(obj.stock || obj.currentstock || 0),
        minStock: Number(obj.minstock || 10),
      };
    });
    await importProductsBulk(rows);
    e.target.value = '';
  };

  const handleExportProducts = (format: 'csv' | 'excel') => {
    const headers = ['Code', 'Name', 'Category', 'Brand', 'Unit', 'Purchase Price', 'Selling Price', 'Stock', 'Min Stock', 'Status'];
    const rows = filteredProducts.map((p) => [
      p.code,
      p.name,
      p.category,
      p.brand || '',
      p.unit,
      p.purchasePrice,
      p.sellingPrice,
      p.currentStock,
      p.minStock,
      p.status,
    ]);
    if (format === 'csv') exportToCSV('hena_builders_products.csv', headers, rows);
    else exportToExcel('hena_builders_products.xlsx', 'Products', headers, rows);
  };

  // Product Detail View (Matches Reference Product Details + Chrono Stock Audit)
  if (selectedProduct) {
    const margin = selectedProduct.sellingPrice - (selectedProduct.avgCost || selectedProduct.purchasePrice);
    const marginPct =
      selectedProduct.purchasePrice > 0
        ? ((margin / selectedProduct.purchasePrice) * 100).toFixed(1)
        : '0.0';
    const isHealthy = selectedProduct.currentStock > selectedProduct.minStock;

    return (
      <div className="space-y-5 max-w-4xl mx-auto">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setSelectedProductId(null)}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 cursor-pointer"
          >
            <span className="w-9 h-9 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center">
              <ArrowLeft className="w-4 h-4" />
            </span>
            Product Details
          </button>
          <div className="flex items-center gap-2">
            {can('manageProducts') && (
              <>
                <button
                  onClick={() => duplicateProduct(selectedProduct)}
                  className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Duplicate
                </button>
                <button
                  onClick={() => openEditProduct(selectedProduct)}
                  className="h-9 px-3 rounded-xl bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Item
                </button>
              </>
            )}
            {can('deleteRecords') && (
              <button
                onClick={async () => {
                  await deleteProduct(selectedProduct.id);
                  setSelectedProductId(null);
                }}
                className="h-9 px-3 rounded-xl border border-red-200 text-red-600 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Hero Summary */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              {selectedProduct.imageUrl ? (
                <img
                  src={selectedProduct.imageUrl}
                  alt={selectedProduct.name}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                  <Package className="w-7 h-7 text-slate-400" />
                </div>
              )}
              <div className="min-w-0">
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white truncate">
                  {selectedProduct.name}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedProduct.category} · Item Code: {selectedProduct.code}
                  {selectedProduct.brand ? ` · ${selectedProduct.brand}` : ''}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-baseline gap-3">
            <span className="text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {selectedProduct.currentStock} {selectedProduct.unit}
            </span>
            <span
              className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                isHealthy ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
              }`}
            >
              {isHealthy ? 'Stock Healthy' : 'Low Stock Alert'}
            </span>
          </div>

          {/* Progress Bar */}
          <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.min(100, Math.max(8, (selectedProduct.currentStock / (selectedProduct.maxStock || 500)) * 100))}%`,
                backgroundColor: isHealthy ? settings.appearance.primaryColor : '#DC2626',
              }}
            />
          </div>

          {/* Segmented Toggle: Warehouse Stock vs Movement Ledger */}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              onClick={() => setDetailTab('warehouse')}
              className={`h-10 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                detailTab === 'warehouse'
                  ? 'text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
              style={
                detailTab === 'warehouse'
                  ? { backgroundColor: settings.appearance.primaryColor }
                  : undefined
              }
            >
              Warehouse Stock
            </button>
            <button
              onClick={() => setDetailTab('ledger')}
              className={`h-10 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                detailTab === 'ledger'
                  ? 'text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
              style={
                detailTab === 'ledger'
                  ? { backgroundColor: settings.appearance.primaryColor }
                  : undefined
              }
            >
              Movement Ledger ({productLedger.length})
            </button>
          </div>
        </div>

        {detailTab === 'warehouse' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Quick Adjustment Card */}
            <form
              onSubmit={handleAdjustmentSubmit}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Quick Adjustment</h3>
                <span className="text-xs text-slate-500">
                  Min alert: {selectedProduct.minStock} {selectedProduct.unit}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Enter signed quantity (e.g. +100 for arrival from supplier, -5 for damage scrap).
              </p>
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Stock Quantity Change
                </label>
                <input
                  type="text"
                  value={adjDelta}
                  onChange={(e) => setAdjDelta(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-semibold tabular-nums"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Reference / Invoice Note
                </label>
                <input
                  type="text"
                  value={adjNote}
                  onChange={(e) => setAdjNote(e.target.value)}
                  placeholder="Supplier truck delivery batch"
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={adjSubmitting || !can('adjustStock')}
                className="w-full h-11 rounded-xl text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: settings.appearance.primaryColor }}
              >
                <Check className="w-4 h-4" />
                {adjSubmitting ? 'Saving...' : `Confirm Stock Receipt (${adjDelta})`}
              </button>
            </form>

            {/* Pricing & Trade Rates Card */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Pricing & Trade Rates
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                <div className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Customer Sale Rate
                    </div>
                    <div className="text-xs text-slate-500">Billed to contractors & retail walk-ins</div>
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatINR(selectedProduct.sellingPrice, sym)} / {selectedProduct.unit}
                  </div>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Weighted Avg / Landing Cost
                    </div>
                    <div className="text-xs text-slate-500">Wholesale distributor invoiced rate</div>
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatINR(selectedProduct.avgCost || selectedProduct.purchasePrice, sym)} / {selectedProduct.unit}
                  </div>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Gross Profit Margin
                    </div>
                    <div className="text-xs text-slate-500">Calculated markup per unit</div>
                  </div>
                  <div className="text-sm font-bold text-emerald-600 tabular-nums">
                    {formatINR(margin, sym)} ({marginPct}%)
                  </div>
                </div>
                <div className="py-2.5 flex items-center justify-between text-xs">
                  <span className="text-slate-500">Wholesale · Retail</span>
                  <span className="font-semibold tabular-nums">
                    {formatINR(selectedProduct.wholesalePrice || selectedProduct.sellingPrice, sym)} ·{' '}
                    {formatINR(selectedProduct.retailPrice || selectedProduct.sellingPrice, sym)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Chrono Stock Audit Ledger */
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Chrono Stock Audit</h3>
              <span className="text-xs text-slate-500">{productLedger.length} logged entries</span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {productLedger.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  No stock movements recorded yet for this item.
                </div>
              ) : (
                productLedger.map((entry) => {
                  const isIn = entry.delta > 0;
                  return (
                    <div key={entry.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isIn
                              ? 'bg-emerald-50 text-emerald-600'
                              : entry.type === 'adjustment'
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {entry.type === 'adjustment' ? (
                            <RefreshCw className="w-4 h-4" />
                          ) : isIn ? (
                            <ArrowDownLeft className="w-4 h-4" />
                          ) : (
                            <ArrowUpRight className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white capitalize">
                            {entry.type.replace('_', ' ')}
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            {entry.note || entry.referenceCode || 'Stock ledger update'} · Bal:{' '}
                            {entry.balanceAfter} {entry.unit}
                          </div>
                        </div>
                      </div>
                      <div
                        className={`text-sm font-bold tabular-nums shrink-0 ${
                          isIn ? 'text-emerald-600' : 'text-red-600'
                        }`}
                      >
                        {isIn ? `+${entry.delta}` : entry.delta} {entry.unit}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Main Products & Stock Catalog View (Matches Reference Screens)
  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Products & Stock</h2>
          <p className="text-xs text-slate-500">
            Real-time inventory valuation ({settings.business.costingMethod === 'fifo' ? 'FIFO' : 'Weighted Avg'})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {can('useAiScanner') && (
            <button
              onClick={onOpenAiScan}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-[#0066FF]" />
              Inspect Photo
            </button>
          )}
          <label className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Import CSV
            <input type="file" accept=".csv" onChange={handleCsvImport} className="hidden" />
          </label>
          <button
            onClick={() => handleExportProducts('excel')}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </button>
          {can('manageProducts') && (
            <button
              onClick={openNewProduct}
              className="h-9 px-3.5 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: settings.appearance.primaryColor }}
            >
              <Plus className="w-3.5 h-3.5" />
              Add Product
            </button>
          )}
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search materials, codes, brands..."
          className="w-full h-11 pl-11 pr-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-sm outline-none focus:border-[#0066FF]"
        />
        {search && (
          <button
            onClick={() => setSearch('')}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Filter Chips (All Items, Low Stock, Categories) */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {['All Items', 'Low Stock', 'Out of Stock', ...settings.catalogMeta.categories].map((chip) => {
          const active = filterChip === chip;
          return (
            <button
              key={chip}
              onClick={() => setFilterChip(chip)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                active
                  ? 'bg-slate-900 dark:bg-[#0066FF] text-white'
                  : 'bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              {chip}
              {chip === 'Low Stock' && <AlertTriangle className="w-3 h-3" />}
            </button>
          );
        })}
      </div>

      {/* Two Summary Cards */}
      <div className="grid grid-cols-2 gap-3.5">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4">
          <div className="text-xs text-slate-500">Total Stock Value</div>
          <div className="mt-1 text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {formatINR(totalStockValue, sym)}
          </div>
        </div>
        <button
          onClick={() => setFilterChip('Low Stock')}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 text-left cursor-pointer"
        >
          <div className="text-xs text-slate-500">Low Stock Alerts</div>
          <div className="mt-1 text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {lowStockCount} items
          </div>
          <div className="mt-0.5 text-xs font-semibold text-red-600">Restock</div>
        </button>
      </div>

      {/* Warehouse Catalog */}
      <div>
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {filterChip === 'Low Stock'
              ? `Low Stock Materials (${filteredProducts.length})`
              : `Warehouse Catalog (${filteredProducts.length})`}
          </h3>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          <div className="px-4 py-2.5 flex items-center justify-between text-[11px] font-semibold text-slate-400 tracking-wide">
            <span>ITEM / CODE</span>
            <span>RATE & STOCK</span>
          </div>
          {filteredProducts.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No materials match your filter. Add a new product to get started.
            </div>
          ) : (
            filteredProducts.map((p) => {
              const isLow = p.currentStock <= p.minStock;
              return (
                <button
                  key={p.id}
                  onClick={() => {
                    setSelectedProductId(p.id);
                    trackRecentViewed({
                      id: p.id,
                      type: 'product',
                      title: p.name,
                      subtitle: `${p.currentStock} ${p.unit} · ${formatINR(p.sellingPrice, sym)}`,
                      targetSection: 'inventory',
                    });
                  }}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {p.imageUrl ? (
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-xl object-cover border border-slate-200/80 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                        <Package className="w-5 h-5 text-slate-400" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {p.name}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {p.code} · {p.category}
                        {p.brand ? ` · ${p.brand}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatINR(p.sellingPrice, sym)}
                      </div>
                      <div
                        className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                          isLow
                            ? 'bg-red-50 text-red-700'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {p.currentStock} {p.unit}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      {showProductForm && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveProduct}
            className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingProduct.id ? 'Edit Material' : 'Add New Material'}
              </h3>
              <button
                type="button"
                onClick={() => setShowProductForm(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-slate-600 block mb-1">Product Name *</label>
                <input
                  required
                  value={editingProduct.name || ''}
                  onChange={(e) => setEditingProduct((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Ultratech Weather Plus 50kg"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Product Code *</label>
                <input
                  required
                  value={editingProduct.code || ''}
                  onChange={(e) => setEditingProduct((p) => ({ ...p, code: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Barcode</label>
                <input
                  value={editingProduct.barcode || ''}
                  onChange={(e) => setEditingProduct((p) => ({ ...p, barcode: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Category</label>
                <select
                  value={editingProduct.category || ''}
                  onChange={(e) => setEditingProduct((p) => ({ ...p, category: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  {settings.catalogMeta.categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Brand</label>
                <select
                  value={editingProduct.brand || ''}
                  onChange={(e) => setEditingProduct((p) => ({ ...p, brand: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  <option value="">Select Brand...</option>
                  {settings.catalogMeta.brands.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Unit</label>
                <select
                  value={editingProduct.unit || 'Bag'}
                  onChange={(e) => setEditingProduct((p) => ({ ...p, unit: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  {settings.catalogMeta.units.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Primary Supplier</label>
                <select
                  value={editingProduct.supplierId || ''}
                  onChange={(e) => {
                    const s = suppliers.find((x) => x.id === e.target.value);
                    setEditingProduct((p) => ({
                      ...p,
                      supplierId: s?.id || '',
                      supplierName: s?.name || '',
                    }));
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  <option value="">None</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Purchase Price ({sym})</label>
                <input
                  type="number"
                  required
                  value={editingProduct.purchasePrice ?? 0}
                  onChange={(e) => setEditingProduct((p) => ({ ...p, purchasePrice: Number(e.target.value) }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Selling Price ({sym})</label>
                <input
                  type="number"
                  required
                  value={editingProduct.sellingPrice ?? 0}
                  onChange={(e) => setEditingProduct((p) => ({ ...p, sellingPrice: Number(e.target.value) }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Wholesale Rate ({sym})</label>
                <input
                  type="number"
                  value={editingProduct.wholesalePrice ?? 0}
                  onChange={(e) => setEditingProduct((p) => ({ ...p, wholesalePrice: Number(e.target.value) }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Retail Rate ({sym})</label>
                <input
                  type="number"
                  value={editingProduct.retailPrice ?? 0}
                  onChange={(e) => setEditingProduct((p) => ({ ...p, retailPrice: Number(e.target.value) }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">
                  {editingProduct.id ? 'Current Stock' : 'Opening Stock'}
                </label>
                <input
                  type="number"
                  value={editingProduct.currentStock ?? 0}
                  onChange={(e) => setEditingProduct((p) => ({ ...p, currentStock: Number(e.target.value), openingStock: Number(e.target.value) }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Min Stock Alert</label>
                <input
                  type="number"
                  value={editingProduct.minStock ?? 10}
                  onChange={(e) => setEditingProduct((p) => ({ ...p, minStock: Number(e.target.value) }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Tax Rate (%)</label>
                <input
                  type="number"
                  value={editingProduct.taxRate ?? 0}
                  onChange={(e) => setEditingProduct((p) => ({ ...p, taxRate: Number(e.target.value) }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Product Image URL</label>
                <input
                  value={editingProduct.imageUrl || ''}
                  onChange={(e) => setEditingProduct((p) => ({ ...p, imageUrl: e.target.value }))}
                  placeholder="/src/assets/images/..."
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>

              {/* Custom Product Fields */}
              {settings.forms.productFields
                .filter((f) => f.visible)
                .map((f) => (
                  <div key={f.id}>
                    <label className="text-xs font-semibold text-slate-600 block mb-1">{f.label}</label>
                    <input
                      value={String(editingProduct.customFields?.[f.id] ?? '')}
                      onChange={(e) =>
                        setEditingProduct((p) => ({
                          ...p,
                          customFields: { ...(p.customFields || {}), [f.id]: e.target.value },
                        }))
                      }
                      placeholder={f.placeholder}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                    />
                  </div>
                ))}

              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-slate-600 block mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editingProduct.description || ''}
                  onChange={(e) => setEditingProduct((p) => ({ ...p, description: e.target.value }))}
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowProductForm(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProduct}
                className="px-5 py-2 rounded-xl bg-[#0066FF] text-white text-xs font-semibold cursor-pointer"
              >
                {savingProduct ? 'Saving...' : 'Save Material'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
