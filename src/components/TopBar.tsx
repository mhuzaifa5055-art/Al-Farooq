import React from 'react';
import { Plus } from 'lucide-react';
import type { AppTab } from '../types/inventory';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  counts: {
    catalog: number;
    ledger: number;
    openRequests: number;
    reorder: number;
  };
  onAddPart: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  counts,
  onAddPart,
}) => {
  const navItems: Array<{ id: AppTab; label: string; count: number }> = [
    { id: 'catalog', label: 'Parts Catalog', count: counts.catalog },
    { id: 'ledger', label: 'Movement Log', count: counts.ledger },
    { id: 'requests', label: 'Customer Requests', count: counts.openRequests },
    { id: 'reorder', label: 'Reorder & Suppliers', count: counts.reorder },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={() => onSelectTab('catalog')}
          className="text-left text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Al Farooq Laptops
        </button>

        <nav
          aria-label="Primary Workspace Navigation"
          className="hidden lg:flex items-center gap-6"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`border-b-2 py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'border-blue-600 text-slate-950 font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-950'
                }`}
              >
                {item.label}
                <span className="ml-1.5 font-mono text-xs tabular-nums text-slate-400">
                  {item.count}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onAddPart}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New Part SKU
          </button>
        </div>
      </div>

      {/* Mobile / Tablet compact horizontal nav bar */}
      <nav
        aria-label="Mobile Navigation"
        className="flex lg:hidden items-center gap-4 overflow-x-auto border-t border-slate-100 px-4 py-2 sm:px-6"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`border-b-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'border-blue-600 text-slate-950 font-semibold'
                  : 'border-transparent text-slate-600 hover:text-slate-950'
              }`}
            >
              {item.label}
              <span className="ml-1 font-mono tabular-nums text-slate-400">
                ({item.count})
              </span>
            </button>
          );
        })}
      </nav>
    </header>
  );
};
