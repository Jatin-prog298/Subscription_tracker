import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { parsePdfTextLines } from './statementParser';
import type { ParseResult } from './types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfTextItem {
  str: string;
  transform: number[];
}

export async function extractTransactionsFromPdfFile(file: File): Promise<{
  parseResult: ParseResult;
  extractedTextPreview: string;
  pageCount: number;
}> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;

  const allLines: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();

    // Group text items by rounded Y coordinate so table columns stay on the same line
    const rowMap = new Map<number, Array<{ x: number; str: string }>>();

    for (const rawItem of content.items) {
      const item = rawItem as PdfTextItem;
      if (!item.str || !item.str.trim()) continue;
      const x = Math.round(item.transform?.[4] ?? 0);
      const y = Math.round((item.transform?.[5] ?? 0) / 3) * 3;
      const row = rowMap.get(y) ?? [];
      row.push({ x, str: item.str.trim() });
      rowMap.set(y, row);
    }

    const sortedYs = [...rowMap.keys()].sort((a, b) => b - a);
    for (const y of sortedYs) {
      const cells = rowMap.get(y)!.sort((a, b) => a.x - b.x);
      allLines.push(cells.map((c) => c.str).join(' '));
    }
  }

  const parseResult = parsePdfTextLines(allLines);
  return {
    parseResult,
    extractedTextPreview: allLines.slice(0, 25).join('\n'),
    pageCount: pdf.numPages,
  };
}
