import type {
  CustomerRequest,
  InventoryItem,
  StockTransaction,
  SyncQueueOp,
} from '../types/inventory';

export const DB_NAME = 'AlFarooqInventoryDB';
export const DB_VERSION = 1;

export type StoreName = 'items' | 'transactions' | 'requests' | 'syncQueue' | 'meta';

export interface AtomicOp {
  store: StoreName;
  action: 'put' | 'delete';
  data?: unknown;
  key?: string;
}

export interface SnapshotData {
  items: InventoryItem[];
  transactions: StockTransaction[];
  requests: CustomerRequest[];
  syncQueue: SyncQueueOp[];
}

class StorageEngine {
  private db: IDBDatabase | null = null;
  private useFallback = false;
  private initPromise: Promise<void> | null = null;

  async init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = this._doInit();
    return this.initPromise;
  }

  private async _doInit(): Promise<void> {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      this.useFallback = true;
      return;
    }
    try {
      this.db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
          const db = (e.target as IDBOpenDBRequest).result;
          if (!db.objectStoreNames.contains('items')) {
            const s = db.createObjectStore('items', { keyPath: 'id' });
            s.createIndex('sku', 'sku', { unique: false });
            s.createIndex('brand', 'brand', { unique: false });
            s.createIndex('category', 'category', { unique: false });
            s.createIndex('updatedAt', 'updatedAt', { unique: false });
          }
          if (!db.objectStoreNames.contains('transactions')) {
            const s = db.createObjectStore('transactions', { keyPath: 'id' });
            s.createIndex('itemId', 'itemId', { unique: false });
            s.createIndex('timestamp', 'timestamp', { unique: false });
            s.createIndex('type', 'type', { unique: false });
          }
          if (!db.objectStoreNames.contains('requests')) {
            const s = db.createObjectStore('requests', { keyPath: 'id' });
            s.createIndex('status', 'status', { unique: false });
            s.createIndex('createdAt', 'createdAt', { unique: false });
          }
          if (!db.objectStoreNames.contains('syncQueue')) {
            const s = db.createObjectStore('syncQueue', { keyPath: 'id' });
            s.createIndex('createdAt', 'createdAt', { unique: false });
          }
          if (!db.objectStoreNames.contains('meta')) {
            db.createObjectStore('meta', { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    } catch (err) {
      console.warn('IndexedDB unavailable, using localStorage fallback:', err);
      this.useFallback = true;
    }
  }

  private _lsGet<T>(store: StoreName): T[] {
    try {
      return JSON.parse(localStorage.getItem(`alf_fb_${store}`) || '[]') as T[];
    } catch {
      return [];
    }
  }

  private _lsSet(store: StoreName, arr: unknown[]): void {
    localStorage.setItem(`alf_fb_${store}`, JSON.stringify(arr));
  }

  async getAll<T>(storeName: StoreName): Promise<T[]> {
    await this.init();
    if (this.useFallback || !this.db) return this._lsGet<T>(storeName);
    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result || []) as T[]);
      req.onerror = () => reject(req.error);
    });
  }

  async getMeta<T>(key: string, defaultValue: T): Promise<T> {
    const all = await this.getAll<{ key: string; value: T }>('meta');
    const found = all.find((x) => x.key === key);
    return found ? found.value : defaultValue;
  }

  async setMeta<T>(key: string, value: T): Promise<void> {
    await this.put('meta', { key, value });
  }

  async put<T extends Record<string, unknown>>(storeName: StoreName, record: T): Promise<T> {
    await this.init();
    if (this.useFallback || !this.db) {
      const kp = storeName === 'meta' ? 'key' : 'id';
      const arr = this._lsGet<Record<string, unknown>>(storeName).filter(
        (r) => r[kp] !== record[kp]
      );
      arr.push(record);
      this._lsSet(storeName, arr);
      return record;
    }
    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(record);
      tx.oncomplete = () => resolve(record);
      tx.onerror = () => reject(tx.error);
    });
  }

  async remove(storeName: StoreName, key: string): Promise<void> {
    await this.init();
    if (this.useFallback || !this.db) {
      const kp = storeName === 'meta' ? 'key' : 'id';
      this._lsSet(
        storeName,
        this._lsGet<Record<string, unknown>>(storeName).filter((r) => r[kp] !== key)
      );
      return;
    }
    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async atomicWrite(operations: AtomicOp[]): Promise<void> {
    await this.init();
    if (operations.length === 0) return;
    if (this.useFallback || !this.db) {
      for (const op of operations) {
        if (op.action === 'put' && op.data) {
          await this.put(op.store, op.data as Record<string, unknown>);
        }
        if (op.action === 'delete' && op.key) {
          await this.remove(op.store, op.key);
        }
      }
      return;
    }
    const storeNames = [...new Set(operations.map((o) => o.store))];
    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(storeNames, 'readwrite');
      for (const op of operations) {
        const os = tx.objectStore(op.store);
        if (op.action === 'put' && op.data !== undefined) os.put(op.data);
        if (op.action === 'delete' && op.key !== undefined) os.delete(op.key);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async clearAndRestore(snapshot: SnapshotData): Promise<void> {
    await this.init();
    const targetStores: Array<keyof SnapshotData> = [
      'items',
      'transactions',
      'requests',
      'syncQueue',
    ];
    if (this.useFallback || !this.db) {
      for (const s of targetStores) this._lsSet(s, snapshot[s] || []);
      return;
    }
    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(targetStores, 'readwrite');
      for (const s of targetStores) {
        const os = tx.objectStore(s);
        os.clear();
        for (const row of snapshot[s] || []) {
          os.put(row);
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}

export const storage = new StorageEngine();
