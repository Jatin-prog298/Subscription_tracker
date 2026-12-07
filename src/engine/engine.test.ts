import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMerchant } from './merchantNormalizer';
import {
  parseCsvStatement,
  parsePdfTextLines,
  parseSmsAndEmailAlerts,
  parseStatementAuto,
} from './statementParser';
import { detectSubscriptions } from './leakDetector';
import { buildRenewalIcs, buildAuditCsv } from './icsExporter';

test('normalizeMerchant cleans UPI AutoPay and card descriptors', () => {
  const n1 = normalizeMerchant('UPI/NETFLIX.COM/8821901@okaxis');
  assert.equal(n1.merchantKey, 'netflix');
  assert.equal(n1.displayName, 'Netflix');
  assert.equal(n1.paymentRail, 'UPI AutoPay');

  const n2 = normalizeMerchant('APPLE.COM/BILL ICLOUD 50GB');
  assert.equal(n2.merchantKey, 'apple_services');
  assert.equal(n2.paymentRail, 'Card Mandate');

  const n3 = normalizeMerchant('SI-ZOMATO GOLD AUTOPAY');
  assert.equal(n3.merchantKey, 'zomato_gold');
  assert.equal(n3.paymentRail, 'ACH / SI');
});

test('parseCsvStatement extracts debits and filters credits', () => {
  const csv = [
    'Date,Narration,Debit,Credit,Currency',
    '10/10/2026,UPI/SPOTIFY INDIA/44219@ybl,119.00,,INR',
    '15/10/2026,SALARY DEPOSIT,,85000.00,INR',
    '10/11/2026,UPI/SPOTIFY INDIA/44220@ybl,119.00,,INR',
  ].join('\n');

  const res = parseCsvStatement(csv);
  assert.equal(res.transactions.length, 2);
  assert.equal(res.skippedRows, 1);
  assert.equal(res.transactions[0].amount, 119);
  assert.equal(res.transactions[0].date, '2026-10-10');
});

test('parsePdfTextLines extracts bank statement table rows', () => {
  const lines = [
    'HDFC BANK PRIVATE STATEMENT (INR)',
    'Date Narration Debit Balance',
    '12/09/2026 UPI/NETFLIX.COM/8821901@okaxis 199.00 54,801.00',
    '12/10/2026 UPI/NETFLIX.COM/8821902@okaxis 249.00 54,552.00',
    '15/10/2026 SALARY CREDIT 90,000.00 CR 144,552.00',
  ];

  const res = parsePdfTextLines(lines);
  assert.equal(res.transactions.length, 2);
  assert.equal(res.transactions[0].merchantKey, 'netflix');
  assert.equal(res.transactions[1].amount, 249);
});

test('parseSmsAndEmailAlerts extracts recurring charges from raw alert messages', () => {
  const sms = [
    'Rs.199.00 debited from A/c XX4821 on 2026-10-10 towards UPI AutoPay ZOMATO GOLD (Ref 41209812).',
    'Rs.299.00 debited from A/c XX4821 on 2026-11-09 towards UPI AutoPay ZOMATO GOLD (Ref 41890231).',
    'Mandate executed: INR 199.00 debited on 2026-11-10 for CRED PROTECT PLAN.',
  ].join('\n\n');

  const res = parseSmsAndEmailAlerts(sms);
  assert.equal(res.transactions.length, 3);
  assert.equal(res.transactions[0].merchantKey, 'zomato_gold');
  assert.equal(res.transactions[1].amount, 299);
  assert.equal(res.transactions[2].paymentRail, 'UPI AutoPay');
});

test('detectSubscriptions identifies quiet price hikes, trial traps, and 3-day renewals', () => {
  const csv = [
    'Date,Narration,Debit,Currency',
    '2026-09-09,UPI/NETFLIX.COM/1@okaxis,199.00,INR',
    '2026-10-09,UPI/NETFLIX.COM/2@okaxis,249.00,INR',
    '2026-11-09,UPI/NETFLIX.COM/3@okaxis,299.00,INR',
    '2026-11-01,SI-SWIGGY ONE TRIAL AUTH,2.00,INR',
    '2026-11-08,SI-SWIGGY ONE AUTOPAY,149.00,INR',
  ].join('\n');

  const parsed = parseStatementAuto(csv);
  const { subscriptions, summary } = detectSubscriptions(parsed.transactions, {
    referenceDate: '2026-12-07',
    alertWindowDays: 3,
  });

  const netflix = subscriptions.find((s) => s.merchantKey === 'netflix');
  assert.ok(netflix, 'Netflix subscription should be detected');
  assert.equal(netflix.cadence, 'Monthly');
  assert.ok(netflix.priceChange, 'Netflix quiet price hike should be flagged');
  assert.equal(netflix.priceChange?.fromAmount, 199);
  assert.equal(netflix.priceChange?.toAmount, 299);
  assert.equal(netflix.daysUntilRenewal, 2);
  assert.ok(netflix.flags.includes('due_soon'), 'Netflix due in 2 days should trigger due_soon alert');

  const swiggy = subscriptions.find((s) => s.merchantKey === 'swiggy_one');
  assert.ok(swiggy, 'Swiggy One should be detected');
  assert.equal(swiggy.isTrialTrap, true);
  assert.ok(swiggy.flags.includes('trial_trap'));
  assert.equal(summary.priceHikeCount, 1);
  assert.equal(summary.trialTrapCount, 1);
});

test('detectSubscriptions updates savings when marked cancel_planned', () => {
  const csv = [
    'Date,Narration,Debit,Currency',
    '2026-10-09,UPI/NETFLIX.COM/2@okaxis,299.00,INR',
    '2026-11-09,UPI/NETFLIX.COM/3@okaxis,299.00,INR',
  ].join('\n');

  const parsed = parseStatementAuto(csv);
  const { summary } = detectSubscriptions(parsed.transactions, {
    referenceDate: '2026-12-07',
    existingStatuses: {
      netflix__INR: { status: 'cancel_planned' },
    },
  });

  assert.equal(summary.activeCount, 0);
  assert.equal(summary.estimatedAnnualSavings, 299 * 12);
});

test('buildRenewalIcs and buildAuditCsv produce valid output', () => {
  const csv = [
    'Date,Narration,Debit,Currency',
    '2026-10-09,UPI/NETFLIX.COM/2@okaxis,299.00,INR',
    '2026-11-09,UPI/NETFLIX.COM/3@okaxis,299.00,INR',
  ].join('\n');
  const { subscriptions } = detectSubscriptions(parseStatementAuto(csv).transactions, {
    referenceDate: '2026-12-07',
  });

  const ics = buildRenewalIcs(subscriptions, 3);
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('Netflix'));
  assert.ok(ics.includes('VALARM'));

  const auditCsv = buildAuditCsv(subscriptions);
  assert.ok(auditCsv.includes('Merchant,Category,Payment Rail'));
  assert.ok(auditCsv.includes('Netflix'));
});
