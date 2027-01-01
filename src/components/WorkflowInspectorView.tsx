import { useMemo, useState } from 'react';
import { Copy, Check, Download, Wifi, ShieldCheck } from 'lucide-react';
import {
  ExtensionSettings,
  FORMAT_PRESETS,
  FormatPresetKey,
  ReferencePhoto,
  buildActivePresetSystemPrompt,
  buildImagePromptFromScene,
  buildWorkflow,
  computeEditDims,
  ensureIdentityLock,
  stripAgeMentions,
  testComfyConnection,
} from '../core/comfyRefEngine';

interface WorkflowInspectorViewProps {
  settings: ExtensionSettings;
  selectedRefs: ReferencePhoto[];
  activePreset: string;
  lastPrompt: string;
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => void;
}

export function WorkflowInspectorView({
  settings,
  selectedRefs,
  activePreset,
  lastPrompt,
  onUpdateSettings,
}: WorkflowInspectorViewProps) {
  const [sampleRawPrompt, setSampleRawPrompt] = useState(
    lastPrompt ||
      'A young 24-year-old woman sitting at a bright KL cafe holding an iced oat latte, smiling warmly at the camera',
  );
  const [copied, setCopied] = useState(false);
  const [connMsg, setConnMsg] = useState<{ text: string; tone: '' | 'ok' | 'err' }>({
    text: '',
    tone: '',
  });
  const [testing, setTesting] = useState(false);

  const sanitizedPrompt = useMemo(
    () => ensureIdentityLock(sampleRawPrompt, Math.max(1, selectedRefs.length)),
    [sampleRawPrompt, selectedRefs.length],
  );

  const strippedOnly = useMemo(() => stripAgeMentions(sampleRawPrompt), [sampleRawPrompt]);

  const presetPreview = useMemo(
    () =>
      buildActivePresetSystemPrompt(
        activePreset,
        'Convert the latest chat moment into a single concrete, vivid English image-edit prompt for Qwen-Image-2.1.',
        settings.useActivePreset,
      ),
    [activePreset, settings.useActivePreset],
  );

  const targetDims = useMemo(() => {
    const preset = FORMAT_PRESETS[settings.formatPreset] || FORMAT_PRESETS.post;
    if (settings.genMode === 'edit') {
      return computeEditDims(preset.width, preset.height, settings.resolution);
    }
    return { width: preset.width, height: preset.height };
  }, [settings.formatPreset, settings.genMode, settings.resolution]);

  const workflow = useMemo(() => {
    const names = selectedRefs.length
      ? selectedRefs.map((r, i) => `ig_ref_${i + 1}_${r.name.replace(/\s+/g, '_')}`)
      : ['ig_ref_1_sample.png'];
    return buildWorkflow(names, sanitizedPrompt || buildImagePromptFromScene({}), settings, targetDims, {
      seed: 1048576,
    });
  }, [selectedRefs, sanitizedPrompt, settings, targetDims]);

  const workflowJson = useMemo(() => JSON.stringify(workflow, null, 2), [workflow]);

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(workflowJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors in restricted contexts
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([workflowJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qwen_image_21_${settings.qualityMode}_${targetDims.width}x${targetDims.height}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleTest = async () => {
    setTesting(true);
    setConnMsg({ text: 'Pinging /system_stats...', tone: '' });
    try {
      const info = await testComfyConnection(settings.comfyUrl);
      setConnMsg({ text: `Connected: ${info}`, tone: 'ok' });
    } catch (err) {
      setConnMsg({
        text: `Failed: ${err instanceof Error ? err.message : String(err)}`,
        tone: 'err',
      });
    } finally {
      setTesting(false);
    }
  };

  const isDetail = settings.qualityMode === 'detail';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left column: Controls + Sanitizer + Pipeline summary */}
      <div className="lg:col-span-5 space-y-5">
        <section className="bg-[#11151d] border border-[#1d2430] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-white">Qwen-Image-2.1 Parameters</h2>
            <span className="text-xs font-mono-tabular text-[#8a96a8]">
              {targetDims.width}×{targetDims.height}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onUpdateSettings({ qualityMode: 'turbo' })}
              className={`py-2 px-3 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                !isDetail
                  ? 'bg-[#17263d] border-[#3b82f6] text-white'
                  : 'bg-[#0c1017] border-[#242e3f] text-[#9aa4b2]'
              }`}
            >
              Turbo (8 step · LoRA)
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ qualityMode: 'detail' })}
              className={`py-2 px-3 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                isDetail
                  ? 'bg-[#17263d] border-[#3b82f6] text-white'
                  : 'bg-[#0c1017] border-[#242e3f] text-[#9aa4b2]'
              }`}
            >
              High Detail (20 step · No LoRA)
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#0b0e14] rounded-lg border border-[#1e2636]">
            {(['post', 'square', 'story'] as FormatPresetKey[]).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => onUpdateSettings({ formatPreset: fmt })}
                className={`py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  settings.formatPreset === fmt
                    ? 'bg-[#1e2d47] text-white'
                    : 'text-[#8a96a8] hover:text-white'
                }`}
              >
                {FORMAT_PRESETS[fmt].label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs text-[#8a96a8]">Base Resolution</span>
              <input
                type="number"
                step={32}
                min={512}
                max={1536}
                value={settings.resolution}
                onChange={(e) => onUpdateSettings({ resolution: Number(e.target.value) || 1024 })}
                className="w-full bg-[#0b0e14] border border-[#242e3f] rounded-lg px-3 py-1.5 text-xs font-mono-tabular text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-[#8a96a8]">Turbo Steps</span>
              <input
                type="number"
                min={4}
                max={40}
                value={settings.steps}
                onChange={(e) => onUpdateSettings({ steps: Number(e.target.value) || 8 })}
                className="w-full bg-[#0b0e14] border border-[#242e3f] rounded-lg px-3 py-1.5 text-xs font-mono-tabular text-white"
              />
            </label>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#1d2430] text-xs">
            <div className="flex justify-between">
              <span className="text-[#8a96a8]">UNet GGUF</span>
              <span className="font-mono text-[#dce3ee] truncate max-w-[230px]">{settings.unetName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8a96a8]">CLIP (Qwen3-VL)</span>
              <span className="font-mono text-[#dce3ee] truncate max-w-[230px]">{settings.clipName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8a96a8]">VAE Reference Splice</span>
              <span className="font-mono text-[#86efac]">Always Wired (Node 4 → 5)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8a96a8]">Turbo LoRA Node 11</span>
              <span className="font-mono text-[#dce3ee]">
                {isDetail ? 'Bypassed (Detail Mode)' : 'Active (1.0 strength)'}
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-[#1d2430] space-y-2">
            <label className="block space-y-1">
              <span className="text-xs text-[#8a96a8]">ComfyUI Endpoint</span>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={settings.comfyUrl}
                  onChange={(e) => onUpdateSettings({ comfyUrl: e.target.value })}
                  placeholder="https://your-tunnel.trycloudflare.com"
                  className="flex-1 min-w-0 bg-[#0b0e14] border border-[#242e3f] rounded-lg px-3 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  disabled={testing}
                  onClick={handleTest}
                  className="px-3 py-1.5 rounded-lg bg-[#1a2232] hover:bg-[#243047] border border-[#2a364b] text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Wifi className="w-3.5 h-3.5" />
                  Test
                </button>
              </div>
            </label>
            {connMsg.text && (
              <p
                className={`text-xs ${
                  connMsg.tone === 'ok'
                    ? 'text-[#86efac]'
                    : connMsg.tone === 'err'
                    ? 'text-[#fca5a5]'
                    : 'text-[#8a96a8]'
                }`}
              >
                {connMsg.text}
              </p>
            )}
          </div>
        </section>

        {/* Prompt Sanitizer & Identity Lock Tester */}
        <section className="bg-[#11151d] border border-[#1d2430] rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#60a5fa]" />
            <h3 className="text-sm font-semibold text-white">
              Age-Stripper & Identity Lock Tester
            </h3>
          </div>
          <textarea
            aria-label="Draft prompt to test sanitization"
            value={sampleRawPrompt}
            onChange={(e) => setSampleRawPrompt(e.target.value)}
            rows={3}
            className="w-full bg-[#0b0e14] border border-[#242e3f] rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-[#3b82f6]"
          />
          <div className="space-y-2 text-xs">
            <div className="p-2.5 rounded-lg bg-[#0b0e14] border border-[#1e2636]">
              <div className="text-[11px] text-[#8a96a8] mb-1">
                Final Enforced Prompt (Age Stripped + Face/Glasses/No-Teeth Lock)
              </div>
              <p className="font-mono text-[11px] text-[#86efac] leading-relaxed break-words">
                {sanitizedPrompt}
              </p>
            </div>
            {strippedOnly !== sampleRawPrompt.trim() && (
              <p className="text-[11px] text-[#fbbf24]">
                Age descriptor(s) detected and removed automatically.
              </p>
            )}
            <details>
              <summary className="text-[11px] text-[#8a96a8] hover:text-white cursor-pointer">
                Inspect Active Preset System Prompt Injection
              </summary>
              <pre className="mt-1.5 p-2.5 rounded-lg bg-[#0b0e14] border border-[#1e2636] text-[11px] font-mono text-[#cbd5e1] whitespace-pre-wrap break-words">
                {presetPreview}
              </pre>
            </details>
          </div>
        </section>
      </div>

      {/* Right column: Live ComfyUI API JSON */}
      <section className="lg:col-span-7 bg-[#11151d] border border-[#1d2430] rounded-xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#1d2430] bg-[#0e1219]">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Live ComfyUI API Payload ({Object.keys(workflow).length} nodes)
            </h2>
            <p className="text-xs text-[#8a96a8] font-mono-tabular">
              Refs wired: {Math.max(1, selectedRefs.length)} · Sampler: euler / simple · Denoise 1.0
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyJson}
              className="px-3 py-1.5 rounded-lg bg-[#1a2232] hover:bg-[#243047] border border-[#2a364b] text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#86efac]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy JSON'}
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="px-3 py-1.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export API JSON
            </button>
          </div>
        </div>

        <pre className="flex-1 overflow-auto p-5 text-xs font-mono text-[#cbd5e1] leading-relaxed bg-[#0a0d12] max-h-[680px] whitespace-pre-wrap break-words">
          {workflowJson}
        </pre>
      </section>
    </div>
  );
}
