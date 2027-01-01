import { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  buildDemoTauriPreset,
  resolveLegacyV35Preset,
  resolvePresetSnapshot,
  type SimulatedPresetInput,
} from '../lib/presetEngine';

export function PresetSimulatorTab() {
  const [preset, setPreset] = useState<SimulatedPresetInput>(() => buildDemoTauriPreset());
  const [jsonInput, setJsonInput] = useState('');
  const [importError, setImportError] = useState('');

  const resolvedV36 = useMemo(() => resolvePresetSnapshot(preset), [preset]);
  const legacyV35 = useMemo(() => resolveLegacyV35Preset(preset), [preset]);

  const order100001 = preset.prompt_order.find((o) => Number(o.character_id) === 100001);

  const togglePromptIn100001 = (identifier: string) => {
    setPreset((prev) => ({
      ...prev,
      prompt_order: prev.prompt_order.map((block) => {
        if (Number(block.character_id) !== 100001) return block;
        return {
          ...block,
          order: block.order.map((item) =>
            item.identifier === identifier ? { ...item, enabled: item.enabled === false } : item,
          ),
        };
      }),
    }));
  };

  const handleImportJson = () => {
    setImportError('');
    const trimmed = jsonInput.trim();
    if (!trimmed) {
      setImportError('Paste a TauriTavern / SillyTavern Chat Completion preset JSON first.');
      return;
    }
    try {
      const parsed = JSON.parse(trimmed);
      if (!Array.isArray(parsed.prompts)) {
        setImportError('JSON is missing a prompts[] array. Export a Chat Completion preset JSON from TauriTavern.');
        return;
      }
      setPreset({
        presetName: String(parsed.name || parsed.preset_settings_openai || 'Imported TauriTavern Preset'),
        apiMode: 'openai',
        characterName: preset.characterName,
        userName: preset.userName,
        reasoningEffort: parsed.reasoning_effort || '',
        showThoughts: Boolean(parsed.show_thoughts),
        main_prompt: parsed.main_prompt,
        nsfw_prompt: parsed.nsfw_prompt,
        jailbreak_prompt: parsed.jailbreak_prompt,
        prompts: parsed.prompts,
        prompt_order: Array.isArray(parsed.prompt_order) ? parsed.prompt_order : [],
        recentChat: preset.recentChat,
      });
      setJsonInput('');
    } catch (err) {
      setImportError(`Invalid JSON: ${err instanceof Error ? err.message : 'Unable to parse'}`);
    }
  };

  const handleResetDemo = () => {
    setPreset(buildDemoTauriPreset());
    setImportError('');
    setJsonInput('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1f2533] pb-5">
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-lg font-semibold text-[#f8fafc]">Live TauriTavern Preset Resolution Simulator</h2>
          <p className="text-xs leading-relaxed text-[#94a3b8]">
            Toggle prompts in <code className="font-mono text-[#cbd5e1]">prompt_order (100001)</code> or paste your own exported TauriTavern Chat Completion preset JSON to compare how v3.5.0 dropped rules versus how v3.6.0 resolves them.
          </p>
        </div>
        <button
          type="button"
          onClick={handleResetDemo}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a3245] bg-[#131722] px-3 py-2 text-xs font-medium text-[#e2e8f0] transition-colors hover:border-[#3b4761] cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset sample preset
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-xl border border-[#1f2533] bg-[#111520] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#f1f5f9]">Active Preset Controls</div>
              <span className="font-mono text-[11px] text-[#94a3b8]">{preset.presetName}</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs text-[#94a3b8]">
                <span>Character ({`{{char}}`})</span>
                <input
                  type="text"
                  value={preset.characterName || ''}
                  onChange={(e) => setPreset((p) => ({ ...p, characterName: e.target.value }))}
                  className="w-full rounded-lg border border-[#262f42] bg-[#0c1018] px-2.5 py-1.5 text-xs text-[#f1f5f9]"
                />
              </label>
              <label className="space-y-1 text-xs text-[#94a3b8]">
                <span>User ({`{{user}}`})</span>
                <input
                  type="text"
                  value={preset.userName || ''}
                  onChange={(e) => setPreset((p) => ({ ...p, userName: e.target.value }))}
                  className="w-full rounded-lg border border-[#262f42] bg-[#0c1018] px-2.5 py-1.5 text-xs text-[#f1f5f9]"
                />
              </label>
            </div>

            <label className="flex items-center gap-2 text-xs text-[#cbd5e1] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={Boolean(preset.showThoughts || preset.reasoningEffort)}
                onChange={(e) =>
                  setPreset((p) => ({
                    ...p,
                    reasoningEffort: e.target.checked ? 'medium' : 'none',
                    showThoughts: e.target.checked,
                  }))
                }
                className="h-3.5 w-3.5 rounded accent-[#2563eb]"
              />
              Reasoning / thinking enabled in preset
            </label>
          </div>

          {order100001 && (
            <div className="rounded-xl border border-[#1f2533] bg-[#111520] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[#f1f5f9]">
                  Prompt Order (character_id: 100001)
                </div>
                <span className="text-[11px] text-[#94a3b8]">Toggle to test live</span>
              </div>
              <div className="divide-y divide-[#1b2130]">
                {order100001.order
                  .filter((item) => item.identifier !== 'chatHistory')
                  .map((item) => {
                    const meta = preset.prompts.find((p) => p.identifier === item.identifier);
                    const checked = item.enabled !== false;
                    return (
                      <label
                        key={item.identifier}
                        className="flex items-center justify-between gap-3 py-2 text-xs cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePromptIn100001(item.identifier)}
                            className="h-3.5 w-3.5 rounded accent-[#2563eb] shrink-0"
                          />
                          <span className={`truncate ${checked ? 'text-[#e2e8f0]' : 'text-[#64748b] line-through'}`}>
                            {meta?.name || item.identifier}
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-[#64748b] tabular-nums">
                          {meta?.injection_position === 1 ? `depth@${meta.injection_depth ?? 4}` : meta?.role || 'system'}
                        </span>
                      </label>
                    );
                  })}
              </div>
            </div>
          )}

          <div className="rounded-xl border border-[#1f2533] bg-[#111520] p-4 space-y-2.5">
            <label htmlFor="preset-json-import" className="block text-xs font-semibold text-[#f1f5f9]">
              Test your own TauriTavern preset JSON
            </label>
            <textarea
              id="preset-json-import"
              rows={4}
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              placeholder='Paste exported Chat Completion preset JSON (with "prompts" and "prompt_order")...'
              className="w-full rounded-lg border border-[#262f42] bg-[#0c1018] p-2.5 font-mono text-xs text-[#e2e8f0] placeholder:text-[#475569]"
            />
            {importError && <div className="text-xs text-[#f87171]">{importError}</div>}
            <button
              type="button"
              onClick={handleImportJson}
              className="rounded-lg border border-[#2a3245] bg-[#171d2c] px-3 py-1.5 text-xs font-medium text-[#e2e8f0] transition-colors hover:border-[#3b4761] cursor-pointer"
            >
              Load Preset JSON
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[#3a2026] bg-[#151015] p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#fca5a5]">Old v3.5.0 Resolver</span>
                <span className="font-mono text-[#f87171] tabular-nums">Order: {String(legacyV35.orderSourceId)}</span>
              </div>
              <dl className="space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#94a3b8]">Characters dropped (4k cap)</dt>
                  <dd className="font-mono text-[#fca5a5]">{legacyV35.truncatedChars.toLocaleString()}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#94a3b8]">Disabled top-level leaked</dt>
                  <dd className="font-mono text-[#fca5a5]">{legacyV35.leakedDisabledTopLevel ? 'Yes (bug)' : 'No'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#94a3b8]">Unexpanded raw macros</dt>
                  <dd className="font-mono text-[#fca5a5]">{legacyV35.unexpandedMacroCount}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#94a3b8]">Quiet token limit</dt>
                  <dd className="font-mono text-[#fca5a5]">80–420 (starves thinking)</dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-[#1d392b] bg-[#0f1714] p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#86efac]">Fixed v3.6.0 Resolver</span>
                <span className="font-mono text-[#4ade80] tabular-nums">Order: {String(resolvedV36.orderSourceId)}</span>
              </div>
              <dl className="space-y-1.5 text-xs tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#94a3b8]">Full preserved size</dt>
                  <dd className="font-mono text-[#86efac] text-right whitespace-nowrap shrink-0">
                    {resolvedV36.totalChars.toLocaleString()} chars (0 cut)
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#94a3b8]">Prompt toggles</dt>
                  <dd className="font-mono text-[#86efac] text-right whitespace-nowrap shrink-0">
                    {resolvedV36.enabledCount} active · {resolvedV36.disabledCount} skipped
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#94a3b8]">Macro expansion</dt>
                  <dd className="font-mono text-[#86efac] text-right whitespace-nowrap shrink-0">
                    substituteParams()
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#94a3b8]">Quiet token limit</dt>
                  <dd className="font-mono text-[#86efac] text-right whitespace-nowrap shrink-0">
                    {resolvedV36.hasReasoningEnabled ? 'Preset default (no cap)' : 'Preset default'}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="rounded-xl border border-[#1f2533] bg-[#111520] overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#1f2533] px-4 py-3 text-xs">
              <span className="font-semibold text-[#f1f5f9]">
                Resolved Active Prompt Sequence ({resolvedV36.entries.length} entries)
              </span>
              <span className="font-mono text-[#94a3b8] tabular-nums">
                Pre-chat: {resolvedV36.preChatMessages.length} · Post-chat/Depth: {resolvedV36.postChatMessages.length}
              </span>
            </div>
            {resolvedV36.entries.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#94a3b8]">
                All prompts are currently toggled off. Enable at least one prompt in 100001 to preview the resolved sequence.
              </div>
            ) : (
              <div className="divide-y divide-[#1b2130] max-h-[420px] overflow-y-auto">
                {resolvedV36.entries.map((entry, idx) => (
                  <div key={`${entry.identifier}-${idx}`} className="p-4 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#f8fafc]">{entry.name}</span>
                      <span className="font-mono text-[11px] text-[#94a3b8] tabular-nums">
                        {entry.role} · {entry.placement}
                        {entry.injectionDepth !== null ? `@${entry.injectionDepth}` : ''} · {entry.chars.toLocaleString()} chars
                      </span>
                    </div>
                    <p className="font-mono text-[11px] leading-relaxed text-[#94a3b8] line-clamp-3 whitespace-pre-wrap">
                      {entry.content}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
