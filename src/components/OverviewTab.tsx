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
    title: 'Live Phone Pulse, Lock-Screen Banners & crp_phone_awareness',
    before: 'No ambient phone HUD existed outside the overlay, background updates had no lock-screen jump alerts, and live RP chat lacked a cache-friendly summary of phone state.',
    after: 'Adds the unobtrusive top-right #crp-phone-pill (Live Phone Pulse, auto-hidden when the phone is open) showing WA unread count and Plot %, slide-in Lock-Screen Notification Banners with 1-tap Open deep-linking, and deterministic <= 700-char crp_phone_awareness injection at Depth 2 that omits volatile timestamps/counters to keep KV caches warm.',
  },
  {
    index: '02',
    title: 'Her Private Notes app (AI Write, Pinning & Share to RP)',
    before: 'Characters had no dedicated private space for unfiltered inner thoughts, suspicions, confessions, or late-night venting tied to ongoing RP and social drama.',
    after: 'Adds Her Private Notes (via the top-bar Notes icon, Drawer, and Wand menu) supporting manual memos and ✨ AI Write grounded across RP chat, active Plot Beats, WhatsApp drama, and CharGram comments—with pin/unpin, inline edit, delete, and Share to RP.',
  },
  {
    index: '03',
    title: 'CharWA live DM auto-reply (typing...) & voice-note waveform bubbles',
    before: 'Personal DMs sent as You required manual reply triggers, and voice-note messages had no dedicated waveform playback UI or collapsible transcripts.',
    after: 'Sending as You in a Personal DM triggers a live animated typing... bubble and 1–3 realistic split reply bubbles via the whatsapp subsystem profile; 🎤 voice-note bubbles render deterministic waveforms, 0:00 / duration timer playback, speechSynthesis fallback, and collapsible transcripts.',
  },
  {
    index: '04',
    title: 'Per-subsystem Connection Profiles (KV cache preservation)',
    before: 'All extension AI tasks ran through the active RP connection directly, forcing users who wanted separate models for phone tasks to switch profiles and bust their main RP prompt cache.',
    after: 'Binds independent Connection Profiles or Model Targets for Plot Director, ComfyUI Image Prompt, CharGram Social, WhatsApp (CharWA), and Vision Inspector via ConnectionManagerRequestService / ChatCompletionService.processRequest(..., false)—preserving the active RP profile and KV cache with live cachedTokens badges and Test buttons.',
  },
  {
    index: '05',
    title: 'Multi-reference inspection & strict face/expression lock',
    before: 'Framing inspection checked only a single reference photo without cross-checking all selected refs, and prompt/negative layers could let mouth, eye, or gaze mutations slip through.',
    after: 'inspectAllSelectedReferences inspects up to all 3 selected reference photos (fingerprint-cached & invalidated on Lasso/Crop edits, with geometric aspect-ratio fallback) before post/story ideas and ComfyUI prompts; strengthens stripExpressionMutations, adds STRICT_FACE_FREEZE_NEGATIVE_BOOST, and tightens ModelSamplingFlux (max_shift: 0.65, base_shift: 0.45).',
  },
  {
    index: '06',
    title: 'Malaysian spoken prose & mobile dialogue naturalness + auto-migration',
    before: 'Default prose, IG voice, captions, and WhatsApp prompts lacked explicit Malaysian code-switching cadence, pronoun consistency, and everyday mobile shorthand guidance.',
    after: 'Upgrades DEFAULT_NATURAL_PROSE_PROMPT, DEFAULT_IG_COMMENT_STYLE_PROMPT, captions, and WhatsApp generators with natural clause-level Malay/English/Manglish code-switching, consistent social-register pronouns (saya/awak, aku/kau, I/you), authentic mobile shorthand (kt, xde, mmg, mcm, je, ni, tu, weh), and anti-caricature guards with auto-migration preserving custom prompts.',
  },
  {
    index: '07',
    title: 'Plot Director reliability, preset isolation & JSON repair fixes',
    before: 'TempResponseLength could lower preset max tokens, crp_* prompts bled into structural JSON/OOC calls, cleanJsonBlock risked double-prepending {"title": ", beat sliders/deletions and targetBeatCount drifted, and ctx.groupId / CHAT_CHANGED races could overwrite state.',
    after: 'Preserves native_first active-preset priority while isolating crp_* prompts on structural JSON/OOC calls, stops TempResponseLength from capping preset tokens, safely repairs truncated JSON, binds input + change listeners, persists targetBeatCount, fixes done->active demotion & active-beat deletion promotion, handles ctx.groupId, and guards stale async CHAT_CHANGED overwrites.',
  },
  {
    index: '08',
    title: 'CharGram, CharWA & ComfyUI Ref Picker stability polish',
    before: 'Typing in phone inputs could lose focus to re-renders, non-family WA chats could leak kinship terms, large photo uploads were unscaled, manual follower edits lacked versioning, and ComfyUI upload/poll/editor drag listeners lacked full AbortController cleanup.',
    after: 'Fixes Profile Post Detail Modal auto-reply card replacement, rejects character-handle echoes on Random Replies, skips destructive re-renders while typing, downscales uploads (1440px JPEG), protects follower edits via profileVersion, sanitizes kinship in non-family WA chats, preserves search/drafts/scroll & restricts You in Send as, prevents duplicate User DMs, and adds AbortController timeouts and drag-listener cleanup.',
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
            CharGram, WhatsApp (CharWA), Private Notes &amp; Plot Director — polished for TauriTavern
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
