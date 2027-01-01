import { useMemo, useState } from 'react';
import { Copy, Check, Download, Search, FileCode2 } from 'lucide-react';
import indexJsRaw from '../../extension/index.js?raw';
import styleCssRaw from '../../extension/style.css?raw';
import manifestJsonRaw from '../../extension/manifest.json?raw';
import readmeMdRaw from '../../extension/README.md?raw';

interface ExtFile {
  name: string;
  mime: string;
  content: string;
  summary: string;
}

const EXTENSION_FILES: ExtFile[] = [
  {
    name: 'index.js',
    mime: 'application/javascript',
    content: indexJsRaw,
    summary: 'Main TauriTavern / SillyTavern extension logic (v3.5.0)',
  },
  {
    name: 'style.css',
    mime: 'text/css',
    content: styleCssRaw,
    summary: 'CharGram UI overlay, Story Viewer, and Reference Editor styles',
  },
  {
    name: 'manifest.json',
    mime: 'application/json',
    content: manifestJsonRaw,
    summary: 'SillyTavern / TauriTavern extension manifest metadata',
  },
  {
    name: 'README.md',
    mime: 'text/markdown',
    content: readmeMdRaw,
    summary: 'Repository documentation & TauriTavern installation instructions',
  },
];

export function ExtensionSourceView() {
  const [activeFileName, setActiveFileName] = useState<string>('index.js');
  const [searchTerm, setSearchTerm] = useState('');
  const [copiedFile, setCopiedFile] = useState<string | null>(null);

  const activeFile =
    EXTENSION_FILES.find((f) => f.name === activeFileName) || EXTENSION_FILES[0];

  const lines = useMemo(() => activeFile.content.split('\n'), [activeFile.content]);

  const matchingLineNumbers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return [];
    const matches: number[] = [];
    lines.forEach((line, idx) => {
      if (line.toLowerCase().includes(q)) matches.push(idx + 1);
    });
    return matches;
  }, [lines, searchTerm]);

  const displayedLines = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return lines.map((text, idx) => ({ num: idx + 1, text }));
    return lines
      .map((text, idx) => ({ num: idx + 1, text }))
      .filter((item) => item.text.toLowerCase().includes(q));
  }, [lines, searchTerm]);

  const handleCopy = async (file: ExtFile) => {
    try {
      await navigator.clipboard.writeText(file.content);
      setCopiedFile(file.name);
      setTimeout(() => setCopiedFile(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownload = (file: ExtFile) => {
    const blob = new Blob([file.content], { type: file.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* File List */}
      <aside className="lg:col-span-3 bg-[#11151d] border border-[#1d2430] rounded-xl p-4 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-white">syaheem/comfy-ref-picker</h2>
          <p className="text-xs text-[#8a96a8] mt-0.5 font-mono-tabular">
            Imported v3.5.0 · 4 extension files
          </p>
        </div>

        <nav aria-label="Extension source files" className="space-y-1.5">
          {EXTENSION_FILES.map((file) => {
            const active = file.name === activeFile.name;
            const lineCount = file.content.split('\n').length;
            return (
              <button
                key={file.name}
                type="button"
                onClick={() => {
                  setActiveFileName(file.name);
                  setSearchTerm('');
                }}
                className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#17263d] border-[#3b82f6] text-white'
                    : 'bg-[#0c1017] border-[#1f2736] text-[#cbd5e1] hover:border-[#324057]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-mono font-medium">
                    <FileCode2 className="w-3.5 h-3.5 text-[#60a5fa]" />
                    {file.name}
                  </span>
                  <span className="text-[11px] font-mono-tabular text-[#8a96a8]">
                    {lineCount}L
                  </span>
                </div>
                <p className="text-[11px] text-[#8a96a8] mt-1 line-clamp-2">{file.summary}</p>
              </button>
            );
          })}
        </nav>

        <div className="pt-3 border-t border-[#1d2430] space-y-1.5 text-xs text-[#8a96a8]">
          <p className="font-medium text-[#cbd5e1]">Ready for TauriTavern</p>
          <p className="leading-relaxed">
            Every edit you ask for in this workspace updates these exact extension files under{' '}
            <code className="font-mono text-[#dce3ee]">extension/</code> alongside the live workbench preview.
          </p>
        </div>
      </aside>

      {/* Code Viewer */}
      <section className="lg:col-span-9 bg-[#11151d] border border-[#1d2430] rounded-xl overflow-hidden flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#1d2430] bg-[#0e1219]">
          <div className="flex items-center gap-3 min-w-0">
            <h3 className="text-sm font-mono font-semibold text-white">{activeFile.name}</h3>
            <span className="text-xs text-[#8a96a8] font-mono-tabular">
              {lines.length.toLocaleString()} lines · {(activeFile.content.length / 1024).toFixed(1)} KB
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#7c889c] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Filter lines in file"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter lines..."
                className="pl-8 pr-3 py-1.5 w-44 bg-[#0b0e14] border border-[#242e3f] rounded-lg text-xs text-white placeholder:text-[#667387] focus:outline-none focus:border-[#3b82f6]"
              />
            </div>

            <button
              type="button"
              onClick={() => handleCopy(activeFile)}
              className="px-3 py-1.5 rounded-lg bg-[#1a2232] hover:bg-[#243047] border border-[#2a364b] text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedFile === activeFile.name ? (
                <Check className="w-3.5 h-3.5 text-[#86efac]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedFile === activeFile.name ? 'Copied' : 'Copy'}
            </button>

            <button
              type="button"
              onClick={() => handleDownload(activeFile)}
              className="px-3 py-1.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </button>
          </div>
        </div>

        {searchTerm.trim() && (
          <div className="px-5 py-2 border-b border-[#1d2430] bg-[#0c1016] text-xs text-[#9aa4b2] font-mono-tabular">
            Showing {matchingLineNumbers.length} matching line(s) for “{searchTerm.trim()}”
          </div>
        )}

        <div className="flex-1 overflow-auto bg-[#0a0d12] max-h-[680px]">
          <table className="w-full border-collapse font-mono text-xs leading-5">
            <tbody>
              {displayedLines.slice(0, 600).map((row) => (
                <tr key={row.num} className="hover:bg-[#121824]">
                  <td className="select-none text-right px-3 py-0.5 text-[#58657a] border-r border-[#181f2c] w-12 font-mono-tabular align-top">
                    {row.num}
                  </td>
                  <td className="px-4 py-0.5 text-[#d7dfec] whitespace-pre-wrap break-all">
                    {row.text || ' '}
                  </td>
                </tr>
              ))}
              {displayedLines.length > 600 && (
                <tr>
                  <td colSpan={2} className="px-4 py-3 text-center text-xs text-[#8a96a8]">
                    Showing first 600 lines. Use Filter lines above or Download to view the full file.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
