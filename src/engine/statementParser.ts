import { detectPaymentRail, normalizeMerchant } from './merchantNormalizer';
import type { CurrencyCode, ParseResult, ParsedSourceType, RawTransaction } from './types';

const MONTHS: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

export function normalizeDateString(input: string, fallbackYear = new Date().getFullYear()): string | null {
  const s = input.trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) {
    const [, y, mo, d] = m;
    return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // DD-MMM-YYYY or DD MMM YYYY or DD-MMM-YY
  m = s.match(/^(\d{1,2})[\s-/]+([A-Za-z]{3})[\s-/]+(\d{2,4})$/);
  if (m) {
    const [, d, mon, yr] = m;
    const mo = MONTHS[mon.toLowerCase()];
    if (mo) {
      const fullYear = yr.length === 2 ? `20${yr}` : yr;
      return `${fullYear}-${mo}-${d.padStart(2, '0')}`;
    }
  }

  // DD-MMM (e.g. from SMS alert)
  m = s.match(/^(\d{1,2})[\s-/]+([A-Za-z]{3})$/);
  if (m) {
    const [, d, mon] = m;
    const mo = MONTHS[mon.toLowerCase()];
    if (mo) {
      return `${fallbackYear}-${mo}-${d.padStart(2, '0')}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY or MM/DD/YYYY (prefer DD/MM when day > 12 or '-' separator)
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (m) {
    const [, p1, p2, yr] = m;
    const n1 = parseInt(p1, 10);
    const n2 = parseInt(p2, 10);
    const fullYear = yr.length === 2 ? `20${yr}` : yr;

    let day = n1;
    let month = n2;
    if (n2 > 12 && n1 <= 12) {
      // US MM/DD/YYYY
      month = n1;
      day = n2;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${fullYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return null;
}

export function detectCurrency(text: string): CurrencyCode {
  if (/₹|\bINR\b|\bRs\.?\s*/i.test(text)) return 'INR';
  if (/€|\bEUR\b/i.test(text)) return 'EUR';
  if (/£|\bGBP\b/i.test(text)) return 'GBP';
  if (/\$|\bUSD\b/i.test(text)) return 'USD';
  return 'INR';
}

export function parseNumericAmount(raw: string): number | null {
  const cleaned = raw
    .replace(/[₹$€£,\s]/g, '')
    .replace(/\b(INR|USD|EUR|GBP|Rs\.?|CR|DR)\b/gi, '')
    .trim();
  if (!cleaned) return null;
  const num = parseFloat(cleaned);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100) / 100;
}

function splitCsvRow(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseCsvStatement(
  csvText: string,
  source: ParsedSourceType = 'CSV'
): ParseResult {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { transactions: [], skippedRows: 0, detectedFormat: source, warnings: ['Empty CSV input'] };
  }

  const sampleLine = lines[0];
  const delimiter =
    (sampleLine.match(/;/g)?.length ?? 0) > (sampleLine.match(/,/g)?.length ?? 0)
      ? ';'
      : (sampleLine.match(/\t/g)?.length ?? 0) > (sampleLine.match(/,/g)?.length ?? 0)
        ? '\t'
        : ',';

  const headerCells = splitCsvRow(lines[0], delimiter).map((h) => h.toLowerCase());
  const hasHeader = headerCells.some((h) =>
    /date|desc|narration|particular|merchant|amount|debit|withdrawal/.test(h)
  );

  let dateIdx = headerCells.findIndex((h) => /date|txn_date|posted/.test(h));
  let descIdx = headerCells.findIndex((h) => /desc|narration|particular|merchant|memo|remark/.test(h));
  let debitIdx = headerCells.findIndex((h) => /debit|withdrawal|dr\b|outflow/.test(h));
  let creditIdx = headerCells.findIndex((h) => /credit|deposit|cr\b|inflow/.test(h));
  let amountIdx = headerCells.findIndex((h) => /^amount$|value|txn_amt/.test(h));
  let currencyIdx = headerCells.findIndex((h) => /currency|ccy/.test(h));
  let typeIdx = headerCells.findIndex((h) => /^type$|dr\/cr|drcr/.test(h));

  if (!hasHeader || dateIdx === -1) {
    dateIdx = 0;
    descIdx = 1;
    amountIdx = 2;
  }
  if (descIdx === -1) descIdx = 1;

  const startRow = hasHeader ? 1 : 0;
  const transactions: RawTransaction[] = [];
  let skippedRows = 0;

  for (let i = startRow; i < lines.length; i++) {
    const cols = splitCsvRow(lines[i], delimiter);
    if (cols.length < 3) {
      skippedRows++;
      continue;
    }

    const rawDate = cols[dateIdx] ?? '';
    const date = normalizeDateString(rawDate);
    const rawDesc = cols[descIdx] ?? '';
    if (!date || !rawDesc) {
      skippedRows++;
      continue;
    }

    // Skip explicit credit rows
    if (typeIdx !== -1 && /^(cr|credit)$/i.test(cols[typeIdx] ?? '')) {
      skippedRows++;
      continue;
    }
    if (creditIdx !== -1 && debitIdx !== -1) {
      const crVal = parseNumericAmount(cols[creditIdx] ?? '');
      const drVal = parseNumericAmount(cols[debitIdx] ?? '');
      if (!drVal && crVal) {
        skippedRows++;
        continue;
      }
    }

    let rawAmtStr = '';
    if (debitIdx !== -1 && cols[debitIdx]) {
      rawAmtStr = cols[debitIdx];
    } else if (amountIdx !== -1 && cols[amountIdx]) {
      rawAmtStr = cols[amountIdx];
    } else {
      rawAmtStr = cols[cols.length - 1] ?? '';
    }

    // Negative sign in some US bank exports means debit; positive in others
    const isExplicitPlusCredit = /^\+/.test(rawAmtStr.trim());
    if (isExplicitPlusCredit) {
      skippedRows++;
      continue;
    }
    const cleanAmtStr = rawAmtStr.replace(/^-/, '');
    const amount = parseNumericAmount(cleanAmtStr);
    if (!amount) {
      skippedRows++;
      continue;
    }

    const currency =
      currencyIdx !== -1 && cols[currencyIdx]
        ? detectCurrency(cols[currencyIdx])
        : detectCurrency(`${rawAmtStr} ${rawDesc} ${lines[0]}`);

    const norm = normalizeMerchant(rawDesc);
    transactions.push({
      id: `tx_${date}_${norm.merchantKey}_${amount}_${i}`,
      date,
      rawDescription: rawDesc,
      normalizedMerchant: norm.displayName,
      merchantKey: norm.merchantKey,
      category: norm.category,
      amount,
      currency,
      paymentRail: norm.paymentRail,
      source,
    });
  }

  return {
    transactions,
    skippedRows,
    detectedFormat: source,
    warnings: [],
  };
}

export function parsePdfTextLines(lines: string[]): ParseResult {
  const transactions: RawTransaction[] = [];
  let skippedRows = 0;

  // Detect document-wide currency fallback
  const fullSample = lines.slice(0, 40).join(' ');
  const docCurrency = detectCurrency(fullSample);

  // Typical bank statement PDF row:
  // "12/11/2026  UPI/NETFLIX.COM/1234@okaxis   DR   299.00   45,210.00"
  // or "2026-11-12  AMZN*PRIME   $14.99"
  const rowPattern =
    /^(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{1,2}[\s-/]+[A-Za-z]{3}[\s-/]+\d{2,4})\s+(.+?)\s+((?:₹|Rs\.?|INR|\$|USD|€|EUR|£|GBP)?\s*[\d,]+(?:\.\d{1,2})?)(?:\s+(?:₹|Rs\.?|INR|\$|USD|€|EUR|£|GBP)?\s*[\d,]+(?:\.\d{1,2})?)?(?:\s+(?:DR|CR))?$/i;

  lines.forEach((rawLine, idx) => {
    const line = rawLine.replace(/\s+/g, ' ').trim();
    if (!line || /opening balance|closing balance|statement period|total debit|account number/i.test(line)) {
      return;
    }

    // Ignore explicit credit entries
    if (/\b(CR|CREDIT|REFUND|SALARY|INTEREST PAID)\b/i.test(line) && !/\bDR\b/i.test(line)) {
      skippedRows++;
      return;
    }

    const match = line.match(rowPattern);
    if (!match) return;

    const [, rawDate, rawDesc, rawAmt] = match;
    const date = normalizeDateString(rawDate);
    const amount = parseNumericAmount(rawAmt);
    if (!date || !amount || rawDesc.length < 3) {
      skippedRows++;
      return;
    }

    const currency = /[₹$€£]|INR|Rs|USD|EUR|GBP/i.test(rawAmt)
      ? detectCurrency(rawAmt)
      : docCurrency;
    const norm = normalizeMerchant(rawDesc);

    transactions.push({
      id: `pdf_${date}_${norm.merchantKey}_${amount}_${idx}`,
      date,
      rawDescription: rawDesc.trim(),
      normalizedMerchant: norm.displayName,
      merchantKey: norm.merchantKey,
      category: norm.category,
      amount,
      currency,
      paymentRail: norm.paymentRail,
      source: 'PDF',
    });
  });

  return {
    transactions,
    skippedRows,
    detectedFormat: 'PDF',
    warnings:
      transactions.length === 0
        ? ['No transaction rows matched standard bank PDF layout. Try exporting CSV or pasting SMS alerts.']
        : [],
  };
}

export function parseSmsAndEmailAlerts(
  rawText: string,
  referenceYear = new Date().getFullYear()
): ParseResult {
  const blocks = rawText
    .split(/\n{2,}|(?=^(?:Alert|SMS|Email|Subject|Your\s+A\/c|Rs\.|INR|\$|Debited|Mandate)\b)/im)
    .map((b) => b.replace(/\s+/g, ' ').trim())
    .filter((b) => b.length > 12);

  // Also allow line-by-line single-line SMS batches if split produced 1 giant block with many newlines
  const entries =
    blocks.length <= 1 && rawText.includes('\n')
      ? rawText
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l.length > 12)
      : blocks;

  const transactions: RawTransaction[] = [];
  let skippedRows = 0;

  entries.forEach((entry, idx) => {
    if (/\bcredited\b|\bdeposited\b|\brefunded\b/i.test(entry) && !/\bdebited\b|\bcharged\b/i.test(entry)) {
      skippedRows++;
      return;
    }

    const amtMatch = entry.match(
      /(?:₹|Rs\.?|INR|\$|USD|€|EUR|£|GBP)\s*([\d,]+(?:\.\d{1,2})?)|([\d,]+(?:\.\d{1,2})?)\s*(?:INR|USD|EUR|GBP)/i
    );
    if (!amtMatch) {
      skippedRows++;
      return;
    }
    const amount = parseNumericAmount(amtMatch[1] || amtMatch[2] || '');
    if (!amount) {
      skippedRows++;
      return;
    }

    const dateMatch = entry.match(
      /\b(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{1,2}[\s-/]+[A-Za-z]{3}(?:[\s-/]+\d{2,4})?)\b/
    );
    const date =
      (dateMatch ? normalizeDateString(dateMatch[1], referenceYear) : null) ||
      new Date().toISOString().slice(0, 10);

    // Extract merchant clue after 'at', 'towards', 'for', 'to', 'via', or 'merchant'
    const merchantMatch = entry.match(
      /(?:towards|at|for|merchant|to)\s+([A-Za-z0-9.*_@/\-\s]{3,42}?)(?=\s+(?:on|via|ref|utr|avl|bal|using|mandate|if\s+not)|\.|,|$)/i
    );
    const rawDesc = merchantMatch ? merchantMatch[1].trim() : entry;
    const norm = normalizeMerchant(rawDesc);
    const currency = detectCurrency(entry);

    transactions.push({
      id: `sms_${date}_${norm.merchantKey}_${amount}_${idx}`,
      date,
      rawDescription: entry.slice(0, 140),
      normalizedMerchant: norm.displayName,
      merchantKey: norm.merchantKey,
      category: norm.category,
      amount,
      currency,
      paymentRail: detectPaymentRail(entry),
      source: 'SMS_EMAIL',
    });
  });

  return {
    transactions,
    skippedRows,
    detectedFormat: 'SMS_EMAIL',
    warnings: [],
  };
}

export function parseStatementAuto(rawText: string): ParseResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { transactions: [], skippedRows: 0, detectedFormat: 'CSV', warnings: ['Input is empty'] };
  }

  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const csvLikeLines = lines.filter((l) => (l.match(/,/g)?.length ?? 0) >= 2).length;
  if (csvLikeLines >= Math.max(1, Math.floor(lines.length * 0.5))) {
    return parseCsvStatement(trimmed, 'CSV');
  }

  const smsLike = /debited|mandate|a\/c|card\s+ending|charged|autopay\s+executed/i.test(trimmed);
  if (smsLike) {
    return parseSmsAndEmailAlerts(trimmed);
  }

  const pdfRes = parsePdfTextLines(lines);
  if (pdfRes.transactions.length > 0) return pdfRes;
  return parseSmsAndEmailAlerts(trimmed);
}
