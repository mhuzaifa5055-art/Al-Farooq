import type { InventoryItem, StockStatus } from '../types/inventory';

export function uid(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function formatPKR(num: number | undefined | null): string {
  const val = Number(num) || 0;
  return `Rs ${val.toLocaleString('en-PK')}`;
}

export function formatDate(iso: string | undefined | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('en-PK', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getStockStatus(item: Pick<InventoryItem, 'qty' | 'minThreshold'>): StockStatus {
  if (item.qty <= 0) return 'OUT_OF_STOCK';
  if (item.qty <= item.minThreshold) return 'LOW_STOCK';
  return 'IN_STOCK';
}

export function csvEscape(val: unknown): string {
  const s = String(val ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function downloadFile(filename: string, content: string, mime = 'text/plain'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function cleanWhatsAppPhone(phone: string | undefined | null): string {
  const clean = (phone || '').replace(/[^0-9]/g, '');
  if (!clean) return '';
  return clean.startsWith('03') ? `92${clean.slice(1)}` : clean;
}

export function computeSuggestedOrderQty(item: Pick<InventoryItem, 'qty' | 'minThreshold'>): number {
  const target = Math.max(item.minThreshold * 2, item.minThreshold + 2) - item.qty;
  return Math.max(1, target);
}
