import type {
  CloudConfig,
  CustomerRequest,
  InventoryItem,
  StockTransaction,
  SyncQueueOp,
} from '../types/inventory';
import { type AtomicOp, storage } from './storage';
import { nowIso, uid } from './utils';

const SANDBOX_KEY = 'alf_cloud_sandbox_v1';

interface SandboxCloud {
  items: InventoryItem[];
  transactions: StockTransaction[];
  requests: CustomerRequest[];
}

export const SUPABASE_SQL_SCHEMA = `-- 1. Inventory Items Table
create table if not exists public.alf_items (
  id text primary key,
  sku text not null,
  name text not null,
  category text not null,
  brand text not null,
  compatible_models jsonb not null default '[]'::jsonb,
  condition text not null,
  location text not null,
  qty integer not null default 0,
  min_threshold integer not null default 2,
  cost_price numeric not null default 0,
  sell_price numeric not null default 0,
  supplier text not null default '',
  warranty text not null default 'No Warranty',
  updated_at timestamptz not null default now(),
  updated_by_device text
);

-- 2. Append-Only Stock Movement Log (Delta Sync Source of Truth)
create table if not exists public.alf_transactions (
  id text primary key,
  item_id text not null references public.alf_items(id) on delete cascade,
  item_name text not null,
  sku text not null,
  type text not null,
  delta_qty integer not null,
  balance_after integer not null,
  unit_cost numeric,
  unit_price numeric,
  list_price numeric,
  supplier text,
  note text,
  warranty text,
  device_id text not null,
  timestamp timestamptz not null default now()
);

-- 3. Customer Out-of-Stock Demand Requests
create table if not exists public.alf_requests (
  id text primary key,
  part_name text not null,
  laptop_model text not null,
  customer_name text,
  customer_phone text,
  quoted_price numeric,
  notes text,
  status text not null default 'Pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.alf_items enable row level security;
alter table public.alf_transactions enable row level security;
alter table public.alf_requests enable row level security;

create policy "Allow shop access" on public.alf_items for all using (true) with check (true);
create policy "Allow shop tx access" on public.alf_transactions for all using (true) with check (true);
create policy "Allow shop req access" on public.alf_requests for all using (true) with check (true);`;

export interface SyncResult {
  status: 'synced' | 'offline' | 'error';
  message: string;
  pushedCount: number;
  remoteMergedCount: number;
}

export async function getCloudConfig(): Promise<CloudConfig> {
  return storage.getMeta<CloudConfig>('cloudConfig', {
    mode: 'sandbox',
    supabaseUrl: '',
    supabaseKey: '',
  });
}

export async function setCloudConfig(cfg: CloudConfig): Promise<void> {
  await storage.setMeta('cloudConfig', cfg);
}

function readSandboxCloud(): SandboxCloud | null {
  try {
    const raw = localStorage.getItem(SANDBOX_KEY);
    return raw ? (JSON.parse(raw) as SandboxCloud) : null;
  } catch {
    return null;
  }
}

function writeSandboxCloud(data: SandboxCloud): void {
  localStorage.setItem(SANDBOX_KEY, JSON.stringify(data));
}

export async function runCloudSync(params: {
  items: InventoryItem[];
  transactions: StockTransaction[];
  requests: CustomerRequest[];
  syncQueue: SyncQueueOp[];
  simulateOffline: boolean;
}): Promise<SyncResult> {
  const { items, transactions, requests, syncQueue, simulateOffline } = params;

  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine && !simulateOffline : !simulateOffline;
  if (!isOnline) {
    return {
      status: 'offline',
      message: 'Offline — changes remain safely queued in IndexedDB',
      pushedCount: 0,
      remoteMergedCount: 0,
    };
  }

  try {
    const cfg = await getCloudConfig();
    if (cfg.mode === 'supabase' && cfg.supabaseUrl && cfg.supabaseKey) {
      const pushedCount = await syncWithSupabase(cfg, syncQueue, transactions);
      await storage.setMeta('lastSyncAt', nowIso());
      return {
        status: 'synced',
        message: `Synced ${pushedCount} operation(s) to Supabase.`,
        pushedCount,
        remoteMergedCount: 0,
      };
    }

    const { pushedCount, remoteMergedCount } = await syncWithSandbox(
      syncQueue,
      items,
      transactions,
      requests
    );
    await storage.setMeta('lastSyncAt', nowIso());

    if (remoteMergedCount > 0) {
      return {
        status: 'synced',
        message: `Synced and merged ${remoteMergedCount} remote transaction(s) safely.`,
        pushedCount,
        remoteMergedCount,
      };
    }
    if (pushedCount > 0) {
      return {
        status: 'synced',
        message: `Synced ${pushedCount} offline change(s) to cloud.`,
        pushedCount,
        remoteMergedCount,
      };
    }
    return {
      status: 'synced',
      message: 'Everything is up to date.',
      pushedCount: 0,
      remoteMergedCount: 0,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network/Cloud sync error';
    return {
      status: 'error',
      message: msg,
      pushedCount: 0,
      remoteMergedCount: 0,
    };
  }
}

async function syncWithSandbox(
  queue: SyncQueueOp[],
  localItems: InventoryItem[],
  localTransactions: StockTransaction[],
  localRequests: CustomerRequest[]
): Promise<{ pushedCount: number; remoteMergedCount: number }> {
  await new Promise((r) => setTimeout(r, 220));

  let cloud = readSandboxCloud();
  if (!cloud) {
    cloud = {
      items: structuredClone(localItems),
      transactions: structuredClone(localTransactions),
      requests: structuredClone(localRequests),
    };
    writeSandboxCloud(cloud);
  }

  const cloudTxIds = new Set(cloud.transactions.map((t) => t.id));
  const cloudItemsMap = new Map(cloud.items.map((i) => [i.id, i]));
  const cloudReqMap = new Map(cloud.requests.map((r) => [r.id, r]));

  const sortedQueue = [...queue].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  for (const op of sortedQueue) {
    if (op.entityType === 'ITEM_UPSERT') {
      const incoming = op.payload as InventoryItem;
      const existing = cloudItemsMap.get(incoming.id);
      if (!existing) {
        cloudItemsMap.set(incoming.id, structuredClone(incoming));
      } else if (incoming.updatedAt >= existing.updatedAt) {
        const preservedQty = existing.qty;
        cloudItemsMap.set(incoming.id, { ...structuredClone(incoming), qty: preservedQty });
      }
    } else if (op.entityType === 'ITEM_DELETE') {
      const payload = op.payload as { id: string };
      cloudItemsMap.delete(payload.id);
    } else if (op.entityType === 'STOCK_TX') {
      const tx = op.payload as StockTransaction;
      if (!cloudTxIds.has(tx.id)) {
        cloudTxIds.add(tx.id);
        cloud.transactions.push({ ...tx, synced: true });
        const item = cloudItemsMap.get(tx.itemId);
        if (item && tx.type !== 'INITIAL') {
          item.qty = Math.max(0, (Number(item.qty) || 0) + Number(tx.deltaQty));
          item.updatedAt = nowIso();
        }
      }
    } else if (op.entityType === 'REQUEST_UPSERT') {
      const req = op.payload as CustomerRequest;
      const existing = cloudReqMap.get(req.id);
      if (!existing || req.updatedAt >= existing.updatedAt) {
        cloudReqMap.set(req.id, structuredClone(req));
      }
    }
  }

  cloud.items = Array.from(cloudItemsMap.values());
  cloud.requests = Array.from(cloudReqMap.values());
  writeSandboxCloud(cloud);

  const localTxIds = new Set(localTransactions.map((t) => t.id));
  const localItemsMap = new Map(
    localItems.map((i) => [i.id, structuredClone(i)])
  );
  const localReqMap = new Map(localRequests.map((r) => [r.id, r]));
  const ops: AtomicOp[] = [];

  for (const tx of localTransactions) {
    if (!tx.synced) {
      ops.push({ store: 'transactions', action: 'put', data: { ...tx, synced: true } });
    }
  }

  let remoteMergedCount = 0;
  for (const cItem of cloud.items) {
    const lItem = localItemsMap.get(cItem.id);
    if (!lItem) {
      localItemsMap.set(cItem.id, structuredClone(cItem));
      ops.push({ store: 'items', action: 'put', data: cItem });
    } else if (cItem.updatedAt > lItem.updatedAt) {
      localItemsMap.set(cItem.id, { ...structuredClone(cItem), qty: lItem.qty });
    }
  }

  for (const cTx of cloud.transactions) {
    if (!localTxIds.has(cTx.id)) {
      remoteMergedCount++;
      ops.push({ store: 'transactions', action: 'put', data: { ...cTx, synced: true } });
      const lItem = localItemsMap.get(cTx.itemId);
      if (lItem && cTx.type !== 'INITIAL') {
        lItem.qty = Math.max(0, (Number(lItem.qty) || 0) + Number(cTx.deltaQty));
        lItem.updatedAt = cTx.timestamp;
      }
    }
  }

  for (const item of localItemsMap.values()) {
    ops.push({ store: 'items', action: 'put', data: item });
  }

  for (const cReq of cloud.requests) {
    const lReq = localReqMap.get(cReq.id);
    if (!lReq || cReq.updatedAt > lReq.updatedAt) {
      ops.push({ store: 'requests', action: 'put', data: cReq });
    }
  }

  for (const q of queue) {
    ops.push({ store: 'syncQueue', action: 'delete', key: q.id });
  }

  if (ops.length) await storage.atomicWrite(ops);

  return {
    pushedCount: sortedQueue.length,
    remoteMergedCount,
  };
}

async function syncWithSupabase(
  cfg: CloudConfig,
  queue: SyncQueueOp[],
  localTransactions: StockTransaction[]
): Promise<number> {
  const base = cfg.supabaseUrl.replace(/\/+$/, '');
  const headers: Record<string, string> = {
    apikey: cfg.supabaseKey,
    Authorization: `Bearer ${cfg.supabaseKey}`,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates',
  };

  for (const op of queue) {
    let url = '';
    let method = 'POST';
    let body: unknown = null;

    if (op.entityType === 'ITEM_UPSERT') {
      const it = op.payload as InventoryItem;
      url = `${base}/rest/v1/alf_items`;
      body = {
        id: it.id,
        sku: it.sku,
        name: it.name,
        category: it.category,
        brand: it.brand,
        compatible_models: it.compatibleModels || [],
        condition: it.condition,
        location: it.location,
        qty: it.qty,
        min_threshold: it.minThreshold,
        cost_price: it.costPrice,
        sell_price: it.sellPrice,
        supplier: it.supplier,
        warranty: it.warranty,
        updated_at: it.updatedAt,
        updated_by_device: it.updatedByDevice,
      };
    } else if (op.entityType === 'ITEM_DELETE') {
      const p = op.payload as { id: string };
      url = `${base}/rest/v1/alf_items?id=eq.${encodeURIComponent(p.id)}`;
      method = 'DELETE';
    } else if (op.entityType === 'STOCK_TX') {
      const tx = op.payload as StockTransaction;
      url = `${base}/rest/v1/alf_transactions`;
      body = {
        id: tx.id,
        item_id: tx.itemId,
        item_name: tx.itemName,
        sku: tx.sku,
        type: tx.type,
        delta_qty: tx.deltaQty,
        balance_after: tx.balanceAfter,
        unit_cost: tx.unitCost,
        unit_price: tx.unitPrice,
        list_price: tx.listPrice,
        supplier: tx.supplier,
        note: tx.note,
        warranty: tx.warranty,
        device_id: tx.deviceId,
        timestamp: tx.timestamp,
      };
    } else if (op.entityType === 'REQUEST_UPSERT') {
      const r = op.payload as CustomerRequest;
      url = `${base}/rest/v1/alf_requests`;
      body = {
        id: r.id,
        part_name: r.partName,
        laptop_model: r.laptopModel,
        customer_name: r.customerName,
        customer_phone: r.customerPhone,
        quoted_price: r.quotedPrice,
        notes: r.notes,
        status: r.status,
        created_at: r.createdAt,
        updated_at: r.updatedAt,
      };
    }

    if (url) {
      const res = await fetch(url, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) throw new Error(`Supabase HTTP ${res.status}`);
    }
  }

  const ops: AtomicOp[] = queue.map((q) => ({
    store: 'syncQueue',
    action: 'delete',
    key: q.id,
  }));
  for (const tx of localTransactions) {
    if (!tx.synced) {
      ops.push({ store: 'transactions', action: 'put', data: { ...tx, synced: true } });
    }
  }
  if (ops.length) await storage.atomicWrite(ops);
  return queue.length;
}

export function simulateRemotePhoneSale(
  items: InventoryItem[],
  transactions: StockTransaction[],
  requests: CustomerRequest[]
): { ok: boolean; sku?: string; message: string } {
  let cloud = readSandboxCloud();
  if (!cloud) {
    cloud = {
      items: structuredClone(items),
      transactions: structuredClone(transactions),
      requests: structuredClone(requests),
    };
  }
  const candidate = cloud.items.find((i) => i.qty > 0);
  if (!candidate) {
    return { ok: false, message: 'No stocked item available in cloud replica to simulate.' };
  }
  candidate.qty -= 1;
  candidate.updatedAt = nowIso();
  cloud.transactions.push({
    id: uid('tx_mob'),
    itemId: candidate.id,
    itemName: candidate.name,
    sku: candidate.sku,
    type: 'STOCK_OUT',
    deltaQty: -1,
    balanceAfter: candidate.qty,
    unitCost: candidate.costPrice,
    unitPrice: candidate.sellPrice,
    listPrice: candidate.sellPrice,
    supplier: candidate.supplier,
    note: 'Remote sale from Owner Mobile',
    warranty: candidate.warranty,
    deviceId: 'MOBILE-OWNER',
    timestamp: nowIso(),
    synced: true,
  });
  writeSandboxCloud(cloud);
  return {
    ok: true,
    sku: candidate.sku,
    message: `Remote phone sold 1x ${candidate.sku}. Click Sync Now to merge delta.`,
  };
}
