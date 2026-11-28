import React from 'react';
import { Search } from 'lucide-react';
import { formatPKR, getStockStatus } from '../lib/utils';
import type { InventoryItem, StockStatus } from '../types/inventory';

interface CatalogViewProps {
  items: InventoryItem[];
  filteredItems: InventoryItem[];
  baseCounts: {
    all: number;
    inStock: number;
    lowStock: number;
    outOfStock: number;
  };
  brands: string[];
  categories: string[];
  searchQuery: string;
  brandFilter: string;
  categoryFilter: string;
  statusFilter: 'ALL' | StockStatus;
  selectedRowIdx: number;
  hideCost: boolean;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onSearchChange: (val: string) => void;
  onSearchKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onBrandChange: (val: string) => void;
  onCategoryChange: (val: string) => void;
  onStatusFilterChange: (val: 'ALL' | StockStatus) => void;
  onClearFilters: () => void;
  onLogFromEmpty: (prefill: string) => void;
  onStockOut: (item: InventoryItem) => void;
  onStockIn: (item: InventoryItem) => void;
  onEdit: (item: InventoryItem) => void;
  onViewHistory: (item: InventoryItem) => void;
}

export const CatalogView: React.FC<CatalogViewProps> = ({
  items,
  filteredItems,
  baseCounts,
  brands,
  categories,
  searchQuery,
  brandFilter,
  categoryFilter,
  statusFilter,
  selectedRowIdx,
  hideCost,
  searchInputRef,
  onSearchChange,
  onSearchKeyDown,
  onBrandChange,
  onCategoryChange,
  onStatusFilterChange,
  onClearFilters,
  onLogFromEmpty,
  onStockOut,
  onStockIn,
  onEdit,
  onViewHistory,
}) => {
  const statusButtons: Array<{
    key: 'ALL' | StockStatus;
    label: string;
    count: number;
  }> = [
    { key: 'ALL', label: 'All Items', count: baseCounts.all },
    { key: 'IN_STOCK', label: 'In Stock', count: baseCounts.inStock },
    { key: 'LOW_STOCK', label: 'Low Stock', count: baseCounts.lowStock },
    { key: 'OUT_OF_STOCK', label: 'Out of Stock', count: baseCounts.outOfStock },
  ];

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      {/* Search & Filter Toolbar */}
      <div className="space-y-3 border-b border-slate-200 p-4">
        <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-[1fr_180px_190px]">
          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={onSearchKeyDown}
              placeholder="Search part, laptop model (e.g. T480, 450 G5, 5490), SKU, shelf rack, or supplier..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2.5 pl-9 pr-20 text-sm text-slate-900 outline-none transition-colors focus:border-blue-600 focus:bg-white"
            />
            <span className="pointer-events-none absolute right-2.5 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-500">
              Press /
            </span>
          </div>

          <select
            aria-label="Filter by Brand"
            value={brandFilter}
            onChange={(e) => onBrandChange(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-600"
          >
            <option value="ALL">All Brands</option>
            {brands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Category"
            value={categoryFilter}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-600"
          >
            <option value="ALL">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {statusButtons.map((btn) => {
              const active = statusFilter === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => onStatusFilterChange(btn.key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {btn.label}{' '}
                  <span className="ml-1 font-mono tabular-nums text-slate-400">
                    {btn.count}
                  </span>
                </button>
              );
            })}
          </div>

          <span className="text-xs text-slate-500 tabular-nums">
            Showing {filteredItems.length} of {items.length} parts · Local IndexedDB
          </span>
        </div>
      </div>

      {/* Empty State */}
      {filteredItems.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <h3 className="text-base font-bold text-slate-900">
            No matching parts found in local catalog
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Log what the customer asked for so you remember to source it, or reset your filters.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onLogFromEmpty(searchQuery)}
              className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
            >
              + Log Customer Demand
            </button>
            <button
              type="button"
              onClick={onClearFilters}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Clear Search &amp; Filters
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                  <th className="px-4 py-2.5">Part, SKU &amp; Compatible Models</th>
                  <th className="px-4 py-2.5">Category &amp; Brand</th>
                  <th className="px-4 py-2.5">Shelf / Rack</th>
                  <th className="px-4 py-2.5">Stock Status</th>
                  <th className="px-4 py-2.5 text-right">Prices (PKR)</th>
                  <th className="px-4 py-2.5">Supplier &amp; Warranty</th>
                  <th className="px-4 py-2.5 text-right">Counter Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredItems.map((it, idx) => {
                  const st = getStockStatus(it);
                  const isSelected = idx === selectedRowIdx;

                  const modelsList = (it.compatibleModels || []).slice(0, 4);
                  const extraModels = (it.compatibleModels || []).length - 4;

                  return (
                    <tr
                      key={it.id}
                      className={`transition-colors ${
                        isSelected
                          ? 'bg-blue-50/80 ring-1 ring-inset ring-blue-300'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="px-4 py-3 align-top">
                        <div className="font-semibold text-slate-900">{it.name}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span className="font-mono font-medium text-slate-700">
                            {it.sku}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{it.condition}</span>
                        </div>
                        {modelsList.length > 0 && (
                          <div className="mt-1 text-xs text-slate-500">
                            Fits: {modelsList.join(' · ')}
                            {extraModels > 0 ? ` · +${extraModels} more` : ''}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <div className="font-medium text-slate-900">{it.category}</div>
                        <div className="text-xs text-slate-500">{it.brand}</div>
                      </td>

                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <span className="font-mono text-xs font-semibold text-indigo-800">
                          {it.location}
                        </span>
                      </td>

                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        {st === 'IN_STOCK' && (
                          <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                            In Stock · {it.qty}
                          </span>
                        )}
                        {st === 'LOW_STOCK' && (
                          <span className="font-mono text-xs font-semibold text-amber-700 tabular-nums">
                            Low Stock · {it.qty}/{it.minThreshold}
                          </span>
                        )}
                        {st === 'OUT_OF_STOCK' && (
                          <span className="font-mono text-xs font-semibold text-rose-700 tabular-nums">
                            Out of Stock · 0
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right align-top whitespace-nowrap tabular-nums">
                        <div className="font-semibold text-slate-900">
                          {formatPKR(it.sellPrice)}
                        </div>
                        <div className="text-xs text-slate-500">
                          {hideCost ? 'Cost: •••••' : `Cost: ${formatPKR(it.costPrice)}`}
                        </div>
                      </td>

                      <td className="px-4 py-3 align-top">
                        <div className="font-medium text-slate-800">
                          {it.supplier || '—'}
                        </div>
                        <div className="text-xs text-slate-500">
                          Warranty: {it.warranty}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right align-top whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={it.qty <= 0}
                            onClick={() => onStockOut(it)}
                            className="rounded-md bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                          >
                            - Out
                          </button>
                          <button
                            type="button"
                            onClick={() => onStockIn(it)}
                            className="rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 cursor-pointer"
                          >
                            + In
                          </button>
                          <button
                            type="button"
                            onClick={() => onEdit(it)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onViewHistory(it)}
                            className="rounded-md px-2 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                          >
                            Log
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Responsive Cards */}
          <div className="divide-y divide-slate-200 lg:hidden">
            {filteredItems.map((it) => {
              const st = getStockStatus(it);
              return (
                <div key={it.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold text-slate-900">{it.name}</div>
                      <div className="mt-0.5 font-mono text-xs text-slate-500">
                        {it.sku} · {it.brand} · {it.category}
                      </div>
                    </div>
                    <div className="shrink-0 font-mono text-xs font-semibold tabular-nums">
                      {st === 'IN_STOCK' && (
                        <span className="text-emerald-700">In Stock · {it.qty}</span>
                      )}
                      {st === 'LOW_STOCK' && (
                        <span className="text-amber-700">Low · {it.qty}</span>
                      )}
                      {st === 'OUT_OF_STOCK' && (
                        <span className="text-rose-700">Out · 0</span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                    <div>
                      <span className="text-slate-500">Location</span>
                      <div className="font-mono font-semibold text-indigo-800">
                        {it.location}
                      </div>
                    </div>
                    <div className="tabular-nums">
                      <span className="text-slate-500">Sell Price</span>
                      <div className="font-semibold text-slate-900">
                        {formatPKR(it.sellPrice)}{' '}
                        {!hideCost && (
                          <span className="font-normal text-slate-500">
                            ({formatPKR(it.costPrice)})
                          </span>
                        )}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500">Condition</span>
                      <div className="font-medium text-slate-800">{it.condition}</div>
                    </div>
                    <div>
                      <span className="text-slate-500">Warranty</span>
                      <div className="font-medium text-slate-800">{it.warranty}</div>
                    </div>
                  </div>

                  {(it.compatibleModels || []).length > 0 && (
                    <div className="text-xs text-slate-500">
                      Fits: {it.compatibleModels.join(' · ')}
                    </div>
                  )}

                  <div className="grid grid-cols-[1fr_1fr_auto_auto] gap-2">
                    <button
                      type="button"
                      disabled={it.qty <= 0}
                      onClick={() => onStockOut(it)}
                      className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-40 cursor-pointer"
                    >
                      - Sell / Out
                    </button>
                    <button
                      type="button"
                      onClick={() => onStockIn(it)}
                      className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      + Restock
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(it)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onViewHistory(it)}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      Log
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
};
