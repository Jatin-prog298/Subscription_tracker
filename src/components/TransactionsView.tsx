import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { formatDateShort, formatMoney } from '../engine/formatters';
import type { RawTransaction } from '../engine/types';

interface TransactionsViewProps {
  transactions: RawTransaction[];
  onExportAuditCsv: () => void;
}

export function TransactionsView({ transactions, onExportAuditCsv }: TransactionsViewProps) {
  const [query, setQuery] = useState('');
  const [railFilter, setRailFilter] = useState<string>('ALL');

  const rails = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((t) => set.add(t.paymentRail));
    return ['ALL', ...Array.from(set)];
  }, [transactions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...transactions]
      .sort((a, b) => b.date.localeCompare(a.date))
      .filter((tx) => {
        if (railFilter !== 'ALL' && tx.paymentRail !== railFilter) return false;
        if (!q) return true;
        return (
          tx.normalizedMerchant.toLowerCase().includes(q) ||
          tx.rawDescription.toLowerCase().includes(q) ||
          tx.category.toLowerCase().includes(q)
        );
      });
  }, [transactions, query, railFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 md:flex-row md:items-center">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search narration or merchant..."
              aria-label="Search transactions"
              className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by payment rail"
            value={railFilter}
            onChange={(e) => setRailFilter(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-teal-700 focus:outline-none"
          >
            {rails.map((r) => (
              <option key={r} value={r}>
                {r === 'ALL' ? 'All Payment Rails' : r}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={onExportAuditCsv}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          Export Audit CSV
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-5 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Normalized Merchant</th>
                <th className="px-4 py-3 font-medium">Category &amp; Rail</th>
                <th className="px-4 py-3 font-medium">Raw Bank / UPI String</th>
                <th className="px-4 py-3 font-medium">Source</th>
                <th className="px-5 py-3 text-right font-medium">Debit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                    No matching transactions found.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => (
                  <tr key={tx.id} className="h-11 hover:bg-slate-50/70">
                    <td className="px-5 py-2.5 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDateShort(tx.date)}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                      {tx.normalizedMerchant}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                      {tx.category} · {tx.paymentRail}
                    </td>
                    <td className="max-w-xs truncate px-4 py-2.5 font-mono text-[11px] text-slate-500">
                      {tx.rawDescription}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{tx.source}</td>
                    <td className="px-5 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                      {formatMoney(tx.amount, tx.currency)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
