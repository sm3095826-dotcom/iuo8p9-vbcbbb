import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Building2,
  Check,
  Database,
  Download,
  FileText,
  HelpCircle,
  LayoutGrid,
  Menu as MenuIcon,
  Minus,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Sliders,
  Trash2,
  Upload,
} from 'lucide-react';
import { useERP } from '../contexts/ERPContext';
import { useT } from '../i18n/translations';
import { formatINR } from '../lib/costing';
import { triggerDownload } from '../lib/exportUtils';
import type {
  AllERPSettings,
  AppSectionId,
  CustomFieldDef,
  LanguageCode,
  PermissionKey,
  UserRole,
} from '../types/erp';

type SettingsTab =
  | 'store'
  | 'appearance'
  | 'dashboard_menus'
  | 'catalog_forms'
  | 'invoice_designer'
  | 'users_security'
  | 'backup_guide';

const PERMISSION_LABELS: { key: PermissionKey; label: string }[] = [
  { key: 'viewDashboard', label: 'View Dashboard' },
  { key: 'createSale', label: 'Create Sales / Billing' },
  { key: 'editSale', label: 'Edit Invoices' },
  { key: 'deleteRecords', label: 'Delete Records' },
  { key: 'overridePrice', label: 'Override Selling Rate' },
  { key: 'processReturn', label: 'Process Returns' },
  { key: 'createPurchase', label: 'Record Purchases' },
  { key: 'manageProducts', label: 'Add / Edit Products' },
  { key: 'adjustStock', label: 'Adjust Stock' },
  { key: 'manageCustomers', label: 'Manage Customers' },
  { key: 'manageSuppliers', label: 'Manage Suppliers' },
  { key: 'recordPayments', label: 'Record Payments' },
  { key: 'manageExpenses', label: 'Manage Expenses' },
  { key: 'viewReports', label: 'View Reports' },
  { key: 'viewProfit', label: 'View Profit & Margins' },
  { key: 'useAiScanner', label: 'Use AI Photo Scan' },
  { key: 'manageUsers', label: 'Manage Users & Roles' },
  { key: 'manageSettings', label: 'Edit Store Settings' },
  { key: 'manageBackups', label: 'Backups & Restore' },
];

const ROLES_LIST: UserRole[] = [
  'Super Admin',
  'Admin',
  'Manager',
  'Sales Employee',
  'Purchase Employee',
  'Accountant',
  'Viewer',
];

export const SettingsCustomizationView: React.FC = () => {
  const {
    settings,
    language,
    setLanguage,
    isAdminUser,
    usersList,
    auditLogs,
    backups,
    updateSettingsSection,
    resetCustomizationsToDefault,
    updateUserRole,
    clearDemoData,
    loadDemoData,
    createBackupSnapshot,
    restoreBackupSnapshot,
    notify,
  } = useERP();

  const t = useT(language);
  const [activeTab, setActiveTab] = useState<SettingsTab>('store');
  const [saving, setSaving] = useState(false);

  // Local editable drafts synced cleanly when settings load
  const [biz, setBiz] = useState(settings.business);
  const [app, setApp] = useState(settings.appearance);
  const [dash, setDash] = useState(settings.dashboard);
  const [menus, setMenus] = useState(settings.menus);
  const [forms, setForms] = useState(settings.forms);
  const [inv, setInv] = useState(settings.invoice);
  const [catMeta, setCatMeta] = useState(settings.catalogMeta);
  const [rolePerms, setRolePerms] = useState(settings.rolePermissions);

  // Quick add inputs
  const [newMenuLabel, setNewMenuLabel] = useState('');
  const [newMenuTarget, setNewMenuTarget] = useState<AppSectionId>('reports');
  const [newCatalogItem, setNewCatalogItem] = useState('');
  const [catalogListKey, setCatalogListKey] = useState<'categories' | 'units' | 'brands' | 'expenseCategories'>('categories');
  const [formSectionKey, setFormSectionKey] = useState<keyof AllERPSettings['forms']>('saleFields');
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<CustomFieldDef['type']>('text');
  const [selectedRoleEdit, setSelectedRoleEdit] = useState<UserRole>('Sales Employee');
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClearDemo, setConfirmClearDemo] = useState(false);

  const saveSection = async <K extends keyof AllERPSettings>(key: K, payload: AllERPSettings[K]) => {
    setSaving(true);
    try {
      await updateSettingsSection(key, payload);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setApp((prev) => ({ ...prev, logoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleManualBackup = async () => {
    try {
      const { json, meta } = await createBackupSnapshot('manual');
      const blob = new Blob([json], { type: 'application/json' });
      triggerDownload(blob, `hena_builders_backup_${new Date().toISOString().slice(0, 10)}.json`);
      notify('success', `Backup ${meta.checksum} downloaded & verified.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Backup failed');
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await restoreBackupSnapshot(text);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Restore failed');
    }
    e.target.value = '';
  };

  const tabs: { id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'store', label: 'Store & Tax', icon: Building2 },
    { id: 'appearance', label: 'Appearance', icon: Palette },
    { id: 'dashboard_menus', label: 'Widgets & Menus', icon: LayoutGrid },
    { id: 'catalog_forms', label: 'Catalog & Forms', icon: Sliders },
    { id: 'invoice_designer', label: 'Invoice Designer', icon: FileText },
    { id: 'users_security', label: 'Users & Roles', icon: Shield },
    { id: 'backup_guide', label: 'Backup & Guide', icon: Database },
  ];

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      {/* Header matching Reference Store Settings screen */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Store Settings
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {biz.shopName} store configuration, no-code customization & invoice rules
          </p>
        </div>

        {/* Language Quick Selector */}
        <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 rounded-xl">
          {(
            [
              { code: 'en', label: 'English' },
              { code: 'bn', label: 'বাংলা' },
              { code: 'hi', label: 'हिन्दी' },
            ] as { code: LanguageCode; label: string }[]
          ).map((l) => (
            <button
              key={l.code}
              onClick={() => setLanguage(l.code)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                language === l.code
                  ? 'bg-[#0066FF] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>

      {/* Horizontal Settings Sub-Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {tabs.map((tb) => {
          const Icon = tb.icon;
          const active = activeTab === tb.id;
          return (
            <button
              key={tb.id}
              onClick={() => setActiveTab(tb.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-slate-900 dark:bg-[#0066FF] text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tb.label}
            </button>
          );
        })}
      </div>

      {!isAdminUser && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>You are signed in with a non-admin role. Changes to store configuration require Admin or Super Admin approval.</span>
        </div>
      )}

      {/* ==================== 1. STORE PROFILE, TAX & INVENTORY RULES ==================== */}
      {activeTab === 'store' && (
        <div className="space-y-5">
          {/* Business Profile Card (Matches Screenshot) */}
          <div className="space-y-2.5">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Business Profile</h3>
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-slate-500 block mb-1">Shop Name</label>
                <input
                  value={biz.shopName}
                  onChange={(e) => setBiz((b) => ({ ...b, shopName: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-semibold"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Contact Phone</label>
                <input
                  value={biz.phone}
                  onChange={(e) => setBiz((b) => ({ ...b, phone: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-semibold"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">GSTIN Number</label>
                <input
                  value={biz.gstin}
                  onChange={(e) => setBiz((b) => ({ ...b, gstin: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-semibold"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Email & Financial Year</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={biz.email}
                    onChange={(e) => setBiz((b) => ({ ...b, email: e.target.value }))}
                    className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
                  />
                  <input
                    value={biz.financialYear}
                    onChange={(e) => setBiz((b) => ({ ...b, financialYear: e.target.value }))}
                    className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
                  />
                </div>
              </div>
              <div className="md:col-span-2">
                <label className="text-xs text-slate-500 block mb-1">Shop Address</label>
                <input
                  value={biz.address}
                  onChange={(e) => setBiz((b) => ({ ...b, address: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
            </div>
          </div>

          {/* Tax & Invoicing Card (Matches Screenshot GST Pills & Stepper) */}
          <div className="space-y-2.5">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Tax & Invoicing</h3>
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 divide-y divide-slate-100 dark:divide-slate-800">
              <div className="pb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">Default GST Rate</div>
                  <div className="text-xs text-slate-500">Applied when GST mode is enabled on billing invoices</div>
                </div>
                <div className="flex items-center gap-2">
                  {[18, 5, 0].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() =>
                        setBiz((b) => ({
                          ...b,
                          defaultGstRate: rate,
                          gstEnabledByDefault: rate > 0,
                        }))
                      }
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                        biz.defaultGstRate === rate
                          ? 'bg-[#0066FF] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {rate}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="py-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">Print Receipt Copies</div>
                  <div className="text-xs text-slate-500">Customer and merchant copies ({inv.printCopies})</div>
                </div>
                <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                  <button
                    type="button"
                    onClick={() => setInv((v) => ({ ...v, printCopies: Math.max(1, v.printCopies - 1) }))}
                    className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-8 text-center text-xs font-bold tabular-nums">{inv.printCopies}</span>
                  <button
                    type="button"
                    onClick={() => setInv((v) => ({ ...v, printCopies: Math.min(4, v.printCopies + 1) }))}
                    className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="pt-4">
                <label className="text-xs text-slate-500 block mb-1">Bill Terms & Conditions</label>
                <textarea
                  rows={2}
                  value={inv.termsAndConditions}
                  onChange={(e) => setInv((v) => ({ ...v, termsAndConditions: e.target.value }))}
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
                />
              </div>
            </div>
          </div>

          {/* Preferences & Inventory Rules */}
          <div className="space-y-2.5">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Preferences & Inventory</h3>
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">Inventory Costing Method</label>
                  <select
                    value={biz.costingMethod}
                    onChange={(e) => setBiz((b) => ({ ...b, costingMethod: e.target.value as 'weighted_average' | 'fifo' }))}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                  >
                    <option value="weighted_average">Weighted Average Cost (Recommended)</option>
                    <option value="fifo">FIFO (First-In, First-Out Batches)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">Currency Symbol & Code</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={biz.currencySymbol}
                      onChange={(e) => setBiz((b) => ({ ...b, currencySymbol: e.target.value }))}
                      className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-bold"
                    />
                    <input
                      value={biz.currencyCode}
                      onChange={(e) => setBiz((b) => ({ ...b, currencyCode: e.target.value }))}
                      className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-bold"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {(
                  [
                    { key: 'gstEnabledByDefault', label: 'Enable GST on new bills by default' },
                    { key: 'allowNegativeStock', label: 'Allow negative stock override on sales' },
                    { key: 'reserveStockEnabled', label: 'Track reserved yard stock separately' },
                    { key: 'lowStockNotifications', label: 'Show Low Stock Alerts on Dashboard' },
                    { key: 'duePaymentAlerts', label: 'Show Khata Due reminders' },
                    { key: 'autoBackupEnabled', label: 'Enable Daily Auto-Backup tracking' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 cursor-pointer"
                  >
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(biz[item.key])}
                      onChange={(e) => setBiz((b) => ({ ...b, [item.key]: e.target.checked }))}
                      className="w-4 h-4 accent-[#0066FF]"
                    />
                  </label>
                ))}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={!isAdminUser || saving}
                  onClick={async () => {
                    await saveSection('business', biz);
                    await saveSection('invoice', inv);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Save Business & Tax Settings'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 2. APPEARANCE CUSTOMIZER ==================== */}
      {activeTab === 'appearance' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-5">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">No-Code Appearance Customizer</h3>
            <p className="text-xs text-slate-500">Change brand colors, fonts, logos, sidebar style, and mobile compact layout instantly.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Primary Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={app.primaryColor}
                  onChange={(e) => setApp((a) => ({ ...a, primaryColor: e.target.value }))}
                  className="w-10 h-10 rounded-lg border border-slate-200 cursor-pointer"
                />
                <input
                  value={app.primaryColor}
                  onChange={(e) => setApp((a) => ({ ...a, primaryColor: e.target.value }))}
                  className="flex-1 h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs font-mono"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Secondary Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={app.secondaryColor}
                  onChange={(e) => setApp((a) => ({ ...a, secondaryColor: e.target.value }))}
                  className="w-10 h-10 rounded-lg border border-slate-200 cursor-pointer"
                />
                <input
                  value={app.secondaryColor}
                  onChange={(e) => setApp((a) => ({ ...a, secondaryColor: e.target.value }))}
                  className="flex-1 h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs font-mono"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Canvas Background</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={app.backgroundColor}
                  onChange={(e) => setApp((a) => ({ ...a, backgroundColor: e.target.value }))}
                  className="w-10 h-10 rounded-lg border border-slate-200 cursor-pointer"
                />
                <input
                  value={app.backgroundColor}
                  onChange={(e) => setApp((a) => ({ ...a, backgroundColor: e.target.value }))}
                  className="flex-1 h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs font-mono"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Card Surface</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={app.cardBackgroundColor}
                  onChange={(e) => setApp((a) => ({ ...a, cardBackgroundColor: e.target.value }))}
                  className="w-10 h-10 rounded-lg border border-slate-200 cursor-pointer"
                />
                <input
                  value={app.cardBackgroundColor}
                  onChange={(e) => setApp((a) => ({ ...a, cardBackgroundColor: e.target.value }))}
                  className="flex-1 h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs font-mono"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Font Family</label>
              <select
                value={app.fontFamily}
                onChange={(e) => setApp((a) => ({ ...a, fontFamily: e.target.value as typeof app.fontFamily }))}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
              >
                <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                <option value="DM Sans">DM Sans</option>
                <option value="Manrope">Manrope</option>
                <option value="System">System Default</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Base Font Size ({app.fontSizePx}px)</label>
              <input
                type="range"
                min={12}
                max={18}
                value={app.fontSizePx}
                onChange={(e) => setApp((a) => ({ ...a, fontSizePx: Number(e.target.value) }))}
                className="w-full mt-2 accent-[#0066FF]"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Button Shape</label>
              <select
                value={app.buttonShape}
                onChange={(e) => setApp((a) => ({ ...a, buttonShape: e.target.value as typeof app.buttonShape }))}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
              >
                <option value="rounded">Rounded (Default)</option>
                <option value="pill">Pill</option>
                <option value="square">Crisp Square</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Sidebar Style</label>
              <select
                value={app.sidebarStyle}
                onChange={(e) => setApp((a) => ({ ...a, sidebarStyle: e.target.value as typeof app.sidebarStyle }))}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
              >
                <option value="light">Light Clean</option>
                <option value="slate">Dark Slate</option>
                <option value="compact">Compact Icon Rail</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Table Density</label>
              <select
                value={app.tableStyle}
                onChange={(e) => setApp((a) => ({ ...a, tableStyle: e.target.value as typeof app.tableStyle }))}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
              >
                <option value="comfortable">Comfortable</option>
                <option value="compact">Compact</option>
                <option value="striped">Striped Rows</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Custom Store Logo</label>
              <label className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center gap-2 text-xs cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#0066FF]" />
                <span>Upload Logo Image</span>
                <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 cursor-pointer">
              <span className="text-xs font-semibold">Enable Dark Theme</span>
              <input
                type="checkbox"
                checked={app.darkMode}
                onChange={(e) => setApp((a) => ({ ...a, darkMode: e.target.checked }))}
                className="w-4 h-4 accent-[#0066FF]"
              />
            </label>
            <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 cursor-pointer">
              <span className="text-xs font-semibold">Compact Mobile App View on Desktop</span>
              <input
                type="checkbox"
                checked={app.compactMobileEverywhere}
                onChange={(e) => setApp((a) => ({ ...a, compactMobileEverywhere: e.target.checked }))}
                className="w-4 h-4 accent-[#0066FF]"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={!isAdminUser || saving}
              onClick={() => saveSection('appearance', app)}
              className="px-5 py-2.5 rounded-xl bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              Apply & Save Theme
            </button>
          </div>
        </div>
      )}

      {/* ==================== 3. DASHBOARD WIDGETS & MENU CUSTOMIZER ==================== */}
      {activeTab === 'dashboard_menus' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Dashboard Widgets */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Dashboard Widgets</h3>
                <p className="text-xs text-slate-500">Show, hide, resize, or reorder KPI cards & charts</p>
              </div>
              <select
                value={dash.defaultDateRange}
                onChange={(e) => setDash((d) => ({ ...d, defaultDateRange: e.target.value as typeof dash.defaultDateRange }))}
                className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs font-semibold"
              >
                <option value="today">Today</option>
                <option value="7d">7 Days</option>
                <option value="month">This Month</option>
                <option value="year">This Year</option>
                <option value="all">All Time</option>
              </select>
            </div>

            <div className="space-y-2 max-h-[380px] overflow-y-auto">
              {[...dash.widgets]
                .sort((a, b) => a.order - b.order)
                .map((w, idx, arr) => (
                  <div
                    key={w.id}
                    className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2"
                  >
                    <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        checked={w.visible}
                        onChange={(e) =>
                          setDash((d) => ({
                            ...d,
                            widgets: d.widgets.map((x) => (x.id === w.id ? { ...x, visible: e.target.checked } : x)),
                          }))
                        }
                        className="accent-[#0066FF]"
                      />
                      <span className="truncate">{w.label}</span>
                    </label>
                    <div className="flex items-center gap-1 shrink-0">
                      <select
                        value={w.size}
                        onChange={(e) =>
                          setDash((d) => ({
                            ...d,
                            widgets: d.widgets.map((x) =>
                              x.id === w.id ? { ...x, size: e.target.value as 'sm' | 'md' | 'lg' } : x
                            ),
                          }))
                        }
                        className="h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 text-[11px]"
                      >
                        <option value="sm">Small</option>
                        <option value="md">Medium</option>
                        <option value="lg">Wide</option>
                      </select>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          const swap = arr[idx - 1];
                          setDash((d) => ({
                            ...d,
                            widgets: d.widgets.map((x) =>
                              x.id === w.id ? { ...x, order: swap.order } : x.id === swap.id ? { ...x, order: w.order } : x
                            ),
                          }));
                        }}
                        className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === arr.length - 1}
                        onClick={() => {
                          const swap = arr[idx + 1];
                          setDash((d) => ({
                            ...d,
                            widgets: d.widgets.map((x) =>
                              x.id === w.id ? { ...x, order: swap.order } : x.id === swap.id ? { ...x, order: w.order } : x
                            ),
                          }));
                        }}
                        className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
            </div>

            <button
              type="button"
              disabled={!isAdminUser || saving}
              onClick={() => saveSection('dashboard', dash)}
              className="w-full h-10 rounded-xl bg-[#0066FF] text-white text-xs font-semibold cursor-pointer"
            >
              Save Dashboard Layout
            </button>
          </div>

          {/* Menu Customizer */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <MenuIcon className="w-4 h-4 text-[#0066FF]" />
                Navigation Menu Customizer
              </h3>
              <p className="text-xs text-slate-500">Rename sidebar tabs, change groups, toggle visibility, or add shortcuts</p>
            </div>

            <div className="space-y-2 max-h-[300px] overflow-y-auto">
              {[...menus.items]
                .sort((a, b) => a.order - b.order)
                .map((m, idx, arr) => (
                  <div
                    key={m.id}
                    className="p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 flex items-center gap-2"
                  >
                    <input
                      type="checkbox"
                      checked={m.visible}
                      onChange={(e) =>
                        setMenus((prev) => ({
                          items: prev.items.map((x) => (x.id === m.id ? { ...x, visible: e.target.checked } : x)),
                        }))
                      }
                      className="accent-[#0066FF]"
                    />
                    <input
                      value={m.label}
                      onChange={(e) =>
                        setMenus((prev) => ({
                          items: prev.items.map((x) => (x.id === m.id ? { ...x, label: e.target.value } : x)),
                        }))
                      }
                      className="flex-1 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs font-semibold"
                    />
                    <input
                      value={m.group}
                      onChange={(e) =>
                        setMenus((prev) => ({
                          items: prev.items.map((x) => (x.id === m.id ? { ...x, group: e.target.value } : x)),
                        }))
                      }
                      className="w-24 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-[11px]"
                    />
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => {
                        const swap = arr[idx - 1];
                        setMenus((prev) => ({
                          items: prev.items.map((x) =>
                            x.id === m.id ? { ...x, order: swap.order } : x.id === swap.id ? { ...x, order: m.order } : x
                          ),
                        }));
                      }}
                      className="p-1 text-slate-400 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    {m.id.startsWith('custom_') && (
                      <button
                        type="button"
                        onClick={() =>
                          setMenus((prev) => ({ items: prev.items.filter((x) => x.id !== m.id) }))
                        }
                        className="p-1 text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <input
                value={newMenuLabel}
                onChange={(e) => setNewMenuLabel(e.target.value)}
                placeholder="New menu label..."
                className="flex-1 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
              />
              <select
                value={newMenuTarget}
                onChange={(e) => setNewMenuTarget(e.target.value as AppSectionId)}
                className="h-9 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                <option value="reports">Reports</option>
                <option value="sales">Billing</option>
                <option value="inventory">Stock</option>
                <option value="customers">Khata</option>
                <option value="purchases">Purchases</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  if (!newMenuLabel.trim()) return;
                  setMenus((prev) => ({
                    items: [
                      ...prev.items,
                      {
                        id: `custom_${Date.now()}`,
                        targetSection: newMenuTarget,
                        label: newMenuLabel.trim(),
                        icon: 'LayoutGrid',
                        group: 'Custom',
                        visible: true,
                        order: prev.items.length + 1,
                      },
                    ],
                  }));
                  setNewMenuLabel('');
                }}
                className="px-3 h-9 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer"
              >
                Add
              </button>
            </div>

            <button
              type="button"
              disabled={!isAdminUser || saving}
              onClick={() => saveSection('menus', menus)}
              className="w-full h-10 rounded-xl bg-[#0066FF] text-white text-xs font-semibold cursor-pointer"
            >
              Save Menu Structure
            </button>
          </div>
        </div>
      )}

      {/* ==================== 4. CATALOG & DYNAMIC FORM BUILDER ==================== */}
      {activeTab === 'catalog_forms' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Categories, Units, Brands, Expense Categories */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Categories, Units & Brands</h3>
              <p className="text-xs text-slate-500">Add or remove custom building material lists without code</p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'categories', label: 'Categories' },
                  { id: 'units', label: 'Units' },
                  { id: 'brands', label: 'Brands' },
                  { id: 'expenseCategories', label: 'Expense Types' },
                ] as const
              ).map((k) => (
                <button
                  key={k.id}
                  onClick={() => setCatalogListKey(k.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    catalogListKey === k.id ? 'bg-slate-900 text-white dark:bg-[#0066FF]' : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                >
                  {k.label}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                value={newCatalogItem}
                onChange={(e) => setNewCatalogItem(e.target.value)}
                placeholder={`Add new to ${catalogListKey}...`}
                className="flex-1 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const val = newCatalogItem.trim();
                  if (!val) return;
                  setCatMeta((prev) => ({
                    ...prev,
                    [catalogListKey]: Array.from(new Set([...prev[catalogListKey], val])),
                  }));
                  setNewCatalogItem('');
                }}
                className="px-4 h-10 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer"
              >
                Add
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {catMeta[catalogListKey].map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                >
                  {item}
                  <button
                    type="button"
                    onClick={() =>
                      setCatMeta((prev) => ({
                        ...prev,
                        [catalogListKey]: prev[catalogListKey].filter((x) => x !== item),
                      }))
                    }
                    className="text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>

            <button
              type="button"
              disabled={!isAdminUser || saving}
              onClick={() => saveSection('catalogMeta', catMeta)}
              className="w-full h-10 rounded-xl bg-[#0066FF] text-white text-xs font-semibold cursor-pointer"
            >
              Save Catalog Metadata
            </button>
          </div>

          {/* Dynamic Custom Form Fields */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Custom Form Field Builder</h3>
              <p className="text-xs text-slate-500">Customize fields inside Sales, Purchases, Customers, Expenses & Products</p>
            </div>

            <select
              value={formSectionKey}
              onChange={(e) => setFormSectionKey(e.target.value as keyof AllERPSettings['forms'])}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
            >
              <option value="saleFields">Sales Billing Form</option>
              <option value="purchaseFields">Purchase Entry Form</option>
              <option value="customerFields">Customer Khata Form</option>
              <option value="expenseFields">Expense Entry Form</option>
              <option value="productFields">Product Catalog Form</option>
            </select>

            <div className="space-y-2">
              {forms[formSectionKey].map((f) => (
                <div
                  key={f.id}
                  className="p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 flex items-center gap-2"
                >
                  <input
                    type="checkbox"
                    checked={f.visible}
                    onChange={(e) =>
                      setForms((prev) => ({
                        ...prev,
                        [formSectionKey]: prev[formSectionKey].map((x) =>
                          x.id === f.id ? { ...x, visible: e.target.checked } : x
                        ),
                      }))
                    }
                    className="accent-[#0066FF]"
                  />
                  <input
                    value={f.label}
                    onChange={(e) =>
                      setForms((prev) => ({
                        ...prev,
                        [formSectionKey]: prev[formSectionKey].map((x) =>
                          x.id === f.id ? { ...x, label: e.target.value } : x
                        ),
                      }))
                    }
                    className="flex-1 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs font-semibold"
                  />
                  <span className="text-[11px] text-slate-400 uppercase">{f.type}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setForms((prev) => ({
                        ...prev,
                        [formSectionKey]: prev[formSectionKey].filter((x) => x.id !== f.id),
                      }))
                    }
                    className="p-1 text-red-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                value={newFieldLabel}
                onChange={(e) => setNewFieldLabel(e.target.value)}
                placeholder="New custom field label..."
                className="flex-1 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
              />
              <select
                value={newFieldType}
                onChange={(e) => setNewFieldType(e.target.value as CustomFieldDef['type'])}
                className="h-9 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                <option value="text">Text</option>
                <option value="number">Number</option>
                <option value="date">Date</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  if (!newFieldLabel.trim()) return;
                  const id = `cf_${Date.now().toString(36)}`;
                  setForms((prev) => ({
                    ...prev,
                    [formSectionKey]: [
                      ...prev[formSectionKey],
                      {
                        id,
                        label: newFieldLabel.trim(),
                        type: newFieldType,
                        required: false,
                        visible: true,
                        order: prev[formSectionKey].length + 1,
                      },
                    ],
                  }));
                  setNewFieldLabel('');
                }}
                className="px-3 h-9 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer"
              >
                Add Field
              </button>
            </div>

            <button
              type="button"
              disabled={!isAdminUser || saving}
              onClick={() => saveSection('forms', forms)}
              className="w-full h-10 rounded-xl bg-[#0066FF] text-white text-xs font-semibold cursor-pointer"
            >
              Save Form Fields
            </button>
          </div>
        </div>
      )}

      {/* ==================== 5. VISUAL INVOICE DESIGNER ==================== */}
      {activeTab === 'invoice_designer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Visual Invoice Designer</h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Template Style</label>
                <select
                  value={inv.designStyle}
                  onChange={(e) => setInv((v) => ({ ...v, designStyle: e.target.value as typeof inv.designStyle }))}
                  className="w-full h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                >
                  <option value="hena-modern">Hena Modern</option>
                  <option value="classic-gst">Classic GST</option>
                  <option value="thermal-compact">Thermal Compact</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Paper Size</label>
                <select
                  value={inv.paperSize}
                  onChange={(e) => setInv((v) => ({ ...v, paperSize: e.target.value as typeof inv.paperSize }))}
                  className="w-full h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                >
                  <option value="A4">A4 Standard</option>
                  <option value="A5">A5 Half-Sheet</option>
                  <option value="Thermal-80mm">Thermal 80mm</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Invoice Prefix</label>
                <input
                  value={inv.numberPrefix}
                  onChange={(e) => setInv((v) => ({ ...v, numberPrefix: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs font-semibold"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Accent Color</label>
                <input
                  type="color"
                  value={inv.accentColor}
                  onChange={(e) => setInv((v) => ({ ...v, accentColor: e.target.value }))}
                  className="w-full h-10 rounded-xl border border-slate-200 cursor-pointer"
                />
              </div>
            </div>

            <div className="space-y-2">
              {(
                [
                  { key: 'showLogo', label: 'Show Store Brand Header' },
                  { key: 'showGstin', label: 'Show GSTIN Number' },
                  { key: 'showCustomerArea', label: 'Show Customer Area / Locality' },
                  { key: 'showKhataBalance', label: 'Show Pending Khata Balance on Bill' },
                  { key: 'showSignature', label: 'Show Authorized Signature Line' },
                ] as const
              ).map((tItem) => (
                <label key={tItem.key} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold cursor-pointer">
                  <span>{tItem.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(inv[tItem.key])}
                    onChange={(e) => setInv((v) => ({ ...v, [tItem.key]: e.target.checked }))}
                    className="accent-[#0066FF]"
                  />
                </label>
              ))}
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Footer Tagline</label>
              <input
                value={inv.footerText}
                onChange={(e) => setInv((v) => ({ ...v, footerText: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Signature Label</label>
              <input
                value={inv.signatureLabel}
                onChange={(e) => setInv((v) => ({ ...v, signatureLabel: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
              />
            </div>

            <button
              type="button"
              disabled={!isAdminUser || saving}
              onClick={() => saveSection('invoice', inv)}
              className="w-full h-10 rounded-xl bg-[#0066FF] text-white text-xs font-semibold cursor-pointer"
            >
              Save Invoice Design
            </button>
          </div>

          {/* Live Visual Invoice Preview */}
          <div className="lg:col-span-7 bg-slate-100 dark:bg-slate-950 rounded-2xl p-6 flex items-center justify-center">
            <div className="w-full max-w-md bg-white text-slate-900 rounded-2xl shadow-lg p-6 space-y-4 border border-slate-200">
              <div className="flex justify-between items-start border-b pb-3" style={{ borderColor: inv.accentColor }}>
                <div>
                  {inv.showLogo && <div className="text-base font-extrabold" style={{ color: inv.accentColor }}>{biz.shopName}</div>}
                  <div className="text-[11px] text-slate-500">{biz.address}</div>
                  {inv.showGstin && <div className="text-[11px] text-slate-500">GSTIN: {biz.gstin}</div>}
                </div>
                <div className="text-right">
                  <div className="text-xs font-bold">{inv.numberPrefix}090</div>
                  <div className="text-[10px] text-slate-400">{inv.paperSize} · {inv.designStyle}</div>
                </div>
              </div>

              <div className="text-xs">
                <div className="font-bold">Bill To: Subhash Mandal</div>
                {inv.showCustomerArea && <div className="text-slate-500">Rampur Bazar · +91 98301 23456</div>}
              </div>

              <div className="border-y border-slate-100 py-2 text-xs space-y-1">
                <div className="flex justify-between">
                  <span>50 Bags Ultratech Weather Plus</span>
                  <span className="font-bold tabular-nums">{formatINR(20500, biz.currencySymbol)}</span>
                </div>
                <div className="flex justify-between">
                  <span>100 CFT Siliguri River Sand</span>
                  <span className="font-bold tabular-nums">{formatINR(6200, biz.currencySymbol)}</span>
                </div>
              </div>

              <div className="flex justify-between items-center text-sm font-extrabold">
                <span>Total Amount</span>
                <span style={{ color: inv.accentColor }}>{formatINR(26700, biz.currencySymbol)}</span>
              </div>

              {inv.showKhataBalance && (
                <div className="p-2 rounded-lg bg-red-50 text-red-700 text-xs font-semibold flex justify-between">
                  <span>Balance Due</span>
                  <span>{formatINR(4500, biz.currencySymbol)}</span>
                </div>
              )}

              <div className="text-[10px] text-slate-400 pt-2 border-t border-slate-100 flex justify-between items-end">
                <span className="max-w-[65%]">{inv.footerText}</span>
                {inv.showSignature && <span className="font-semibold text-slate-600">{inv.signatureLabel}</span>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 6. USERS, ROLES, PERMISSIONS & AUDIT LOG ==================== */}
      {activeTab === 'users_security' && (
        <div className="space-y-5">
          {/* Team Members */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Registered Users & Team Roles ({usersList.length})
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {usersList.map((u) => (
                <div key={u.uid} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{u.displayName}</div>
                    <div className="text-xs text-slate-500">{u.email}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      disabled={!isAdminUser}
                      value={u.role}
                      onChange={(e) => updateUserRole(u.uid, e.target.value as UserRole, u.active)}
                      className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                    >
                      {ROLES_LIST.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                    <button
                      disabled={!isAdminUser}
                      onClick={() => updateUserRole(u.uid, u.role, !u.active)}
                      className={`h-9 px-3 rounded-xl text-xs font-semibold cursor-pointer ${
                        u.active ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {u.active ? 'Active' : 'Disabled'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Role Permission Matrix */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Role Permission Editor</h3>
                <p className="text-xs text-slate-500">Fine-tune module permissions per employee role</p>
              </div>
              <select
                value={selectedRoleEdit}
                onChange={(e) => setSelectedRoleEdit(e.target.value as UserRole)}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
              >
                {ROLES_LIST.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {PERMISSION_LABELS.map((p) => (
                <label
                  key={p.key}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold cursor-pointer"
                >
                  <span>{p.label}</span>
                  <input
                    type="checkbox"
                    disabled={selectedRoleEdit === 'Super Admin'}
                    checked={Boolean(rolePerms[selectedRoleEdit]?.[p.key])}
                    onChange={(e) =>
                      setRolePerms((prev) => ({
                        ...prev,
                        [selectedRoleEdit]: {
                          ...prev[selectedRoleEdit],
                          [p.key]: e.target.checked,
                        },
                      }))
                    }
                    className="accent-[#0066FF]"
                  />
                </label>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={!isAdminUser || saving}
                onClick={() => saveSection('rolePermissions', rolePerms)}
                className="px-5 py-2 rounded-xl bg-[#0066FF] text-white text-xs font-semibold cursor-pointer"
              >
                Save Role Permissions
              </button>
            </div>
          </div>

          {/* Audit Logs */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Security & Transaction Audit Log ({auditLogs.length})
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto text-xs">
              {auditLogs.map((log) => (
                <div key={log.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white">{log.action}</span>
                    <span className="text-slate-500"> · {log.summary}</span>
                  </div>
                  <span className="text-slate-400 shrink-0">{log.actorEmail}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== 7. BACKUP, RESTORE, DEMO DATA & GUIDE ==================== */}
      {activeTab === 'backup_guide' && (
        <div className="space-y-5">
          {/* Backup & Restore */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Database Backup & Recovery</h3>
                <p className="text-xs text-slate-500">
                  Latest Verified Backup: {backups[0]?.label || 'Ready to create snapshot'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!isAdminUser}
                  onClick={handleManualBackup}
                  className="h-10 px-4 rounded-xl bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Create & Download Backup
                </button>
                <label className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Restore JSON
                  <input type="file" accept=".json" onChange={handleRestoreFile} className="hidden" />
                </label>
              </div>
            </div>

            {backups.length > 0 && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {backups.slice(0, 5).map((b) => (
                  <div key={b.id} className="py-2 flex items-center justify-between">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{b.label}</span>
                    <span className="text-emerald-600 font-semibold">{b.checksum} · {b.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Demo Data & Reset Controls */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Database Initialization & Reset</h3>
            <div className="flex flex-wrap gap-3">
              {!confirmClearDemo ? (
                <button
                  type="button"
                  disabled={!isAdminUser}
                  onClick={() => setConfirmClearDemo(true)}
                  className="h-10 px-4 rounded-xl border border-red-200 text-red-600 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {t('clearDemoData')}
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await clearDemoData();
                      setConfirmClearDemo(false);
                    }}
                    className="h-10 px-4 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Confirm Delete Demo Records
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearDemo(false)}
                    className="h-10 px-3 rounded-xl border border-slate-200 text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}

              <button
                type="button"
                disabled={!isAdminUser}
                onClick={loadDemoData}
                className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reload Hena Builders Sample Data
              </button>

              {!confirmReset ? (
                <button
                  type="button"
                  disabled={!isAdminUser}
                  onClick={() => setConfirmReset(true)}
                  className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {t('resetDefault')}
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await resetCustomizationsToDefault();
                      setConfirmReset(false);
                    }}
                    className="h-10 px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                  >
                    Confirm Reset All Customizations
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="h-10 px-3 rounded-xl border border-slate-200 text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Beginner User Guide & PWA Installation Documentation */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#0066FF]" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Beginner Guide · PWA Install & Daily Workflow
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <HelpCircle className="w-3.5 h-3.5 text-[#0066FF]" />
                  Install on Mobile & Desktop (Offline Ready)
                </div>
                <p>
                  On Android Chrome or Windows Edge/Chrome, tap <strong>Install App</strong> in the sidebar or browser address bar. On iPhone Safari, tap Share then <strong>Add to Home Screen</strong>. Counter bills and Khata receipts saved offline sync automatically when internet returns.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <HelpCircle className="w-3.5 h-3.5 text-[#0066FF]" />
                  Daily Shop Operations Flow
                </div>
                <p>
                  1. Record incoming trucks in <strong>Purchases</strong> (or snap the bill with <strong>AI Photo Scan</strong>) to update Weighted Avg Cost and Stock automatically.<br />
                  2. Bill contractors in <strong>Billing</strong> and share PDF/WhatsApp invoices.<br />
                  3. Collect dues in <strong>Khata</strong> using <strong>Record Receipt (জমা)</strong>.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
