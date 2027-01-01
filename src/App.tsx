import { useCallback, useState } from 'react';
import { Download } from 'lucide-react';
import { DiffExportTab } from './components/DiffExportTab';
import { GitHubGuideTab } from './components/GitHubGuideTab';
import { LivePhonePreviewTab } from './components/LivePhonePreviewTab';
import { OverviewTab } from './components/OverviewTab';
import { PresetSimulatorTab } from './components/PresetSimulatorTab';
import { FULL_GIT_PATCH, TARGET_VERSION } from './data/extensionBundle';

type TabId = 'overview' | 'preview' | 'diff' | 'simulator' | 'github';

const NAV_TABS: Array<{ id: TabId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'preview', label: 'Live Preview' },
  { id: 'diff', label: 'Files & Diff' },
  { id: 'simulator', label: 'Preset Simulator' },
  { id: 'github', label: 'GitHub Push' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [selectedFile, setSelectedFile] = useState<string>('index.js');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string>('');

  const showToast = useCallback((message: string) => {
    setToastMsg(message);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === message ? '' : prev));
    }, 2200);
  }, []);

  const handleCopyText = useCallback(
    async (key: string, text: string, label: string) => {
      try {
        await navigator.clipboard.writeText(text);
        setCopiedKey(key);
        showToast(`Copied ${label} to clipboard`);
        window.setTimeout(() => {
          setCopiedKey((prev) => (prev === key ? null : prev));
        }, 1800);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        setCopiedKey(key);
        showToast(`Copied ${label} to clipboard`);
        window.setTimeout(() => {
          setCopiedKey((prev) => (prev === key ? null : prev));
        }, 1800);
      }
    },
    [showToast],
  );

  const handleDownloadFile = useCallback(
    (fileName: string, content: string) => {
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`Downloaded ${fileName}`);
    },
    [showToast],
  );

  const handleDownloadPatch = useCallback(() => {
    handleDownloadFile(`comfy-ref-picker-v${TARGET_VERSION}.patch`, FULL_GIT_PATCH);
  }, [handleDownloadFile]);

  const handleOpenDiff = useCallback((fileName?: string) => {
    if (fileName) setSelectedFile(fileName);
    setActiveTab('diff');
  }, []);

  return (
    <div className="min-h-screen bg-[#0b0d12] text-[#e6ebf5]">
      <header className="sticky top-0 z-30 border-b border-[#1f2533] bg-[#0b0d12]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-3.5 sm:gap-8 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="text-sm font-semibold tracking-tight text-[#f8fafc] whitespace-nowrap shrink-0 cursor-pointer"
          >
            ComfyUI Ref Picker
          </button>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`border-b-2 py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#3b82f6] text-white'
                      : 'border-transparent text-[#94a3b8] hover:text-[#e2e8f0]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={handleDownloadPatch}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563eb] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1d4ed8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download Patch
          </button>
        </div>

        <nav
          aria-label="Mobile navigation"
          className="grid grid-cols-5 gap-1 border-t border-[#181e2c] px-2 py-2 md:hidden"
        >
          {NAV_TABS.map((tab) => {
            const active = activeTab === tab.id;
            const mobileLabel =
              tab.id === 'preview'
                ? 'Phone'
                : tab.id === 'diff'
                  ? 'Files'
                  : tab.id === 'simulator'
                    ? 'Preset'
                    : tab.id === 'github'
                      ? 'GitHub'
                      : 'Home';
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`rounded-md px-1.5 py-1.5 text-center text-xs font-medium whitespace-nowrap cursor-pointer ${
                  active ? 'bg-[#1c2538] text-white' : 'text-[#94a3b8] hover:text-[#e2e8f0]'
                }`}
              >
                {mobileLabel}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 sm:py-10">
        {activeTab === 'overview' && (
          <OverviewTab
            onOpenPreview={() => setActiveTab('preview')}
            onOpenDiff={handleOpenDiff}
            onOpenSimulator={() => setActiveTab('simulator')}
            onOpenGitHubGuide={() => setActiveTab('github')}
            onDownloadPatch={handleDownloadPatch}
            onCopyFile={(name, content) => handleCopyText(`file:${name}`, content, `full ${name}`)}
            copiedKey={copiedKey}
          />
        )}

        {activeTab === 'preview' && <LivePhonePreviewTab />}

        {activeTab === 'diff' && (
          <DiffExportTab
            selectedFile={selectedFile}
            onSelectFile={setSelectedFile}
            onCopyText={handleCopyText}
            onDownloadFile={handleDownloadFile}
            copiedKey={copiedKey}
          />
        )}

        {activeTab === 'simulator' && <PresetSimulatorTab />}

        {activeTab === 'github' && (
          <GitHubGuideTab
            onCopyText={handleCopyText}
            onDownloadFile={handleDownloadFile}
            copiedKey={copiedKey}
          />
        )}
      </main>

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 rounded-lg border border-[#2a3449] bg-[#141a27] px-4 py-2.5 text-xs font-medium text-[#f1f5f9] shadow-lg"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
