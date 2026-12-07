export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export type ParsedSourceType = 'CSV' | 'PDF' | 'SMS_EMAIL' | 'DEMO';

export type PaymentRail =
  | 'UPI AutoPay'
  | 'Card Mandate'
  | 'ACH / SI'
  | 'Wallet / Micro'
  | 'Bank Debit';

export type SubscriptionCadence =
  | 'Weekly'
  | 'Bi-Weekly'
  | 'Monthly'
  | 'Quarterly'
  | 'Annual'
  | 'Micro-Spend';

export type SubscriptionStatus =
  | 'active'
  | 'cancel_planned'
  | 'snoozed'
  | 'dismissed';

export type LeakFlagType =
  | 'price_hike'
  | 'trial_trap'
  | 'micro_bleed'
  | 'due_soon';

export interface RawTransaction {
  id: string;
  date: string; // YYYY-MM-DD
  rawDescription: string;
  normalizedMerchant: string;
  merchantKey: string;
  category: string;
  amount: number;
  currency: CurrencyCode;
  paymentRail: PaymentRail;
  source: ParsedSourceType;
}

export interface PriceChangeEvent {
  fromAmount: number;
  toAmount: number;
  changeAmount: number;
  changePercent: number;
  detectedDate: string;
  annualizedExtraCost: number;
}

export interface DetectedSubscription {
  id: string;
  merchantKey: string;
  displayName: string;
  category: string;
  currency: CurrencyCode;
  paymentRail: PaymentRail;
  cadence: SubscriptionCadence;
  averageIntervalDays: number;
  latestAmount: number;
  previousAmount: number | null;
  priceHistory: Array<{ date: string; amount: number }>;
  priceChange: PriceChangeEvent | null;
  isTrialTrap: boolean;
  isMicroSpendLeak: boolean;
  annualProjectedSpend: number;
  monthlyEquivalent: number;
  lastChargedDate: string;
  nextRenewalDate: string;
  daysUntilRenewal: number;
  occurrenceCount: number;
  confidence: number;
  status: SubscriptionStatus;
  flags: LeakFlagType[];
  transactions: RawTransaction[];
  snoozedUntil?: string;
}

export interface ScanSummary {
  totalAnnualBleed: number;
  monthlyBurn: number;
  activeCount: number;
  urgentRenewalsCount: number;
  priceHikeCount: number;
  trialTrapCount: number;
  microLeakCount: number;
  estimatedAnnualSavings: number;
  primaryCurrency: CurrencyCode;
  currencyBreakdown: Record<CurrencyCode, number>;
}

export interface ParseResult {
  transactions: RawTransaction[];
  skippedRows: number;
  detectedFormat: ParsedSourceType;
  warnings: string[];
}
