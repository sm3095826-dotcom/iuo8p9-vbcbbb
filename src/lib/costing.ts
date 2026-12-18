import type { Expense, FifoLayer, Product, PurchaseBill, SaleInvoice } from '../types/erp';

export function formatINR(amount: number, symbol = '₹', decimals = 0): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(safe));
  return `${safe < 0 ? '-' : ''}${symbol}${formatted}`;
}

export function computeWeightedAvgOnPurchase(
  currentStock: number,
  currentAvgCost: number,
  addedQty: number,
  purchaseUnitCost: number
): number {
  const existingQty = Math.max(0, currentStock);
  const totalQty = existingQty + addedQty;
  if (totalQty <= 0) return purchaseUnitCost;
  const totalVal = existingQty * currentAvgCost + addedQty * purchaseUnitCost;
  return Number((totalVal / totalQty).toFixed(2));
}

export function consumeFifoLayers(
  layers: FifoLayer[] | undefined,
  qtyToSell: number,
  fallbackCost: number
): { cogs: number; updatedLayers: FifoLayer[] } {
  if (!layers || layers.length === 0) {
    return { cogs: Number((qtyToSell * fallbackCost).toFixed(2)), updatedLayers: [] };
  }

  let remaining = qtyToSell;
  let cogs = 0;
  const updated: FifoLayer[] = [];

  for (const layer of layers) {
    if (layer.qtyRemaining <= 0) continue;
    if (remaining <= 0) {
      updated.push({ ...layer });
      continue;
    }
    const take = Math.min(layer.qtyRemaining, remaining);
    cogs += take * layer.unitCost;
    remaining -= take;
    const left = Number((layer.qtyRemaining - take).toFixed(4));
    if (left > 0) {
      updated.push({ ...layer, qtyRemaining: left });
    }
  }

  if (remaining > 0) {
    cogs += remaining * fallbackCost;
  }

  return {
    cogs: Number(cogs.toFixed(2)),
    updatedLayers: updated,
  };
}

export function computeSaleUnitCogs(
  product: Product,
  qty: number,
  method: 'weighted_average' | 'fifo'
): { totalCogs: number; unitCost: number; nextFifoLayers: FifoLayer[] } {
  if (method === 'fifo') {
    const { cogs, updatedLayers } = consumeFifoLayers(
      product.fifoLayers,
      qty,
      product.avgCost || product.purchasePrice
    );
    return {
      totalCogs: cogs,
      unitCost: qty > 0 ? Number((cogs / qty).toFixed(2)) : product.avgCost,
      nextFifoLayers: updatedLayers,
    };
  }
  const unitCost = product.avgCost || product.purchasePrice;
  return {
    totalCogs: Number((qty * unitCost).toFixed(2)),
    unitCost,
    nextFifoLayers: product.fifoLayers ?? [],
  };
}

export interface ProfitLossSummary {
  grossSales: number;
  salesReturns: number;
  netSales: number;
  cogs: number;
  grossProfit: number;
  totalPurchases: number;
  purchaseReturns: number;
  totalExpenses: number;
  netProfit: number;
}

export function calculateProfitLoss(
  sales: SaleInvoice[],
  purchases: PurchaseBill[],
  expenses: Expense[]
): ProfitLossSummary {
  const activeSales = sales.filter((s) => s.status !== 'cancelled');
  const activePurchases = purchases.filter((p) => p.status !== 'cancelled');

  const grossSales = activeSales.reduce((acc, s) => acc + (s.totalAmount || 0), 0);
  const salesReturns = activeSales.reduce((acc, s) => acc + (s.returnsTotal || 0), 0);
  const netSales = grossSales - salesReturns;

  const cogs = activeSales.reduce((acc, s) => {
    const ratio = s.totalAmount > 0 ? Math.max(0, (s.totalAmount - (s.returnsTotal || 0)) / s.totalAmount) : 1;
    return acc + (s.cogsAmount ?? s.subtotal * 0.85) * ratio;
  }, 0);

  const grossProfit = netSales - cogs;
  const totalPurchases = activePurchases.reduce((acc, p) => acc + (p.totalAmount || 0), 0);
  const purchaseReturns = activePurchases.reduce((acc, p) => acc + (p.returnsTotal || 0), 0);
  const totalExpenses = expenses.reduce((acc, e) => acc + (e.amount || 0), 0);
  const netProfit = grossProfit - totalExpenses;

  return {
    grossSales: Math.round(grossSales),
    salesReturns: Math.round(salesReturns),
    netSales: Math.round(netSales),
    cogs: Math.round(cogs),
    grossProfit: Math.round(grossProfit),
    totalPurchases: Math.round(totalPurchases),
    purchaseReturns: Math.round(purchaseReturns),
    totalExpenses: Math.round(totalExpenses),
    netProfit: Math.round(netProfit),
  };
}
