import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CatalogView } from './components/CatalogView';
import { CounterToolbar } from './components/CounterToolbar';
import { KpiStrip } from './components/KpiStrip';
import { LedgerView } from './components/LedgerView';
import {
  ItemHistoryModal,
  ItemModal,
  RequestModal,
  StockInModal,
  StockOutModal,
  SyncCloudModal,
  type ItemFormPayload,
} from './components/Modals';
import { ReorderView } from './components/ReorderView';
import { RequestsView } from './components/RequestsView';
import { TopBar } from './components/TopBar';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { buildSeedData } from './lib/seedData';
import { DB_VERSION, storage } from './lib/storage';
import {
  getCloudConfig,
  runCloudSync,
  setCloudConfig,
  simulateRemotePhoneSale,
  SUPABASE_SQL_SCHEMA,
} from './lib/syncEngine';
import {
  computeSuggestedOrderQty,
  csvEscape,
  downloadFile,
  formatPKR,
  getStockStatus,
  nowIso,
  uid,
} from './lib/utils';
import type {
  AppTab,
  CloudConfig,
  CustomerRequest,
  InventoryItem,
  RequestStatus,
  StockStatus,
  StockTransaction,
  SyncQueueOp,
  ToastMessage,
} from './types/inventory';

export default function App() {
  const browserOnline = useOnlineStatus();

  const [ready, setReady] = useState(false);
  const [deviceId, setDeviceId] = useState('COUNTER-PC');
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [transactions, setTransactions] = useState<StockTransaction[]>([]);
  const [requests, setRequests] = useState<CustomerRequest[]>([]);
  const [syncQueue, setSyncQueue] = useState<SyncQueueOp[]>([]);
  const [cloudConfig, setCloudCfgState] = useState<CloudConfig>({
    mode: 'sandbox',
    supabaseUrl: '',
    supabaseKey: '',
  });
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | StockStatus>('ALL');
  const [selectedRowIdx, setSelectedRowIdx] = useState(-1);
  const [hideCost, setHideCost] = useState(false);

  const [simulateOffline, setSimulateOffline] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Modals state
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [stockInOpen, setStockInOpen] = useState(false);
  const [stockInItemId, setStockInItemId] = useState<string | null>(null);
  const [stockOutItem, setStockOutItem] = useState<InventoryItem | null>(null);
  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [requestPrefill, setRequestPrefill] = useState('');
  const [historyItem, setHistoryItem] = useState<InventoryItem | null>(null);
  const [syncModalOpen, setSyncModalOpen] = useState(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const pushToast = useCallback(
    (text: string, type: ToastMessage['type'] = 'info') => {
      const id = uid('toast');
      setToasts((prev) => [...prev, { id, text, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3400);
    },
    []
  );

  const reloadFromDb = useCallback(async () => {
    const [dbItems, dbTx, dbReq, dbQueue, cfg, syncedAt] = await Promise.all([
      storage.getAll<InventoryItem>('items'),
      storage.getAll<StockTransaction>('transactions'),
      storage.getAll<CustomerRequest>('requests'),
      storage.getAll<SyncQueueOp>('syncQueue'),
      getCloudConfig(),
      storage.getMeta<string | null>('lastSyncAt', null),
    ]);
    setItems([...dbItems].sort((a, b) => a.name.localeCompare(b.name)));
    setTransactions([...dbTx].sort((a, b) => b.timestamp.localeCompare(a.timestamp)));
    setRequests([...dbReq].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    setSyncQueue([...dbQueue].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
    setCloudCfgState(cfg);
    setLastSyncAt(syncedAt);
    return { dbItems, dbTx, dbReq, dbQueue };
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await storage.init();
      let dev = await storage.getMeta<string>('deviceId', '');
      if (!dev) {
        dev = `COUNTER-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
        await storage.setMeta('deviceId', dev);
      }
      const privacy = await storage.getMeta<boolean>('privacyHideCost', false);
      const seeded = await storage.getMeta<boolean>('seeded_v1', false);
      const currentItems = await storage.getAll<InventoryItem>('items');

      if (!seeded && currentItems.length === 0) {
        const seed = buildSeedData(dev);
        await storage.clearAndRestore({
          items: seed.items,
          transactions: seed.transactions,
          requests: seed.requests,
          syncQueue: [],
        });
        await storage.setMeta('seeded_v1', true);
      }

      if (!mounted) return;
      setDeviceId(dev);
      setHideCost(Boolean(privacy));
      await reloadFromDb();
      setReady(true);
    })();
    return () => {
      mounted = false;
    };
  }, [reloadFromDb]);

  const triggerSync = useCallback(
    async (
      overrideState?: {
        items: InventoryItem[];
        transactions: StockTransaction[];
        requests: CustomerRequest[];
        syncQueue: SyncQueueOp[];
      },
      silentIfOffline = false
    ) => {
      if (isSyncing) return;
      const effectiveOnline = browserOnline && !simulateOffline;
      if (!effectiveOnline) {
        if (!silentIfOffline) {
          pushToast('Offline — changes remain safely queued in IndexedDB', 'warn');
        }
        return;
      }

      setIsSyncing(true);
      setSyncError(null);
      const result = await runCloudSync({
        items: overrideState?.items ?? items,
        transactions: overrideState?.transactions ?? transactions,
        requests: overrideState?.requests ?? requests,
        syncQueue: overrideState?.syncQueue ?? syncQueue,
        simulateOffline,
      });
      setIsSyncing(false);

      if (result.status === 'error') {
        setSyncError(result.message);
        pushToast(`Sync Error: ${result.message}`, 'error');
      } else if (result.status === 'offline') {
        if (!silentIfOffline) pushToast(result.message, 'warn');
      } else {
        setSyncError(null);
        pushToast(result.message, 'success');
      }
      await reloadFromDb();
    },
    [
      isSyncing,
      browserOnline,
      simulateOffline,
      items,
      transactions,
      requests,
      syncQueue,
      pushToast,
      reloadFromDb,
    ]
  );

  // Auto-sync when browser regains connectivity
  useEffect(() => {
    if (ready && browserOnline && !simulateOffline && syncQueue.length > 0 && !isSyncing) {
      triggerSync(undefined, true);
    }
  }, [ready, browserOnline, simulateOffline, syncQueue.length, isSyncing, triggerSync]);

  // Derived catalog filters
  const brands = useMemo(
    () => [...new Set(items.map((i) => i.brand))].sort(),
    [items]
  );
  const categories = useMemo(
    () => [...new Set(items.map((i) => i.category))].sort(),
    [items]
  );

  const { baseFiltered, baseCounts, filteredItems } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const terms = q.split(/\s+/).filter(Boolean);

    const base = items.filter((it) => {
      if (brandFilter !== 'ALL' && it.brand !== brandFilter) return false;
      if (categoryFilter !== 'ALL' && it.category !== categoryFilter) return false;
      if (terms.length > 0) {
        const hay = [
          it.name,
          it.sku,
          it.brand,
          it.category,
          it.location,
          it.supplier,
          it.condition,
          ...(it.compatibleModels || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!terms.every((t) => hay.includes(t))) return false;
      }
      return true;
    });

    let inStock = 0;
    let lowStock = 0;
    let outOfStock = 0;
    for (const it of base) {
      const st = getStockStatus(it);
      if (st === 'IN_STOCK') inStock++;
      else if (st === 'LOW_STOCK') lowStock++;
      else outOfStock++;
    }

    const final = base.filter((it) =>
      statusFilter === 'ALL' ? true : getStockStatus(it) === statusFilter
    );

    return {
      baseFiltered: base,
      baseCounts: {
        all: base.length,
        inStock,
        lowStock,
        outOfStock,
      },
      filteredItems: final,
    };
  }, [items, searchQuery, brandFilter, categoryFilter, statusFilter]);

  const togglePrivacy = useCallback(async () => {
    const next = !hideCost;
    setHideCost(next);
    await storage.setMeta('privacyHideCost', next);
  }, [hideCost]);

  const anyModalOpen =
    itemModalOpen ||
    stockInOpen ||
    stockOutItem !== null ||
    requestModalOpen ||
    historyItem !== null ||
    syncModalOpen;

  // Global Keyboard Shortcuts (/, Ctrl+H, Esc)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (anyModalOpen) {
          setItemModalOpen(false);
          setStockInOpen(false);
          setStockOutItem(null);
          setRequestModalOpen(false);
          setHistoryItem(null);
          setSyncModalOpen(false);
          return;
        }
        if (
          document.activeElement === searchInputRef.current &&
          searchQuery.length > 0
        ) {
          setSearchQuery('');
          setSelectedRowIdx(-1);
        }
        return;
      }

      if (anyModalOpen) return;

      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
        setActiveTab('catalog');
        setTimeout(() => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        }, 10);
      } else if (e.ctrlKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        togglePrivacy();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [anyModalOpen, searchQuery, togglePrivacy]);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (filteredItems.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedRowIdx((prev) => Math.min(filteredItems.length - 1, prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedRowIdx((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Enter' && selectedRowIdx >= 0) {
      e.preventDefault();
      const target = filteredItems[selectedRowIdx];
      if (target && target.qty > 0) setStockOutItem(target);
    }
  };

  /* -------------------- MUTATION HANDLERS -------------------- */
  const handleSaveItem = async (payload: ItemFormPayload) => {
    const isEdit = Boolean(payload.id);
    const id = payload.id || uid('item');
    const existing = isEdit ? items.find((i) => i.id === id) : null;

    const item: InventoryItem = {
      id,
      name: payload.name,
      sku: payload.sku,
      brand: payload.brand,
      category: payload.category,
      condition: payload.condition,
      compatibleModels: payload.compatibleModels,
      location: payload.location,
      warranty: payload.warranty,
      qty: isEdit && existing ? existing.qty : payload.qty,
      minThreshold: payload.minThreshold,
      costPrice: payload.costPrice,
      sellPrice: payload.sellPrice,
      supplier: payload.supplier,
      updatedAt: nowIso(),
      updatedByDevice: deviceId,
    };

    const ops: Array<{
      store: 'items' | 'transactions' | 'syncQueue';
      action: 'put';
      data: unknown;
    }> = [
      { store: 'items', action: 'put', data: item },
      {
        store: 'syncQueue',
        action: 'put',
        data: {
          id: uid('q'),
          entityType: 'ITEM_UPSERT',
          payload: item,
          createdAt: nowIso(),
          summary: `${isEdit ? 'Update' : 'Create'} ${item.sku}`,
        },
      },
    ];

    if (!isEdit) {
      const tx: StockTransaction = {
        id: uid('tx'),
        itemId: item.id,
        itemName: item.name,
        sku: item.sku,
        type: 'INITIAL',
        deltaQty: item.qty,
        balanceAfter: item.qty,
        unitCost: item.costPrice,
        unitPrice: item.sellPrice,
        listPrice: item.sellPrice,
        supplier: item.supplier,
        note: 'New catalog SKU added',
        warranty: item.warranty,
        deviceId,
        timestamp: nowIso(),
        synced: false,
      };
      ops.push({ store: 'transactions', action: 'put', data: tx });
      ops.push({
        store: 'syncQueue',
        action: 'put',
        data: {
          id: uid('q'),
          entityType: 'STOCK_TX',
          payload: tx,
          createdAt: nowIso(),
          summary: `Opening stock ${item.sku} (${item.qty})`,
        },
      });
    }

    await storage.atomicWrite(ops);
    const fresh = await reloadFromDb();
    setItemModalOpen(false);
    setEditingItem(null);

    const effectiveOnline = browserOnline && !simulateOffline;
    pushToast(
      `${item.sku} saved locally${effectiveOnline ? ' and queued' : ' (Offline)'}.`,
      'success'
    );
    if (effectiveOnline) {
      await triggerSync(
        {
          items: fresh.dbItems,
          transactions: fresh.dbTx,
          requests: fresh.dbReq,
          syncQueue: fresh.dbQueue,
        },
        true
      );
    }
  };

  const handleConfirmStockIn = async (payload: {
    itemId: string;
    addQty: number;
    newCost: number;
    supplier: string;
    note: string;
  }) => {
    const item = items.find((i) => i.id === payload.itemId);
    if (!item) return;
    if (!payload.addQty || payload.addQty <= 0) {
      pushToast('Quantity must be at least 1.', 'warn');
      return;
    }

    const updatedItem: InventoryItem = {
      ...item,
      qty: item.qty + payload.addQty,
      costPrice: payload.newCost,
      supplier: payload.supplier,
      updatedAt: nowIso(),
      updatedByDevice: deviceId,
    };

    const tx: StockTransaction = {
      id: uid('tx'),
      itemId: item.id,
      itemName: item.name,
      sku: item.sku,
      type: 'STOCK_IN',
      deltaQty: payload.addQty,
      balanceAfter: updatedItem.qty,
      unitCost: payload.newCost,
      unitPrice: item.sellPrice,
      listPrice: item.sellPrice,
      supplier: payload.supplier,
      note: payload.note,
      warranty: item.warranty,
      deviceId,
      timestamp: nowIso(),
      synced: false,
    };

    await storage.atomicWrite([
      { store: 'items', action: 'put', data: updatedItem },
      { store: 'transactions', action: 'put', data: tx },
      {
        store: 'syncQueue',
        action: 'put',
        data: {
          id: uid('q'),
          entityType: 'ITEM_UPSERT',
          payload: updatedItem,
          createdAt: nowIso(),
          summary: `Restock rate/supplier ${item.sku}`,
        },
      },
      {
        store: 'syncQueue',
        action: 'put',
        data: {
          id: uid('q'),
          entityType: 'STOCK_TX',
          payload: tx,
          createdAt: nowIso(),
          summary: `+${payload.addQty} ${item.sku}`,
        },
      },
    ]);

    const fresh = await reloadFromDb();
    setStockInOpen(false);
    pushToast(
      `Restocked +${payload.addQty} × ${item.sku} (New Qty: ${updatedItem.qty})`,
      'success'
    );

    if (browserOnline && !simulateOffline) {
      await triggerSync(
        {
          items: fresh.dbItems,
          transactions: fresh.dbTx,
          requests: fresh.dbReq,
          syncQueue: fresh.dbQueue,
        },
        true
      );
    }
  };

  const handleConfirmStockOut = async (payload: {
    itemId: string;
    outQty: number;
    salePrice: number;
    note: string;
    warranty: string;
  }) => {
    const item = items.find((i) => i.id === payload.itemId);
    if (!item) return;
    if (!payload.outQty || payload.outQty <= 0) {
      pushToast('Enter a valid quantity.', 'warn');
      return;
    }
    if (payload.outQty > item.qty) {
      pushToast(`Only ${item.qty} unit(s) available in stock.`, 'error');
      return;
    }

    const updatedItem: InventoryItem = {
      ...item,
      qty: item.qty - payload.outQty,
      updatedAt: nowIso(),
      updatedByDevice: deviceId,
    };

    const tx: StockTransaction = {
      id: uid('tx'),
      itemId: item.id,
      itemName: item.name,
      sku: item.sku,
      type: 'STOCK_OUT',
      deltaQty: -payload.outQty,
      balanceAfter: updatedItem.qty,
      unitCost: item.costPrice,
      unitPrice: payload.salePrice,
      listPrice: item.sellPrice,
      supplier: item.supplier,
      note: payload.note,
      warranty: payload.warranty,
      deviceId,
      timestamp: nowIso(),
      synced: false,
    };

    await storage.atomicWrite([
      { store: 'items', action: 'put', data: updatedItem },
      { store: 'transactions', action: 'put', data: tx },
      {
        store: 'syncQueue',
        action: 'put',
        data: {
          id: uid('q'),
          entityType: 'STOCK_TX',
          payload: tx,
          createdAt: nowIso(),
          summary: `-${payload.outQty} ${item.sku} (${formatPKR(payload.salePrice)})`,
        },
      },
    ]);

    const fresh = await reloadFromDb();
    setStockOutItem(null);
    pushToast(
      `Sold ${payload.outQty} × ${item.sku}. Remaining: ${updatedItem.qty}`,
      'success'
    );

    if (browserOnline && !simulateOffline) {
      await triggerSync(
        {
          items: fresh.dbItems,
          transactions: fresh.dbTx,
          requests: fresh.dbReq,
          syncQueue: fresh.dbQueue,
        },
        true
      );
    }
  };

  const handleSaveRequest = async (payload: {
    partName: string;
    laptopModel: string;
    quotedPrice: number;
    customerName: string;
    customerPhone: string;
    notes: string;
  }) => {
    const req: CustomerRequest = {
      id: uid('req'),
      partName: payload.partName,
      laptopModel: payload.laptopModel,
      quotedPrice: payload.quotedPrice,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      notes: payload.notes,
      status: 'Pending',
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };

    await storage.atomicWrite([
      { store: 'requests', action: 'put', data: req },
      {
        store: 'syncQueue',
        action: 'put',
        data: {
          id: uid('q'),
          entityType: 'REQUEST_UPSERT',
          payload: req,
          createdAt: nowIso(),
          summary: `Customer Request: ${req.laptopModel}`,
        },
      },
    ]);

    const fresh = await reloadFromDb();
    setRequestModalOpen(false);
    setRequestPrefill('');
    pushToast('Customer demand request saved offline.', 'success');

    if (browserOnline && !simulateOffline) {
      await triggerSync(
        {
          items: fresh.dbItems,
          transactions: fresh.dbTx,
          requests: fresh.dbReq,
          syncQueue: fresh.dbQueue,
        },
        true
      );
    }
  };

  const handleUpdateRequestStatus = async (
    req: CustomerRequest,
    status: RequestStatus
  ) => {
    const updated: CustomerRequest = {
      ...req,
      status,
      updatedAt: nowIso(),
    };
    await storage.atomicWrite([
      { store: 'requests', action: 'put', data: updated },
      {
        store: 'syncQueue',
        action: 'put',
        data: {
          id: uid('q'),
          entityType: 'REQUEST_UPSERT',
          payload: updated,
          createdAt: nowIso(),
          summary: `Request ${status}`,
        },
      },
    ]);
    await reloadFromDb();
    pushToast(`Request marked ${status}.`, 'success');
  };

  const handleDeleteRequest = async (id: string) => {
    await storage.remove('requests', id);
    await reloadFromDb();
    pushToast('Request removed.', 'info');
  };

  /* -------------------- EXPORTS & BACKUP -------------------- */
  const handleCopyWhatsapp = (supplierFilter: string | null) => {
    const lowItems = items.filter((i) => {
      if (getStockStatus(i) === 'IN_STOCK') return false;
      if (
        supplierFilter &&
        (i.supplier?.trim() || 'Unassigned Supplier') !== supplierFilter
      ) {
        return false;
      }
      return true;
    });
    if (lowItems.length === 0) {
      pushToast('No low-stock items to copy.', 'warn');
      return;
    }

    const header = supplierFilter
      ? `*Al Farooq Laptops — Reorder List (${supplierFilter})*`
      : `*Al Farooq Laptops — Full Low-Stock Reorder List*`;

    const lines = lowItems.map((it, idx) => {
      const orderQty = computeSuggestedOrderQty(it);
      return `${idx + 1}. ${it.name} [${it.sku}] — Need: *${orderQty} pcs* (In stock: ${it.qty})`;
    });

    const text = `${header}\nDate: ${new Date().toLocaleDateString('en-PK')}\n\n${lines.join('\n')}`;
    navigator.clipboard
      ?.writeText(text)
      .then(() => pushToast('Copied clean WhatsApp reorder list.', 'success'))
      .catch(() => pushToast('Clipboard blocked by browser permissions.', 'warn'));
  };

  const handleExportReorderCsv = () => {
    const lowItems = items.filter((i) => getStockStatus(i) !== 'IN_STOCK');
    const header = [
      'Supplier',
      'SKU',
      'Part Name',
      'Brand',
      'Category',
      'Current Qty',
      'Min Threshold',
      'Suggested Order Qty',
      'Last Cost (PKR)',
    ];
    const rows = lowItems.map((it) => {
      const orderQty = computeSuggestedOrderQty(it);
      return [
        it.supplier || 'Unassigned',
        it.sku,
        it.name,
        it.brand,
        it.category,
        it.qty,
        it.minThreshold,
        orderQty,
        it.costPrice,
      ]
        .map(csvEscape)
        .join(',');
    });
    downloadFile(
      `AlFarooq_Reorder_${new Date().toISOString().slice(0, 10)}.csv`,
      [header.join(','), ...rows].join('\n'),
      'text/csv'
    );
    pushToast('Exported Reorder CSV.', 'success');
  };

  const handleExportCatalogCsv = () => {
    const header = [
      'SKU',
      'Part Name',
      'Brand',
      'Category',
      'Condition',
      'Location',
      'Qty',
      'Min Threshold',
      'Cost Price (PKR)',
      'Sell Price (PKR)',
      'Supplier',
      'Warranty',
      'Compatible Models',
    ];
    const rows = items.map((it) =>
      [
        it.sku,
        it.name,
        it.brand,
        it.category,
        it.condition,
        it.location,
        it.qty,
        it.minThreshold,
        it.costPrice,
        it.sellPrice,
        it.supplier,
        it.warranty,
        (it.compatibleModels || []).join(' | '),
      ]
        .map(csvEscape)
        .join(',')
    );
    downloadFile(
      `AlFarooq_Catalog_${new Date().toISOString().slice(0, 10)}.csv`,
      [header.join(','), ...rows].join('\n'),
      'text/csv'
    );
    pushToast('Catalog exported to CSV.', 'success');
  };

  const handleExportJson = () => {
    const payload = {
      shop: 'Al Farooq Laptops',
      schemaVersion: DB_VERSION,
      exportedAt: nowIso(),
      items,
      transactions,
      requests,
      syncQueue,
    };
    downloadFile(
      `AlFarooq_FullBackup_${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
    pushToast('Full JSON backup downloaded.', 'success');
  };

  const handleRestoreJson = async (file: File) => {
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!Array.isArray(data.items) || !Array.isArray(data.transactions)) {
        throw new Error('Invalid backup file format.');
      }
      await storage.clearAndRestore({
        items: data.items,
        transactions: data.transactions,
        requests: data.requests || [],
        syncQueue: data.syncQueue || [],
      });
      await reloadFromDb();
      setSyncModalOpen(false);
      pushToast(
        `Restored ${data.items.length} parts & ${data.transactions.length} transactions.`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid file';
      pushToast(`Restore failed: ${msg}`, 'error');
    }
  };

  const handleSimulateRemoteSale = () => {
    const res = simulateRemotePhoneSale(items, transactions, requests);
    pushToast(res.message, res.ok ? 'info' : 'warn');
  };

  const handleSaveCloudConfig = async (cfg: CloudConfig) => {
    if (cfg.mode === 'supabase' && (!cfg.supabaseUrl || !cfg.supabaseKey)) {
      pushToast('Enter both Supabase URL and Anon Key.', 'warn');
      return;
    }
    await setCloudConfig(cfg);
    await reloadFromDb();
    pushToast(
      cfg.mode === 'supabase'
        ? 'Supabase config saved. Click Sync Now to test.'
        : 'Switched to Local Cloud Sandbox.',
      cfg.mode === 'supabase' ? 'success' : 'info'
    );
  };

  const openRequestsCount = useMemo(
    () => requests.filter((r) => r.status !== 'Fulfilled').length,
    [requests]
  );
  const reorderCount = useMemo(
    () => items.filter((i) => getStockStatus(i) !== 'IN_STOCK').length,
    [items]
  );

  // Suppress unused variable warning for baseFiltered while keeping clear calculation
  void baseFiltered;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        counts={{
          catalog: items.length,
          ledger: transactions.length,
          openRequests: openRequestsCount,
          reorder: reorderCount,
        }}
        onAddPart={() => {
          setEditingItem(null);
          setItemModalOpen(true);
        }}
      />

      <CounterToolbar
        deviceId={deviceId}
        isOnline={browserOnline}
        simulateOffline={simulateOffline}
        isSyncing={isSyncing}
        syncError={syncError}
        pendingCount={syncQueue.length}
        hideCost={hideCost}
        onTogglePrivacy={togglePrivacy}
        onToggleSimulateOffline={() => {
          const next = !simulateOffline;
          setSimulateOffline(next);
          if (next) {
            pushToast(
              'Simulated Offline Mode ON — counter sales still save instantaneously.',
              'warn'
            );
          } else {
            pushToast('Simulated internet restored.', 'info');
          }
        }}
        onOpenSyncModal={() => setSyncModalOpen(true)}
        onSyncNow={() => triggerSync()}
        onQuickStockIn={() => {
          setStockInItemId(null);
          setStockInOpen(true);
        }}
        onNewRequest={() => {
          setRequestPrefill('');
          setRequestModalOpen(true);
        }}
      />

      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-5 sm:px-6">
        <KpiStrip
          items={items}
          hideCost={hideCost}
          onSelectStatusFilter={(st) => {
            setStatusFilter(st);
            setActiveTab('catalog');
          }}
        />

        {!ready ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading local IndexedDB inventory...
          </div>
        ) : (
          <>
            {activeTab === 'catalog' && (
              <CatalogView
                items={items}
                filteredItems={filteredItems}
                baseCounts={baseCounts}
                brands={brands}
                categories={categories}
                searchQuery={searchQuery}
                brandFilter={brandFilter}
                categoryFilter={categoryFilter}
                statusFilter={statusFilter}
                selectedRowIdx={selectedRowIdx}
                hideCost={hideCost}
                searchInputRef={searchInputRef}
                onSearchChange={(val) => {
                  setSearchQuery(val);
                  setSelectedRowIdx(-1);
                }}
                onSearchKeyDown={handleSearchKeyDown}
                onBrandChange={setBrandFilter}
                onCategoryChange={setCategoryFilter}
                onStatusFilterChange={setStatusFilter}
                onClearFilters={() => {
                  setSearchQuery('');
                  setBrandFilter('ALL');
                  setCategoryFilter('ALL');
                  setStatusFilter('ALL');
                  setSelectedRowIdx(-1);
                }}
                onLogFromEmpty={(prefill) => {
                  setRequestPrefill(prefill);
                  setRequestModalOpen(true);
                }}
                onStockOut={(it) => setStockOutItem(it)}
                onStockIn={(it) => {
                  setStockInItemId(it.id);
                  setStockInOpen(true);
                }}
                onEdit={(it) => {
                  setEditingItem(it);
                  setItemModalOpen(true);
                }}
                onViewHistory={(it) => setHistoryItem(it)}
              />
            )}

            {activeTab === 'ledger' && (
              <LedgerView transactions={transactions} hideCost={hideCost} />
            )}

            {activeTab === 'requests' && (
              <RequestsView
                requests={requests}
                onOpenNewRequest={() => {
                  setRequestPrefill('');
                  setRequestModalOpen(true);
                }}
                onUpdateStatus={handleUpdateRequestStatus}
                onDeleteRequest={handleDeleteRequest}
              />
            )}

            {activeTab === 'reorder' && (
              <ReorderView
                items={items}
                hideCost={hideCost}
                onCopyWhatsapp={handleCopyWhatsapp}
                onExportReorderCsv={handleExportReorderCsv}
              />
            )}
          </>
        )}
      </main>

      {/* Modals */}
      <ItemModal
        open={itemModalOpen}
        editingItem={editingItem}
        onClose={() => {
          setItemModalOpen(false);
          setEditingItem(null);
        }}
        onSave={handleSaveItem}
      />

      <StockInModal
        open={stockInOpen}
        items={items}
        initialItemId={stockInItemId}
        onClose={() => setStockInOpen(false)}
        onConfirm={handleConfirmStockIn}
      />

      <StockOutModal
        open={stockOutItem !== null}
        item={stockOutItem}
        onClose={() => setStockOutItem(null)}
        onConfirm={handleConfirmStockOut}
      />

      <RequestModal
        open={requestModalOpen}
        prefillPart={requestPrefill}
        onClose={() => {
          setRequestModalOpen(false);
          setRequestPrefill('');
        }}
        onSave={handleSaveRequest}
      />

      <ItemHistoryModal
        open={historyItem !== null}
        item={historyItem}
        transactions={transactions}
        hideCost={hideCost}
        onClose={() => setHistoryItem(null)}
      />

      <SyncCloudModal
        open={syncModalOpen}
        deviceId={deviceId}
        lastSyncAt={lastSyncAt}
        cloudConfig={cloudConfig}
        syncQueue={syncQueue}
        isSyncing={isSyncing}
        onClose={() => setSyncModalOpen(false)}
        onSyncNow={() => triggerSync()}
        onExportJson={handleExportJson}
        onExportCatalogCsv={handleExportCatalogCsv}
        onRestoreJson={handleRestoreJson}
        onSimulateRemoteSale={handleSimulateRemoteSale}
        onSaveCloudConfig={handleSaveCloudConfig}
        onCopySqlSchema={() => {
          navigator.clipboard
            ?.writeText(SUPABASE_SQL_SCHEMA)
            .then(() => pushToast('Supabase SQL schema copied.', 'success'))
            .catch(() => pushToast('Clipboard unavailable.', 'warn'));
        }}
      />

      {/* Non-intrusive Toast Notifications */}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2"
      >
        {toasts.map((t) => {
          const tone =
            t.type === 'success'
              ? 'border-emerald-200 bg-emerald-950 text-emerald-50'
              : t.type === 'warn'
                ? 'border-amber-200 bg-amber-950 text-amber-50'
                : t.type === 'error'
                  ? 'border-rose-200 bg-rose-950 text-rose-50'
                  : 'border-slate-700 bg-slate-900 text-slate-50';
          return (
            <div
              key={t.id}
              className={`rounded-lg border px-4 py-2.5 text-xs font-medium shadow-lg ${tone}`}
            >
              {t.text}
            </div>
          );
        })}
      </div>
    </div>
  );
}
