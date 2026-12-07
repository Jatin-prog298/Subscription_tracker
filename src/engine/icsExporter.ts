import { formatMoney } from './formatters';
import type { DetectedSubscription } from './types';

function toIcsDate(isoDate: string): string {
  return isoDate.replace(/-/g, '');
}

function addDaysIso(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + delta));
  return dt.toISOString().slice(0, 10);
}

function escapeIcsText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\n/g, '\\n');
}

export function buildRenewalIcs(
  subscriptions: DetectedSubscription[],
  alertDaysBefore = 3
): string {
  const active = subscriptions.filter((s) => s.status === 'active');
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  const events = active.map((sub) => {
    const reminderDate = addDaysIso(sub.nextRenewalDate, -alertDaysBefore);
    const dtStart = toIcsDate(reminderDate);
    const dtEnd = toIcsDate(addDaysIso(reminderDate, 1));
    const amountStr = formatMoney(sub.latestAmount, sub.currency);
    const hikeNote = sub.priceChange
      ? ` Quiet price hike detected (+${sub.priceChange.changePercent}% from ${formatMoney(sub.priceChange.fromAmount, sub.currency)}).`
      : '';

    const summary = `SubAudit Alert: ${sub.displayName} (${amountStr}) renews in ${alertDaysBefore} days`;
    const description = `Payment rail: ${sub.paymentRail}. Scheduled renewal date: ${sub.nextRenewalDate}. Annualized spend: ${formatMoney(sub.annualProjectedSpend, sub.currency)}.${hikeNote}`;

    return [
      'BEGIN:VEVENT',
      `UID:subaudit-${sub.id}-${dtStart}@local`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      'BEGIN:VALARM',
      'TRIGGER:-PT9H',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(summary)}`,
      'END:VALARM',
      'END:VEVENT',
    ].join('\r\n');
  });

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SubAudit//Local Subscription Leak Detector//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...events,
    'END:VCALENDAR',
  ].join('\r\n');
}

export function buildAuditCsv(subscriptions: DetectedSubscription[]): string {
  const header = [
    'Merchant',
    'Category',
    'Payment Rail',
    'Cadence',
    'Latest Charge',
    'Currency',
    'Annualized Spend',
    'Price Hike %',
    'Trial Trap',
    'Last Charged',
    'Next Renewal',
    'Days Until Renewal',
    'Status',
  ].join(',');

  const rows = subscriptions.map((s) =>
    [
      `"${s.displayName.replace(/"/g, '""')}"`,
      `"${s.category}"`,
      `"${s.paymentRail}"`,
      s.cadence,
      s.latestAmount.toFixed(2),
      s.currency,
      s.annualProjectedSpend.toFixed(2),
      s.priceChange ? `${s.priceChange.changePercent}%` : '0%',
      s.isTrialTrap ? 'Yes' : 'No',
      s.lastChargedDate,
      s.nextRenewalDate,
      String(s.daysUntilRenewal),
      s.status,
    ].join(',')
  );

  return [header, ...rows].join('\n');
}
