import React from 'react';
import {
  computeSuggestedOrderQty,
  formatPKR,
  getStockStatus,
} from '../lib/utils';
import type { InventoryItem } from '../types/inventory';

interface ReorderViewProps {
  items: InventoryItem[];
  hideCost: boolean;
  onCopyWhatsapp: (supplierName: string | null) => void;
  onExportReorderCsv: () => void;
}

export const ReorderView: React.FC<ReorderViewProps> = ({
  items,
  hideCost,
  onCopyWhatsapp,
  onExportReorderCsv,
}) => {
  const reorderItems = items.filter((i) => getStockStatus(i) !== 'IN_STOCK');
  const groups: Record<string, InventoryItem[]> = {};

  for (const it of reorderItems) {
    const sup = it.supplier?.trim() || 'Unassigned Supplier';
    if (!groups[sup]) groups[sup] = [];
    groups[sup].push(it);
  }
  const supplierNames = Object.keys(groups).sort();

  const dirMap: Record<
    string,
    { skus: number; units: number; lowOut: number; cats: Set<string> }
  > = {};
  for (const it of items) {
    const sup = it.supplier?.trim() || 'Unassigned Supplier';
    if (!dirMap[sup]) {
      dirMap[sup] = { skus: 0, units: 0, lowOut: 0, cats: new Set() };
    }
    dirMap[sup].skus++;
    dirMap[sup].units += it.qty;
    if (getStockStatus(it) !== 'IN_STOCK') dirMap[sup].lowOut++;
    dirMap[sup].cats.add(it.category);
  }
  const dirNames = Object.keys(dirMap).sort();

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Automated Low-Stock &amp; Out-of-Stock Reorder List
            </h2>
            <p className="text-xs text-slate-500">
              Grouped by supplier for fast WhatsApp ordering and Hall Road / Hafeez Center runs.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onCopyWhatsapp(null)}
              className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              Copy Full WhatsApp Order
            </button>
            <button
              type="button"
              onClick={onExportReorderCsv}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Export Reorder CSV
            </button>
          </div>
        </div>

        <div className="space-y-4 p-4">
          {supplierNames.length === 0 ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
              All items are currently above their minimum stock threshold.
            </div>
          ) : (
            supplierNames.map((sup) => {
              const list = groups[sup];
              const estTotal = list.reduce((sum, it) => {
                const orderQty = computeSuggestedOrderQty(it);
                return sum + orderQty * it.costPrice;
              }, 0);

              return (
                <div
                  key={sup}
                  className="overflow-hidden rounded-lg border border-slate-200"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-bold text-slate-900">{sup}</span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs font-medium text-slate-500 tabular-nums">
                        {list.length} item(s)
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-xs font-semibold text-slate-700 tabular-nums">
                        Est. Order:{' '}
                        {hideCost ? '•••••' : formatPKR(estTotal)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onCopyWhatsapp(sup)}
                        className="rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        Copy WhatsApp List
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-slate-200 bg-white text-xs font-semibold text-slate-500">
                          <th className="px-4 py-2">Part &amp; SKU</th>
                          <th className="px-4 py-2">Current</th>
                          <th className="px-4 py-2 text-right">Suggested Order</th>
                          <th className="px-4 py-2 text-right">Last Cost</th>
                          <th className="px-4 py-2 text-right">Est. Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {list.map((it) => {
                          const orderQty = computeSuggestedOrderQty(it);
                          const lineCost = orderQty * it.costPrice;
                          return (
                            <tr key={it.id} className="hover:bg-slate-50/60">
                              <td className="px-4 py-2.5">
                                <div className="font-medium text-slate-900">
                                  {it.name}
                                </div>
                                <div className="font-mono text-xs text-slate-500">
                                  {it.sku}
                                </div>
                              </td>
                              <td className="px-4 py-2.5 font-mono text-xs font-semibold tabular-nums">
                                {it.qty === 0 ? (
                                  <span className="text-rose-700">OUT · 0</span>
                                ) : (
                                  <span className="text-amber-700">
                                    LOW · {it.qty}/{it.minThreshold}
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                                {orderQty} pcs
                              </td>
                              <td className="px-4 py-2.5 text-right text-xs text-slate-700 tabular-nums">
                                {hideCost ? '•••••' : formatPKR(it.costPrice)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-semibold text-slate-900 tabular-nums">
                                {hideCost ? '•••••' : formatPKR(lineCost)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Supplier Directory */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 p-4">
          <h2 className="text-sm font-bold text-slate-900">
            Supplier Catalog Summary
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                <th className="px-4 py-2.5">Supplier Name</th>
                <th className="px-4 py-2.5 text-right">SKUs Supplied</th>
                <th className="px-4 py-2.5 text-right">Units in Stock</th>
                <th className="px-4 py-2.5">Stock Health</th>
                <th className="px-4 py-2.5">Categories</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {dirNames.map((sup) => {
                const d = dirMap[sup];
                return (
                  <tr key={sup} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-semibold text-slate-900">{sup}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                      {d.skus}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                      {d.units}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold tabular-nums">
                      {d.lowOut > 0 ? (
                        <span className="text-amber-700">
                          {d.lowOut} alert(s)
                        </span>
                      ) : (
                        <span className="text-emerald-700">Healthy</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {[...d.cats].sort().join(' · ')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
