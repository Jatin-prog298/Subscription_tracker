import {
  AlertTriangle,
  ArrowUpRight,
  CalendarPlus,
  CheckCircle2,
  Clock,
  ShieldCheck,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { daysLabel, formatDateShort, formatMoney } from '../engine/formatters';
import type { DetectedSubscription, ScanSummary, SubscriptionStatus } from '../engine/types';

interface OverviewViewProps {
  subscriptions: DetectedSubscription[];
  summary: ScanSummary;
  alertWindowDays: number;
  onStatusChange: (id: string, status: SubscriptionStatus) => void;
  onExportSingleIcs: (sub: DetectedSubscription) => void;
  onNavigate: (tab: 'overview' | 'leaks' | 'scanner' | 'transactions' | 'vscode') => void;
}

export function OverviewView({
  subscriptions,
  summary,
  alertWindowDays,
  onStatusChange,
  onExportSingleIcs,
  onNavigate,
}: OverviewViewProps) {
  const ccy = summary.primaryCurrency;
  const urgentRenewals = subscriptions.filter(
    (s) => s.status === 'active' && s.daysUntilRenewal >= 0 && s.daysUntilRenewal <= alertWindowDays
  );
  const priceHikes = subscriptions.filter((s) => s.status === 'active' && s.priceChange !== null);

  // Compute category spend breakdown for primary currency
  const categoryTotals = new Map<string, number>();
  for (const sub of subscriptions) {
    if (sub.status === 'active' && sub.currency === ccy) {
      categoryTotals.set(
        sub.category,
        (categoryTotals.get(sub.category) ?? 0) + sub.annualProjectedSpend
      );
    }
  }
  const sortedCategories = [...categoryTotals.entries()].sort((a, b) => b[1] - a[1]);
  const maxCategorySpend = sortedCategories[0]?.[1] ?? 1;

  if (subscriptions.length === 0) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-xl font-semibold text-slate-900">No recurring charges loaded yet</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
          Upload a bank statement PDF or CSV, or paste UPI/card SMS alerts. Everything is parsed locally in your browser.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('scanner')}
            className="min-h-[44px] rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap"
          >
            Scan Bank Statement
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* 4-Column KPI Strip */}
      <section aria-label="Leak summary metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Projected Annual Bleed</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatMoney(summary.totalAnnualBleed, ccy)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {formatMoney(summary.monthlyBurn, ccy)} / mo across {summary.activeCount} active services
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">{alertWindowDays}-Day Renewal Alerts</p>
            <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {summary.urgentRenewalsCount}
          </p>
          <p className="mt-1.5 text-xs text-amber-700">
            {summary.urgentRenewalsCount > 0
              ? 'Action window open before auto-debit'
              : `No debits due within ${alertWindowDays} days`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Quiet Price Hikes</p>
            <TrendingUp className="h-4 w-4 text-red-600" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {summary.priceHikeCount}
          </p>
          <p className="mt-1.5 text-xs text-red-700">
            {summary.trialTrapCount} {summary.trialTrapCount === 1 ? 'trial trap' : 'trial traps'} ·{' '}
            {summary.microLeakCount} {summary.microLeakCount === 1 ? 'micro-leak' : 'micro-leaks'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Estimated Annual Savings</p>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-emerald-700 tabular-nums">
            {formatMoney(summary.estimatedAnnualSavings, ccy)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            From subscriptions marked for cancellation
          </p>
        </div>
      </section>

      {/* Main Split: 3-Day Pre-Renewal Alert Queue + Category/Price Creep Insights */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 7 Cols: 3-Day Renewal Alert Queue */}
        <section className="rounded-xl border border-slate-200 bg-white lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {alertWindowDays}-Day Pre-Renewal Alert Queue
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Cancel or export a reminder before the upcoming UPI AutoPay or card mandate hits
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('leaks')}
              className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
            >
              View all leaks
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {urgentRenewals.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-medium text-slate-800">
                All clear for the next {alertWindowDays} days
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Increase the alert window above or check upcoming renewals in Leaks &amp; Alerts.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {urgentRenewals.map((sub) => (
                <li
                  key={sub.id}
                  className="flex flex-col justify-between gap-4 px-5 py-4 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{sub.displayName}</span>
                      <span className="text-xs font-medium text-amber-700">
                        · {daysLabel(sub.daysUntilRenewal)}
                      </span>
                      {sub.priceChange && (
                        <span className="text-xs font-medium text-red-700">
                          · +{sub.priceChange.changePercent}% hike
                        </span>
                      )}
                      {sub.isTrialTrap && (
                        <span className="text-xs font-medium text-red-700">
                          · Trial converted
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {sub.paymentRail} · {sub.cadence} · Next debit {formatDateShort(sub.nextRenewalDate)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    <span className="mr-2 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {formatMoney(sub.latestAmount, sub.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onExportSingleIcs(sub)}
                      aria-label={`Add calendar reminder for ${sub.displayName}`}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                    >
                      <CalendarPlus className="h-3.5 w-3.5 text-slate-500" />
                      Remind (.ics)
                    </button>
                    <button
                      type="button"
                      onClick={() => onStatusChange(sub.id, 'cancel_planned')}
                      aria-label={`Mark ${sub.displayName} as cancelled`}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Mark Cancelled
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Right 5 Cols: Quiet Price Creep + Category Spend */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Quiet Price Creep Detected</h2>
              <AlertTriangle className="h-4 w-4 text-red-600" aria-hidden="true" />
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Services whose recurring debit silently increased over time
            </p>

            {priceHikes.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">No silent price increases detected in active services.</p>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100">
                {priceHikes.map((sub) => (
                  <li key={sub.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium text-slate-900">{sub.displayName}</span>
                      <span className="font-mono text-xs font-semibold text-red-700 tabular-nums">
                        +{sub.priceChange!.changePercent}% (+{formatMoney(sub.priceChange!.annualizedExtraCost, sub.currency)}/yr)
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                      <span className="font-mono tabular-nums">
                        {formatMoney(sub.priceChange!.fromAmount, sub.currency)} →{' '}
                        {formatMoney(sub.priceChange!.toAmount, sub.currency)}
                      </span>
                      <span>Since {formatDateShort(sub.priceChange!.detectedDate)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">Annualized Bleed by Category</h2>
            <p className="mt-0.5 text-xs text-slate-500">Primary currency ({ccy})</p>
            <div className="mt-4 space-y-3">
              {sortedCategories.map(([cat, total]) => {
                const pct = Math.max(6, Math.round((total / maxCategorySpend) * 100));
                return (
                  <div key={cat}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{cat}</span>
                      <span className="font-mono text-slate-900 tabular-nums">
                        {formatMoney(total, ccy)} / yr
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-teal-700 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
