import { Check, Copy, Download } from 'lucide-react';
import { FULL_GIT_PATCH, REPO_URL, TARGET_VERSION } from '../data/extensionBundle';

interface GitHubGuideTabProps {
  onCopyText: (key: string, text: string, label: string) => void;
  onDownloadFile: (fileName: string, content: string) => void;
  copiedKey: string | null;
}

const GIT_COMMANDS = `git clone ${REPO_URL}.git
cd comfy-ref-picker
git apply ~/Downloads/comfy-ref-picker-v${TARGET_VERSION}.patch
git add index.js manifest.json style.css README.md
git commit -m "v${TARGET_VERSION}: fix TauriTavern active preset adherence (100001 order, no 4k cap, reasoning-safe quiet prompt)"
git push origin main`;

export function GitHubGuideTab({ onCopyText, onDownloadFile, copiedKey }: GitHubGuideTabProps) {
  return (
    <div className="max-w-3xl space-y-6">
      <div className="space-y-1.5 border-b border-[#1f2533] pb-5">
        <h2 className="text-lg font-semibold text-[#f8fafc]">
          Publish v{TARGET_VERSION} as a new GitHub extension or update existing repo
        </h2>
        <p className="text-xs leading-relaxed text-[#94a3b8]">
          All four TauriTavern extension files (<code className="font-mono text-[#cbd5e1]">manifest.json</code>,{' '}
          <code className="font-mono text-[#cbd5e1]">index.js</code>,{' '}
          <code className="font-mono text-[#cbd5e1]">style.css</code>, and{' '}
          <code className="font-mono text-[#cbd5e1]">README.md</code>) live at the root of this workspace, so pushing to a new GitHub repository works directly with TauriTavern&apos;s extension installer.
        </p>
      </div>

      <section className="rounded-xl border border-[#1f2533] bg-[#111520] p-5 space-y-3">
        <h3 className="text-sm font-semibold text-[#f8fafc]">01. Push as a brand-new GitHub repository (recommended)</h3>
        <ol className="list-decimal space-y-2 pl-5 text-xs leading-relaxed text-[#cbd5e1]">
          <li>
            Click the <span className="font-medium text-white">GitHub</span> action button in chat (or AI Studio toolbar) to push this workspace to a new GitHub repository.
          </li>
          <li>
            In TauriTavern, open <span className="font-medium text-white">Extensions → Download Extensions &amp; Assets → Install Extension</span> and paste your new GitHub repository URL.
          </li>
          <li>
            Reload TauriTavern, open <span className="font-medium text-white">CharGram → Settings</span>, and confirm the{' '}
            <span className="font-medium text-white">Active Preset</span> inspector displays your preset name and{' '}
            <code className="font-mono text-[#86efac]">Order: Global (100001)</code>.
          </li>
        </ol>
      </section>

      <section className="rounded-xl border border-[#1f2533] bg-[#111520] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#f8fafc]">02. Or patch your existing repo via Git CLI</h3>
          <button
            type="button"
            onClick={() => onDownloadFile(`comfy-ref-picker-v${TARGET_VERSION}.patch`, FULL_GIT_PATCH)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563eb] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#1d4ed8] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download .patch file
          </button>
        </div>

        <div className="relative rounded-lg border border-[#1f2533] bg-[#0b0e16] p-4">
          <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-[#cbd5e1] pr-20">{GIT_COMMANDS}</pre>
          <button
            type="button"
            onClick={() => onCopyText('git:cmds', GIT_COMMANDS, 'git commands')}
            className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-md border border-[#2a3245] bg-[#161c2a] px-2.5 py-1 text-xs font-medium text-[#e2e8f0] hover:border-[#3b4761] cursor-pointer"
          >
            {copiedKey === 'git:cmds' ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#4ade80]" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy
              </>
            )}
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-[#1f2533] bg-[#111520] p-5 space-y-3">
        <h3 className="text-sm font-semibold text-[#f8fafc]">03. Or update directly in GitHub web UI</h3>
        <ol className="list-decimal space-y-2 pl-5 text-xs leading-relaxed text-[#cbd5e1]">
          <li>
            Open the <span className="font-medium text-white">Files &amp; Diff</span> tab above and copy or download{' '}
            <code className="font-mono text-[#93c5fd]">index.js</code>,{' '}
            <code className="font-mono text-[#93c5fd]">manifest.json</code>,{' '}
            <code className="font-mono text-[#93c5fd]">style.css</code>, and{' '}
            <code className="font-mono text-[#93c5fd]">README.md</code>.
          </li>
          <li>
            In your GitHub repository (<code className="font-mono text-[#cbd5e1]">syaheem/comfy-ref-picker</code>), upload or paste the updated files and commit to <code className="font-mono text-[#cbd5e1]">main</code>.
          </li>
          <li>
            In TauriTavern, update <span className="font-medium text-white">ComfyUI Ref Picker &amp; IG</span> and reload.
          </li>
        </ol>
      </section>
    </div>
  );
}
