import React, { useState } from 'react';
import { formatDate, formatPKR } from '../lib/utils';
import type { StockTransaction, TransactionType } from '../types/inventory';

interface LedgerViewProps {
  transactions: StockTransaction[];
  hideCost: boolean;
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  transactions,
  hideCost,
}) => {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | TransactionType>('ALL');

  const q = query.trim().toLowerCase();
  const rows = transactions.filter((tx) => {
    if (typeFilter !== 'ALL' && tx.type !== typeFilter) return false;
    if (q) {
      const hay = `${tx.itemName} ${tx.sku} ${tx.note || ''} ${tx.supplier || ''} ${tx.deviceId}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Immutable Audit &amp; Stock Movement Log
          </h2>
          <p className="text-xs text-slate-500">
            Append-only ledger used for multi-device delta sync and counter auditing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by part, SKU, note..."
            className="min-w-[220px] rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600 focus:bg-white"
          />
          <select
            aria-label="Filter movement type"
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as 'ALL' | TransactionType)
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-600"
          >
            <option value="ALL">All Movements</option>
            <option value="STOCK_OUT">Sales / Stock-Out</option>
            <option value="STOCK_IN">Restocks / Stock-In</option>
            <option value="ADJUSTMENT">Adjustments</option>
            <option value="INITIAL">Opening Stock</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
              <th className="px-4 py-2.5">Time &amp; Device</th>
              <th className="px-4 py-2.5">Type</th>
              <th className="px-4 py-2.5">Part &amp; SKU</th>
              <th className="px-4 py-2.5 text-right">Qty Change</th>
              <th className="px-4 py-2.5 text-right">Balance</th>
              <th className="px-4 py-2.5 text-right">Rate (PKR)</th>
              <th className="px-4 py-2.5">Note / Warranty</th>
              <th className="px-4 py-2.5">Sync</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-4 py-10 text-center text-sm text-slate-500"
                >
                  No stock movements match your filter.
                </td>
              </tr>
            ) : (
              rows.slice(0, 200).map((tx) => {
                const deltaStr =
                  tx.deltaQty > 0 ? `+${tx.deltaQty}` : `${tx.deltaQty}`;
                const deltaColor =
                  tx.deltaQty > 0
                    ? 'text-emerald-700'
                    : tx.deltaQty < 0
                      ? 'text-rose-700'
                      : 'text-slate-800';
                const rateLabel =
                  tx.type === 'STOCK_OUT'
                    ? `${formatPKR(tx.unitPrice)} / unit`
                    : hideCost
                      ? '•••••'
                      : `${formatPKR(tx.unitCost)} cost`;

                return (
                  <tr key={tx.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      <div className="text-xs font-semibold text-slate-900 tabular-nums">
                        {formatDate(tx.timestamp)}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {tx.deviceId}
                      </div>
                    </td>

                    <td className="px-4 py-3 align-top whitespace-nowrap font-mono text-xs font-semibold">
                      {tx.type === 'STOCK_OUT' && (
                        <span className="text-rose-700">STOCK OUT</span>
                      )}
                      {tx.type === 'STOCK_IN' && (
                        <span className="text-emerald-700">STOCK IN</span>
                      )}
                      {tx.type !== 'STOCK_OUT' && tx.type !== 'STOCK_IN' && (
                        <span className="text-slate-600">{tx.type}</span>
                      )}
                    </td>

                    <td className="px-4 py-3 align-top">
                      <div className="font-medium text-slate-900">{tx.itemName}</div>
                      <div className="font-mono text-xs text-slate-500">{tx.sku}</div>
                    </td>

                    <td
                      className={`px-4 py-3 text-right align-top font-mono font-bold tabular-nums ${deltaColor}`}
                    >
                      {deltaStr}
                    </td>

                    <td className="px-4 py-3 text-right align-top font-mono font-semibold text-slate-900 tabular-nums">
                      {tx.balanceAfter}
                    </td>

                    <td className="px-4 py-3 text-right align-top text-xs font-medium text-slate-800 whitespace-nowrap tabular-nums">
                      {rateLabel}
                    </td>

                    <td className="px-4 py-3 align-top text-xs text-slate-700">
                      <div>{tx.note || '—'}</div>
                      {tx.warranty && (
                        <div className="text-slate-500">
                          Warranty: {tx.warranty}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3 align-top whitespace-nowrap font-mono text-xs font-semibold">
                      {tx.synced ? (
                        <span className="text-emerald-700">Synced</span>
                      ) : (
                        <span className="text-amber-700">Pending</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
