import React from 'react';
import {
  ArrowDownToLine,
  ClipboardPlus,
  Eye,
  EyeOff,
  RefreshCw,
  WifiOff,
} from 'lucide-react';

interface CounterToolbarProps {
  deviceId: string;
  isOnline: boolean;
  simulateOffline: boolean;
  isSyncing: boolean;
  syncError: string | null;
  pendingCount: number;
  hideCost: boolean;
  onTogglePrivacy: () => void;
  onToggleSimulateOffline: () => void;
  onOpenSyncModal: () => void;
  onSyncNow: () => void;
  onQuickStockIn: () => void;
  onNewRequest: () => void;
}

export const CounterToolbar: React.FC<CounterToolbarProps> = ({
  deviceId,
  isOnline,
  simulateOffline,
  isSyncing,
  syncError,
  pendingCount,
  hideCost,
  onTogglePrivacy,
  onToggleSimulateOffline,
  onOpenSyncModal,
  onSyncNow,
  onQuickStockIn,
  onNewRequest,
}) => {
  const effectiveOnline = isOnline && !simulateOffline;

  let dotColor = 'bg-emerald-500';
  let statusText = 'Online & Synced';
  if (isSyncing) {
    dotColor = 'bg-blue-500 animate-pulse';
    statusText = `Syncing (${pendingCount})`;
  } else if (!effectiveOnline) {
    dotColor = 'bg-amber-500';
    statusText = `Offline — Saved Locally (${pendingCount} pending)`;
  } else if (syncError) {
    dotColor = 'bg-rose-500';
    statusText = `Sync Error (${pendingCount} pending)`;
  } else if (pendingCount > 0) {
    dotColor = 'bg-amber-500';
    statusText = `Online — ${pendingCount} Pending Sync`;
  }

  return (
    <div className="border-b border-slate-200 bg-slate-100/75">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-xs text-slate-500 whitespace-nowrap">
            Terminal {deviceId}
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <button
            type="button"
            onClick={onOpenSyncModal}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            title="Open Offline Sync Queue, Cloud Setup & Backup"
          >
            <span className={`h-2 w-2 rounded-full shrink-0 ${dotColor}`} />
            <span className="tabular-nums">{statusText}</span>
          </button>

          <button
            type="button"
            onClick={onSyncNow}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Sync Now
          </button>

          <button
            type="button"
            onClick={onToggleSimulateOffline}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              simulateOffline
                ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            title="Simulate shop internet drop to test offline queue"
          >
            <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
            {simulateOffline ? 'Go Back Online' : 'Simulate Offline'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onTogglePrivacy}
            title="Toggle Purchase Cost Visibility (Ctrl+H)"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              hideCost
                ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {hideCost ? (
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {hideCost ? 'Costs Hidden' : 'Costs Visible'}
          </button>

          <button
            type="button"
            onClick={onNewRequest}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ClipboardPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Log Request
          </button>

          <button
            type="button"
            onClick={onQuickStockIn}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowDownToLine className="h-3.5 w-3.5" aria-hidden="true" />
            Stock-In / Restock
          </button>
        </div>
      </div>
    </div>
  );
};
