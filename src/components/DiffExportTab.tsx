import { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import { EXTENSION_FILES, FULL_GIT_PATCH } from '../data/extensionBundle';
import { parseUnifiedDiff } from '../lib/presetEngine';

interface DiffExportTabProps {
  selectedFile: string;
  onSelectFile: (name: string) => void;
  onCopyText: (key: string, text: string, label: string) => void;
  onDownloadFile: (fileName: string, content: string) => void;
  copiedKey: string | null;
}

export function DiffExportTab({
  selectedFile,
  onSelectFile,
  onCopyText,
  onDownloadFile,
  copiedKey,
}: DiffExportTabProps) {
  const [viewMode, setViewMode] = useState<'diff' | 'full'>('diff');

  const activeFile = useMemo(
    () => EXTENSION_FILES.find((f) => f.name === selectedFile) || EXTENSION_FILES[0],
    [selectedFile],
  );

  const diffLines = useMemo(() => parseUnifiedDiff(activeFile.diff), [activeFile.diff]);

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <aside className="lg:col-span-3 space-y-4">
        <div className="rounded-xl border border-[#1f2533] bg-[#111520] p-3 space-y-1">
          <div className="px-2 pb-2 text-xs font-medium text-[#94a3b8]">Changed files (4)</div>
          {EXTENSION_FILES.map((file) => {
            const isSelected = file.name === activeFile.name;
            return (
              <button
                key={file.name}
                type="button"
                onClick={() => onSelectFile(file.name)}
                aria-current={isSelected ? 'true' : undefined}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#1c2538] text-white font-medium'
                    : 'text-[#cbd5e1] hover:bg-[#161c2a]'
                }`}
              >
                <span className="flex items-center gap-2 truncate font-mono">
                  <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#60a5fa]" aria-hidden="true" />
                  <span className="truncate">{file.name}</span>
                </span>
                <span className="shrink-0 font-mono text-[11px] tabular-nums">
                  <span className="text-[#4ade80]">+{file.added}</span>{' '}
                  <span className="text-[#f87171]">-{file.removed}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="rounded-xl border border-[#1f2533] bg-[#111520] p-4 space-y-3">
          <div className="text-xs font-semibold text-[#f1f5f9]">Export all changes</div>
          <p className="text-xs leading-relaxed text-[#94a3b8]">
            Apply the combined patch locally with <code className="font-mono text-[#cbd5e1]">git apply</code> or download each updated file to replace it directly on GitHub.
          </p>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => onDownloadFile('comfy-ref-picker-v3.6.0.patch', FULL_GIT_PATCH)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#2563eb] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1d4ed8] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download combined .patch
            </button>
            <button
              type="button"
              onClick={() => onCopyText('patch:all', FULL_GIT_PATCH, 'combined git patch')}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#2a3245] bg-[#161c2a] px-3 py-2 text-xs font-medium text-[#e2e8f0] transition-colors hover:border-[#3b4761] cursor-pointer"
            >
              {copiedKey === 'patch:all' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#4ade80]" aria-hidden="true" />
                  Patch copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy combined patch
                </>
              )}
            </button>
          </div>
        </div>
      </aside>

      <section className="lg:col-span-9 flex flex-col rounded-xl border border-[#1f2533] bg-[#111520] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1f2533] px-4 py-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <span className="font-mono text-sm font-semibold text-[#f8fafc]">{activeFile.name}</span>
            <span className="font-mono text-xs text-[#94a3b8] tabular-nums">
              {(activeFile.nextBytes / 1024).toFixed(1)} KB ·{' '}
              <span className="text-[#4ade80]">+{activeFile.added}</span> /{' '}
              <span className="text-[#f87171]">-{activeFile.removed}</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-[#242c3d] bg-[#0c1018] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('diff')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'diff' ? 'bg-[#1f293d] text-white' : 'text-[#94a3b8] hover:text-[#e2e8f0]'
                }`}
              >
                Unified Diff
              </button>
              <button
                type="button"
                onClick={() => setViewMode('full')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'full' ? 'bg-[#1f293d] text-white' : 'text-[#94a3b8] hover:text-[#e2e8f0]'
                }`}
              >
                Full File
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                onCopyText(
                  `active:${activeFile.name}:${viewMode}`,
                  viewMode === 'diff' ? activeFile.diff : activeFile.content,
                  viewMode === 'diff' ? `${activeFile.name} diff` : `full ${activeFile.name}`,
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a3245] bg-[#161c2a] px-3 py-1.5 text-xs font-medium text-[#e2e8f0] transition-colors hover:border-[#3b4761] cursor-pointer whitespace-nowrap"
            >
              {copiedKey === `active:${activeFile.name}:${viewMode}` ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#4ade80]" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  {viewMode === 'diff' ? 'Copy diff' : 'Copy full file'}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onDownloadFile(activeFile.name, activeFile.content)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a3245] bg-[#161c2a] px-3 py-1.5 text-xs font-medium text-[#e2e8f0] transition-colors hover:border-[#3b4761] cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download {activeFile.name}
            </button>
          </div>
        </div>

        <div className="min-h-[340px] max-h-[620px] overflow-auto bg-[#0b0e16] font-mono text-xs leading-6">
          {viewMode === 'diff' ? (
            <div className="min-w-max py-2">
              {diffLines.map((line, i) => {
                const rowClass =
                  line.type === 'add'
                    ? 'bg-[#122b1e] text-[#86efac]'
                    : line.type === 'del'
                      ? 'bg-[#2c1519] text-[#fca5a5]'
                      : line.type === 'hunk'
                        ? 'bg-[#141d31] text-[#93c5fd]'
                        : line.type === 'meta'
                          ? 'text-[#94a3b8] font-semibold'
                          : 'text-[#cbd5e1]';
                return (
                  <div key={i} className={`px-4 whitespace-pre ${rowClass}`}>
                    {line.text || ' '}
                  </div>
                );
              })}
            </div>
          ) : (
            <pre className="p-4 text-[#cbd5e1] whitespace-pre overflow-x-auto">{activeFile.content}</pre>
          )}
        </div>
      </section>
    </div>
  );
}
