import { useRef, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Lock,
  MessageSquareText,
  Upload,
  CheckCircle2,
  AlertCircle,
  Download,
} from 'lucide-react';
import { formatMoney } from '../engine/formatters';
import { extractTransactionsFromPdfFile } from '../engine/pdfExtractor';
import { buildDemoUsdCsv, buildSampleSmsBatch } from '../engine/sampleData';
import { generateSampleStatementPdfBytes } from '../engine/samplePdfGenerator';
import { parseSmsAndEmailAlerts, parseStatementAuto } from '../engine/statementParser';
import type { ParseResult, RawTransaction } from '../engine/types';

type ScannerMode = 'file' | 'sms' | 'samples';

interface ScannerViewProps {
  onCommitTransactions: (txs: RawTransaction[], mode: 'merge' | 'replace') => void;
}

export function ScannerView({ onCommitTransactions }: ScannerViewProps) {
  const [mode, setMode] = useState<ScannerMode>('file');
  const [smsText, setSmsText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastParse, setLastParse] = useState<{
    fileName: string;
    result: ParseResult;
    pageCount?: number;
  } | null>(null);
  const [commitMessage, setCommitMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleFileSelected(file: File) {
    setErrorMsg(null);
    setCommitMessage(null);
    setParsing(true);
    try {
      if (file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf') {
        const { parseResult, pageCount } = await extractTransactionsFromPdfFile(file);
        setLastParse({ fileName: file.name, result: parseResult, pageCount });
        if (parseResult.transactions.length === 0) {
          setErrorMsg(
            parseResult.warnings[0] ||
              'No debit rows matched in this PDF. Try downloading our sample PDF or uploading CSV/SMS alerts.'
          );
        }
      } else {
        const text = await file.text();
        const parseResult = parseStatementAuto(text);
        setLastParse({ fileName: file.name, result: parseResult });
        if (parseResult.transactions.length === 0) {
          setErrorMsg('No recurring debit rows could be parsed from this file.');
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse statement locally.');
    } finally {
      setParsing(false);
    }
  }

  function handleParseSmsBatch() {
    setErrorMsg(null);
    setCommitMessage(null);
    if (!smsText.trim()) {
      setErrorMsg('Paste at least one bank SMS, UPI AutoPay alert, or email receipt first.');
      return;
    }
    const result = parseSmsAndEmailAlerts(smsText);
    setLastParse({ fileName: 'SMS / Email Alert Batch', result });
    if (result.transactions.length === 0) {
      setErrorMsg('No debit amounts found in the pasted alerts. Include lines like "Rs.199 debited towards Netflix".');
    }
  }

  function handleDownloadSamplePdf() {
    const bytes = generateSampleStatementPdfBytes();
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'SubAudit_Sample_Bank_Statement.pdf';
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleLoadSampleSmsIntoEditor() {
    setMode('sms');
    setSmsText(buildSampleSmsBatch());
    setErrorMsg(null);
    setCommitMessage(null);
  }

  function handleLoadUsdCsvSample() {
    const csv = buildDemoUsdCsv();
    const result = parseStatementAuto(csv);
    setLastParse({ fileName: 'Global_USD_Checking_Statement.csv', result });
    setErrorMsg(null);
    setCommitMessage(null);
  }

  function handleApply(applyMode: 'merge' | 'replace') {
    if (!lastParse || lastParse.result.transactions.length === 0) return;
    onCommitTransactions(lastParse.result.transactions, applyMode);
    setCommitMessage(
      `${lastParse.result.transactions.length} transactions ${
        applyMode === 'merge' ? 'merged into' : 'loaded as'
      } your local audit.`
    );
  }

  return (
    <div className="space-y-6">
      {/* Privacy Banner */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
          <div>
            <p className="text-sm font-medium text-slate-900">100% Local On-Device Parsing</p>
            <p className="text-xs text-slate-500">
              Bank PDFs (via bundled PDF.js), CSV exports, and SMS/email alerts are parsed strictly inside your browser memory. Zero bytes are sent to external servers.
            </p>
          </div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-4">
          <button
            type="button"
            onClick={() => setMode('file')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'file' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <FileText className="h-4 w-4" />
            PDF / CSV Statement
          </button>
          <button
            type="button"
            onClick={() => setMode('sms')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'sms' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <MessageSquareText className="h-4 w-4" />
            Paste SMS / Email Alerts
          </button>
          <button
            type="button"
            onClick={() => setMode('samples')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'samples' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <FileSpreadsheet className="h-4 w-4" />
            Sample Statements &amp; Test PDF
          </button>
        </div>

        {mode === 'file' && (
          <div className="mt-5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.csv,.txt,application/pdf,text/csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFileSelected(f);
                e.target.value = '';
              }}
            />
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) void handleFileSelected(f);
              }}
              className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-10 text-center"
            >
              <Upload className="h-8 w-8 text-teal-700" />
              <h3 className="mt-3 text-sm font-semibold text-slate-900">
                Drop a Bank Statement PDF or CSV file here
              </h3>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                Supports HDFC, ICICI, SBI, Axis, Chase, BofA, and standard Date / Narration / Debit statement exports.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={parsing}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] rounded-lg bg-teal-700 px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap"
                >
                  {parsing ? 'Parsing Statement...' : 'Choose PDF or CSV File'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSamplePdf}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Sample PDF
                </button>
              </div>
            </div>
          </div>
        )}

        {mode === 'sms' && (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="sms-alert-input" className="text-xs font-medium text-slate-700">
                Paste UPI AutoPay SMS alerts, card charge notifications, or email receipts
              </label>
              <button
                type="button"
                onClick={() => setSmsText(buildSampleSmsBatch())}
                className="text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
              >
                Insert sample alerts
              </button>
            </div>
            <textarea
              id="sms-alert-input"
              rows={6}
              value={smsText}
              onChange={(e) => setSmsText(e.target.value)}
              placeholder={`Example:\nRs.199.00 debited from A/c XX4821 on 2026-10-09 towards UPI AutoPay ZOMATO GOLD.\nRs.299.00 debited from A/c XX4821 on 2026-11-09 towards UPI AutoPay ZOMATO GOLD.`}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:bg-white focus:outline-none"
            />
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleParseSmsBatch}
                className="min-h-[44px] rounded-lg bg-teal-700 px-5 py-2.5 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap"
              >
                Parse Alerts Locally
              </button>
              {smsText && (
                <button
                  type="button"
                  onClick={() => setSmsText('')}
                  className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Clear Text
                </button>
              )}
            </div>
          </div>
        )}

        {mode === 'samples' && (
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-semibold text-slate-900">Sample Bank PDF (INR)</h3>
              <p className="mt-1 text-xs text-slate-500">
                Generates a real multi-row HDFC-style PDF bank statement with Netflix price hikes, Spotify AutoPay, and Swiggy trial traps.
              </p>
              <button
                type="button"
                onClick={handleDownloadSamplePdf}
                className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Download Sample PDF
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-semibold text-slate-900">Sample SMS / Email Batch</h3>
              <p className="mt-1 text-xs text-slate-500">
                Loads raw UPI AutoPay &amp; mandate SMS alerts showing Zomato Gold price creep and CRED ₹1 trial conversion.
              </p>
              <button
                type="button"
                onClick={handleLoadSampleSmsIntoEditor}
                className="mt-4 min-h-[40px] rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
              >
                Load into SMS Scanner
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-semibold text-slate-900">Global USD Statement (CSV)</h3>
              <p className="mt-1 text-xs text-slate-500">
                Loads a US checking statement with Netflix $15.49 → $17.99 hike, Dropbox $1 trial trap, iCloud, and ChatGPT Plus.
              </p>
              <button
                type="button"
                onClick={handleLoadUsdCsvSample}
                className="mt-4 min-h-[40px] rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap"
              >
                Parse USD Statement
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <div role="alert" className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {commitMessage && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{commitMessage}</span>
          </div>
        )}
      </div>

      {/* Parsed Preview Card */}
      {lastParse && lastParse.result.transactions.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Extracted Preview: {lastParse.fileName}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {lastParse.result.transactions.length} debit transactions matched · {lastParse.result.skippedRows} non-debit rows skipped
                {lastParse.pageCount ? ` · ${lastParse.pageCount} PDF page(s)` : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleApply('merge')}
                className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
              >
                Merge with Current Data
              </button>
              <button
                type="button"
                onClick={() => handleApply('replace')}
                className="min-h-[40px] rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap"
              >
                Analyze as New Statement
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 font-medium">Merchant</th>
                  <th className="px-4 py-2.5 font-medium">Payment Rail</th>
                  <th className="px-4 py-2.5 font-medium">Raw Narration</th>
                  <th className="px-5 py-2.5 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lastParse.result.transactions.slice(0, 12).map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-2.5 font-mono text-slate-600 tabular-nums whitespace-nowrap">{tx.date}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">{tx.normalizedMerchant}</td>
                    <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">{tx.paymentRail}</td>
                    <td className="max-w-xs truncate px-4 py-2.5 font-mono text-[11px] text-slate-500">
                      {tx.rawDescription}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                      {formatMoney(tx.amount, tx.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
