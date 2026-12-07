import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  Clock,
  RotateCcw,
  Search,
  Sparkles,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { daysLabel, formatDateShort, formatMoney } from '../engine/formatters';
import type { DetectedSubscription, SubscriptionStatus } from '../engine/types';

type FilterTab = 'all' | 'due_soon' | 'price_hike' | 'trial_trap' | 'micro_bleed' | 'cancelled';

interface LeaksViewProps {
  subscriptions: DetectedSubscription[];
  alertWindowDays: number;
  onStatusChange: (id: string, status: SubscriptionStatus) => void;
  onExportSingleIcs: (sub: DetectedSubscription) => void;
  onNavigateToScanner: () => void;
}

export function LeaksView({
  subscriptions,
  alertWindowDays,
  onStatusChange,
  onExportSingleIcs,
  onNavigateToScanner,
}: LeaksViewProps) {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return subscriptions.filter((sub) => {
      if (q) {
        const matchesQuery =
          sub.displayName.toLowerCase().includes(q) ||
          sub.category.toLowerCase().includes(q) ||
          sub.paymentRail.toLowerCase().includes(q);
        if (!matchesQuery) return false;
      }

      switch (filter) {
        case 'due_soon':
          return sub.status === 'active' && sub.daysUntilRenewal >= 0 && sub.daysUntilRenewal <= alertWindowDays;
        case 'price_hike':
          return sub.priceChange !== null && sub.status !== 'dismissed';
        case 'trial_trap':
          return sub.isTrialTrap && sub.status !== 'dismissed';
        case 'micro_bleed':
          return sub.isMicroSpendLeak && sub.status !== 'dismissed';
        case 'cancelled':
          return sub.status === 'cancel_planned';
        default:
          return sub.status !== 'dismissed';
      }
    });
  }, [subscriptions, filter, query, alertWindowDays]);

  const filterButtons: Array<{ id: FilterTab; label: string; count: number }> = [
    { id: 'all', label: 'All Active & Tracked', count: subscriptions.filter((s) => s.status !== 'dismissed').length },
    {
      id: 'due_soon',
      label: `Due <= ${alertWindowDays}d`,
      count: subscriptions.filter(
        (s) => s.status === 'active' && s.daysUntilRenewal >= 0 && s.daysUntilRenewal <= alertWindowDays
      ).length,
    },
    { id: 'price_hike', label: 'Price Hikes', count: subscriptions.filter((s) => s.priceChange !== null).length },
    { id: 'trial_trap', label: 'Trial Traps', count: subscriptions.filter((s) => s.isTrialTrap).length },
    { id: 'micro_bleed', label: 'Micro-Leaks', count: subscriptions.filter((s) => s.isMicroSpendLeak).length },
    { id: 'cancelled', label: 'Cancelled', count: subscriptions.filter((s) => s.status === 'cancel_planned').length },
  ];

  return (
    <div className="space-y-5">
      {/* Filter & Search Bar */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter leaks">
          {filterButtons.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter merchant or rail..."
            aria-label="Filter detected subscriptions"
            className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Results List */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm font-medium text-slate-900">No subscriptions match this filter</p>
          <p className="mt-1 text-xs text-slate-500">
            Try switching filter tabs or upload another statement in Statement Scanner.
          </p>
          <button
            type="button"
            onClick={onNavigateToScanner}
            className="mt-4 min-h-[40px] rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap"
          >
            Open Statement Scanner
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {filtered.map((sub) => {
            const isCancelled = sub.status === 'cancel_planned';
            const isSnoozed = sub.status === 'snoozed';
            return (
              <article
                key={sub.id}
                className={`p-5 transition-colors ${isCancelled ? 'bg-slate-50/60' : 'hover:bg-slate-50/40'}`}
              >
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <h3 className={`text-base font-semibold ${isCancelled ? 'text-slate-500 line-through' : 'text-slate-900'}`}>
                        {sub.displayName}
                      </h3>
                      <span className="text-xs text-slate-500">
                        {sub.category} · {sub.paymentRail} · {sub.cadence} ({sub.occurrenceCount} charges)
                      </span>
                    </div>

                    {/* Semantic Flag Line (icon + explicit text, zero pills) */}
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                      {isCancelled ? (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Marked Cancelled — Saving {formatMoney(sub.annualProjectedSpend, sub.currency)}/yr
                        </span>
                      ) : isSnoozed ? (
                        <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                          <Clock className="h-3.5 w-3.5" />
                          Alert Snoozed
                        </span>
                      ) : sub.daysUntilRenewal >= 0 && sub.daysUntilRenewal <= alertWindowDays ? (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                          <Clock className="h-3.5 w-3.5" />
                          {daysLabel(sub.daysUntilRenewal)} ({formatDateShort(sub.nextRenewalDate)})
                        </span>
                      ) : (
                        <span className="text-slate-500">
                          Next renewal {formatDateShort(sub.nextRenewalDate)} ({daysLabel(sub.daysUntilRenewal)})
                        </span>
                      )}

                      {sub.priceChange && (
                        <span className="inline-flex items-center gap-1 font-medium text-red-700">
                          <TrendingUp className="h-3.5 w-3.5" />
                          Quiet hike +{sub.priceChange.changePercent}% (
                          {formatMoney(sub.priceChange.fromAmount, sub.currency)} →{' '}
                          {formatMoney(sub.priceChange.toAmount, sub.currency)})
                        </span>
                      )}

                      {sub.isTrialTrap && (
                        <span className="inline-flex items-center gap-1 font-medium text-red-700">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Free trial converted to paid plan
                        </span>
                      )}

                      {sub.isMicroSpendLeak && (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                          <Sparkles className="h-3.5 w-3.5" />
                          High-frequency micro-spend leak
                        </span>
                      )}
                    </div>

                    {/* Price History Trail */}
                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="font-medium text-slate-600">Charge trail:</span>
                      {sub.priceHistory.map((pt, idx) => (
                        <span key={`${pt.date}_${idx}`} className="font-mono tabular-nums">
                          {formatDateShort(pt.date)}: {formatMoney(pt.amount, sub.currency)}
                          {idx < sub.priceHistory.length - 1 ? ' →' : ''}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Right Column: Spend & Actions */}
                  <div className="flex flex-col items-start gap-3 lg:items-end lg:shrink-0">
                    <div className="text-left lg:text-right">
                      <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                        {formatMoney(sub.latestAmount, sub.currency)}
                        <span className="text-xs font-normal text-slate-500"> / {sub.cadence.toLowerCase()}</span>
                      </p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums">
                        {formatMoney(sub.annualProjectedSpend, sub.currency)} / year
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!isCancelled && (
                        <>
                          <button
                            type="button"
                            onClick={() => onExportSingleIcs(sub)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <CalendarPlus className="h-3.5 w-3.5 text-slate-500" />
                            3-Day .ics
                          </button>
                          {!isSnoozed && (
                            <button
                              type="button"
                              onClick={() => onStatusChange(sub.id, 'snoozed')}
                              className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                            >
                              Snooze
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onStatusChange(sub.id, 'cancel_planned')}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Mark Cancelled
                          </button>
                        </>
                      )}

                      {(isCancelled || isSnoozed) && (
                        <button
                          type="button"
                          onClick={() => onStatusChange(sub.id, 'active')}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Restore Active
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
