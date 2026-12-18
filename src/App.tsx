/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AlertTriangle, Building2, Loader2, RefreshCw } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { LayoutShell } from './components/LayoutShell';
import { DashboardView } from './components/DashboardView';
import { SalesPOSView } from './components/SalesPOSView';
import { InventoryStockView } from './components/InventoryStockView';
import { CustomersKhataView } from './components/CustomersKhataView';
import { SuppliersPurchasesView, type PurchasePrefillData } from './components/SuppliersPurchasesView';
import { PaymentsExpensesView, type ExpensePrefillData } from './components/PaymentsExpensesView';
import { ReportsAnalyticsView } from './components/ReportsAnalyticsView';
import { SettingsCustomizationView } from './components/SettingsCustomizationView';
import { InvoiceModal } from './components/InvoiceModal';
import { AIAnalyzerModal } from './components/AIAnalyzerModal';
import { ERPProvider, useERP } from './contexts/ERPContext';

const MainRouter: React.FC = () => {
  const {
    authReady,
    firebaseUser,
    userAccount,
    loadingData,
    dataError,
    refreshAllData,
    activeSection,
    setActiveSection,
    setSelectedProductId,
    saveProduct,
    notify,
    signOutUser,
  } = useERP();

  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiModalMode, setAiModalMode] = useState<'bill_ocr' | 'material_inspect'>('bill_ocr');
  const [purchasePrefill, setPurchasePrefill] = useState<PurchasePrefillData | null>(null);
  const [expensePrefill, setExpensePrefill] = useState<ExpensePrefillData | null>(null);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F9FC] dark:bg-slate-950 flex flex-col items-center justify-center p-6 gap-3">
        <div className="w-12 h-12 rounded-2xl bg-[#0066FF] text-white flex items-center justify-center shadow-sm">
          <Building2 className="w-6 h-6" />
        </div>
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
          <Loader2 className="w-4 h-4 animate-spin text-[#0066FF]" />
          Loading Hena Builders ERP...
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <AuthGate />;
  }

  if (userAccount && !userAccount.active) {
    return (
      <div className="min-h-screen bg-[#F7F9FC] dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 p-6 text-center space-y-3 shadow-sm">
          <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Account Access Disabled</h2>
          <p className="text-xs text-slate-500">
            Your staff account ({userAccount.email}) is currently inactive. Ask the Hena Builders administrator to enable access.
          </p>
          <button
            onClick={signOutUser}
            className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const openAiScanner = (mode: 'bill_ocr' | 'material_inspect' = 'bill_ocr') => {
    setAiModalMode(mode);
    setAiModalOpen(true);
  };

  return (
    <LayoutShell
      onOpenAiModal={() => openAiScanner('bill_ocr')}
      onQuickPurchase={() => setActiveSection('purchases')}
    >
      {dataError && (
        <div className="mb-4 p-4 rounded-2xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-3 text-xs text-red-700">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{dataError}</span>
          </div>
          <button
            onClick={refreshAllData}
            className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {loadingData ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-[#0066FF]" />
          <span className="text-xs font-medium">Syncing warehouse stock, billing & Khata ledger...</span>
        </div>
      ) : (
        <>
          {activeSection === 'dashboard' && (
            <DashboardView onQuickPurchase={() => setActiveSection('purchases')} />
          )}
          {activeSection === 'sales' && <SalesPOSView />}
          {activeSection === 'inventory' && (
            <InventoryStockView onOpenAiScan={() => openAiScanner('material_inspect')} />
          )}
          {activeSection === 'customers' && <CustomersKhataView />}
          {activeSection === 'suppliers' && (
            <SuppliersPurchasesView
              initialMode="suppliers"
              onOpenAiBillScan={() => openAiScanner('bill_ocr')}
              prefillPurchase={purchasePrefill}
              onClearPrefill={() => setPurchasePrefill(null)}
            />
          )}
          {activeSection === 'purchases' && (
            <SuppliersPurchasesView
              initialMode="purchases"
              onOpenAiBillScan={() => openAiScanner('bill_ocr')}
              prefillPurchase={purchasePrefill}
              onClearPrefill={() => setPurchasePrefill(null)}
            />
          )}
          {activeSection === 'payments' && (
            <PaymentsExpensesView
              initialMode="payments"
              onOpenAiReceiptScan={() => openAiScanner('bill_ocr')}
              prefillExpense={expensePrefill}
              onClearExpensePrefill={() => setExpensePrefill(null)}
            />
          )}
          {activeSection === 'expenses' && (
            <PaymentsExpensesView
              initialMode="expenses"
              onOpenAiReceiptScan={() => openAiScanner('bill_ocr')}
              prefillExpense={expensePrefill}
              onClearExpensePrefill={() => setExpensePrefill(null)}
            />
          )}
          {activeSection === 'reports' && <ReportsAnalyticsView />}
          {activeSection === 'settings' && <SettingsCustomizationView />}
        </>
      )}

      <InvoiceModal />

      <AIAnalyzerModal
        isOpen={aiModalOpen}
        initialMode={aiModalMode}
        onClose={() => setAiModalOpen(false)}
        onApplyToPurchase={(prefill) => {
          setPurchasePrefill(prefill);
          setActiveSection('purchases');
        }}
        onApplyToExpense={(prefill) => {
          setExpensePrefill(prefill);
          setActiveSection('expenses');
        }}
        onCreateProductFromAi={async (data) => {
          try {
            const saved = await saveProduct({
              name: data.materialName,
              brand: data.brand,
              category: data.category || 'Other Materials',
              unit: data.unit || 'Bag',
              currentStock: data.estimatedQuantity || 0,
              openingStock: data.estimatedQuantity || 0,
              description: `${data.suggestedDescription} (Condition: ${data.conditionAssessment})`,
              purchasePrice: 0,
              sellingPrice: 0,
              minStock: 10,
              status: 'active',
            });
            setSelectedProductId(saved.id);
            setActiveSection('inventory');
          } catch (err) {
            notify('error', err instanceof Error ? err.message : 'Could not create product');
          }
        }}
      />
    </LayoutShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ERPProvider>
        <MainRouter />
      </ERPProvider>
    </ErrorBoundary>
  );
}
