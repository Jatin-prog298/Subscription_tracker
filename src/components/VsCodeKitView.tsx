import { useState } from 'react';
import { Check, Copy, Download, FileCode2, FolderOpen } from 'lucide-react';
import { generateVsCodeProjectZip, VSCODE_PROJECT_FILES } from '../vscodeKit/vscodeBundle';

export function VsCodeKitView() {
  const [selectedPath, setSelectedPath] = useState<string>(VSCODE_PROJECT_FILES[0].path);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const activeFile =
    VSCODE_PROJECT_FILES.find((f) => f.path === selectedPath) ?? VSCODE_PROJECT_FILES[0];

  async function handleDownloadZip() {
    setDownloading(true);
    try {
      const blob = await generateVsCodeProjectZip();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'subaudit-vscode-springboot.zip';
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  }

  async function handleCopy() {
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 lg:flex-row lg:items-center">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            VS Code Java Spring Boot + Apache PDFBox + Spring Batch Project
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Complete local Java 21 project with Apache PDFBox 3.0.3 PDF extraction, Regex/NLP merchant normalization, Spring Batch chunk ingestion, 3-day renewal scheduler, and preconfigured{' '}
            <code className="font-mono text-xs text-slate-800">.vscode/</code> launch &amp; build tasks.
          </p>
        </div>

        <button
          type="button"
          disabled={downloading}
          onClick={handleDownloadZip}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap"
        >
          <Download className="h-4 w-4" />
          {downloading ? 'Packaging ZIP...' : 'Download VS Code Project (.zip)'}
        </button>
      </section>

      {/* 4-Step VS Code Quick Start */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="font-mono text-xs font-medium text-teal-700">01</p>
          <h3 className="mt-1 text-sm font-semibold text-slate-900">Unzip &amp; Open in VS Code</h3>
          <p className="mt-1 text-xs text-slate-500">
            Extract <span className="font-mono">subaudit-vscode-springboot.zip</span> and open the folder in VS Code.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="font-mono text-xs font-medium text-teal-700">02</p>
          <h3 className="mt-1 text-sm font-semibold text-slate-900">Install Java Extensions</h3>
          <p className="mt-1 text-xs text-slate-500">
            Accept the prompt from <span className="font-mono">.vscode/extensions.json</span> for Java &amp; Spring Boot.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="font-mono text-xs font-medium text-teal-700">03</p>
          <h3 className="mt-1 text-sm font-semibold text-slate-900">Launch with F5 or Maven</h3>
          <p className="mt-1 text-xs text-slate-500">
            Press <span className="font-mono">F5</span> or run <span className="font-mono">mvn spring-boot:run</span> locally.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="font-mono text-xs font-medium text-teal-700">04</p>
          <h3 className="mt-1 text-sm font-semibold text-slate-900">Private Local Execution</h3>
          <p className="mt-1 text-xs text-slate-500">
            Binds strictly to <span className="font-mono">127.0.0.1:8080</span> with local H2 file storage.
          </p>
        </div>
      </section>

      {/* Split Explorer + Code Preview */}
      <section className="grid grid-cols-1 overflow-hidden rounded-xl border border-slate-200 bg-white lg:grid-cols-12">
        <aside className="border-b border-slate-200 bg-slate-50/70 p-3 lg:col-span-4 lg:border-b-0 lg:border-r">
          <div className="flex items-center gap-2 px-2 py-2 text-xs font-semibold text-slate-700">
            <FolderOpen className="h-4 w-4 text-teal-700" />
            <span>subaudit-vscode-springboot ({VSCODE_PROJECT_FILES.length} files)</span>
          </div>
          <nav aria-label="VS Code project files" className="mt-1 max-h-[420px] space-y-0.5 overflow-y-auto">
            {VSCODE_PROJECT_FILES.map((file) => {
              const active = file.path === activeFile.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                    active
                      ? 'bg-slate-900 font-medium text-white'
                      : 'text-slate-700 hover:bg-slate-200/60'
                  }`}
                >
                  <FileCode2 className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-teal-300' : 'text-slate-400'}`} />
                  <span className="truncate">{file.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="flex flex-col lg:col-span-8">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate font-mono text-xs font-medium text-slate-900">{activeFile.path}</p>
              <p className="text-[11px] text-slate-500">{activeFile.layer}</p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy File'}
            </button>
          </div>
          <pre
            className={`max-h-[420px] overflow-auto bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100 ${
              activeFile.path.endsWith('.md') ? 'whitespace-pre-wrap break-words' : ''
            }`}
          >
            <code>{activeFile.content}</code>
          </pre>
        </div>
      </section>
    </div>
  );
}
