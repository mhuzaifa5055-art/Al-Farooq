export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';

export type TransactionType = 'INITIAL' | 'STOCK_IN' | 'STOCK_OUT' | 'ADJUSTMENT';

export type RequestStatus = 'Pending' | 'Ordered' | 'Arrived' | 'Fulfilled';

export type AppTab = 'catalog' | 'ledger' | 'requests' | 'reorder';

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  brand: string;
  compatibleModels: string[];
  condition: string;
  location: string;
  qty: number;
  minThreshold: number;
  costPrice: number;
  sellPrice: number;
  supplier: string;
  warranty: string;
  updatedAt: string;
  updatedByDevice?: string;
}

export interface StockTransaction {
  id: string;
  itemId: string;
  itemName: string;
  sku: string;
  type: TransactionType;
  deltaQty: number;
  balanceAfter: number;
  unitCost: number;
  unitPrice: number;
  listPrice: number;
  supplier: string;
  note: string;
  warranty: string;
  deviceId: string;
  timestamp: string;
  synced: boolean;
}

export interface CustomerRequest {
  id: string;
  partName: string;
  laptopModel: string;
  customerName: string;
  customerPhone: string;
  quotedPrice: number;
  notes: string;
  status: RequestStatus;
  createdAt: string;
  updatedAt: string;
}

export type SyncEntityType =
  | 'ITEM_UPSERT'
  | 'ITEM_DELETE'
  | 'STOCK_TX'
  | 'REQUEST_UPSERT';

export interface SyncQueueOp {
  id: string;
  entityType: SyncEntityType;
  payload: unknown;
  createdAt: string;
  summary: string;
}

export interface CloudConfig {
  mode: 'sandbox' | 'supabase';
  supabaseUrl: string;
  supabaseKey: string;
}

export interface ToastMessage {
  id: string;
  text: string;
  type: 'info' | 'success' | 'warn' | 'error';
}

export const BRAND_OPTIONS = [
  'HP',
  'Dell',
  'Lenovo',
  'Acer',
  'Asus',
  'Apple',
  'Universal/Other',
] as const;

export const CATEGORY_OPTIONS = [
  'Battery',
  'Keyboard',
  'LCD/LED Screen',
  'Charger/Adapter',
  'SSD',
  'RAM',
  'Hinge/Body',
  'Cooling Fan',
  'Cable/Connector',
  'Accessory',
] as const;

export const CONDITION_OPTIONS = [
  'Brand New Original',
  'OEM / Copy',
  'Used / Pulled',
  'Refurbished',
] as const;

export const WARRANTY_OPTIONS = [
  'No Warranty',
  '7 Days Checking',
  '1 Month',
  '3 Months',
  '6 Months',
  '1 Year',
] as const;

export const REQUEST_STATUS_OPTIONS: RequestStatus[] = [
  'Pending',
  'Ordered',
  'Arrived',
  'Fulfilled',
];
