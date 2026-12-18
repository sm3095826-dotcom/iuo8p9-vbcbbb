import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  logOut,
  OperationType,
  handleFirestoreError,
  signInWithGoogle,
  testConnection,
} from '../lib/firebase';
import {
  enqueueOfflineOp,
  getPendingOfflineOps,
  loadOfflineCache,
  removeOfflineOp,
  saveOfflineCache,
} from '../lib/offlineSync';
import { computeSaleUnitCogs, computeWeightedAvgOnPurchase } from '../lib/costing';
import { buildDemoSeedData, DEFAULT_ERP_SETTINGS, OWNER_EMAIL } from '../data/defaults';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type {
  AllERPSettings,
  AppSectionId,
  AuditLog,
  BackupMetadata,
  Customer,
  Expense,
  LanguageCode,
  LineItem,
  OfflineQueueItem,
  PaymentMethod,
  PaymentRecord,
  PermissionKey,
  Product,
  PurchaseBill,
  RolePermissionsMap,
  SaleInvoice,
  StockLedgerEntry,
  Supplier,
  UserAccount,
  UserRole,
} from '../types/erp';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export interface RecentViewedItem {
  id: string;
  type: 'product' | 'customer' | 'invoice' | 'supplier';
  title: string;
  subtitle: string;
  targetSection: AppSectionId;
}

interface ERPContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  userAccount: UserAccount | null;
  loadingData: boolean;
  dataError: string | null;
  isOnline: boolean;
  pendingOfflineCount: number;
  isSyncing: boolean;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  activeSection: AppSectionId;
  setActiveSection: (s: AppSectionId) => void;
  selectedCustomerId: string | null;
  setSelectedCustomerId: (id: string | null) => void;
  selectedProductId: string | null;
  setSelectedProductId: (id: string | null) => void;
  activeInvoiceId: string | null;
  setActiveInvoiceId: (id: string | null) => void;
  recentViewed: RecentViewedItem[];
  trackRecentViewed: (item: RecentViewedItem) => void;
  settings: AllERPSettings;
  products: Product[];
  customers: Customer[];
  suppliers: Supplier[];
  sales: SaleInvoice[];
  purchases: PurchaseBill[];
  payments: PaymentRecord[];
  expenses: Expense[];
  stockLedger: StockLedgerEntry[];
  auditLogs: AuditLog[];
  backups: BackupMetadata[];
  usersList: UserAccount[];
  toasts: ToastMessage[];
  notify: (type: ToastMessage['type'], text: string) => void;
  dismissToast: (id: string) => void;
  can: (perm: PermissionKey) => boolean;
  isAdminUser: boolean;
  signIn: () => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshAllData: () => Promise<void>;
  syncOfflineQueue: () => Promise<void>;
  createSale: (input: {
    customerId: string;
    items: LineItem[];
    discount: number;
    taxRate: number;
    isGst: boolean;
    receivedAmount: number;
    paymentMethod: PaymentMethod;
    notes?: string;
    saleDate: string;
    customFields?: Record<string, string | number | boolean>;
  }) => Promise<SaleInvoice>;
  updateSaleInvoice: (
    saleId: string,
    updates: {
      items?: LineItem[];
      discount?: number;
      taxRate?: number;
      isGst?: boolean;
      receivedAmount?: number;
      notes?: string;
      status?: 'completed' | 'returned' | 'cancelled';
    }
  ) => Promise<void>;
  processSaleReturn: (saleId: string, returnAmount: number, note: string) => Promise<void>;
  createPurchase: (input: {
    supplierId: string;
    billNo: string;
    items: LineItem[];
    discount: number;
    taxAmount: number;
    paidAmount: number;
    paymentMethod: string;
    purchaseDate: string;
    attachmentName?: string;
    notes?: string;
    customFields?: Record<string, string | number | boolean>;
  }) => Promise<PurchaseBill>;
  processPurchaseReturn: (purchaseId: string, returnAmount: number, note: string) => Promise<void>;
  recordCustomerPayment: (input: {
    customerId: string;
    amount: number;
    method: string;
    paymentType: 'due_collection' | 'advance' | 'refund';
    invoiceId?: string;
    note?: string;
    paymentDate: string;
  }) => Promise<void>;
  recordSupplierPayment: (input: {
    supplierId: string;
    amount: number;
    method: string;
    paymentType: 'purchase_payment' | 'advance' | 'refund';
    purchaseId?: string;
    note?: string;
    paymentDate: string;
  }) => Promise<void>;
  adjustStock: (productId: string, delta: number, note: string) => Promise<void>;
  saveProduct: (product: Partial<Product> & { id?: string }) => Promise<Product>;
  deleteProduct: (productId: string) => Promise<void>;
  duplicateProduct: (product: Product) => Promise<Product>;
  importProductsBulk: (rows: Partial<Product>[]) => Promise<number>;
  saveCustomer: (customer: Partial<Customer> & { id?: string }) => Promise<Customer>;
  deleteCustomer: (customerId: string) => Promise<void>;
  saveSupplier: (supplier: Partial<Supplier> & { id?: string }) => Promise<Supplier>;
  deleteSupplier: (supplierId: string) => Promise<void>;
  saveExpense: (expense: Partial<Expense> & { id?: string }) => Promise<Expense>;
  deleteExpense: (expenseId: string) => Promise<void>;
  updateSettingsSection: <K extends keyof AllERPSettings>(
    key: K,
    payload: AllERPSettings[K]
  ) => Promise<void>;
  resetCustomizationsToDefault: () => Promise<void>;
  updateUserRole: (
    targetUid: string,
    role: UserRole,
    active: boolean,
    customPermissions?: Partial<Record<PermissionKey, boolean>>
  ) => Promise<void>;
  clearDemoData: () => Promise<void>;
  loadDemoData: () => Promise<void>;
  createBackupSnapshot: (type?: 'manual' | 'auto') => Promise<{ json: string; meta: BackupMetadata }>;
  restoreBackupSnapshot: (jsonText: string) => Promise<void>;
}

const ERPContext = createContext<ERPContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function cleanObj<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

export const ERPProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isOnline = useOnlineStatus();
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userAccount, setUserAccount] = useState<UserAccount | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [pendingOfflineCount, setPendingOfflineCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  const [language, setLanguageState] = useState<LanguageCode>('en');
  const [activeSection, setActiveSection] = useState<AppSectionId>('dashboard');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [activeInvoiceId, setActiveInvoiceId] = useState<string | null>(null);
  const [recentViewed, setRecentViewed] = useState<RecentViewedItem[]>([]);

  const [settings, setSettings] = useState<AllERPSettings>(DEFAULT_ERP_SETTINGS);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [sales, setSales] = useState<SaleInvoice[]>([]);
  const [purchases, setPurchases] = useState<PurchaseBill[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [stockLedger, setStockLedger] = useState<StockLedgerEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [backups, setBackups] = useState<BackupMetadata[]>([]);
  const [usersList, setUsersList] = useState<UserAccount[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = makeId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const trackRecentViewed = useCallback((item: RecentViewedItem) => {
    setRecentViewed((prev) => [item, ...prev.filter((x) => !(x.id === item.id && x.type === item.type))].slice(0, 6));
  }, []);

  // Apply appearance customizations dynamically to document root
  useEffect(() => {
    const root = document.documentElement;
    const app = settings.appearance;
    root.style.setProperty('--hb-primary', app.primaryColor || '#0066FF');
    root.style.setProperty('--hb-secondary', app.secondaryColor || '#0F172A');
    root.style.setProperty('--hb-bg', app.darkMode ? '#0B1120' : app.backgroundColor || '#F7F9FC');
    root.style.setProperty('--hb-surface', app.darkMode ? '#111827' : app.cardBackgroundColor || '#FFFFFF');
    root.style.setProperty('--hb-font-size', `${app.fontSizePx || 14}px`);
    const fontMap: Record<string, string> = {
      'Plus Jakarta Sans': "'Plus Jakarta Sans', 'Noto Sans Bengali', 'Noto Sans Devanagari', sans-serif",
      'DM Sans': "'DM Sans', 'Noto Sans Bengali', 'Noto Sans Devanagari', sans-serif",
      Manrope: "'Manrope', 'Noto Sans Bengali', 'Noto Sans Devanagari', sans-serif",
      System: "system-ui, -apple-system, 'Noto Sans Bengali', 'Noto Sans Devanagari', sans-serif",
    };
    root.style.setProperty('--hb-font', fontMap[app.fontFamily] || fontMap['Plus Jakarta Sans']);
    if (app.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    if (settings.business.shopName) {
      document.title = `${settings.business.shopName} ERP`;
    }
    if (app.faviconUrl) {
      const link = document.querySelector("link[rel='icon']") as HTMLLinkElement | null;
      if (link) link.href = app.faviconUrl;
    }
  }, [settings.appearance, settings.business.shopName]);

  const setLanguage = useCallback((lang: LanguageCode) => {
    setLanguageState(lang);
    try {
      localStorage.setItem('hb_lang', lang);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      const savedLang = localStorage.getItem('hb_lang') as LanguageCode | null;
      if (savedLang === 'en' || savedLang === 'bn' || savedLang === 'hi') {
        setLanguageState(savedLang);
      }
    } catch {
      // ignore
    }
  }, []);

  const isAdminUser = useMemo(() => {
    if (!userAccount) return false;
    return (
      userAccount.email === OWNER_EMAIL ||
      userAccount.role === 'Super Admin' ||
      userAccount.role === 'Admin'
    );
  }, [userAccount]);

  const can = useCallback(
    (perm: PermissionKey): boolean => {
      if (!userAccount || !userAccount.active) return false;
      if (userAccount.email === OWNER_EMAIL || userAccount.role === 'Super Admin') return true;
      if (userAccount.customPermissions && perm in userAccount.customPermissions) {
        return Boolean(userAccount.customPermissions[perm]);
      }
      const rolePerms = settings.rolePermissions[userAccount.role];
      return rolePerms ? Boolean(rolePerms[perm]) : false;
    },
    [userAccount, settings.rolePermissions]
  );

  const appendAudit = useCallback(
    async (action: string, module: string, summary: string, targetId?: string) => {
      if (!firebaseUser || !navigator.onLine) return;
      const logId = makeId('log');
      try {
        await setDoc(
          doc(db, 'auditLogs', logId),
          cleanObj({
            id: logId,
            action,
            module,
            targetId,
            summary: summary.slice(0, 390),
            actorUid: firebaseUser.uid,
            actorEmail: firebaseUser.email || 'unknown@user',
            actorRole: userAccount?.role || 'Staff',
            createdAt: serverTimestamp(),
          })
        );
      } catch {
        // Non-blocking audit log error
      }
    },
    [firebaseUser, userAccount]
  );

  const writeSeedDemoDataInternal = useCallback(
    async (uid: string, displayName: string) => {
      const seed = buildDemoSeedData(uid, displayName);
      const batch = writeBatch(db);
      for (const p of seed.products) {
        batch.set(doc(db, 'products', p.id), cleanObj({ ...p, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
      }
      for (const c of seed.customers) {
        batch.set(doc(db, 'customers', c.id), cleanObj({ ...c, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
      }
      for (const s of seed.suppliers) {
        batch.set(doc(db, 'suppliers', s.id), cleanObj({ ...s, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
      }
      for (const sale of seed.sales) {
        batch.set(doc(db, 'sales', sale.id), cleanObj({ ...sale, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
      }
      for (const pur of seed.purchases) {
        batch.set(doc(db, 'purchases', pur.id), cleanObj({ ...pur, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
      }
      for (const pay of seed.payments) {
        batch.set(doc(db, 'payments', pay.id), cleanObj({ ...pay, createdAt: serverTimestamp() }));
      }
      for (const exp of seed.expenses) {
        batch.set(doc(db, 'expenses', exp.id), cleanObj({ ...exp, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
      }
      for (const led of seed.stockLedger) {
        batch.set(doc(db, 'stockLedger', led.id), cleanObj({ ...led, createdAt: serverTimestamp() }));
      }
      await batch.commit();
    },
    []
  );

  const loadAllFromFirestore = useCallback(
    async (user: User, account: UserAccount) => {
      setLoadingData(true);
      setDataError(null);

      try {
        if (!navigator.onLine) {
          const cached = await loadOfflineCache<{
            settings: AllERPSettings;
            products: Product[];
            customers: Customer[];
            suppliers: Supplier[];
            sales: SaleInvoice[];
            purchases: PurchaseBill[];
            payments: PaymentRecord[];
            expenses: Expense[];
            stockLedger: StockLedgerEntry[];
          }>('erp_snapshot');
          if (cached) {
            setSettings(cached.settings);
            setProducts(cached.products);
            setCustomers(cached.customers);
            setSuppliers(cached.suppliers);
            setSales(cached.sales);
            setPurchases(cached.purchases);
            setPayments(cached.payments);
            setExpenses(cached.expenses);
            setStockLedger(cached.stockLedger);
          }
          setLoadingData(false);
          return;
        }

        const [
          settingsSnap,
          prodSnap,
          custSnap,
          supSnap,
          saleSnap,
          purSnap,
          paySnap,
          expSnap,
          ledSnap,
          auditSnap,
        ] = await Promise.all([
          getDocs(query(collection(db, 'settings'), limit(20))).catch((e) =>
            handleFirestoreError(e, OperationType.LIST, 'settings')
          ),
          getDocs(query(collection(db, 'products'), limit(300))).catch((e) =>
            handleFirestoreError(e, OperationType.LIST, 'products')
          ),
          getDocs(query(collection(db, 'customers'), limit(300))).catch((e) =>
            handleFirestoreError(e, OperationType.LIST, 'customers')
          ),
          getDocs(query(collection(db, 'suppliers'), limit(200))).catch((e) =>
            handleFirestoreError(e, OperationType.LIST, 'suppliers')
          ),
          getDocs(query(collection(db, 'sales'), orderBy('createdAt', 'desc'), limit(250))).catch(() =>
            getDocs(query(collection(db, 'sales'), limit(250)))
          ),
          getDocs(query(collection(db, 'purchases'), orderBy('createdAt', 'desc'), limit(200))).catch(() =>
            getDocs(query(collection(db, 'purchases'), limit(200)))
          ),
          getDocs(query(collection(db, 'payments'), orderBy('createdAt', 'desc'), limit(300))).catch(() =>
            getDocs(query(collection(db, 'payments'), limit(300)))
          ),
          getDocs(query(collection(db, 'expenses'), orderBy('createdAt', 'desc'), limit(250))).catch(() =>
            getDocs(query(collection(db, 'expenses'), limit(250)))
          ),
          getDocs(query(collection(db, 'stockLedger'), orderBy('createdAt', 'desc'), limit(300))).catch(() =>
            getDocs(query(collection(db, 'stockLedger'), limit(300)))
          ),
          getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(150))).catch(() =>
            getDocs(query(collection(db, 'auditLogs'), limit(150)))
          ),
        ]);

        let mergedSettings: AllERPSettings = { ...DEFAULT_ERP_SETTINGS };
        settingsSnap.forEach((docSnap) => {
          const d = docSnap.data() as { id: string; payload: unknown };
          if (d.id === 'business' && d.payload) mergedSettings.business = { ...DEFAULT_ERP_SETTINGS.business, ...(d.payload as object) };
          if (d.id === 'appearance' && d.payload) mergedSettings.appearance = { ...DEFAULT_ERP_SETTINGS.appearance, ...(d.payload as object) };
          if (d.id === 'dashboard' && d.payload) mergedSettings.dashboard = { ...DEFAULT_ERP_SETTINGS.dashboard, ...(d.payload as object) };
          if (d.id === 'menus' && d.payload) mergedSettings.menus = { ...DEFAULT_ERP_SETTINGS.menus, ...(d.payload as object) };
          if (d.id === 'forms' && d.payload) mergedSettings.forms = { ...DEFAULT_ERP_SETTINGS.forms, ...(d.payload as object) };
          if (d.id === 'invoice' && d.payload) mergedSettings.invoice = { ...DEFAULT_ERP_SETTINGS.invoice, ...(d.payload as object) };
          if (d.id === 'catalogMeta' && d.payload) mergedSettings.catalogMeta = { ...DEFAULT_ERP_SETTINGS.catalogMeta, ...(d.payload as object) };
          if (d.id === 'system' && d.payload && (d.payload as { rolePermissions?: RolePermissionsMap }).rolePermissions) {
            mergedSettings.rolePermissions = {
              ...DEFAULT_ERP_SETTINGS.rolePermissions,
              ...(d.payload as { rolePermissions: RolePermissionsMap }).rolePermissions,
            };
          }
        });

        let loadedProducts = prodSnap.docs.map((d) => d.data() as Product);
        let loadedCustomers = custSnap.docs.map((d) => d.data() as Customer);
        let loadedSuppliers = supSnap.docs.map((d) => d.data() as Supplier);
        let loadedSales = saleSnap.docs.map((d) => d.data() as SaleInvoice);
        let loadedPurchases = purSnap.docs.map((d) => d.data() as PurchaseBill);
        let loadedPayments = paySnap.docs.map((d) => d.data() as PaymentRecord);
        let loadedExpenses = expSnap.docs.map((d) => d.data() as Expense);
        let loadedLedger = ledSnap.docs.map((d) => d.data() as StockLedgerEntry);
        const loadedAudit = auditSnap.docs.map((d) => d.data() as AuditLog);

        const isAdminAccount =
          account.email === OWNER_EMAIL || account.role === 'Super Admin' || account.role === 'Admin';

        // One-time demo seed on empty database (if admin and not explicitly cleared)
        const alreadyCleared = localStorage.getItem('hb_demo_cleared') === 'true';
        if (
          isAdminAccount &&
          !alreadyCleared &&
          loadedProducts.length === 0 &&
          loadedCustomers.length === 0 &&
          loadedSales.length === 0
        ) {
          await writeSeedDemoDataInternal(user.uid, account.displayName);
          const seed = buildDemoSeedData(user.uid, account.displayName);
          loadedProducts = seed.products;
          loadedCustomers = seed.customers;
          loadedSuppliers = seed.suppliers;
          loadedSales = seed.sales;
          loadedPurchases = seed.purchases;
          loadedPayments = seed.payments;
          loadedExpenses = seed.expenses;
          loadedLedger = seed.stockLedger;
        }

        if (isAdminAccount) {
          try {
            const [uSnap, bSnap] = await Promise.all([
              getDocs(query(collection(db, 'users'), limit(100))),
              getDocs(query(collection(db, 'backups'), orderBy('createdAt', 'desc'), limit(30))),
            ]);
            setUsersList(uSnap.docs.map((d) => d.data() as UserAccount));
            setBackups(bSnap.docs.map((d) => d.data() as BackupMetadata));
          } catch {
            // ignore non-critical admin fetch errors
          }
        }

        setSettings(mergedSettings);
        setProducts(loadedProducts);
        setCustomers(loadedCustomers);
        setSuppliers(loadedSuppliers);
        setSales(loadedSales);
        setPurchases(loadedPurchases);
        setPayments(loadedPayments);
        setExpenses(loadedExpenses);
        setStockLedger(loadedLedger);
        setAuditLogs(loadedAudit);

        await saveOfflineCache('erp_snapshot', {
          settings: mergedSettings,
          products: loadedProducts,
          customers: loadedCustomers,
          suppliers: loadedSuppliers,
          sales: loadedSales,
          purchases: loadedPurchases,
          payments: loadedPayments,
          expenses: loadedExpenses,
          stockLedger: loadedLedger,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load business data';
        setDataError(message);
      } finally {
        setLoadingData(false);
      }
    },
    [writeSeedDemoDataInternal]
  );

  // Auth listener & user bootstrap
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setUserAccount(null);
        setAuthReady(true);
        return;
      }

      try {
        const cachedProfile = await loadOfflineCache<UserAccount>(`user_${user.uid}`);
        if (!navigator.onLine && cachedProfile) {
          setUserAccount(cachedProfile);
          setAuthReady(true);
          await loadAllFromFirestore(user, cachedProfile);
          return;
        }

        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);
        let account: UserAccount;

        if (!userSnap.exists()) {
          const isOwner = user.email === OWNER_EMAIL;
          account = {
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || user.email?.split('@')[0] || 'Staff Member',
            role: isOwner ? 'Super Admin' : 'Viewer',
            active: true,
          };
          await setDoc(userRef, {
            ...account,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (isOwner) {
            await setDoc(doc(db, 'admins', user.uid), {
              uid: user.uid,
              email: user.email || OWNER_EMAIL,
              grantedBy: user.uid,
              createdAt: serverTimestamp(),
            });
          }
        } else {
          account = userSnap.data() as UserAccount;
          if (user.email === OWNER_EMAIL && account.role !== 'Super Admin') {
            account = { ...account, role: 'Super Admin', active: true };
            await setDoc(
              userRef,
              { ...account, updatedAt: serverTimestamp() },
              { merge: true }
            );
            await setDoc(doc(db, 'admins', user.uid), {
              uid: user.uid,
              email: user.email || OWNER_EMAIL,
              grantedBy: user.uid,
              createdAt: serverTimestamp(),
            });
          }
        }

        await saveOfflineCache(`user_${user.uid}`, account);
        setUserAccount(account);
        setAuthReady(true);
        await loadAllFromFirestore(user, account);
      } catch (err) {
        console.error('Auth bootstrap error:', err);
        setDataError(err instanceof Error ? err.message : 'Authentication initialization error');
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, [loadAllFromFirestore]);

  const refreshAllData = useCallback(async () => {
    if (firebaseUser && userAccount) {
      await loadAllFromFirestore(firebaseUser, userAccount);
    }
  }, [firebaseUser, userAccount, loadAllFromFirestore]);

  // Poll pending offline queue count
  const refreshQueueCount = useCallback(async () => {
    const ops = await getPendingOfflineOps();
    setPendingOfflineCount(ops.length);
  }, []);

  useEffect(() => {
    refreshQueueCount();
  }, [refreshQueueCount]);

  const signIn = useCallback(async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Sign-in failed');
    }
  }, [notify]);

  const signOutUser = useCallback(async () => {
    await logOut();
    setUserAccount(null);
  }, []);

  // ---------- CORE TRANSACTIONS ----------

  const createSale = useCallback(
    async (input: {
      customerId: string;
      items: LineItem[];
      discount: number;
      taxRate: number;
      isGst: boolean;
      receivedAmount: number;
      paymentMethod: PaymentMethod;
      notes?: string;
      saleDate: string;
      customFields?: Record<string, string | number | boolean>;
      clientRequestId?: string;
    }): Promise<SaleInvoice> => {
      if (!firebaseUser || !userAccount) throw new Error('Not authenticated');
      const reqId = input.clientRequestId || makeId('req');

      // Prevent duplicate submission
      const duplicate = sales.find((s) => s.clientRequestId === reqId);
      if (duplicate) return duplicate;

      const customer = customers.find((c) => c.id === input.customerId);
      if (!customer) throw new Error('Please select a valid customer.');
      if (!input.items.length) throw new Error('Add at least one material line item.');

      // Stock safety check
      for (const item of input.items) {
        const prod = products.find((p) => p.id === item.productId);
        if (!prod) throw new Error(`Product ${item.productName} not found.`);
        if (!settings.business.allowNegativeStock && prod.currentStock < item.qty) {
          throw new Error(
            `Insufficient stock for ${prod.name}: available ${prod.currentStock} ${prod.unit}, requested ${item.qty}.`
          );
        }
      }

      const subtotal = Math.round(input.items.reduce((sum, i) => sum + i.total, 0));
      const discount = Math.max(0, Math.round(input.discount || 0));
      const taxable = Math.max(0, subtotal - discount);
      const taxAmount = input.isGst ? Math.round((taxable * (input.taxRate || 0)) / 100) : 0;
      const totalAmount = taxable + taxAmount;
      const receivedAmount = Math.min(totalAmount, Math.max(0, Math.round(input.receivedAmount || 0)));
      const dueAmount = Math.max(0, totalAmount - receivedAmount);
      const paymentStatus: SaleInvoice['paymentStatus'] =
        dueAmount === 0 ? 'Paid' : receivedAmount > 0 ? 'Partial' : 'Credit Due';

      const seq = settings.invoice.nextSequence || 90;
      const invoiceNo = `${settings.invoice.numberPrefix || 'INV-2026-'}${String(seq).padStart(3, '0')}`;
      const saleId = makeId('sale');

      let totalCogs = 0;
      const productUpdates: { product: Product; nextStock: number; nextFifo: Product['fifoLayers']; unitCost: number; qty: number }[] = [];

      for (const item of input.items) {
        const prod = products.find((p) => p.id === item.productId)!;
        const { totalCogs: itemCogs, unitCost, nextFifoLayers } = computeSaleUnitCogs(
          prod,
          item.qty,
          settings.business.costingMethod
        );
        totalCogs += itemCogs;
        productUpdates.push({
          product: prod,
          nextStock: Number((prod.currentStock - item.qty).toFixed(3)),
          nextFifo: nextFifoLayers,
          unitCost,
          qty: item.qty,
        });
      }

      const itemsSummary = input.items
        .map((i) => `${i.qty} ${i.unit} ${i.productName}`)
        .join(', ')
        .slice(0, 280);

      const newSale: SaleInvoice = cleanObj({
        id: saleId,
        invoiceNo,
        clientRequestId: reqId,
        customerId: customer.id,
        customerName: customer.name,
        customerMobile: customer.mobile,
        customerArea: customer.area || '',
        items: input.items,
        itemsSummary,
        subtotal,
        discount,
        taxRate: input.isGst ? input.taxRate : 0,
        taxAmount,
        totalAmount,
        cogsAmount: Math.round(totalCogs),
        receivedAmount,
        dueAmount,
        paymentMethod: input.paymentMethod,
        paymentStatus,
        isGst: input.isGst,
        notes: input.notes || '',
        customFields: input.customFields || {},
        returnsTotal: 0,
        status: 'completed' as const,
        saleDate: input.saleDate,
        isDemo: false,
        createdBy: firebaseUser.uid,
        createdByName: userAccount.displayName,
      });

      // Offline handling
      if (!navigator.onLine) {
        const qItem: OfflineQueueItem = {
          id: makeId('q'),
          clientRequestId: reqId,
          kind: 'sale',
          payload: { ...input, clientRequestId: reqId },
          createdAtIso: new Date().toISOString(),
          summary: `${invoiceNo} · ${customer.name} · ₹${totalAmount}`,
        };
        await enqueueOfflineOp(qItem);
        await refreshQueueCount();
        // Optimistically update local state
        setSales((prev) => [newSale, ...prev]);
        setProducts((prev) =>
          prev.map((p) => {
            const u = productUpdates.find((x) => x.product.id === p.id);
            return u ? { ...p, currentStock: u.nextStock, fifoLayers: u.nextFifo } : p;
          })
        );
        setCustomers((prev) =>
          prev.map((c) =>
            c.id === customer.id
              ? {
                  ...c,
                  totalSales: c.totalSales + totalAmount,
                  totalPayments: c.totalPayments + receivedAmount,
                  outstandingDue: c.outstandingDue + dueAmount,
                  lastActiveDate: input.saleDate,
                }
              : c
          )
        );
        notify('info', `Saved offline (${invoiceNo}). Will sync automatically when internet returns.`);
        return newSale;
      }

      const batch = writeBatch(db);
      batch.set(
        doc(db, 'sales', saleId),
        cleanObj({ ...newSale, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
      );

      for (const u of productUpdates) {
        batch.update(doc(db, 'products', u.product.id), {
          currentStock: u.nextStock,
          fifoLayers: u.nextFifo,
          updatedAt: serverTimestamp(),
        });
        const ledId = makeId('led');
        batch.set(
          doc(db, 'stockLedger', ledId),
          cleanObj({
            id: ledId,
            productId: u.product.id,
            productName: u.product.name,
            unit: u.product.unit,
            type: 'sale',
            delta: -u.qty,
            balanceAfter: u.nextStock,
            unitCost: u.unitCost,
            referenceId: saleId,
            referenceCode: invoiceNo,
            note: `${invoiceNo} ${customer.name}`,
            performedBy: firebaseUser.uid,
            performedByName: userAccount.displayName,
            isDemo: false,
            createdAt: serverTimestamp(),
          })
        );
      }

      batch.update(doc(db, 'customers', customer.id), {
        totalSales: customer.totalSales + totalAmount,
        totalPayments: customer.totalPayments + receivedAmount,
        outstandingDue: customer.outstandingDue + dueAmount,
        lastActiveDate: input.saleDate,
        updatedAt: serverTimestamp(),
      });

      if (receivedAmount > 0) {
        const payId = makeId('pay');
        batch.set(
          doc(db, 'payments', payId),
          cleanObj({
            id: payId,
            clientRequestId: `${reqId}_pay`,
            partyType: 'customer',
            partyId: customer.id,
            partyName: customer.name,
            referenceId: saleId,
            referenceNo: invoiceNo,
            paymentType: 'sale_payment',
            amount: receivedAmount,
            method: input.paymentMethod,
            note: `Counter payment on ${invoiceNo}`,
            paymentDate: input.saleDate,
            isDemo: false,
            createdBy: firebaseUser.uid,
            createdByName: userAccount.displayName,
            createdAt: serverTimestamp(),
          })
        );
      }

      if (isAdminUser) {
        const nextInvoiceSettings = { ...settings.invoice, nextSequence: seq + 1 };
        batch.set(doc(db, 'settings', 'invoice'), {
          id: 'invoice',
          payload: nextInvoiceSettings,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      await appendAudit('CREATE_SALE', 'Sales', `Created ${invoiceNo} for ${customer.name} (₹${totalAmount})`, saleId);
      await refreshAllData();
      return newSale;
    },
    [firebaseUser, userAccount, sales, customers, products, settings, isAdminUser, refreshQueueCount, notify, appendAudit, refreshAllData]
  );

  const updateSaleInvoice = useCallback(
    async (
      saleId: string,
      updates: {
        items?: LineItem[];
        discount?: number;
        taxRate?: number;
        isGst?: boolean;
        receivedAmount?: number;
        notes?: string;
        status?: 'completed' | 'returned' | 'cancelled';
      }
    ) => {
      if (!firebaseUser || !can('editSale')) throw new Error('Permission denied: cannot edit invoices.');
      const existingSale = sales.find((s) => s.id === saleId);
      if (!existingSale) throw new Error('Invoice not found.');

      const nextItems = updates.items ?? existingSale.items;
      const subtotal = Math.round(nextItems.reduce((s, i) => s + i.total, 0));
      const discount = updates.discount ?? existingSale.discount ?? 0;
      const isGst = updates.isGst ?? existingSale.isGst ?? false;
      const taxRate = isGst ? (updates.taxRate ?? existingSale.taxRate ?? 0) : 0;
      const taxable = Math.max(0, subtotal - discount);
      const taxAmount = isGst ? Math.round((taxable * taxRate) / 100) : 0;
      const totalAmount = taxable + taxAmount;
      const receivedAmount = updates.receivedAmount ?? existingSale.receivedAmount;
      const dueAmount = Math.max(0, totalAmount - (existingSale.returnsTotal || 0) - receivedAmount);
      const paymentStatus: SaleInvoice['paymentStatus'] =
        dueAmount === 0 ? 'Paid' : receivedAmount > 0 ? 'Partial' : 'Credit Due';

      await setDoc(
        doc(db, 'sales', saleId),
        cleanObj({
          ...existingSale,
          items: nextItems,
          itemsSummary: nextItems.map((i) => `${i.qty} ${i.unit} ${i.productName}`).join(', ').slice(0, 280),
          subtotal,
          discount,
          isGst,
          taxRate,
          taxAmount,
          totalAmount,
          receivedAmount,
          dueAmount,
          paymentStatus,
          notes: updates.notes ?? existingSale.notes ?? '',
          status: updates.status ?? existingSale.status,
          updatedAt: serverTimestamp(),
        }),
        { merge: true }
      );
      await appendAudit('UPDATE_SALE', 'Sales', `Updated invoice ${existingSale.invoiceNo}`, saleId);
      await refreshAllData();
      notify('success', `Invoice ${existingSale.invoiceNo} updated.`);
    },
    [firebaseUser, can, sales, appendAudit, refreshAllData, notify]
  );

  const processSaleReturn = useCallback(
    async (saleId: string, returnAmount: number, note: string) => {
      if (!firebaseUser || !userAccount || !can('processReturn')) {
        throw new Error('Permission denied: cannot process sales returns.');
      }
      const sale = sales.find((s) => s.id === saleId);
      if (!sale) throw new Error('Invoice not found.');
      const safeReturn = Math.min(sale.totalAmount - (sale.returnsTotal || 0), Math.max(1, Math.round(returnAmount)));

      const batch = writeBatch(db);
      const nextReturns = (sale.returnsTotal || 0) + safeReturn;
      const nextDue = Math.max(0, sale.totalAmount - nextReturns - sale.receivedAmount);
      const nextPayStatus: SaleInvoice['paymentStatus'] =
        nextDue === 0 ? 'Paid' : sale.receivedAmount > 0 ? 'Partial' : 'Credit Due';

      batch.update(doc(db, 'sales', saleId), {
        returnsTotal: nextReturns,
        dueAmount: nextDue,
        paymentStatus: nextPayStatus,
        status: nextReturns >= sale.totalAmount ? 'returned' : sale.status,
        updatedAt: serverTimestamp(),
      });

      const cust = customers.find((c) => c.id === sale.customerId);
      if (cust) {
        batch.update(doc(db, 'customers', cust.id), {
          outstandingDue: Math.max(0, cust.outstandingDue - Math.min(sale.dueAmount, safeReturn)),
          updatedAt: serverTimestamp(),
        });
      }

      // Restore proportional stock on full return
      if (nextReturns >= sale.totalAmount) {
        for (const item of sale.items) {
          const prod = products.find((p) => p.id === item.productId);
          if (prod) {
            const nextStock = prod.currentStock + item.qty;
            batch.update(doc(db, 'products', prod.id), {
              currentStock: nextStock,
              updatedAt: serverTimestamp(),
            });
            const ledId = makeId('led');
            batch.set(
              doc(db, 'stockLedger', ledId),
              cleanObj({
                id: ledId,
                productId: prod.id,
                productName: prod.name,
                unit: prod.unit,
                type: 'sale_return',
                delta: item.qty,
                balanceAfter: nextStock,
                unitCost: prod.avgCost,
                referenceId: saleId,
                referenceCode: sale.invoiceNo,
                note: note || `Sales return on ${sale.invoiceNo}`,
                performedBy: firebaseUser.uid,
                performedByName: userAccount.displayName,
                createdAt: serverTimestamp(),
              })
            );
          }
        }
      }

      await batch.commit();
      await appendAudit('SALE_RETURN', 'Sales', `Recorded return ₹${safeReturn} on ${sale.invoiceNo}`, saleId);
      await refreshAllData();
      notify('success', `Sales return of ₹${safeReturn} recorded.`);
    },
    [firebaseUser, userAccount, can, sales, customers, products, appendAudit, refreshAllData, notify]
  );

  const createPurchase = useCallback(
    async (input: {
      supplierId: string;
      billNo: string;
      items: LineItem[];
      discount: number;
      taxAmount: number;
      paidAmount: number;
      paymentMethod: string;
      purchaseDate: string;
      attachmentName?: string;
      notes?: string;
      customFields?: Record<string, string | number | boolean>;
    }): Promise<PurchaseBill> => {
      if (!firebaseUser || !userAccount) throw new Error('Not authenticated');
      const supplier = suppliers.find((s) => s.id === input.supplierId);
      if (!supplier) throw new Error('Please select a supplier.');
      if (!input.items.length) throw new Error('Add at least one purchased material.');

      const subtotal = Math.round(input.items.reduce((sum, i) => sum + i.total, 0));
      const discount = Math.max(0, Math.round(input.discount || 0));
      const taxAmount = Math.max(0, Math.round(input.taxAmount || 0));
      const totalAmount = Math.max(0, subtotal - discount + taxAmount);
      const paidAmount = Math.min(totalAmount, Math.max(0, Math.round(input.paidAmount || 0)));
      const dueAmount = Math.max(0, totalAmount - paidAmount);
      const paymentStatus: PurchaseBill['paymentStatus'] =
        dueAmount === 0 ? 'Paid' : paidAmount > 0 ? 'Partial' : 'Credit Due';

      const purId = makeId('pur');
      const billNo = input.billNo.trim() || `PUR-${Date.now().toString().slice(-5)}`;
      const itemsSummary = input.items.map((i) => `${i.qty} ${i.unit} ${i.productName}`).join(', ').slice(0, 280);

      const newPur: PurchaseBill = cleanObj({
        id: purId,
        billNo,
        clientRequestId: makeId('preq'),
        supplierId: supplier.id,
        supplierName: supplier.name,
        items: input.items,
        itemsSummary,
        subtotal,
        discount,
        taxAmount,
        totalAmount,
        paidAmount,
        dueAmount,
        paymentMethod: input.paymentMethod,
        paymentStatus,
        purchaseDate: input.purchaseDate,
        attachmentName: input.attachmentName || '',
        notes: input.notes || '',
        customFields: input.customFields || {},
        returnsTotal: 0,
        status: 'completed' as const,
        isDemo: false,
        createdBy: firebaseUser.uid,
        createdByName: userAccount.displayName,
      });

      const batch = writeBatch(db);
      batch.set(
        doc(db, 'purchases', purId),
        cleanObj({ ...newPur, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
      );

      for (const item of input.items) {
        const prod = products.find((p) => p.id === item.productId);
        if (!prod) continue;
        const nextStock = Number((prod.currentStock + item.qty).toFixed(3));
        const nextAvgCost = computeWeightedAvgOnPurchase(prod.currentStock, prod.avgCost, item.qty, item.rate);
        const nextFifo = [
          ...(prod.fifoLayers || []),
          { batchId: purId, date: input.purchaseDate, qtyRemaining: item.qty, unitCost: item.rate },
        ].slice(-80);

        batch.update(doc(db, 'products', prod.id), {
          currentStock: nextStock,
          avgCost: nextAvgCost,
          purchasePrice: item.rate,
          fifoLayers: nextFifo,
          updatedAt: serverTimestamp(),
        });

        const ledId = makeId('led');
        batch.set(
          doc(db, 'stockLedger', ledId),
          cleanObj({
            id: ledId,
            productId: prod.id,
            productName: prod.name,
            unit: prod.unit,
            type: 'purchase',
            delta: item.qty,
            balanceAfter: nextStock,
            unitCost: item.rate,
            referenceId: purId,
            referenceCode: billNo,
            note: `Purchase from ${supplier.name} (${billNo})`,
            performedBy: firebaseUser.uid,
            performedByName: userAccount.displayName,
            isDemo: false,
            createdAt: serverTimestamp(),
          })
        );
      }

      batch.update(doc(db, 'suppliers', supplier.id), {
        totalPurchases: supplier.totalPurchases + totalAmount,
        totalPayments: supplier.totalPayments + paidAmount,
        outstandingDue: supplier.outstandingDue + dueAmount,
        updatedAt: serverTimestamp(),
      });

      if (paidAmount > 0) {
        const payId = makeId('pay');
        batch.set(
          doc(db, 'payments', payId),
          cleanObj({
            id: payId,
            partyType: 'supplier',
            partyId: supplier.id,
            partyName: supplier.name,
            referenceId: purId,
            referenceNo: billNo,
            paymentType: 'purchase_payment',
            amount: paidAmount,
            method: input.paymentMethod,
            note: `Payment on purchase ${billNo}`,
            paymentDate: input.purchaseDate,
            isDemo: false,
            createdBy: firebaseUser.uid,
            createdByName: userAccount.displayName,
            createdAt: serverTimestamp(),
          })
        );
      }

      await batch.commit();
      await appendAudit('CREATE_PURCHASE', 'Purchases', `Recorded purchase ${billNo} from ${supplier.name} (₹${totalAmount})`, purId);
      await refreshAllData();
      notify('success', `Purchase ${billNo} saved and stock updated.`);
      return newPur;
    },
    [firebaseUser, userAccount, suppliers, products, appendAudit, refreshAllData, notify]
  );

  const processPurchaseReturn = useCallback(
    async (purchaseId: string, returnAmount: number, note: string) => {
      if (!firebaseUser || !userAccount || !can('processReturn')) {
        throw new Error('Permission denied: cannot process purchase return.');
      }
      const pur = purchases.find((p) => p.id === purchaseId);
      if (!pur) throw new Error('Purchase bill not found.');
      const safeReturn = Math.min(pur.totalAmount - (pur.returnsTotal || 0), Math.max(1, Math.round(returnAmount)));

      const batch = writeBatch(db);
      const nextReturns = (pur.returnsTotal || 0) + safeReturn;
      const nextDue = Math.max(0, pur.totalAmount - nextReturns - pur.paidAmount);
      batch.update(doc(db, 'purchases', purchaseId), {
        returnsTotal: nextReturns,
        dueAmount: nextDue,
        paymentStatus: nextDue === 0 ? 'Paid' : pur.paidAmount > 0 ? 'Partial' : 'Credit Due',
        status: nextReturns >= pur.totalAmount ? 'returned' : pur.status,
        updatedAt: serverTimestamp(),
      });

      const sup = suppliers.find((s) => s.id === pur.supplierId);
      if (sup) {
        batch.update(doc(db, 'suppliers', sup.id), {
          outstandingDue: Math.max(0, sup.outstandingDue - Math.min(pur.dueAmount, safeReturn)),
          updatedAt: serverTimestamp(),
        });
      }

      if (nextReturns >= pur.totalAmount) {
        for (const item of pur.items) {
          const prod = products.find((p) => p.id === item.productId);
          if (prod) {
            const nextStock = Math.max(0, prod.currentStock - item.qty);
            batch.update(doc(db, 'products', prod.id), {
              currentStock: nextStock,
              updatedAt: serverTimestamp(),
            });
            const ledId = makeId('led');
            batch.set(
              doc(db, 'stockLedger', ledId),
              cleanObj({
                id: ledId,
                productId: prod.id,
                productName: prod.name,
                unit: prod.unit,
                type: 'purchase_return',
                delta: -item.qty,
                balanceAfter: nextStock,
                unitCost: item.rate,
                referenceId: purchaseId,
                referenceCode: pur.billNo,
                note: note || `Purchase return on ${pur.billNo}`,
                performedBy: firebaseUser.uid,
                performedByName: userAccount.displayName,
                createdAt: serverTimestamp(),
              })
            );
          }
        }
      }

      await batch.commit();
      await appendAudit('PURCHASE_RETURN', 'Purchases', `Purchase return ₹${safeReturn} on ${pur.billNo}`, purchaseId);
      await refreshAllData();
      notify('success', `Purchase return of ₹${safeReturn} recorded.`);
    },
    [firebaseUser, userAccount, can, purchases, suppliers, products, appendAudit, refreshAllData, notify]
  );

  const recordCustomerPayment = useCallback(
    async (input: {
      customerId: string;
      amount: number;
      method: string;
      paymentType: 'due_collection' | 'advance' | 'refund';
      invoiceId?: string;
      note?: string;
      paymentDate: string;
      clientRequestId?: string;
    }) => {
      if (!firebaseUser || !userAccount) throw new Error('Not authenticated');
      const reqId = input.clientRequestId || makeId('cpay');
      if (payments.some((p) => p.clientRequestId === reqId)) {
        return; // Prevent duplicate payment records
      }

      const cust = customers.find((c) => c.id === input.customerId);
      if (!cust) throw new Error('Customer not found.');
      const amount = Math.max(1, Math.round(input.amount));

      if (!navigator.onLine) {
        await enqueueOfflineOp({
          id: makeId('q'),
          clientRequestId: reqId,
          kind: 'customer_payment',
          payload: { ...input, clientRequestId: reqId },
          createdAtIso: new Date().toISOString(),
          summary: `Khata Receipt · ${cust.name} · ₹${amount}`,
        });
        await refreshQueueCount();
        setCustomers((prev) =>
          prev.map((c) =>
            c.id === cust.id
              ? {
                  ...c,
                  totalPayments: c.totalPayments + amount,
                  outstandingDue: Math.max(0, c.outstandingDue - amount),
                  lastActiveDate: input.paymentDate,
                }
              : c
          )
        );
        notify('info', `Receipt saved offline for ${cust.name}. Will sync when online.`);
        return;
      }

      const batch = writeBatch(db);
      const payId = makeId('pay');
      const linkedInvoice = input.invoiceId ? sales.find((s) => s.id === input.invoiceId) : undefined;

      batch.set(
        doc(db, 'payments', payId),
        cleanObj({
          id: payId,
          clientRequestId: reqId,
          partyType: 'customer',
          partyId: cust.id,
          partyName: cust.name,
          referenceId: linkedInvoice?.id || '',
          referenceNo: linkedInvoice?.invoiceNo || '',
          paymentType: input.paymentType,
          amount,
          method: input.method,
          note: input.note || 'Khata receipt collection',
          paymentDate: input.paymentDate,
          isDemo: false,
          createdBy: firebaseUser.uid,
          createdByName: userAccount.displayName,
          createdAt: serverTimestamp(),
        })
      );

      let nextDue = cust.outstandingDue;
      let nextAdvance = cust.advanceBalance || 0;
      if (input.paymentType === 'refund') {
        nextDue = cust.outstandingDue + amount;
      } else {
        if (amount <= cust.outstandingDue) {
          nextDue = cust.outstandingDue - amount;
        } else {
          nextAdvance = nextAdvance + (amount - cust.outstandingDue);
          nextDue = 0;
        }
      }

      batch.update(doc(db, 'customers', cust.id), {
        totalPayments: cust.totalPayments + (input.paymentType === 'refund' ? 0 : amount),
        outstandingDue: nextDue,
        advanceBalance: nextAdvance,
        lastActiveDate: input.paymentDate,
        updatedAt: serverTimestamp(),
      });

      if (linkedInvoice && input.paymentType === 'due_collection') {
        const applied = Math.min(linkedInvoice.dueAmount, amount);
        const newRec = linkedInvoice.receivedAmount + applied;
        const newInvDue = Math.max(0, linkedInvoice.dueAmount - applied);
        batch.update(doc(db, 'sales', linkedInvoice.id), {
          receivedAmount: newRec,
          dueAmount: newInvDue,
          paymentStatus: newInvDue === 0 ? 'Paid' : 'Partial',
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      await appendAudit('CUSTOMER_PAYMENT', 'Payments', `Collected ₹${amount} (${input.method}) from ${cust.name}`, payId);
      await refreshAllData();
      notify('success', `Saved ₹${amount} receipt for ${cust.name}.`);
    },
    [firebaseUser, userAccount, payments, customers, sales, refreshQueueCount, notify, appendAudit, refreshAllData]
  );

  const recordSupplierPayment = useCallback(
    async (input: {
      supplierId: string;
      amount: number;
      method: string;
      paymentType: 'purchase_payment' | 'advance' | 'refund';
      purchaseId?: string;
      note?: string;
      paymentDate: string;
    }) => {
      if (!firebaseUser || !userAccount) throw new Error('Not authenticated');
      const sup = suppliers.find((s) => s.id === input.supplierId);
      if (!sup) throw new Error('Supplier not found.');
      const amount = Math.max(1, Math.round(input.amount));

      const batch = writeBatch(db);
      const payId = makeId('pay');
      const linkedPur = input.purchaseId ? purchases.find((p) => p.id === input.purchaseId) : undefined;

      batch.set(
        doc(db, 'payments', payId),
        cleanObj({
          id: payId,
          clientRequestId: makeId('spay'),
          partyType: 'supplier',
          partyId: sup.id,
          partyName: sup.name,
          referenceId: linkedPur?.id || '',
          referenceNo: linkedPur?.billNo || '',
          paymentType: input.paymentType,
          amount,
          method: input.method,
          note: input.note || 'Supplier settlement',
          paymentDate: input.paymentDate,
          isDemo: false,
          createdBy: firebaseUser.uid,
          createdByName: userAccount.displayName,
          createdAt: serverTimestamp(),
        })
      );

      let nextDue = sup.outstandingDue;
      let nextAdv = sup.advanceBalance || 0;
      if (amount <= sup.outstandingDue) {
        nextDue = sup.outstandingDue - amount;
      } else {
        nextAdv += amount - sup.outstandingDue;
        nextDue = 0;
      }

      batch.update(doc(db, 'suppliers', sup.id), {
        totalPayments: sup.totalPayments + amount,
        outstandingDue: nextDue,
        advanceBalance: nextAdv,
        updatedAt: serverTimestamp(),
      });

      if (linkedPur) {
        const applied = Math.min(linkedPur.dueAmount, amount);
        const nextPaid = linkedPur.paidAmount + applied;
        const nextPurDue = Math.max(0, linkedPur.dueAmount - applied);
        batch.update(doc(db, 'purchases', linkedPur.id), {
          paidAmount: nextPaid,
          dueAmount: nextPurDue,
          paymentStatus: nextPurDue === 0 ? 'Paid' : 'Partial',
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      await appendAudit('SUPPLIER_PAYMENT', 'Payments', `Paid ₹${amount} to ${sup.name}`, payId);
      await refreshAllData();
      notify('success', `Recorded ₹${amount} supplier payment to ${sup.name}.`);
    },
    [firebaseUser, userAccount, suppliers, purchases, appendAudit, refreshAllData, notify]
  );

  const adjustStock = useCallback(
    async (productId: string, delta: number, note: string) => {
      if (!firebaseUser || !userAccount || !can('adjustStock')) {
        throw new Error('Permission denied: cannot adjust warehouse stock.');
      }
      if (!delta || !Number.isFinite(delta)) throw new Error('Enter a non-zero quantity change.');
      const prod = products.find((p) => p.id === productId);
      if (!prod) throw new Error('Product not found.');

      const nextStock = Number((prod.currentStock + delta).toFixed(3));
      if (!settings.business.allowNegativeStock && nextStock < 0) {
        throw new Error(`Stock cannot go negative for ${prod.name}. Enable negative stock in Settings if intentional.`);
      }

      const batch = writeBatch(db);
      batch.update(doc(db, 'products', prod.id), {
        currentStock: nextStock,
        updatedAt: serverTimestamp(),
      });
      const ledId = makeId('led');
      batch.set(
        doc(db, 'stockLedger', ledId),
        cleanObj({
          id: ledId,
          productId: prod.id,
          productName: prod.name,
          unit: prod.unit,
          type: 'adjustment',
          delta,
          balanceAfter: nextStock,
          unitCost: prod.avgCost,
          note: note.trim() || 'Manual warehouse stock adjustment',
          performedBy: firebaseUser.uid,
          performedByName: userAccount.displayName,
          isDemo: false,
          createdAt: serverTimestamp(),
        })
      );
      await batch.commit();
      await appendAudit('ADJUST_STOCK', 'Inventory', `Adjusted ${prod.name} by ${delta > 0 ? '+' : ''}${delta} ${prod.unit}`, prod.id);
      await refreshAllData();
      notify('success', `Stock updated: ${prod.name} is now ${nextStock} ${prod.unit}.`);
    },
    [firebaseUser, userAccount, can, products, settings.business.allowNegativeStock, appendAudit, refreshAllData, notify]
  );

  const saveProduct = useCallback(
    async (input: Partial<Product> & { id?: string }): Promise<Product> => {
      if (!firebaseUser || !userAccount || !can('manageProducts')) {
        throw new Error('Permission denied: cannot manage products.');
      }
      const isNew = !input.id;
      const id = input.id || makeId('prod');
      const existing = products.find((p) => p.id === id);

      const stockVal = Number(input.currentStock ?? existing?.currentStock ?? input.openingStock ?? 0);
      const purchasePrice = Number(input.purchasePrice ?? existing?.purchasePrice ?? 0);
      const product: Product = cleanObj({
        id,
        name: (input.name || 'Unnamed Material').trim(),
        imageUrl: input.imageUrl ?? existing?.imageUrl ?? '',
        code: (input.code || `SKU-${Date.now().toString().slice(-4)}`).trim(),
        barcode: input.barcode ?? existing?.barcode ?? '',
        category: input.category || 'Other Materials',
        brand: input.brand ?? existing?.brand ?? '',
        purchasePrice,
        avgCost: existing ? existing.avgCost : purchasePrice,
        sellingPrice: Number(input.sellingPrice ?? existing?.sellingPrice ?? 0),
        wholesalePrice: Number(input.wholesalePrice ?? input.sellingPrice ?? 0),
        retailPrice: Number(input.retailPrice ?? input.sellingPrice ?? 0),
        unit: input.unit || 'Bag',
        openingStock: Number(input.openingStock ?? existing?.openingStock ?? stockVal),
        currentStock: stockVal,
        reservedStock: Number(input.reservedStock ?? existing?.reservedStock ?? 0),
        minStock: Number(input.minStock ?? existing?.minStock ?? 10),
        maxStock: Number(input.maxStock ?? existing?.maxStock ?? 500),
        description: input.description ?? existing?.description ?? '',
        supplierId: input.supplierId ?? existing?.supplierId ?? '',
        supplierName: input.supplierName ?? existing?.supplierName ?? '',
        taxRate: Number(input.taxRate ?? existing?.taxRate ?? settings.business.defaultGstRate),
        status: input.status || existing?.status || 'active',
        customFields: input.customFields ?? existing?.customFields ?? {},
        fifoLayers: existing?.fifoLayers ?? (stockVal > 0 ? [{ batchId: 'init', date: new Date().toISOString().slice(0, 10), qtyRemaining: stockVal, unitCost: purchasePrice }] : []),
        isDemo: false,
        createdBy: existing?.createdBy || firebaseUser.uid,
      });

      const batch = writeBatch(db);
      if (isNew) {
        batch.set(doc(db, 'products', id), cleanObj({ ...product, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
        if (stockVal > 0) {
          const ledId = makeId('led');
          batch.set(
            doc(db, 'stockLedger', ledId),
            cleanObj({
              id: ledId,
              productId: id,
              productName: product.name,
              unit: product.unit,
              type: 'opening',
              delta: stockVal,
              balanceAfter: stockVal,
              unitCost: purchasePrice,
              note: 'Opening stock balance',
              performedBy: firebaseUser.uid,
              performedByName: userAccount.displayName,
              isDemo: false,
              createdAt: serverTimestamp(),
            })
          );
        }
      } else {
        batch.set(
          doc(db, 'products', id),
          cleanObj({ ...product, createdAt: existing?.createdAt || serverTimestamp(), updatedAt: serverTimestamp() }),
          { merge: true }
        );
      }

      await batch.commit();
      await appendAudit(isNew ? 'CREATE_PRODUCT' : 'UPDATE_PRODUCT', 'Inventory', `${isNew ? 'Added' : 'Updated'} ${product.name}`, id);
      await refreshAllData();
      notify('success', `${product.name} saved.`);
      return product;
    },
    [firebaseUser, userAccount, can, products, settings.business.defaultGstRate, appendAudit, refreshAllData, notify]
  );

  const deleteProduct = useCallback(
    async (productId: string) => {
      if (!can('deleteRecords')) throw new Error('Permission denied: cannot delete products.');
      await deleteDoc(doc(db, 'products', productId));
      await appendAudit('DELETE_PRODUCT', 'Inventory', `Deleted product ${productId}`, productId);
      await refreshAllData();
      notify('success', 'Product deleted.');
    },
    [can, appendAudit, refreshAllData, notify]
  );

  const duplicateProduct = useCallback(
    async (product: Product): Promise<Product> => {
      return saveProduct({
        ...product,
        id: undefined,
        name: `${product.name} (Copy)`,
        code: `${product.code}-COPY`,
        openingStock: 0,
        currentStock: 0,
      });
    },
    [saveProduct]
  );

  const importProductsBulk = useCallback(
    async (rows: Partial<Product>[]): Promise<number> => {
      if (!firebaseUser || !can('manageProducts')) throw new Error('Permission denied.');
      const batch = writeBatch(db);
      let count = 0;
      for (const r of rows.slice(0, 100)) {
        if (!r.name) continue;
        const id = makeId('prod');
        const stock = Number(r.currentStock ?? r.openingStock ?? 0);
        const purchase = Number(r.purchasePrice ?? 0);
        const prod: Product = cleanObj({
          id,
          name: String(r.name).trim(),
          code: String(r.code || `IMP-${count + 1}`).trim(),
          category: String(r.category || 'Other Materials'),
          brand: String(r.brand || ''),
          purchasePrice: purchase,
          avgCost: purchase,
          sellingPrice: Number(r.sellingPrice ?? purchase * 1.1),
          unit: String(r.unit || 'Piece'),
          openingStock: stock,
          currentStock: stock,
          minStock: Number(r.minStock ?? 10),
          status: 'active' as const,
          isDemo: false,
          createdBy: firebaseUser.uid,
        });
        batch.set(doc(db, 'products', id), cleanObj({ ...prod, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
        count++;
      }
      await batch.commit();
      await appendAudit('IMPORT_PRODUCTS', 'Inventory', `Imported ${count} products`);
      await refreshAllData();
      notify('success', `Imported ${count} products.`);
      return count;
    },
    [firebaseUser, can, appendAudit, refreshAllData, notify]
  );

  const saveCustomer = useCallback(
    async (input: Partial<Customer> & { id?: string }): Promise<Customer> => {
      if (!firebaseUser || !can('manageCustomers')) throw new Error('Permission denied.');
      const isNew = !input.id;
      const id = input.id || makeId('cust');
      const existing = customers.find((c) => c.id === id);
      const prevBal = Number(input.previousBalance ?? existing?.previousBalance ?? 0);
      const customer: Customer = cleanObj({
        id,
        customerCode: input.customerCode || existing?.customerCode || `CUST-${String(customers.length + 1).padStart(3, '0')}`,
        name: (input.name || 'Walk-in Customer').trim(),
        mobile: (input.mobile || '+91 00000 00000').trim(),
        area: input.area ?? existing?.area ?? 'Rampur Bazar',
        address: input.address ?? existing?.address ?? '',
        previousBalance: prevBal,
        totalSales: existing?.totalSales ?? 0,
        totalPayments: existing?.totalPayments ?? 0,
        outstandingDue: existing ? existing.outstandingDue : prevBal,
        advanceBalance: existing?.advanceBalance ?? 0,
        notes: input.notes ?? existing?.notes ?? '',
        customFields: input.customFields ?? existing?.customFields ?? {},
        lastActiveDate: existing?.lastActiveDate ?? new Date().toISOString().slice(0, 10),
        isDemo: false,
        createdBy: existing?.createdBy || firebaseUser.uid,
      });

      await setDoc(
        doc(db, 'customers', id),
        cleanObj({ ...customer, createdAt: existing?.createdAt || serverTimestamp(), updatedAt: serverTimestamp() }),
        { merge: true }
      );
      await appendAudit(isNew ? 'CREATE_CUSTOMER' : 'UPDATE_CUSTOMER', 'Customers', `Saved customer ${customer.name}`, id);
      await refreshAllData();
      notify('success', `Customer ${customer.name} saved.`);
      return customer;
    },
    [firebaseUser, can, customers, appendAudit, refreshAllData, notify]
  );

  const deleteCustomer = useCallback(
    async (customerId: string) => {
      if (!can('deleteRecords')) throw new Error('Permission denied.');
      await deleteDoc(doc(db, 'customers', customerId));
      await appendAudit('DELETE_CUSTOMER', 'Customers', `Deleted customer ${customerId}`, customerId);
      await refreshAllData();
      notify('success', 'Customer deleted.');
    },
    [can, appendAudit, refreshAllData, notify]
  );

  const saveSupplier = useCallback(
    async (input: Partial<Supplier> & { id?: string }): Promise<Supplier> => {
      if (!firebaseUser || !can('manageSuppliers')) throw new Error('Permission denied.');
      const isNew = !input.id;
      const id = input.id || makeId('sup');
      const existing = suppliers.find((s) => s.id === id);
      const supplier: Supplier = cleanObj({
        id,
        supplierCode: input.supplierCode || existing?.supplierCode || `SUP-${String(suppliers.length + 1).padStart(3, '0')}`,
        name: (input.name || 'Supplier').trim(),
        contact: (input.contact || '+91 00000 00000').trim(),
        address: input.address ?? existing?.address ?? '',
        totalPurchases: existing?.totalPurchases ?? 0,
        totalPayments: existing?.totalPayments ?? 0,
        outstandingDue: existing?.outstandingDue ?? 0,
        advanceBalance: existing?.advanceBalance ?? 0,
        notes: input.notes ?? existing?.notes ?? '',
        isDemo: false,
        createdBy: existing?.createdBy || firebaseUser.uid,
      });
      await setDoc(
        doc(db, 'suppliers', id),
        cleanObj({ ...supplier, createdAt: existing?.createdAt || serverTimestamp(), updatedAt: serverTimestamp() }),
        { merge: true }
      );
      await appendAudit(isNew ? 'CREATE_SUPPLIER' : 'UPDATE_SUPPLIER', 'Suppliers', `Saved supplier ${supplier.name}`, id);
      await refreshAllData();
      notify('success', `Supplier ${supplier.name} saved.`);
      return supplier;
    },
    [firebaseUser, can, suppliers, appendAudit, refreshAllData, notify]
  );

  const deleteSupplier = useCallback(
    async (supplierId: string) => {
      if (!can('deleteRecords')) throw new Error('Permission denied.');
      await deleteDoc(doc(db, 'suppliers', supplierId));
      await appendAudit('DELETE_SUPPLIER', 'Suppliers', `Deleted supplier ${supplierId}`, supplierId);
      await refreshAllData();
      notify('success', 'Supplier deleted.');
    },
    [can, appendAudit, refreshAllData, notify]
  );

  const saveExpense = useCallback(
    async (input: Partial<Expense> & { id?: string }): Promise<Expense> => {
      if (!firebaseUser || !userAccount || !can('manageExpenses')) throw new Error('Permission denied.');
      const isNew = !input.id;
      const id = input.id || makeId('exp');
      const existing = expenses.find((e) => e.id === id);
      const expense: Expense = cleanObj({
        id,
        category: input.category || 'Other Expenses',
        amount: Math.max(0, Number(input.amount || 0)),
        expenseDate: input.expenseDate || new Date().toISOString().slice(0, 10),
        paymentMethod: input.paymentMethod || 'Cash',
        description: input.description || '',
        attachmentName: input.attachmentName || '',
        customFields: input.customFields || {},
        isDemo: false,
        createdBy: existing?.createdBy || firebaseUser.uid,
        createdByName: existing?.createdByName || userAccount.displayName,
      });
      await setDoc(
        doc(db, 'expenses', id),
        cleanObj({ ...expense, createdAt: existing?.createdAt || serverTimestamp(), updatedAt: serverTimestamp() }),
        { merge: true }
      );
      await appendAudit(isNew ? 'CREATE_EXPENSE' : 'UPDATE_EXPENSE', 'Expenses', `${expense.category}: ₹${expense.amount}`, id);
      await refreshAllData();
      notify('success', `Expense saved (₹${expense.amount}).`);
      return expense;
    },
    [firebaseUser, userAccount, can, expenses, appendAudit, refreshAllData, notify]
  );

  const deleteExpense = useCallback(
    async (expenseId: string) => {
      if (!can('deleteRecords')) throw new Error('Permission denied.');
      await deleteDoc(doc(db, 'expenses', expenseId));
      await appendAudit('DELETE_EXPENSE', 'Expenses', `Deleted expense ${expenseId}`, expenseId);
      await refreshAllData();
      notify('success', 'Expense deleted.');
    },
    [can, appendAudit, refreshAllData, notify]
  );

  const updateSettingsSection = useCallback(
    async <K extends keyof AllERPSettings>(key: K, payload: AllERPSettings[K]) => {
      if (!firebaseUser || !isAdminUser) throw new Error('Only administrators can update store settings.');
      const docId = key === 'rolePermissions' ? 'system' : key;
      const storePayload = key === 'rolePermissions' ? { rolePermissions: payload } : payload;

      await setDoc(doc(db, 'settings', docId), {
        id: docId,
        payload: storePayload,
        updatedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });

      setSettings((prev) => ({ ...prev, [key]: payload }));
      await appendAudit('UPDATE_SETTINGS', 'Settings', `Updated ${key} configuration`, docId);
      notify('success', 'Customization saved to database.');
    },
    [firebaseUser, isAdminUser, appendAudit, notify]
  );

  const resetCustomizationsToDefault = useCallback(async () => {
    if (!firebaseUser || !isAdminUser) throw new Error('Only administrators can reset settings.');
    const batch = writeBatch(db);
    const keys: (keyof AllERPSettings)[] = [
      'business',
      'appearance',
      'dashboard',
      'menus',
      'forms',
      'invoice',
      'catalogMeta',
      'rolePermissions',
    ];
    for (const k of keys) {
      const docId = k === 'rolePermissions' ? 'system' : k;
      const payload = k === 'rolePermissions' ? { rolePermissions: DEFAULT_ERP_SETTINGS.rolePermissions } : DEFAULT_ERP_SETTINGS[k];
      batch.set(doc(db, 'settings', docId), {
        id: docId,
        payload,
        updatedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    setSettings(DEFAULT_ERP_SETTINGS);
    await appendAudit('RESET_SETTINGS', 'Settings', 'Reset all store customizations to default');
    notify('success', 'All settings reset to default.');
  }, [firebaseUser, isAdminUser, appendAudit, notify]);

  const updateUserRole = useCallback(
    async (
      targetUid: string,
      role: UserRole,
      active: boolean,
      customPermissions?: Partial<Record<PermissionKey, boolean>>
    ) => {
      if (!firebaseUser || !isAdminUser) throw new Error('Only administrators can manage team roles.');
      const target = usersList.find((u) => u.uid === targetUid);
      if (!target) throw new Error('User not found.');
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', targetUid), {
        role,
        active,
        customPermissions: customPermissions ?? target.customPermissions ?? {},
        updatedAt: serverTimestamp(),
      });
      if (role === 'Admin' || role === 'Super Admin') {
        batch.set(doc(db, 'admins', targetUid), {
          uid: targetUid,
          email: target.email,
          grantedBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });
      } else if (target.email !== OWNER_EMAIL) {
        batch.delete(doc(db, 'admins', targetUid));
      }
      await batch.commit();
      await appendAudit('UPDATE_USER_ROLE', 'Security', `Updated ${target.email} role to ${role}`, targetUid);
      await refreshAllData();
      notify('success', `Updated permissions for ${target.displayName}.`);
    },
    [firebaseUser, isAdminUser, usersList, appendAudit, refreshAllData, notify]
  );

  const clearDemoData = useCallback(async () => {
    if (!isAdminUser) throw new Error('Only administrators can remove demo data.');
    localStorage.setItem('hb_demo_cleared', 'true');
    const colNames = ['products', 'customers', 'suppliers', 'sales', 'purchases', 'payments', 'expenses', 'stockLedger'] as const;
    const batch = writeBatch(db);
    let removed = 0;
    for (const cName of colNames) {
      const snap = await getDocs(collection(db, cName));
      snap.docs.forEach((d) => {
        const data = d.data() as { isDemo?: boolean };
        if (data.isDemo) {
          batch.delete(d.ref);
          removed++;
        }
      });
    }
    if (removed > 0) await batch.commit();
    await appendAudit('CLEAR_DEMO_DATA', 'Database', `Cleared ${removed} demo records before live operation`);
    await refreshAllData();
    notify('success', `Removed ${removed} demonstration records.`);
  }, [isAdminUser, appendAudit, refreshAllData, notify]);

  const loadDemoData = useCallback(async () => {
    if (!firebaseUser || !userAccount || !isAdminUser) throw new Error('Admin required.');
    localStorage.removeItem('hb_demo_cleared');
    await writeSeedDemoDataInternal(firebaseUser.uid, userAccount.displayName);
    await appendAudit('SEED_DEMO_DATA', 'Database', 'Loaded Hena Builders sample dataset');
    await refreshAllData();
    notify('success', 'Hena Builders sample catalog & records loaded.');
  }, [firebaseUser, userAccount, isAdminUser, writeSeedDemoDataInternal, appendAudit, refreshAllData, notify]);

  const createBackupSnapshot = useCallback(
    async (type: 'manual' | 'auto' = 'manual') => {
      if (!firebaseUser || !isAdminUser) throw new Error('Admin required for backups.');
      const snapshot = {
        version: '1.0',
        exportedAt: new Date().toISOString(),
        businessName: settings.business.shopName,
        data: {
          settings,
          products,
          customers,
          suppliers,
          sales,
          purchases,
          payments,
          expenses,
          stockLedger,
        },
      };
      const json = JSON.stringify(snapshot, null, 2);
      const checksum = `HB-${json.length}-${products.length}-${sales.length}`;
      const backupId = makeId('bkp');
      const meta: BackupMetadata = {
        id: backupId,
        label: `${type === 'auto' ? 'Auto' : 'Manual'} Backup (${new Date().toLocaleDateString('en-IN')})`,
        backupType: type,
        recordCounts: {
          products: products.length,
          customers: customers.length,
          suppliers: suppliers.length,
          sales: sales.length,
          purchases: purchases.length,
          payments: payments.length,
          expenses: expenses.length,
        },
        checksum,
        status: 'verified',
        createdBy: firebaseUser.uid,
      };
      await setDoc(doc(db, 'backups', backupId), { ...meta, createdAt: serverTimestamp() });
      await appendAudit('CREATE_BACKUP', 'Backup', `Created ${type} backup (${checksum})`, backupId);
      await refreshAllData();
      return { json, meta };
    },
    [firebaseUser, isAdminUser, settings, products, customers, suppliers, sales, purchases, payments, expenses, stockLedger, appendAudit, refreshAllData]
  );

  const restoreBackupSnapshot = useCallback(
    async (jsonText: string) => {
      if (!firebaseUser || !isAdminUser) throw new Error('Admin required for restore.');
      const parsed = JSON.parse(jsonText) as {
        data?: {
          settings?: AllERPSettings;
          products?: Product[];
          customers?: Customer[];
          suppliers?: Supplier[];
          sales?: SaleInvoice[];
          purchases?: PurchaseBill[];
          payments?: PaymentRecord[];
          expenses?: Expense[];
          stockLedger?: StockLedgerEntry[];
        };
      };
      if (!parsed?.data) throw new Error('Invalid backup JSON file.');
      const d = parsed.data;
      const batch = writeBatch(db);
      for (const p of d.products || []) {
        batch.set(doc(db, 'products', p.id), cleanObj({ ...p, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
      }
      for (const c of d.customers || []) {
        batch.set(doc(db, 'customers', c.id), cleanObj({ ...c, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
      }
      for (const s of d.suppliers || []) {
        batch.set(doc(db, 'suppliers', s.id), cleanObj({ ...s, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
      }
      for (const sa of d.sales || []) {
        batch.set(doc(db, 'sales', sa.id), cleanObj({ ...sa, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
      }
      for (const pu of d.purchases || []) {
        batch.set(doc(db, 'purchases', pu.id), cleanObj({ ...pu, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
      }
      for (const pa of d.payments || []) {
        batch.set(doc(db, 'payments', pa.id), cleanObj({ ...pa, createdAt: serverTimestamp() }));
      }
      for (const ex of d.expenses || []) {
        batch.set(doc(db, 'expenses', ex.id), cleanObj({ ...ex, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
      }
      for (const le of d.stockLedger || []) {
        batch.set(doc(db, 'stockLedger', le.id), cleanObj({ ...le, createdAt: serverTimestamp() }));
      }
      await batch.commit();
      await appendAudit('RESTORE_BACKUP', 'Backup', 'Restored database records from backup file');
      await refreshAllData();
      notify('success', 'Backup restored successfully.');
    },
    [firebaseUser, isAdminUser, appendAudit, refreshAllData, notify]
  );

  // Offline Queue Sync
  const syncOfflineQueue = useCallback(async () => {
    if (!navigator.onLine || !firebaseUser || !userAccount || isSyncing) return;
    const ops = await getPendingOfflineOps();
    if (ops.length === 0) return;

    setIsSyncing(true);
    let synced = 0;
    try {
      for (const op of ops) {
        if (op.kind === 'sale') {
          await createSale(op.payload as Parameters<typeof createSale>[0]);
        } else if (op.kind === 'customer_payment') {
          await recordCustomerPayment(op.payload as Parameters<typeof recordCustomerPayment>[0]);
        }
        await removeOfflineOp(op.id);
        synced++;
      }
      await refreshQueueCount();
      if (synced > 0) notify('success', `Synced ${synced} offline transaction(s) to cloud.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Sync conflict encountered');
    } finally {
      setIsSyncing(false);
    }
  }, [firebaseUser, userAccount, isSyncing, createSale, recordCustomerPayment, refreshQueueCount, notify]);

  useEffect(() => {
    if (isOnline && authReady && firebaseUser && userAccount) {
      syncOfflineQueue();
    }
  }, [isOnline, authReady, firebaseUser, userAccount, syncOfflineQueue]);

  return (
    <ERPContext.Provider
      value={{
        authReady,
        firebaseUser,
        userAccount,
        loadingData,
        dataError,
        isOnline,
        pendingOfflineCount,
        isSyncing,
        language,
        setLanguage,
        activeSection,
        setActiveSection,
        selectedCustomerId,
        setSelectedCustomerId,
        selectedProductId,
        setSelectedProductId,
        activeInvoiceId,
        setActiveInvoiceId,
        recentViewed,
        trackRecentViewed,
        settings,
        products,
        customers,
        suppliers,
        sales,
        purchases,
        payments,
        expenses,
        stockLedger,
        auditLogs,
        backups,
        usersList,
        toasts,
        notify,
        dismissToast,
        can,
        isAdminUser,
        signIn,
        signOutUser,
        refreshAllData,
        syncOfflineQueue,
        createSale,
        updateSaleInvoice,
        processSaleReturn,
        createPurchase,
        processPurchaseReturn,
        recordCustomerPayment,
        recordSupplierPayment,
        adjustStock,
        saveProduct,
        deleteProduct,
        duplicateProduct,
        importProductsBulk,
        saveCustomer,
        deleteCustomer,
        saveSupplier,
        deleteSupplier,
        saveExpense,
        deleteExpense,
        updateSettingsSection,
        resetCustomizationsToDefault,
        updateUserRole,
        clearDemoData,
        loadDemoData,
        createBackupSnapshot,
        restoreBackupSnapshot,
      }}
    >
      {children}
    </ERPContext.Provider>
  );
};

export function useERP() {
  const ctx = useContext(ERPContext);
  if (!ctx) throw new Error('useERP must be used within ERPProvider');
  return ctx;
}
