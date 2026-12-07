function escapePdfLiteral(str: string): string {
  return str.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function offsetIsoDate(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = dt.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Generates a valid, standards-compliant PDF 1.4 bank statement file locally
 * so users can test end-to-end PDF bank statement ingestion right away.
 */
export function generateSampleStatementPdfBytes(referenceIso = new Date().toISOString().slice(0, 10)): Uint8Array {
  const lines = [
    'HDFC BANK PRIVATE STATEMENT - SAVINGS A/C XXXX4821 (CURRENCY: INR)',
    'Date        Narration                                      Debit        Balance',
    `${offsetIsoDate(referenceIso, -88)}  UPI/NETFLIX.COM/8821901@okaxis                  199.00       54,801.00`,
    `${offsetIsoDate(referenceIso, -58)}  UPI/NETFLIX.COM/8821901@okaxis                  249.00       54,552.00`,
    `${offsetIsoDate(referenceIso, -28)}  UPI/NETFLIX.COM/9910421@okaxis                  299.00       54,253.00`,
    `${offsetIsoDate(referenceIso, -59)}  UPI/SPOTIFY INDIA/44219@ybl                     119.00       54,134.00`,
    `${offsetIsoDate(referenceIso, -29)}  UPI/SPOTIFY INDIA/44219@ybl                     119.00       54,015.00`,
    `${offsetIsoDate(referenceIso, -36)}  SI-SWIGGY ONE TRIAL AUTH                          2.00       54,013.00`,
    `${offsetIsoDate(referenceIso, -29)}  SI-SWIGGY ONE AUTOPAY                           149.00       53,864.00`,
    `${offsetIsoDate(referenceIso, -58)}  GOOGLE *YOUTUBE PREMIUM                         149.00       53,715.00`,
    `${offsetIsoDate(referenceIso, -28)}  GOOGLE *YOUTUBE PREMIUM                         169.00       53,546.00`,
    `${offsetIsoDate(referenceIso, -56)}  APPLE.COM/BILL ICLOUD                            75.00       53,471.00`,
    `${offsetIsoDate(referenceIso, -26)}  APPLE.COM/BILL ICLOUD                            75.00       53,396.00`,
    `${offsetIsoDate(referenceIso, -19)}  UPI/BLINKIT MICRO/77211@okaxis                  189.00       53,207.00`,
    `${offsetIsoDate(referenceIso, -12)}  UPI/BLINKIT MICRO/77212@okaxis                  229.00       52,978.00`,
    `${offsetIsoDate(referenceIso, -5)}   UPI/BLINKIT MICRO/77213@okaxis                  245.00       52,733.00`,
  ];

  const streamOps = [
    'BT',
    '/F1 9.5 Tf',
    '42 750 Td',
    '15 TL',
    ...lines.map((line, i) => (i === 0 ? `(${escapePdfLiteral(line)}) Tj` : `T* (${escapePdfLiteral(line)}) Tj`)),
    'ET',
  ].join('\n');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${streamOps.length} >>\nstream\n${streamOps}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return new TextEncoder().encode(pdf);
}
