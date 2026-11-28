import React, { useState } from 'react';
import { cleanWhatsAppPhone, formatDate, formatPKR } from '../lib/utils';
import {
  REQUEST_STATUS_OPTIONS,
  type CustomerRequest,
  type RequestStatus,
} from '../types/inventory';

interface RequestsViewProps {
  requests: CustomerRequest[];
  onOpenNewRequest: () => void;
  onUpdateStatus: (req: CustomerRequest, status: RequestStatus) => void;
  onDeleteRequest: (id: string) => void;
}

export const RequestsView: React.FC<RequestsViewProps> = ({
  requests,
  onOpenNewRequest,
  onUpdateStatus,
  onDeleteRequest,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | RequestStatus>('ALL');

  const rows = requests.filter(
    (r) => statusFilter === 'ALL' || r.status === statusFilter
  );

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Customer Demand &amp; Out-of-Stock Request Log
          </h2>
          <p className="text-xs text-slate-500">
            Track parts customers asked for at the counter to guide market purchasing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter customer requests"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | RequestStatus)
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-600"
          >
            <option value="ALL">All Requests</option>
            {REQUEST_STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onOpenNewRequest}
            className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            + Log Request
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
              <th className="px-4 py-2.5">Date</th>
              <th className="px-4 py-2.5">Requested Part &amp; Laptop Model</th>
              <th className="px-4 py-2.5">Customer &amp; Phone</th>
              <th className="px-4 py-2.5 text-right">Quoted Price</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-10 text-center text-sm text-slate-500"
                >
                  No customer demand requests recorded for this filter.
                </td>
              </tr>
            ) : (
              rows.map((r) => {
                const waPhone = cleanWhatsAppPhone(r.customerPhone);
                const waMsg = encodeURIComponent(
                  `Assalam-o-Alaikum ${r.customerName || ''}, regarding your requested part (${r.partName} for ${r.laptopModel}) at Al Farooq Laptops: `
                );

                return (
                  <tr key={r.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 align-top text-xs text-slate-500 whitespace-nowrap tabular-nums">
                      {formatDate(r.createdAt)}
                    </td>

                    <td className="px-4 py-3 align-top">
                      <div className="font-semibold text-slate-900">{r.partName}</div>
                      <div className="text-xs font-medium text-blue-700">
                        Model: {r.laptopModel}
                      </div>
                      {r.notes && (
                        <div className="mt-1 text-xs text-slate-500">{r.notes}</div>
                      )}
                    </td>

                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      <div className="font-medium text-slate-900">
                        {r.customerName || 'Walk-in'}
                      </div>
                      <div className="font-mono text-xs text-slate-500">
                        {r.customerPhone || '—'}
                      </div>
                    </td>

                    <td className="px-4 py-3 text-right align-top font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                      {r.quotedPrice ? formatPKR(r.quotedPrice) : '—'}
                    </td>

                    <td className="px-4 py-3 align-top">
                      <select
                        aria-label={`Status for ${r.partName}`}
                        value={r.status}
                        onChange={(e) =>
                          onUpdateStatus(r, e.target.value as RequestStatus)
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-blue-600"
                      >
                        {REQUEST_STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="px-4 py-3 text-right align-top whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {waPhone && (
                          <a
                            href={`https://wa.me/${waPhone}?text=${waMsg}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            WhatsApp
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteRequest(r.id)}
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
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
