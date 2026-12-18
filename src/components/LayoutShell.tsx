import React, { useMemo, useState } from 'react';
import {
  Banknote,
  BarChart3,
  Bell,
  Building2,
  Camera,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Home,
  LayoutGrid,
  LogOut,
  Menu,
  Package,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  ShoppingCart,
  Store,
  Truck,
  Users,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useERP } from '../contexts/ERPContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useT } from '../i18n/translations';
import { formatINR } from '../lib/costing';
import type { AppSectionId, LanguageCode } from '../types/erp';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutGrid,
  Home,
  Receipt,
  Package,
  Users,
  ShoppingCart,
  Truck,
  Wallet,
  Banknote,
  BarChart3,
  Settings,
  Store,
};

interface LayoutShellProps {
  children: React.ReactNode;
  onOpenAiModal: () => void;
  onQuickPurchase: () => void;
}

export const LayoutShell: React.FC<LayoutShellProps> = ({
  children,
  onOpenAiModal,
  onQuickPurchase,
}) => {
  const {
    settings,
    userAccount,
    language,
    setLanguage,
    activeSection,
    setActiveSection,
    setSelectedCustomerId,
    setSelectedProductId,
    setActiveInvoiceId,
    isOnline,
    pendingOfflineCount,
    isSyncing,
    syncOfflineQueue,
    products,
    customers,
    sales,
    suppliers,
    recentViewed,
    signOutUser,
    can,
    toasts,
    dismissToast,
  } = useERP();

  const t = useT(language);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [showAlerts, setShowAlerts] = useState(false);
  const [showMobileDrawer, setShowMobileDrawer] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [hideBalances, setHideBalances] = useState(false);

  const visibleMenuItems = useMemo(() => {
    return [...settings.menus.items]
      .filter((m) => m.visible)
      .sort((a, b) => a.order - b.order);
  }, [settings.menus.items]);

  const groupedMenu = useMemo(() => {
    const groups: Record<string, typeof visibleMenuItems> = {};
    for (const item of visibleMenuItems) {
      if (item.targetSection === 'reports' && !can('viewReports')) continue;
      if (item.targetSection === 'settings' && !can('manageSettings') && !can('viewDashboard')) continue;
      const g = item.group || 'General';
      if (!groups[g]) groups[g] = [];
      groups[g].push(item);
    }
    return groups;
  }, [visibleMenuItems, can]);

  const lowStockItems = useMemo(
    () => products.filter((p) => p.status === 'active' && p.currentStock <= p.minStock),
    [products]
  );

  const dueCustomers = useMemo(
    () => customers.filter((c) => c.outstandingDue > 0),
    [customers]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { prods: [], custs: [], invs: [], sups: [] };
    return {
      prods: products.filter((p) => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q) || (p.barcode || '').includes(q)).slice(0, 4),
      custs: customers.filter((c) => c.name.toLowerCase().includes(q) || c.mobile.includes(q) || (c.area || '').toLowerCase().includes(q)).slice(0, 4),
      invs: sales.filter((s) => s.invoiceNo.toLowerCase().includes(q) || s.customerName.toLowerCase().includes(q)).slice(0, 4),
      sups: suppliers.filter((s) => s.name.toLowerCase().includes(q)).slice(0, 3),
    };
  }, [searchQuery, products, customers, sales, suppliers]);

  const handleNavigate = (section: AppSectionId) => {
    setActiveSection(section);
    if (section !== 'customers') setSelectedCustomerId(null);
    if (section !== 'inventory') setSelectedProductId(null);
    setShowMobileDrawer(false);
    setShowSearchDropdown(false);
  };

  const compactEverywhere = settings.appearance.compactMobileEverywhere;
  const isCompactSidebar = settings.appearance.sidebarStyle === 'compact';
  const sidebarDark = settings.appearance.sidebarStyle === 'slate' || settings.appearance.darkMode;

  const initials = useMemo(() => {
    const name = userAccount?.displayName || 'HB';
    return name
      .split(' ')
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }, [userAccount]);

  const buttonRadiusClass =
    settings.appearance.buttonShape === 'pill'
      ? 'rounded-full'
      : settings.appearance.buttonShape === 'square'
      ? 'rounded-md'
      : 'rounded-xl';

  const mobileTabs: { id: AppSectionId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: t('home'), icon: LayoutGrid },
    { id: 'sales', label: t('billing'), icon: Receipt },
    { id: 'inventory', label: t('stock'), icon: Package },
    { id: 'customers', label: t('khata'), icon: Users },
    { id: 'settings', label: t('settings'), icon: Settings },
  ];

  return (
    <div
      className="min-h-screen flex flex-col lg:flex-row transition-colors"
      style={{
        backgroundColor: 'var(--hb-bg)',
      }}
    >
      {/* Desktop Sidebar */}
      {!compactEverywhere && (
        <aside
          className={`hidden lg:flex flex-col shrink-0 border-r transition-all no-print ${
            isCompactSidebar ? 'w-20' : 'w-64'
          } ${
            sidebarDark
              ? 'bg-slate-900 border-slate-800 text-slate-100'
              : 'bg-white border-slate-200/80 text-slate-900'
          }`}
        >
          {/* Brand Header */}
          <div className="h-16 px-4 flex items-center gap-3 border-b border-slate-200/60 dark:border-slate-800">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0 shadow-xs overflow-hidden"
              style={{ backgroundColor: settings.appearance.primaryColor }}
            >
              {settings.appearance.logoUrl && settings.appearance.logoUrl !== '/icon.svg' ? (
                <img
                  src={settings.appearance.logoUrl}
                  alt={settings.business.shopName}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <Building2 className="w-5 h-5" />
              )}
            </div>
            {!isCompactSidebar && (
              <div className="min-w-0">
                <div className="font-bold text-sm truncate">{settings.business.shopName}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Rampur Bus Stand · N24P
                </div>
              </div>
            )}
          </div>

          {/* Navigation Links */}
          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
            {Object.entries(groupedMenu).map(([groupName, items]) => (
              <div key={groupName}>
                {!isCompactSidebar && (
                  <div className="px-3 mb-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500 tracking-wide">
                    {groupName}
                  </div>
                )}
                <div className="space-y-1">
                  {items.map((item) => {
                    const IconComp = ICON_MAP[item.icon] || LayoutGrid;
                    const active = activeSection === item.targetSection;
                    return (
                      <button
                        key={item.id}
                        onClick={() => handleNavigate(item.targetSection)}
                        title={item.label}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${buttonRadiusClass} ${
                          active
                            ? 'text-white shadow-xs'
                            : sidebarDark
                            ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                        style={
                          active
                            ? { backgroundColor: settings.appearance.primaryColor }
                            : undefined
                        }
                      >
                        <IconComp className="w-4 h-4 shrink-0" />
                        {!isCompactSidebar && <span className="truncate">{item.label}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Recently Viewed Records */}
            {!isCompactSidebar && recentViewed.length > 0 && (
              <div className="pt-3 border-t border-slate-200/60 dark:border-slate-800">
                <div className="px-3 mb-1.5 text-[11px] font-semibold text-slate-400">
                  Recently Viewed
                </div>
                <div className="space-y-1">
                  {recentViewed.slice(0, 4).map((rv) => (
                    <button
                      key={`${rv.type}_${rv.id}`}
                      onClick={() => {
                        if (rv.type === 'customer') {
                          setSelectedCustomerId(rv.id);
                          setActiveSection('customers');
                        } else if (rv.type === 'product') {
                          setSelectedProductId(rv.id);
                          setActiveSection('inventory');
                        } else if (rv.type === 'invoice') {
                          setActiveInvoiceId(rv.id);
                        } else {
                          setActiveSection(rv.targetSection);
                        }
                      }}
                      className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <div className="text-xs font-medium truncate">{rv.title}</div>
                      <div className="text-[11px] text-slate-400 truncate">{rv.subtitle}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </nav>

          {/* Sidebar Footer: PWA Install & User */}
          <div className="p-3 border-t border-slate-200/60 dark:border-slate-800 space-y-2">
            {!isInstalled && (isInstallable || isIOS) && !isCompactSidebar && (
              <button
                onClick={() => (isInstallable ? install() : setShowIOSGuide(true))}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#0066FF]" />
                {t('installApp')}
              </button>
            )}
            <div className="flex items-center justify-between gap-2 px-2 py-1.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex items-center justify-center shrink-0">
                  {initials}
                </div>
                {!isCompactSidebar && (
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{userAccount?.displayName}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {userAccount?.role}
                    </div>
                  </div>
                )}
              </div>
              {!isCompactSidebar && (
                <button
                  onClick={signOutUser}
                  title={t('signOut')}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* Main Content Area */}
      <div className={`flex-1 flex flex-col min-w-0 ${compactEverywhere ? 'max-w-md mx-auto w-full shadow-xl bg-white dark:bg-slate-900 min-h-screen' : ''}`}>
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-4 no-print">
          {/* Mobile left menu + Brand */}
          <div className="flex items-center gap-2.5 lg:hidden">
            <button
              onClick={() => setShowMobileDrawer(true)}
              aria-label="Open navigation menu"
              className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {settings.business.shopName}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Rampur Bus Stand · N24P
              </div>
            </div>
          </div>

          {/* Desktop Global Search */}
          <div className="hidden lg:block relative flex-1 max-w-md">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setShowSearchDropdown(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSearchDropdown(true);
                }}
                placeholder={t('searchPlaceholder')}
                className="w-full h-10 pl-10 pr-8 rounded-xl bg-slate-100/80 dark:bg-slate-800 border border-transparent focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 outline-none transition-all"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {showSearchDropdown && searchQuery.trim() && (
              <div className="absolute left-0 right-0 mt-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg p-3 z-50 max-h-96 overflow-y-auto space-y-3">
                {searchResults.prods.length === 0 &&
                searchResults.custs.length === 0 &&
                searchResults.invs.length === 0 &&
                searchResults.sups.length === 0 ? (
                  <div className="text-xs text-slate-500 py-4 text-center">No matching records found</div>
                ) : (
                  <>
                    {searchResults.prods.length > 0 && (
                      <div>
                        <div className="text-[11px] font-semibold text-slate-400 px-2 mb-1">Products</div>
                        {searchResults.prods.map((p) => (
                          <button
                            key={p.id}
                            onClick={() => {
                              setSelectedProductId(p.id);
                              handleNavigate('inventory');
                            }}
                            className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-left text-xs cursor-pointer"
                          >
                            <span className="font-medium text-slate-900 dark:text-white">{p.name}</span>
                            <span className="text-slate-500 tabular-nums">{p.currentStock} {p.unit}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.custs.length > 0 && (
                      <div>
                        <div className="text-[11px] font-semibold text-slate-400 px-2 mb-1">Customers</div>
                        {searchResults.custs.map((c) => (
                          <button
                            key={c.id}
                            onClick={() => {
                              setSelectedCustomerId(c.id);
                              handleNavigate('customers');
                            }}
                            className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-left text-xs cursor-pointer"
                          >
                            <span className="font-medium text-slate-900 dark:text-white">{c.name}</span>
                            <span className={`tabular-nums ${c.outstandingDue > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                              {formatINR(c.outstandingDue, settings.business.currencySymbol)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.invs.length > 0 && (
                      <div>
                        <div className="text-[11px] font-semibold text-slate-400 px-2 mb-1">Invoices</div>
                        {searchResults.invs.map((s) => (
                          <button
                            key={s.id}
                            onClick={() => {
                              setActiveInvoiceId(s.id);
                              setShowSearchDropdown(false);
                            }}
                            className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-left text-xs cursor-pointer"
                          >
                            <span className="font-medium text-slate-900 dark:text-white">
                              {s.invoiceNo} · {s.customerName}
                            </span>
                            <span className="tabular-nums text-slate-600 dark:text-slate-300">
                              {formatINR(s.totalAmount, settings.business.currencySymbol)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right Action Cluster */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Online / Sync Status */}
            <button
              onClick={() => (pendingOfflineCount > 0 && isOnline ? syncOfflineQueue() : undefined)}
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                isOnline
                  ? pendingOfflineCount > 0
                    ? 'bg-amber-50 text-amber-700 border border-amber-200 cursor-pointer'
                    : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                  : 'bg-red-50 text-red-700 border border-red-200'
              }`}
            >
              {isOnline ? (
                pendingOfflineCount > 0 ? (
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                ) : (
                  <Wifi className="w-3.5 h-3.5" />
                )
              ) : (
                <WifiOff className="w-3.5 h-3.5" />
              )}
              <span className="whitespace-nowrap">
                {!isOnline
                  ? `${t('offline')}${pendingOfflineCount > 0 ? ` (${pendingOfflineCount})` : ''}`
                  : pendingOfflineCount > 0
                  ? `${t('syncNow')} (${pendingOfflineCount})`
                  : t('online')}
              </span>
            </button>

            {/* Language Switcher */}
            <select
              aria-label="Language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <option value="en">EN</option>
              <option value="bn">বাংলা</option>
              <option value="hi">हिन्दी</option>
            </select>

            {/* AI Photo Scan */}
            {can('useAiScanner') && (
              <button
                onClick={onOpenAiModal}
                title={t('aiScan')}
                className={`h-9 px-3 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${buttonRadiusClass}`}
              >
                <Camera className="w-3.5 h-3.5 text-[#0066FF]" />
                <span className="hidden md:inline">{t('aiScan')}</span>
              </button>
            )}

            {/* Quick Purchase (Desktop) */}
            {can('createPurchase') && (
              <button
                onClick={onQuickPurchase}
                className={`hidden md:inline-flex h-9 px-3 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${buttonRadiusClass}`}
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                <span>{t('quickPurchase')}</span>
              </button>
            )}

            {/* Primary CTA: New Sale */}
            {can('createSale') && (
              <button
                onClick={() => handleNavigate('sales')}
                className={`h-9 px-3.5 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap ${buttonRadiusClass}`}
                style={{ backgroundColor: settings.appearance.primaryColor }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('newSale')}</span>
              </button>
            )}

            {/* Alerts Bell */}
            <div className="relative">
              <button
                onClick={() => setShowAlerts((v) => !v)}
                aria-label="Notifications"
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 relative cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {(lowStockItems.length > 0 || dueCustomers.length > 0) && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {lowStockItems.length + Math.min(dueCustomers.length, 9)}
                  </span>
                )}
              </button>

              {showAlerts && (
                <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl p-4 z-50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">Store Alerts</span>
                    <button
                      onClick={() => setShowAlerts(false)}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {lowStockItems.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-red-600">
                        Low Stock ({lowStockItems.length})
                      </div>
                      {lowStockItems.slice(0, 4).map((p) => (
                        <button
                          key={p.id}
                          onClick={() => {
                            setSelectedProductId(p.id);
                            handleNavigate('inventory');
                            setShowAlerts(false);
                          }}
                          className="w-full flex items-center justify-between p-2 rounded-xl bg-red-50/60 dark:bg-red-950/30 text-left text-xs cursor-pointer"
                        >
                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{p.name}</span>
                          <span className="text-red-600 font-semibold tabular-nums shrink-0 ml-2">
                            {p.currentStock} {p.unit}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {dueCustomers.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                        Pending Khata Dues ({dueCustomers.length})
                      </div>
                      {dueCustomers.slice(0, 3).map((c) => (
                        <button
                          key={c.id}
                          onClick={() => {
                            setSelectedCustomerId(c.id);
                            handleNavigate('customers');
                            setShowAlerts(false);
                          }}
                          className="w-full flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-left text-xs cursor-pointer"
                        >
                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{c.name}</span>
                          <span className="text-red-600 font-semibold tabular-nums shrink-0 ml-2">
                            {formatINR(c.outstandingDue, settings.business.currencySymbol)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Balance Privacy Toggle (matching eye icon in ref screen) */}
            <button
              onClick={() => setHideBalances((v) => !v)}
              title={hideBalances ? 'Show Amounts' : 'Mask Dashboard Amounts'}
              className="hidden sm:flex w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              {hideBalances ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main
          className={`flex-1 p-4 lg:p-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto ${
            hideBalances ? '[&_.sensitive-figure]:blur-sm' : ''
          }`}
        >
          {children}
        </main>
      </div>

      {/* Mobile Floating Pill Bottom Navigation (Reference Design Match) */}
      <nav
        aria-label="Mobile Navigation"
        className={`${
          compactEverywhere ? 'flex' : 'flex lg:hidden'
        } fixed bottom-3 left-3 right-3 z-40 justify-center pointer-events-none no-print`}
      >
        <div className="pointer-events-auto w-full max-w-md bg-white/92 dark:bg-slate-900/92 backdrop-blur-lg border border-slate-200/90 dark:border-slate-700/80 shadow-lg rounded-full px-2 py-1.5 grid grid-cols-5 items-center">
          {mobileTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => handleNavigate(tab.id)}
                className={`flex flex-col items-center justify-center py-1.5 rounded-full transition-colors cursor-pointer min-h-[44px] ${
                  isActive
                    ? 'bg-slate-100 dark:bg-slate-800 text-[#0066FF]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
                style={isActive ? { color: settings.appearance.primaryColor } : undefined}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-semibold mt-0.5 truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mobile Slide-Over Drawer for All Modules */}
      {showMobileDrawer && (
        <div className="fixed inset-0 z-50 flex no-print">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setShowMobileDrawer(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col p-4 z-10 overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-white"
                  style={{ backgroundColor: settings.appearance.primaryColor }}
                >
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {settings.business.shopName}
                  </div>
                  <div className="text-[11px] text-slate-500">{userAccount?.role}</div>
                </div>
              </div>
              <button
                onClick={() => setShowMobileDrawer(false)}
                className="p-2 rounded-lg text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 py-4 space-y-4">
              {Object.entries(groupedMenu).map(([groupName, items]) => (
                <div key={groupName}>
                  <div className="text-[11px] font-semibold text-slate-400 px-2 mb-1">{groupName}</div>
                  <div className="space-y-1">
                    {items.map((item) => {
                      const IconComp = ICON_MAP[item.icon] || LayoutGrid;
                      const active = activeSection === item.targetSection;
                      return (
                        <button
                          key={item.id}
                          onClick={() => handleNavigate(item.targetSection)}
                          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium cursor-pointer ${
                            active
                              ? 'text-white'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                          style={active ? { backgroundColor: settings.appearance.primaryColor } : undefined}
                        >
                          <span className="flex items-center gap-3">
                            <IconComp className="w-4 h-4" />
                            {item.label}
                          </span>
                          <ChevronRight className="w-4 h-4 opacity-50" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              {!isInstalled && (isInstallable || isIOS) && (
                <button
                  onClick={() => {
                    setShowMobileDrawer(false);
                    if (isInstallable) install();
                    else setShowIOSGuide(true);
                  }}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-[#0066FF] text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {t('installApp')}
                </button>
              )}
              <button
                onClick={signOutUser}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-red-600 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                {t('signOut')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* iOS PWA Install Guide Modal */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 no-print">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-xl border border-slate-200 dark:border-slate-800">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Install Hena Builders ERP
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              1. Tap the <strong>Share</strong> button in Safari toolbar.
              <br />
              2. Scroll down and tap <strong>Add to Home Screen</strong>.
            </p>
            <button
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full py-2.5 rounded-xl bg-[#0066FF] text-white text-sm font-semibold cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* Toast Notifications */}
      <div className="fixed top-18 right-4 z-50 space-y-2 max-w-sm w-full pointer-events-none no-print">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl shadow-lg text-xs font-semibold border ${
              toast.type === 'error'
                ? 'bg-red-600 text-white border-red-700'
                : toast.type === 'info'
                ? 'bg-slate-900 text-white border-slate-800'
                : 'bg-emerald-600 text-white border-emerald-700'
            }`}
          >
            <span className="break-words">{toast.text}</span>
            <button onClick={() => dismissToast(toast.id)} className="opacity-80 hover:opacity-100 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
