import { ArrowRight, Check, Copy, Download } from 'lucide-react';
import { EXTENSION_FILES, PREVIOUS_VERSION, REPO_SLUG, TARGET_VERSION } from '../data/extensionBundle';

interface OverviewTabProps {
  onOpenPreview: () => void;
  onOpenDiff: (fileName?: string) => void;
  onOpenSimulator: () => void;
  onOpenGitHubGuide: () => void;
  onDownloadPatch: () => void;
  onCopyFile: (name: string, content: string) => void;
  copiedKey: string | null;
}

const ROOT_CAUSES = [
  {
    index: '01',
    title: 'Wrong prompt order selected (100000 instead of 100001)',
    before: 'Matched character_id 100001 or 100000 in a single pass, grabbing legacy 100000 whenever it appeared first in prompt_order.',
    after: 'Checks 100001 first (live TauriTavern Chat Completion global order), then active character ID, and only falls back to 100000 if absent.',
  },
  {
    index: '02',
    title: '4,000-character truncation, raw macros, and forced disabled prompts',
    before: 'Sliced the entire preset to 4,000 chars, left {{char}} / {{user}} macros unexpanded, and appended main/nsfw/jailbreak even when disabled.',
    after: 'Preserves 100% of enabled preset text, expands macros via substituteParams(), honors every toggle, and skips disabled prompts cleanly.',
  },
  {
    index: '03',
    title: 'Double-injected quiet prompts and starved reasoning token limits',
    before: 'Stuffed a truncated copy of the preset inside generateQuietPrompt while passing 80–420 token caps that caused thinking models to return empty strings.',
    after: 'Sends a clean task directive to native generateQuietPrompt with responseLength: null so the active preset and reasoning token budget run intact.',
  },
  {
    index: '04',
    title: 'Preset-less fallback and late-prompt style overrides',
    before: 'Silent fallback to flat generateRaw dropped roles/depth ordering, and late prose/dialect instructions overrode the user preset via recency bias.',
    after: 'Falls back to a full multi-role message array reconstructed from 100001 + lorebooks, defers voice/style authority to the preset, and adds a Settings inspector.',
  },
  {
    index: '05',
    title: 'Customizable ComfyUI steps (1–50) and editable image prompts',
    before: 'Detail mode silently clamped steps to 16–20 and Post/Story Studio had no way to inspect or edit the ComfyUI image prompt before generating.',
    after: 'Adds quick step chips (4/8/12/16/20/28) + exact 1–50 input and a Draft & Edit ComfyUI Prompt editor in both Studio and Chat Image generation.',
  },
  {
    index: '06',
    title: 'Main API uncensoring preset sandwich & unified Face+Glasses Lock',
    before: 'Chat Image modal ran an Instagram post bundle first (discarding last chats), chopped messages at 350 chars, lacked the Face+Glasses Lock toggle, and silently fell back to a local template on LLM errors.',
    after: 'Sends untruncated latest chat messages directly through the active Main API wrapped in your full uncensoring preset sandwich (pre-chat → chat → task → post-history/jailbreak → prefill), enforces Face+Glasses+Reference lock everywhere, and surfaces real API errors.',
  },
  {
    index: '07',
    title: 'Isolated Chat vs IG Studio prompts, Custom Design Guide & Permanent Facial Lock',
    before: 'Chat Image and IG Studio shared a single state.studioLastPrompt buffer and injected recent chat turns into IG Post ideas, causing Instagram posts to show the last chat image; users had no persistent extension-wide design guide prompt.',
    after: 'Splits state.chatLastPrompt and state.studioLastPrompt completely, isolates standalone IG ideas from chat history, adds a synced Custom Extension Design & Style Guide prompt across Settings/Studio/Chat Modal, and permanently enforces Face+Glasses+Reference lock on every ComfyUI generation.',
  },
  {
    index: '08',
    title: 'Replies to random followers, User ("Me") Posts/Stories & Job/Persona Captions',
    before: 'The character could only reply to your own comments, users could not publish their own posts or stories for her to react to, and captions dropped Character Card lore whenever active presets were enabled (or truncated description at 450 chars).',
    after: 'Adds per-comment and batch character replies to random people and you, adds a My Post / Your Story publisher with automatic character + follower comments and interactive Story Viewer replies, and always passes full Character Card job, occupation, personality, and lorebook details into captions.',
  },
  {
    index: '09',
    title: 'WhatsApp (CharWA) groups, curated members, tons of history & polished 5-tab UI',
    before: 'Only had an Instagram feed and a 4-column bottom bar that clipped the 5th tab, with no way to peek into her WhatsApp group chats or personal DMs.',
    after: 'Adds a full WhatsApp tab (plus Wand & Drawer launchers) that auto-populates her groups & personal DMs inside Tauri, backfills +15 multi-day message history packs on demand, lets you curate every group member, and upgrades the entire phone UI with frosted headers and crisp 5-tab navigation.',
  },
];

export function OverviewTab({
  onOpenPreview,
  onOpenDiff,
  onOpenSimulator,
  onOpenGitHubGuide,
  onDownloadPatch,
  onCopyFile,
  copiedKey,
}: OverviewTabProps) {
  const totalAdded = EXTENSION_FILES.reduce((sum, f) => sum + f.added, 0);
  const totalRemoved = EXTENSION_FILES.reduce((sum, f) => sum + f.removed, 0);

  return (
    <div className="space-y-10">
      <section className="flex flex-col gap-6 border-b border-[#1f2533] pb-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#94a3b8] tabular-nums">
            <span className="font-mono text-[#cbd5e1]">{REPO_SLUG}</span>
            <span aria-hidden="true">·</span>
            <span>v{PREVIOUS_VERSION} to v{TARGET_VERSION}</span>
            <span aria-hidden="true">·</span>
            <span>4 updated files</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[#4ade80]">+{totalAdded}</span>
            <span className="font-mono text-[#f87171]">-{totalRemoved}</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#f8fafc] sm:text-3xl [text-wrap:balance]">
            CharGram, WhatsApp (CharWA) &amp; Plot Director — polished for TauriTavern
          </h1>
          <p className="text-sm leading-relaxed text-[#94a3b8] sm:text-[15px]">
            The updated v{TARGET_VERSION} extension files (<code className="font-mono text-[#cbd5e1]">manifest.json</code>, <code className="font-mono text-[#cbd5e1]">index.js</code>, <code className="font-mono text-[#cbd5e1]">style.css</code>, and <code className="font-mono text-[#cbd5e1]">README.md</code>) are placed directly at the repository root—push this workspace to GitHub and install straight into TauriTavern.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenPreview}
            className="inline-flex items-center gap-2 rounded-lg bg-[#00a884] px-4 py-2.5 text-sm font-semibold text-[#052215] transition-colors hover:bg-[#10b981] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Try Live Phone UI
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onOpenDiff('index.js')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2563eb] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1d4ed8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Inspect Diff &amp; Export
          </button>
          <button
            type="button"
            onClick={onOpenSimulator}
            className="inline-flex items-center gap-2 rounded-lg border border-[#2a3245] bg-[#131722] px-4 py-2.5 text-sm font-medium text-[#e2e8f0] transition-colors hover:border-[#3b4761] hover:bg-[#181e2c] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Preset Simulator
          </button>
        </div>
      </section>

      <section aria-labelledby="root-causes-heading" className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="root-causes-heading" className="text-base font-semibold text-[#f1f5f9]">
            Fixes &amp; upgrades included in v{TARGET_VERSION}
          </h2>
          <span className="text-xs text-[#94a3b8]">Verified against Darkatse/TauriTavern prompt manager</span>
        </div>

        <div className="divide-y divide-[#1f2533] rounded-xl border border-[#1f2533] bg-[#111520]">
          {ROOT_CAUSES.map((item) => (
            <div key={item.index} className="grid gap-4 p-5 lg:grid-cols-12 lg:gap-6">
              <div className="lg:col-span-4 space-y-1">
                <div className="font-mono text-xs text-[#64748b] tabular-nums">{item.index}</div>
                <h3 className="text-sm font-semibold text-[#f8fafc] leading-snug">{item.title}</h3>
              </div>
              <div className="lg:col-span-4 space-y-1">
                <div className="text-xs font-medium text-[#f87171]">Previous v{PREVIOUS_VERSION}</div>
                <p className="text-xs leading-relaxed text-[#94a3b8]">{item.before}</p>
              </div>
              <div className="lg:col-span-4 space-y-1">
                <div className="text-xs font-medium text-[#4ade80]">Updated v{TARGET_VERSION}</div>
                <p className="text-xs leading-relaxed text-[#cbd5e1]">{item.after}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="files-ready-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="files-ready-heading" className="text-base font-semibold text-[#f1f5f9]">
            Updated extension files ready for GitHub
          </h2>
          <div className="flex items-center gap-4 text-xs">
            <button
              type="button"
              onClick={onDownloadPatch}
              className="inline-flex items-center gap-1.5 font-medium text-[#60a5fa] hover:text-[#93c5fd] transition-colors cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download combined .patch
            </button>
            <button
              type="button"
              onClick={onOpenGitHubGuide}
              className="font-medium text-[#94a3b8] hover:text-[#e2e8f0] transition-colors cursor-pointer"
            >
              How to push to GitHub
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#1f2533] bg-[#111520]">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#1f2533] text-xs font-medium text-[#94a3b8]">
                <th className="px-4 py-3">File</th>
                <th className="px-4 py-3">Diff</th>
                <th className="px-4 py-3 text-right">Size</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f2533]">
              {EXTENSION_FILES.map((file) => {
                const isCopied = copiedKey === `file:${file.name}`;
                return (
                  <tr key={file.name} className="transition-colors hover:bg-[#161b29]">
                    <td className="px-4 py-3 font-mono text-xs font-medium text-[#f1f5f9]">
                      {file.name}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">
                      <span className="text-[#4ade80]">+{file.added}</span>
                      <span className="mx-1.5 text-[#475569]">/</span>
                      <span className="text-[#f87171]">-{file.removed}</span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-[#94a3b8] tabular-nums">
                      {(file.nextBytes / 1024).toFixed(1)} KB
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenDiff(file.name)}
                          className="rounded-md border border-[#2a3245] px-2.5 py-1.5 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-[#3b4761] hover:text-white cursor-pointer whitespace-nowrap"
                        >
                          View diff
                        </button>
                        <button
                          type="button"
                          onClick={() => onCopyFile(file.name, file.content)}
                          aria-label={`Copy full ${file.name}`}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[#2a3245] bg-[#171d2c] px-2.5 py-1.5 text-xs font-medium text-[#e2e8f0] transition-colors hover:border-[#3b4761] hover:bg-[#1e2638] cursor-pointer whitespace-nowrap"
                        >
                          {isCopied ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-[#4ade80]" aria-hidden="true" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              Copy full
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
