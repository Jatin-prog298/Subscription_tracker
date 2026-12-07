import type { PaymentRail } from './types';

export interface NormalizedMerchant {
  merchantKey: string;
  displayName: string;
  category: string;
  paymentRail: PaymentRail;
}

interface KnownMerchantRule {
  pattern: RegExp;
  key: string;
  displayName: string;
  category: string;
}

const KNOWN_MERCHANTS: KnownMerchantRule[] = [
  { pattern: /\bnetflix\b/i, key: 'netflix', displayName: 'Netflix', category: 'Streaming' },
  { pattern: /\bspotify\b/i, key: 'spotify', displayName: 'Spotify', category: 'Streaming' },
  { pattern: /\byoutube\b|\byt\s*premium\b|google\*?youtube/i, key: 'youtube_premium', displayName: 'YouTube Premium', category: 'Streaming' },
  { pattern: /\bhotstar\b|\bjiohotstar\b|\bdisney\b/i, key: 'jiohotstar', displayName: 'JioHotstar / Disney+', category: 'Streaming' },
  { pattern: /\bprime\s*video\b|\bamzn\*?prime\b|\bamazon\s*prime\b/i, key: 'amazon_prime', displayName: 'Amazon Prime', category: 'Streaming & Delivery' },
  { pattern: /\bapple\.com\/bill\b|\bicloud\b|\bapple\s*services\b|\bapple\s*one\b/i, key: 'apple_services', displayName: 'Apple Services / iCloud', category: 'Cloud & Storage' },
  { pattern: /\bgoogle\s*one\b|\bgoogle\s*storage\b|\bgoogle\*?play\b/i, key: 'google_one', displayName: 'Google One / Play', category: 'Cloud & Storage' },
  { pattern: /\bopenai\b|\bchatgpt\b/i, key: 'openai_chatgpt', displayName: 'ChatGPT Plus (OpenAI)', category: 'AI & Productivity' },
  { pattern: /\bclaude\b|\banthropic\b/i, key: 'anthropic_claude', displayName: 'Claude Pro', category: 'AI & Productivity' },
  { pattern: /\badobe\b|\bcreative\s*cloud\b/i, key: 'adobe_cc', displayName: 'Adobe Creative Cloud', category: 'AI & Productivity' },
  { pattern: /\bnotion\b/i, key: 'notion', displayName: 'Notion', category: 'AI & Productivity' },
  { pattern: /\bfigma\b/i, key: 'figma', displayName: 'Figma', category: 'AI & Productivity' },
  { pattern: /\bswiggy\b/i, key: 'swiggy_one', displayName: 'Swiggy One', category: 'Delivery & Dining' },
  { pattern: /\bzomato\b/i, key: 'zomato_gold', displayName: 'Zomato Gold', category: 'Delivery & Dining' },
  { pattern: /\bblinkit\b/i, key: 'blinkit', displayName: 'Blinkit Micro-Orders', category: 'Micro-Spend' },
  { pattern: /\bzepto\b/i, key: 'zepto', displayName: 'Zepto Pass / Orders', category: 'Micro-Spend' },
  { pattern: /\bcred\b/i, key: 'cred_club', displayName: 'CRED Protect / Club', category: 'Utilities & FinTech' },
  { pattern: /\bairtel\b/i, key: 'airtel', displayName: 'Airtel AutoPay', category: 'Telecom & Utilities' },
  { pattern: /\bjio\b|\breliance\s*jio\b/i, key: 'jio', displayName: 'Jio Fiber / Mobile', category: 'Telecom & Utilities' },
  { pattern: /\bdropbox\b/i, key: 'dropbox', displayName: 'Dropbox', category: 'Cloud & Storage' },
  { pattern: /\bmicrosoft\s*365\b|\bxbox\b/i, key: 'microsoft_365', displayName: 'Microsoft 365', category: 'AI & Productivity' },
  { pattern: /\blinkedin\b/i, key: 'linkedin_premium', displayName: 'LinkedIn Premium', category: 'Career & News' },
  { pattern: /\bcult\.?fit\b|\bcure\.?fit\b/i, key: 'cultfit', displayName: 'Cult.fit', category: 'Fitness & Wellness' },
  { pattern: /\bduolingo\b/i, key: 'duolingo', displayName: 'Duolingo Plus', category: 'Learning' },
  { pattern: /\bcanva\b/i, key: 'canva', displayName: 'Canva Pro', category: 'AI & Productivity' },
  { pattern: /\bnytimes\b|\bwsj\b|\bmedium\b|\bsubstack\b|\bthe\s*ken\b/i, key: 'digital_news', displayName: 'Digital Publications', category: 'Career & News' },
];

export function detectPaymentRail(rawDescription: string): PaymentRail {
  const s = rawDescription.toLowerCase();
  if (
    s.includes('@ok') ||
    s.includes('@ybl') ||
    s.includes('@ibl') ||
    s.includes('@axl') ||
    s.includes('upi/') ||
    s.includes('upi-') ||
    s.includes('upi autopay')
  ) {
    return 'UPI AutoPay';
  }
  if (s.includes('ach') || s.includes('nach') || s.startsWith('si-') || s.includes('si/')) {
    return 'ACH / SI';
  }
  if (s.includes('autopay') || s.includes('mandate')) {
    return 'UPI AutoPay';
  }
  if (
    s.includes('card') ||
    s.includes('visa') ||
    s.includes('mastercard') ||
    s.includes('*') ||
    s.includes('.com/bill') ||
    s.includes('pos ')
  ) {
    return 'Card Mandate';
  }
  if (s.includes('wallet') || s.includes('paytm') || s.includes('gpay') || s.includes('phonepe')) {
    return 'Wallet / Micro';
  }
  return 'Bank Debit';
}

function titleCase(str: string): string {
  return str
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

export function normalizeMerchant(rawDescription: string): NormalizedMerchant {
  const paymentRail = detectPaymentRail(rawDescription);

  for (const rule of KNOWN_MERCHANTS) {
    if (rule.pattern.test(rawDescription)) {
      return {
        merchantKey: rule.key,
        displayName: rule.displayName,
        category: rule.category,
        paymentRail,
      };
    }
  }

  // Strip common payment gateway, UPI handle, reference ID, and card prefixes
  let cleaned = rawDescription
    .replace(/^(upi|ach\s*d|nach|si|pos|ecom|imps|neft|auto\s*debit|mandate)[\s:/-]+/gi, '')
    .replace(/\b(razorpay|payu|billdesk|cashfree|stripe|paypal|ccavenue)\s*[\*/:-]\s*/gi, '')
    .replace(/[a-z0-9._-]+@[a-z0-9]+/gi, '') // UPI VPA handles
    .replace(/\b(ref|txn|utr|rrn|id|no|order|inv|mandate)[:\s#-]*[a-z0-9]{4,}\b/gi, '')
    .replace(/\b\d{6,}\b/g, '') // long numeric transaction IDs
    .replace(/[*_/|]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // Keep first 3 meaningful tokens
  const tokens = cleaned
    .split(/\s+/)
    .filter((t) => t.length > 1 && !/^(com|in|org|net|pvt|ltd|inc|llc|india|usa|bill|payment|autopay)$/i.test(t));

  const displayName = tokens.length > 0 ? titleCase(tokens.slice(0, 3).join(' ')) : 'Recurring Merchant';
  const merchantKey = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '') || 'unknown_merchant';

  return {
    merchantKey,
    displayName,
    category: 'Other Subscriptions',
    paymentRail,
  };
}
