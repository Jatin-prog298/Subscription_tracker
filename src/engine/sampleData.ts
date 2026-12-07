import { parseStatementAuto } from './statementParser';
import type { RawTransaction } from './types';

function shiftDate(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function buildDemoIndiaTransactions(referenceIso = new Date().toISOString().slice(0, 10)): RawTransaction[] {
  const csv = [
    'Date,Narration,Debit,Currency',
    // Netflix: quiet price hike 199 -> 249 -> 299, due in 2 days!
    `${shiftDate(referenceIso, -88)},UPI/NETFLIX.COM/8821901@okaxis,199.00,INR`,
    `${shiftDate(referenceIso, -58)},UPI/NETFLIX.COM/8821902@okaxis,249.00,INR`,
    `${shiftDate(referenceIso, -28)},UPI/NETFLIX.COM/9910421@okaxis,299.00,INR`,
    // Spotify: steady UPI AutoPay, due tomorrow!
    `${shiftDate(referenceIso, -89)},UPI/SPOTIFY INDIA/44219@ybl,119.00,INR`,
    `${shiftDate(referenceIso, -59)},UPI/SPOTIFY INDIA/44220@ybl,119.00,INR`,
    `${shiftDate(referenceIso, -29)},UPI/SPOTIFY INDIA/44221@ybl,119.00,INR`,
    // Swiggy One: Free trial Rs 2 converted to Rs 149, due in 1 day!
    `${shiftDate(referenceIso, -36)},SI-SWIGGY ONE TRIAL AUTH,2.00,INR`,
    `${shiftDate(referenceIso, -29)},SI-SWIGGY ONE AUTOPAY,149.00,INR`,
    // YouTube Premium: quiet price hike 149 -> 169, due in 3 days!
    `${shiftDate(referenceIso, -87)},GOOGLE *YOUTUBE PREMIUM,149.00,INR`,
    `${shiftDate(referenceIso, -57)},GOOGLE *YOUTUBE PREMIUM,149.00,INR`,
    `${shiftDate(referenceIso, -27)},GOOGLE *YOUTUBE PREMIUM,169.00,INR`,
    // ChatGPT Plus: Card mandate
    `${shiftDate(referenceIso, -78)},OPENAI *CHATGPT SUBSCRIPTION,1999.00,INR`,
    `${shiftDate(referenceIso, -48)},OPENAI *CHATGPT SUBSCRIPTION,1999.00,INR`,
    `${shiftDate(referenceIso, -18)},OPENAI *CHATGPT SUBSCRIPTION,1999.00,INR`,
    // Apple iCloud micro-subscription
    `${shiftDate(referenceIso, -76)},APPLE.COM/BILL ICLOUD 50GB,75.00,INR`,
    `${shiftDate(referenceIso, -46)},APPLE.COM/BILL ICLOUD 50GB,75.00,INR`,
    `${shiftDate(referenceIso, -16)},APPLE.COM/BILL ICLOUD 50GB,75.00,INR`,
    // Blinkit frequent micro-spends (weekly impulse bleed)
    `${shiftDate(referenceIso, -25)},UPI/BLINKIT/77210@okaxis,179.00,INR`,
    `${shiftDate(referenceIso, -18)},UPI/BLINKIT/77211@okaxis,215.00,INR`,
    `${shiftDate(referenceIso, -11)},UPI/BLINKIT/77212@okaxis,240.00,INR`,
    `${shiftDate(referenceIso, -4)},UPI/BLINKIT/77213@okaxis,260.00,INR`,
    // Adobe Creative Cloud quiet price hike 1675 -> 1995
    `${shiftDate(referenceIso, -70)},ADOBE *CREATIVE CLOUD,1675.00,INR`,
    `${shiftDate(referenceIso, -40)},ADOBE *CREATIVE CLOUD,1675.00,INR`,
    `${shiftDate(referenceIso, -10)},ADOBE *CREATIVE CLOUD,1995.00,INR`,
  ].join('\n');

  return parseStatementAuto(csv).transactions.map((t) => ({ ...t, source: 'DEMO' }));
}

export function buildDemoUsdCsv(referenceIso = new Date().toISOString().slice(0, 10)): string {
  return [
    'Date,Description,Debit,Currency',
    `${shiftDate(referenceIso, -88)},NETFLIX.COM STREAMING,-15.49,USD`,
    `${shiftDate(referenceIso, -58)},NETFLIX.COM STREAMING,-17.99,USD`,
    `${shiftDate(referenceIso, -28)},NETFLIX.COM STREAMING,-17.99,USD`,
    `${shiftDate(referenceIso, -35)},DROPBOX*TRIAL VERIFY,-1.00,USD`,
    `${shiftDate(referenceIso, -28)},DROPBOX*PLUS PLAN,-11.99,USD`,
    `${shiftDate(referenceIso, -59)},APPLE.COM/BILL ICLOUD,-2.99,USD`,
    `${shiftDate(referenceIso, -29)},APPLE.COM/BILL ICLOUD,-2.99,USD`,
    `${shiftDate(referenceIso, -76)},OPENAI *CHATGPT PLUS,-20.00,USD`,
    `${shiftDate(referenceIso, -46)},OPENAI *CHATGPT PLUS,-20.00,USD`,
    `${shiftDate(referenceIso, -16)},OPENAI *CHATGPT PLUS,-20.00,USD`,
  ].join('\n');
}

export function buildSampleSmsBatch(referenceIso = new Date().toISOString().slice(0, 10)): string {
  const d1 = shiftDate(referenceIso, -58);
  const d2 = shiftDate(referenceIso, -28);
  const d3 = shiftDate(referenceIso, -34);
  const d4 = shiftDate(referenceIso, -27);
  return [
    `Rs.199.00 debited from A/c XX4821 on ${d1} towards UPI AutoPay ZOMATO GOLD (Ref 41209812).`,
    `Rs.299.00 debited from A/c XX4821 on ${d2} towards UPI AutoPay ZOMATO GOLD (Ref 41890231).`,
    `Mandate executed: INR 1.00 debited on ${d3} for CRED PROTECT TRIAL.`,
    `Mandate executed: INR 199.00 debited on ${d4} for CRED PROTECT PLAN.`,
  ].join('\n\n');
}
