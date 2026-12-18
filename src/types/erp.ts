export type LanguageCode = 'en' | 'bn' | 'hi';

export type UserRole =
  | 'Super Admin'
  | 'Admin'
  | 'Manager'
  | 'Sales Employee'
  | 'Purchase Employee'
  | 'Accountant'
  | 'Viewer';

export type PermissionKey =
  | 'viewDashboard'
  | 'createSale'
  | 'editSale'
  | 'deleteRecords'
  | 'overridePrice'
  | 'processReturn'
  | 'createPurchase'
  | 'manageProducts'
  | 'adjustStock'
  | 'manageCustomers'
  | 'manageSuppliers'
  | 'recordPayments'
  | 'manageExpenses'
  | 'viewReports'
  | 'viewProfit'
  | 'manageUsers'
  | 'manageSettings'
  | 'manageBackups'
  | 'useAiScanner';

export type RolePermissionsMap = Record<UserRole, Record<PermissionKey, boolean>>;

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  customPermissions?: Partial<Record<PermissionKey, boolean>>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FifoLayer {
  batchId: string;
  date: string;
  qtyRemaining: number;
  unitCost: number;
}

export interface Product {
  id: string;
  name: string;
  imageUrl?: string;
  code: string;
  barcode?: string;
  category: string;
  brand?: string;
  purchasePrice: number;
  avgCost: number;
  sellingPrice: number;
  wholesalePrice?: number;
  retailPrice?: number;
  unit: string;
  openingStock?: number;
  currentStock: number;
  reservedStock?: number;
  minStock: number;
  maxStock?: number;
  description?: string;
  supplierId?: string;
  supplierName?: string;
  taxRate?: number;
  status: 'active' | 'inactive';
  customFields?: Record<string, string | number | boolean>;
  fifoLayers?: FifoLayer[];
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type StockLedgerType =
  | 'purchase'
  | 'sale'
  | 'sale_return'
  | 'purchase_return'
  | 'adjustment'
  | 'opening';

export interface StockLedgerEntry {
  id: string;
  productId: string;
  productName: string;
  unit: string;
  type: StockLedgerType;
  delta: number;
  balanceAfter: number;
  unitCost?: number;
  referenceId?: string;
  referenceCode?: string;
  note?: string;
  performedBy: string;
  performedByName?: string;
  isDemo?: boolean;
  createdAt?: unknown;
}

export interface Customer {
  id: string;
  customerCode: string;
  name: string;
  mobile: string;
  area?: string;
  address?: string;
  previousBalance?: number;
  totalSales: number;
  totalPayments: number;
  outstandingDue: number;
  advanceBalance?: number;
  notes?: string;
  customFields?: Record<string, string | number | boolean>;
  lastActiveDate?: string;
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Supplier {
  id: string;
  supplierCode: string;
  name: string;
  contact: string;
  address?: string;
  totalPurchases: number;
  totalPayments: number;
  outstandingDue: number;
  advanceBalance?: number;
  notes?: string;
  isDemo?: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LineItem {
  productId: string;
  productName: string;
  code: string;
  unit: string;
  qty: number;
  rate: number;
  costPerUnit: number;
  discount?: number;
  taxRate?: number;
  total: number;
}

export type PaymentMethod = 'Cash' | 'UPI' | 'Bank Transfer' | 'Card' | 'Credit' | 'Other';
export type PaymentStatus = 'Paid' | 'Partial' | 'Credit Due';

export interface SaleInvoice {
  id: string;
  invoiceNo: string;
  clientRequestId?: string;
  customerId: string;
  customerName: string;
  customerMobile?: string;
  customerArea?: string;
  items: LineItem[];
  itemsSummary?: string;
  subtotal: number;
  discount?: number;
  taxRate?: number;
  taxAmount?: number;
  totalAmount: number;
  cogsAmount?: number;
  receivedAmount: number;
  dueAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  isGst?: boolean;
  notes?: string;
  customFields?: Record<string, string | number | boolean>;
  returnsTotal?: number;
  status: 'completed' | 'returned' | 'cancelled';
  saleDate: string;
  isDemo?: boolean;
  createdBy: string;
  createdByName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PurchaseBill {
  id: string;
  billNo: string;
  clientRequestId?: string;
  supplierId: string;
  supplierName: string;
  items: LineItem[];
  itemsSummary?: string;
  subtotal: number;
  discount?: number;
  taxAmount?: number;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  paymentMethod?: string;
  paymentStatus: PaymentStatus;
  purchaseDate: string;
  attachmentName?: string;
  notes?: string;
  customFields?: Record<string, string | number | boolean>;
  returnsTotal?: number;
  status: 'completed' | 'returned' | 'cancelled';
  isDemo?: boolean;
  createdBy: string;
  createdByName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentRecord {
  id: string;
  clientRequestId?: string;
  partyType: 'customer' | 'supplier';
  partyId: string;
  partyName: string;
  referenceId?: string;
  referenceNo?: string;
  paymentType: 'sale_payment' | 'due_collection' | 'advance' | 'purchase_payment' | 'refund';
  amount: number;
  method: string;
  note?: string;
  paymentDate: string;
  isDemo?: boolean;
  createdBy: string;
  createdByName?: string;
  createdAt?: unknown;
}

export interface Expense {
  id: string;
  category: string;
  amount: number;
  expenseDate: string;
  paymentMethod: string;
  description?: string;
  attachmentName?: string;
  customFields?: Record<string, string | number | boolean>;
  isDemo?: boolean;
  createdBy: string;
  createdByName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  action: string;
  module: string;
  targetId?: string;
  summary: string;
  actorUid: string;
  actorEmail: string;
  actorRole?: string;
  createdAt?: unknown;
}

export interface BackupMetadata {
  id: string;
  label: string;
  backupType: 'manual' | 'auto';
  recordCounts: Record<string, number>;
  checksum: string;
  status: 'verified' | 'restored';
  createdBy: string;
  createdAt?: unknown;
}

export interface BusinessSettings {
  shopName: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  gstin: string;
  currencySymbol: string;
  currencyCode: string;
  country: string;
  defaultLanguage: LanguageCode;
  financialYear: string;
  gstEnabledByDefault: boolean;
  defaultGstRate: number;
  costingMethod: 'weighted_average' | 'fifo';
  allowNegativeStock: boolean;
  reserveStockEnabled: boolean;
  lowStockNotifications: boolean;
  duePaymentAlerts: boolean;
  autoBackupEnabled: boolean;
  lastAutoBackupDate?: string;
}

export interface AppearanceSettings {
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  cardBackgroundColor: string;
  fontFamily: 'Plus Jakarta Sans' | 'DM Sans' | 'Manrope' | 'System';
  fontSizePx: number;
  logoUrl: string;
  faviconUrl: string;
  buttonShape: 'rounded' | 'pill' | 'square';
  cardStyle: 'soft-shadow' | 'bordered' | 'flat';
  sidebarStyle: 'light' | 'slate' | 'compact';
  darkMode: boolean;
  tableStyle: 'comfortable' | 'compact' | 'striped';
  compactMobileEverywhere: boolean;
}

export type DashboardWidgetId =
  | 'kpi_sales'
  | 'kpi_purchases'
  | 'kpi_profit'
  | 'kpi_stock_value'
  | 'kpi_customer_due'
  | 'kpi_supplier_due'
  | 'kpi_expenses'
  | 'kpi_counts'
  | 'chart_sales_purchase_profit'
  | 'widget_low_stock'
  | 'widget_recent_sales'
  | 'widget_recent_purchases'
  | 'widget_top_products'
  | 'widget_recent_payments';

export interface DashboardWidgetConfig {
  id: DashboardWidgetId;
  label: string;
  visible: boolean;
  size: 'sm' | 'md' | 'lg';
  order: number;
}

export interface DashboardSettings {
  defaultDateRange: 'today' | '7d' | 'month' | 'year' | 'all';
  widgets: DashboardWidgetConfig[];
}

export type AppSectionId =
  | 'dashboard'
  | 'sales'
  | 'inventory'
  | 'customers'
  | 'suppliers'
  | 'purchases'
  | 'payments'
  | 'expenses'
  | 'reports'
  | 'settings';

export interface MenuItemConfig {
  id: string;
  targetSection: AppSectionId;
  label: string;
  icon: string;
  group: string;
  visible: boolean;
  order: number;
  customUrl?: string;
}

export interface MenuSettings {
  items: MenuItemConfig[];
}

export interface CustomFieldDef {
  id: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'date';
  required: boolean;
  visible: boolean;
  order: number;
  options?: string[];
  placeholder?: string;
}

export interface FormSettings {
  saleFields: CustomFieldDef[];
  purchaseFields: CustomFieldDef[];
  customerFields: CustomFieldDef[];
  expenseFields: CustomFieldDef[];
  productFields: CustomFieldDef[];
}

export interface InvoiceSettings {
  designStyle: 'hena-modern' | 'classic-gst' | 'thermal-compact';
  accentColor: string;
  numberPrefix: string;
  nextSequence: number;
  paperSize: 'A4' | 'A5' | 'Thermal-80mm';
  printCopies: number;
  showLogo: boolean;
  showGstin: boolean;
  showCustomerArea: boolean;
  showKhataBalance: boolean;
  showSignature: boolean;
  termsAndConditions: string;
  footerText: string;
  signatureLabel: string;
}

export interface CatalogMetaSettings {
  categories: string[];
  units: string[];
  brands: string[];
  expenseCategories: string[];
  visibleProductColumns: string[];
}

export interface OfflineQueueItem {
  id: string;
  clientRequestId: string;
  kind: 'sale' | 'customer_payment' | 'expense';
  payload: Record<string, unknown>;
  createdAtIso: string;
  summary: string;
}

export interface AllERPSettings {
  business: BusinessSettings;
  appearance: AppearanceSettings;
  dashboard: DashboardSettings;
  menus: MenuSettings;
  forms: FormSettings;
  invoice: InvoiceSettings;
  catalogMeta: CatalogMetaSettings;
  rolePermissions: RolePermissionsMap;
}
