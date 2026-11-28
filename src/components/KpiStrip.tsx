import React from 'react';
import { formatPKR } from '../lib/utils';
import type { InventoryItem, StockStatus } from '../types/inventory';

interface KpiStripProps {
  items: InventoryItem[];
  hideCost: boolean;
  onSelectStatusFilter: (status: 'ALL' | StockStatus) => void;
}

export const KpiStrip: React.FC<KpiStripProps> = ({
  items,
  hideCost,
  onSelectStatusFilter,
}) => {
  let totalUnits = 0;
  let lowCount = 0;
  let outCount = 0;
  let sellVal = 0;
  let costVal = 0;

  for (const it of items) {
    totalUnits += it.qty;
    if (it.qty <= 0) outCount++;
    else if (it.qty <= it.minThreshold) lowCount++;
    sellVal += it.qty * it.sellPrice;
    costVal += it.qty * it.costPrice;
  }

  return (
    <section
      aria-label="Inventory Summary"
      className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5"
    >
      <button
        type="button"
        onClick={() => onSelectStatusFilter('ALL')}
        className="rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-blue-400 cursor-pointer"
      >
        <div className="text-xs font-medium text-slate-500">Catalog SKUs</div>
        <div className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
          {items.length}
        </div>
        <div className="mt-1 text-xs text-slate-500">
          Active laptop parts &amp; accessories
        </div>
      </button>

      <button
        type="button"
        onClick={() => onSelectStatusFilter('IN_STOCK')}
        className="rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-blue-400 cursor-pointer"
      >
        <div className="text-xs font-medium text-slate-500">Units in Stock</div>
        <div className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
          {totalUnits}
        </div>
        <div className="mt-1 text-xs text-slate-500">
          Ready on counter shelves
        </div>
      </button>

      <button
        type="button"
        onClick={() => onSelectStatusFilter('LOW_STOCK')}
        className="rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-amber-400 cursor-pointer"
      >
        <div className="text-xs font-medium text-slate-500">Low-Stock Alerts</div>
        <div className="mt-1.5 text-2xl font-bold tracking-tight text-amber-600 tabular-nums">
          {lowCount}
        </div>
        <div className="mt-1 text-xs text-slate-500">
          At or below min threshold
        </div>
      </button>

      <button
        type="button"
        onClick={() => onSelectStatusFilter('OUT_OF_STOCK')}
        className="rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-rose-400 cursor-pointer"
      >
        <div className="text-xs font-medium text-slate-500">Out of Stock</div>
        <div className="mt-1.5 text-2xl font-bold tracking-tight text-rose-600 tabular-nums">
          {outCount}
        </div>
        <div className="mt-1 text-xs text-slate-500">
          Needs supplier reorder
        </div>
      </button>

      <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-4 md:col-span-1">
        <div className="text-xs font-medium text-slate-500">
          Stock Value (PKR)
        </div>
        <div className="mt-1.5 text-2xl font-bold tracking-tight text-emerald-700 tabular-nums">
          {formatPKR(sellVal)}
        </div>
        <div className="mt-1 text-xs text-slate-500 tabular-nums">
          {hideCost
            ? 'Cost: •••••• (Hidden)'
            : `Cost: ${formatPKR(costVal)} · Margin: ${formatPKR(sellVal - costVal)}`}
        </div>
      </div>
    </section>
  );
};
