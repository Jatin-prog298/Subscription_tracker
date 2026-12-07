import type {
  CurrencyCode,
  DetectedSubscription,
  LeakFlagType,
  PriceChangeEvent,
  RawTransaction,
  ScanSummary,
  SubscriptionCadence,
  SubscriptionStatus,
} from './types';

export interface DetectionOptions {
  referenceDate?: string; // YYYY-MM-DD
  alertWindowDays?: number;
  existingStatuses?: Record<string, { status: SubscriptionStatus; snoozedUntil?: string }>;
}

const MS_PER_DAY = 86_400_000;

function toUtcMs(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

function addDays(dateStr: string, days: number): string {
  const ms = toUtcMs(dateStr) + days * MS_PER_DAY;
  return new Date(ms).toISOString().slice(0, 10);
}

function diffDays(later: string, earlier: string): number {
  return Math.round((toUtcMs(later) - toUtcMs(earlier)) / MS_PER_DAY);
}

function isSmallTrialAmount(amount: number, currency: CurrencyCode): boolean {
  return currency === 'INR' ? amount <= 15 : amount <= 2;
}

function isMicroSpendAmount(amount: number, currency: CurrencyCode): boolean {
  return currency === 'INR' ? amount <= 350 : amount <= 12;
}

function inferCadence(avgDays: number, count: number, latestAmount: number, currency: CurrencyCode): {
  cadence: SubscriptionCadence;
  standardDays: number;
  annualMultiplier: number;
} {
  if (avgDays >= 5 && avgDays <= 9) {
    return { cadence: 'Weekly', standardDays: 7, annualMultiplier: 52 };
  }
  if (avgDays >= 10 && avgDays <= 18) {
    return { cadence: 'Bi-Weekly', standardDays: 14, annualMultiplier: 26 };
  }
  if (avgDays >= 23 && avgDays <= 39) {
    return { cadence: 'Monthly', standardDays: 30, annualMultiplier: 12 };
  }
  if (avgDays >= 75 && avgDays <= 105) {
    return { cadence: 'Quarterly', standardDays: 90, annualMultiplier: 4 };
  }
  if (avgDays >= 335 && avgDays <= 395) {
    return { cadence: 'Annual', standardDays: 365, annualMultiplier: 1 };
  }
  if (count >= 3 && isMicroSpendAmount(latestAmount, currency)) {
    const estInterval = Math.max(7, Math.min(30, Math.round(avgDays) || 14));
    return {
      cadence: 'Micro-Spend',
      standardDays: estInterval,
      annualMultiplier: Math.round((365 / estInterval) * 10) / 10,
    };
  }
  return { cadence: 'Monthly', standardDays: 30, annualMultiplier: 12 };
}

export function detectSubscriptions(
  transactions: RawTransaction[],
  options: DetectionOptions = {}
): { subscriptions: DetectedSubscription[]; summary: ScanSummary } {
  const referenceDate = options.referenceDate || new Date().toISOString().slice(0, 10);
  const alertWindowDays = options.alertWindowDays ?? 3;
  const existingStatuses = options.existingStatuses ?? {};

  // Group by merchantKey + currency
  const groups = new Map<string, RawTransaction[]>();
  for (const tx of transactions) {
    const groupKey = `${tx.merchantKey}__${tx.currency}`;
    const list = groups.get(groupKey) ?? [];
    list.push(tx);
    groups.set(groupKey, list);
  }

  const subscriptions: DetectedSubscription[] = [];

  for (const [groupKey, rawList] of groups.entries()) {
    // Deduplicate same date + exact amount + rawDescription
    const seen = new Set<string>();
    const sorted = [...rawList]
      .filter((tx) => {
        const sig = `${tx.date}_${tx.amount}_${tx.merchantKey}`;
        if (seen.has(sig)) return false;
        seen.add(sig);
        return true;
      })
      .sort((a, b) => a.date.localeCompare(b.date));

    if (sorted.length < 2) {
      // Single transaction only counts if explicitly marked as AutoPay / Mandate / Recurring clue
      const single = sorted[0];
      const looksLikeMandate =
        single &&
        (single.paymentRail === 'UPI AutoPay' ||
          single.paymentRail === 'Card Mandate' ||
          single.paymentRail === 'ACH / SI');
      if (!looksLikeMandate) continue;
    }

    const currency = sorted[0].currency;
    const first = sorted[0];
    const last = sorted[sorted.length - 1];

    // Check trial trap: initial tiny auth (<= ₹15 or <= $2) followed by >= 5x full charge within 21 days
    let isTrialTrap = false;
    if (
      sorted.length >= 2 &&
      isSmallTrialAmount(first.amount, currency) &&
      sorted[1].amount >= first.amount * 5 &&
      diffDays(sorted[1].date, first.date) <= 21
    ) {
      isTrialTrap = true;
    }

    const regularCharges = isTrialTrap ? sorted.slice(1) : sorted;
    const intervals: number[] = [];
    for (let i = 1; i < regularCharges.length; i++) {
      const d = diffDays(regularCharges[i].date, regularCharges[i - 1].date);
      if (d > 0) intervals.push(d);
    }

    const avgInterval =
      intervals.length > 0
        ? Math.round(intervals.reduce((sum, v) => sum + v, 0) / intervals.length)
        : 30;

    const { cadence, standardDays, annualMultiplier } = inferCadence(
      avgInterval,
      regularCharges.length,
      last.amount,
      currency
    );

    // Price creep detection across regular charges
    let priceChange: PriceChangeEvent | null = null;
    let previousAmount: number | null = null;
    if (regularCharges.length >= 2) {
      const earliestRegular = regularCharges[0];
      const prevCharge = regularCharges[regularCharges.length - 2];
      previousAmount = prevCharge.amount;

      // Compare earliest baseline to latest charge so cumulative hikes are caught
      const baseline = earliestRegular.amount;
      if (last.amount > baseline * 1.01) {
        const diff = Math.round((last.amount - baseline) * 100) / 100;
        const pct = Math.round(((last.amount - baseline) / baseline) * 1000) / 10;
        // Find date when hike first appeared
        const firstHikeTx =
          regularCharges.find((tx) => tx.amount > baseline * 1.01) ?? last;
        priceChange = {
          fromAmount: baseline,
          toAmount: last.amount,
          changeAmount: diff,
          changePercent: pct,
          detectedDate: firstHikeTx.date,
          annualizedExtraCost: Math.round(diff * annualMultiplier * 100) / 100,
        };
      }
    }

    // Project next renewal date relative to referenceDate
    let nextRenewalDate = addDays(last.date, standardDays);
    let safetyCounter = 0;
    while (diffDays(nextRenewalDate, referenceDate) < -1 && safetyCounter < 24) {
      nextRenewalDate = addDays(nextRenewalDate, standardDays);
      safetyCounter++;
    }
    const daysUntilRenewal = diffDays(nextRenewalDate, referenceDate);

    const annualProjectedSpend = Math.round(last.amount * annualMultiplier * 100) / 100;
    const monthlyEquivalent = Math.round((annualProjectedSpend / 12) * 100) / 100;

    const isMicroSpendLeak =
      cadence === 'Micro-Spend' ||
      (isMicroSpendAmount(last.amount, currency) &&
        (cadence === 'Weekly' || cadence === 'Bi-Weekly' || regularCharges.length >= 4));

    const savedState = existingStatuses[groupKey];
    const status: SubscriptionStatus = savedState?.status ?? 'active';

    const flags: LeakFlagType[] = [];
    if (priceChange) flags.push('price_hike');
    if (isTrialTrap) flags.push('trial_trap');
    if (isMicroSpendLeak) flags.push('micro_bleed');
    if (status === 'active' && daysUntilRenewal >= 0 && daysUntilRenewal <= alertWindowDays) {
      flags.push('due_soon');
    }

    const confidence = Math.min(
      99,
      55 + regularCharges.length * 10 + (intervals.length > 0 ? 12 : 0) + (priceChange ? 5 : 0)
    );

    subscriptions.push({
      id: groupKey,
      merchantKey: first.merchantKey,
      displayName: last.normalizedMerchant,
      category: last.category,
      currency,
      paymentRail: last.paymentRail,
      cadence,
      averageIntervalDays: avgInterval,
      latestAmount: last.amount,
      previousAmount,
      priceHistory: sorted.map((t) => ({ date: t.date, amount: t.amount })),
      priceChange,
      isTrialTrap,
      isMicroSpendLeak,
      annualProjectedSpend,
      monthlyEquivalent,
      lastChargedDate: last.date,
      nextRenewalDate,
      daysUntilRenewal,
      occurrenceCount: sorted.length,
      confidence,
      status,
      flags,
      transactions: sorted,
      snoozedUntil: savedState?.snoozedUntil,
    });
  }

  // Sort: urgent due_soon first, then price hikes, then highest annual spend
  subscriptions.sort((a, b) => {
    const aActive = a.status === 'active' ? 1 : 0;
    const bActive = b.status === 'active' ? 1 : 0;
    if (aActive !== bActive) return bActive - aActive;

    const aUrgent = a.flags.includes('due_soon') ? 1 : 0;
    const bUrgent = b.flags.includes('due_soon') ? 1 : 0;
    if (aUrgent !== bUrgent) return bUrgent - aUrgent;

    const aHike = a.priceChange ? 1 : 0;
    const bHike = b.priceChange ? 1 : 0;
    if (aHike !== bHike) return bHike - aHike;

    return b.annualProjectedSpend - a.annualProjectedSpend;
  });

  const currencyBreakdown: Record<CurrencyCode, number> = {
    INR: 0,
    USD: 0,
    EUR: 0,
    GBP: 0,
  };

  let primaryCurrency: CurrencyCode = 'INR';
  let maxCurrencySpend = -1;

  for (const sub of subscriptions) {
    if (sub.status === 'active' || sub.status === 'snoozed') {
      currencyBreakdown[sub.currency] += sub.annualProjectedSpend;
    }
  }
  (Object.keys(currencyBreakdown) as CurrencyCode[]).forEach((ccy) => {
    if (currencyBreakdown[ccy] > maxCurrencySpend && currencyBreakdown[ccy] > 0) {
      maxCurrencySpend = currencyBreakdown[ccy];
      primaryCurrency = ccy;
    }
  });
  if (maxCurrencySpend <= 0 && subscriptions.length > 0) {
    primaryCurrency = subscriptions[0].currency;
  }

  const activeSubs = subscriptions.filter((s) => s.status === 'active' || s.status === 'snoozed');
  const cancelledSubs = subscriptions.filter((s) => s.status === 'cancel_planned');

  const totalAnnualBleed = Math.round(
    activeSubs
      .filter((s) => s.currency === primaryCurrency)
      .reduce((sum, s) => sum + s.annualProjectedSpend, 0) * 100
  ) / 100;

  const estimatedAnnualSavings = Math.round(
    cancelledSubs
      .filter((s) => s.currency === primaryCurrency)
      .reduce((sum, s) => sum + s.annualProjectedSpend, 0) * 100
  ) / 100;

  const summary: ScanSummary = {
    totalAnnualBleed,
    monthlyBurn: Math.round((totalAnnualBleed / 12) * 100) / 100,
    activeCount: activeSubs.length,
    urgentRenewalsCount: activeSubs.filter((s) => s.flags.includes('due_soon')).length,
    priceHikeCount: activeSubs.filter((s) => s.priceChange !== null).length,
    trialTrapCount: activeSubs.filter((s) => s.isTrialTrap).length,
    microLeakCount: activeSubs.filter((s) => s.isMicroSpendLeak).length,
    estimatedAnnualSavings,
    primaryCurrency,
    currencyBreakdown,
  };

  return { subscriptions, summary };
}
