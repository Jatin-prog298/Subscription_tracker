import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Code2,
  FileSearch,
  LayoutDashboard,
  ListOrdered,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { LeaksView } from './components/LeaksView';
import { OverviewView } from './components/OverviewView';
import { ScannerView } from './components/ScannerView';
import { TransactionsView } from './components/TransactionsView';
import { VsCodeKitView } from './components/VsCodeKitView';
import { buildAuditCsv, buildRenewalIcs } from './engine/icsExporter';
import { detectSubscriptions } from './engine/leakDetector';
import { buildDemoIndiaTransactions, buildDemoUsdCsv } from './engine/sampleData';
import { parseStatementAuto } from './engine/statementParser';
import type { DetectedSubscription, RawTransaction, SubscriptionStatus } from './engine/types';

type ActiveTab = 'overview' | 'leaks' | 'scanner' | 'transactions' | 'vscode';

const STORAGE_TX_KEY = 'subaudit_transactions_v1';
const STORAGE_STATUS_KEY = 'subaudit_statuses_v1';
const STORAGE_WINDOW_KEY = 'subaudit_alert_window_v1';

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');

  const [transactions, setTransactions] = useState<RawTransaction[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_TX_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as RawTransaction[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Fallback to deterministic demo dataset
    }
    return buildDemoIndiaTransactions();
  });

  const [statuses, setStatuses] = useState<
    Record<string, { status: SubscriptionStatus; snoozedUntil?: string }>
  >(() => {
    try {
      const saved = localStorage.getItem(STORAGE_STATUS_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // Ignore parse errors
    }
    return {};
  });

  const [alertWindowDays, setAlertWindowDays] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_WINDOW_KEY);
      const n = saved ? parseInt(saved, 10) : 3;
      if (n >= 1 && n <= 14) return n;
    } catch {
      // Ignore
    }
    return 3;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_TX_KEY, JSON.stringify(transactions));
    } catch {
      // Ignore quota errors
    }
  }, [transactions]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_STATUS_KEY, JSON.stringify(statuses));
    } catch {
      // Ignore quota errors
    }
  }, [statuses]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_WINDOW_KEY, String(alertWindowDays));
    } catch {
      // Ignore quota errors
    }
  }, [alertWindowDays]);

  const { subscriptions, summary } = useMemo(
    () =>
      detectSubscriptions(transactions, {
        alertWindowDays,
        existingStatuses: statuses,
      }),
    [transactions, alertWindowDays, statuses]
  );

  function handleStatusChange(id: string, status: SubscriptionStatus) {
    setStatuses((prev) => ({
      ...prev,
      [id]: { status },
    }));
  }

  function handleCommitTransactions(newTxs: RawTransaction[], mode: 'merge' | 'replace') {
    if (mode === 'replace') {
      setTransactions(newTxs);
      setStatuses({});
    } else {
      setTransactions((prev) => [...prev, ...newTxs]);
    }
    setActiveTab('leaks');
  }

  function handleResetDemo(preset: 'inr' | 'usd') {
    if (preset === 'inr') {
      setTransactions(buildDemoIndiaTransactions());
    } else {
      setTransactions(parseStatementAuto(buildDemoUsdCsv()).transactions);
    }
    setStatuses({});
  }

  function handleExportAllIcs() {
    const ics = buildRenewalIcs(subscriptions, alertWindowDays);
    downloadTextFile(`SubAudit_${alertWindowDays}Day_Reminders.ics`, ics, 'text/calendar;charset=utf-8');
  }

  function handleExportSingleIcs(sub: DetectedSubscription) {
    const ics = buildRenewalIcs([sub], alertWindowDays);
    downloadTextFile(`SubAudit_${sub.merchantKey}_Reminder.ics`, ics, 'text/calendar;charset=utf-8');
  }

  function handleExportAuditCsv() {
    const csv = buildAuditCsv(subscriptions);
    downloadTextFile('SubAudit_Subscription_Leak_Report.csv', csv, 'text/csv;charset=utf-8');
  }

  const navItems: Array<{ id: ActiveTab; label: string; shortLabel: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: LayoutDashboard },
    { id: 'leaks', label: 'Leaks & Alerts', shortLabel: 'Leaks', icon: AlertTriangle },
    { id: 'scanner', label: 'Scanner', shortLabel: 'Scan', icon: FileSearch },
    { id: 'transactions', label: 'Transactions', shortLabel: 'Ledger', icon: ListOrdered },
    { id: 'vscode', label: 'VS Code Kit', shortLabel: 'VS Code', icon: Code2 },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-20 md:pb-12">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-[52px] max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 md:h-16">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            SubAudit
          </button>

          {/* Zone 2: Concise single-line nav links (desktop) */}
          <nav aria-label="Primary navigation" className="hidden items-center gap-6 md:flex">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-slate-900' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[13px] h-0.5 bg-teal-700" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('scanner')}
              className="min-h-[38px] rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
            >
              Scan Statement
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Page Heading + Workspace Toolbar */}
        <div className="mb-6 flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-teal-800">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Local On-Device Audit · Zero Cloud Upload</span>
            </div>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {activeTab === 'overview' && 'Subscription & Micro-Spend Leak Radar'}
              {activeTab === 'leaks' && 'Detected Recurring Leaks & Price Hikes'}
              {activeTab === 'scanner' && 'Local Statement & Alert Scanner'}
              {activeTab === 'transactions' && 'Parsed Debit Ledger'}
              {activeTab === 'vscode' && 'VS Code Java Spring Boot Bundle'}
            </h1>
          </div>

          {/* Functional Workspace Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600">
              <span className="whitespace-nowrap">Alert window</span>
              <select
                aria-label="Pre-renewal alert window days"
                value={alertWindowDays}
                onChange={(e) => setAlertWindowDays(Number(e.target.value))}
                className="bg-transparent font-mono font-semibold text-slate-900 focus:outline-none"
              >
                <option value={1}>1 day</option>
                <option value={3}>3 days</option>
                <option value={5}>5 days</option>
                <option value={7}>7 days</option>
              </select>
            </label>

            <button
              type="button"
              onClick={handleExportAllIcs}
              disabled={subscriptions.filter((s) => s.status === 'active').length === 0}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <CalendarPlus className="h-3.5 w-3.5 text-slate-500" />
              Export {alertWindowDays}d Alerts (.ics)
            </button>

            <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => handleResetDemo('inr')}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3 text-slate-500" />
                INR Demo
              </button>
              <button
                type="button"
                onClick={() => handleResetDemo('usd')}
                className="min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
              >
                USD Demo
              </button>
            </div>
          </div>
        </div>

        {/* Active View */}
        {activeTab === 'overview' && (
          <OverviewView
            subscriptions={subscriptions}
            summary={summary}
            alertWindowDays={alertWindowDays}
            onStatusChange={handleStatusChange}
            onExportSingleIcs={handleExportSingleIcs}
            onNavigate={setActiveTab}
          />
        )}
        {activeTab === 'leaks' && (
          <LeaksView
            subscriptions={subscriptions}
            alertWindowDays={alertWindowDays}
            onStatusChange={handleStatusChange}
            onExportSingleIcs={handleExportSingleIcs}
            onNavigateToScanner={() => setActiveTab('scanner')}
          />
        )}
        {activeTab === 'scanner' && <ScannerView onCommitTransactions={handleCommitTransactions} />}
        {activeTab === 'transactions' && (
          <TransactionsView transactions={transactions} onExportAuditCsv={handleExportAuditCsv} />
        )}
        {activeTab === 'vscode' && <VsCodeKitView />}
      </main>

      {/* Mobile Bottom Tab Bar (56px height -> header 52px + bottom 56px = 12.8% < 15% cap) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid h-14 grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-teal-700' : 'text-slate-500'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span className="truncate">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
