import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  buildDemoTauriPreset,
  cleanJsonBlock,
  resolveLegacyV35Preset,
  resolvePresetSnapshot,
  stripReasoningBlocks,
} from './presetEngine';

function loadPatchedExtensionFns(mockCtx: Record<string, unknown>, mockSettings: Record<string, unknown> = {}) {
  const indexPath = path.resolve(process.cwd(), 'index.js');
  const source = fs.readFileSync(indexPath, 'utf8');

  // Stop before DOM boot side effects by wrapping and stubbing globals safely
  const mockWindow: Record<string, unknown> = {
    SillyTavern: {
      getContext: () => mockCtx,
    },
    addEventListener: () => {},
    toastr: { success: () => {}, error: () => {}, info: () => {} },
  };
  const mockDocument = {
    readyState: 'loading',
    addEventListener: () => {},
    getElementById: () => null,
    querySelector: () => null,
    createElement: () => ({ style: {}, setAttribute: () => {}, appendChild: () => {}, addEventListener: () => {} }),
  };

  const sandbox: Record<string, unknown> = {
    window: mockWindow,
    document: mockDocument,
    console,
    setTimeout,
    clearTimeout,
    URL,
    Date,
    Math,
    JSON,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    Promise,
    indexedDB: undefined,
    localStorage: { getItem: () => null, setItem: () => {} },
    jQuery: undefined,
  };
  sandbox.globalThis = sandbox;

  const instrumented = `${source}
  ;globalThis.__TEST_EXPORTS__ = {
    resolveActivePreset,
    getActivePresetContext,
    buildStructuredPresetMessages,
    callLLM,
    stripReasoningBlocks,
    cleanJsonBlock,
    detectReasoningEnabled,
    getSettings,
    state,
  };`;

  vm.runInNewContext(instrumented, sandbox, { filename: 'extension/index.js' });
  const exp = sandbox.__TEST_EXPORTS__ as Record<string, any>;

  // Apply setting overrides into extensionSettings
  if (mockCtx.extensionSettings && typeof mockCtx.extensionSettings === 'object') {
    (mockCtx.extensionSettings as Record<string, unknown>).comfy_ref_picker = {
      useActivePreset: true,
      ...mockSettings,
    };
  }
  return exp;
}

test('presetEngine resolves prompt_order 100001 ahead of 100000, honors disabled toggles, expands macros, and avoids 4k truncation', () => {
  const demo = buildDemoTauriPreset();
  const resolved = resolvePresetSnapshot(demo);
  const legacy = resolveLegacyV35Preset(demo);

  assert.equal(resolved.orderSourceId, 100001);
  assert.equal(legacy.orderSourceId, 100000, 'Legacy v3.5.0 incorrectly matched 100000 first');
  assert.equal(legacy.leakedDisabledTopLevel, true, 'Legacy v3.5.0 leaked disabled top-level prompts');

  // Verify disabled prompts are completely absent
  const ids = resolved.entries.map((e) => e.identifier);
  assert.deepEqual(ids, ['main', 'style_rules', 'depth_voice', 'post_history_rules']);
  assert.equal(resolved.disabledCount, 2);

  // Verify >4000 chars preserved with zero truncation
  assert.ok(resolved.totalChars > 4000, `Expected full preset > 4000 chars, got ${resolved.totalChars}`);

  // Verify macros expanded & comment stripped
  const mainEntry = resolved.entries.find((e) => e.identifier === 'main')!;
  assert.ok(!mainEntry.content.includes('{{char}}'));
  assert.ok(!mainEntry.content.includes('{{user}}'));
  assert.ok(!mainEntry.content.includes('{{//'));
  assert.ok(mainEntry.content.includes('Alin'));
  assert.ok(mainEntry.content.includes('Syaheem'));

  // Verify pre-chat vs depth/post-chat split
  assert.equal(resolved.preChatMessages.length, 2);
  assert.equal(resolved.postChatMessages.length, 2);
  assert.equal(resolved.hasReasoningEnabled, true);
});

test('stripReasoningBlocks and cleanJsonBlock handle thinking tags cleanly', () => {
  const withThink = `<think>Let me analyze the scene and follow the user's preset carefully.</think>
\`\`\`json
{"caption": "Chill afternoon coffee lah", "format": "post"}
\`\`\``;
  assert.equal(stripReasoningBlocks('<think>abc</think>Hello world'), 'Hello world');
  const parsed = cleanJsonBlock<{ caption: string; format: string }>(withThink);
  assert.equal(parsed.caption, 'Chill afternoon coffee lah');
  assert.equal(parsed.format, 'post');
});

test('ACTUAL extension/index.js resolves 100001 order, expands macros via substituteParams, and never truncates at 4000 chars', () => {
  const demo = buildDemoTauriPreset();
  const mockCtx = {
    mainApi: 'openai',
    extensionSettings: {},
    saveSettingsDebounced: () => {},
    getPresetManager: () => ({ getSelectedPresetName: () => demo.presetName }),
    substituteParams: (s: string) =>
      s.replace(/\{\{\/\/[\s\S]*?\}\}/g, '').replace(/\{\{char\}\}/gi, 'Alin').replace(/\{\{user\}\}/gi, 'Syaheem'),
    chatCompletionSettings: {
      preset_settings_openai: demo.presetName,
      reasoning_effort: 'high',
      prompts: demo.prompts,
      prompt_order: demo.prompt_order,
      main_prompt: demo.main_prompt,
      jailbreak_prompt: demo.jailbreak_prompt,
    },
    chat: [],
  };

  const ext = loadPatchedExtensionFns(mockCtx);
  const resolved = ext.resolveActivePreset(mockCtx);

  assert.equal(resolved.presetName, 'Gemma 4 Roleplay Master (v2)');
  assert.equal(resolved.orderSourceId, 100001);
  assert.equal(resolved.enabledCount, 4);
  assert.equal(resolved.disabledCount, 2);
  assert.ok(resolved.totalChars > 4000);
  assert.equal(resolved.hasReasoningEnabled, true);

  const fullText = ext.getActivePresetContext();
  assert.ok(fullText.includes('CRITICAL POST-HISTORY RULE'), 'Post-history prompt must not be truncated');
  assert.ok(!fullText.includes('DISABLED LEGACY JAILBREAK'), 'Disabled jailbreak must never be re-injected');
  assert.ok(!fullText.includes('{{char}}'), 'Macros must be expanded via substituteParams');
});

test('ACTUAL extension/index.js callLLM calls generateQuietPrompt cleanly without duplicating preset or capping reasoning tokens', async () => {
  const demo = buildDemoTauriPreset();
  const quietCalls: any[] = [];
  const rawCalls: any[] = [];

  const mockCtx = {
    mainApi: 'openai',
    extensionSettings: {},
    saveSettingsDebounced: () => {},
    getPresetManager: () => ({ getSelectedPresetName: () => demo.presetName }),
    substituteParams: (s: string) => s.replace(/\{\{char\}\}/gi, 'Alin').replace(/\{\{user\}\}/gi, 'Syaheem'),
    chatCompletionSettings: {
      preset_settings_openai: demo.presetName,
      reasoning_effort: 'medium',
      prompts: demo.prompts,
      prompt_order: demo.prompt_order,
    },
    chat: [],
    generateQuietPrompt: async (opts: any) => {
      quietCalls.push(opts);
      return '<think>Checking preset tone</think>{"caption":"kopi time!"}';
    },
    generateRaw: async (opts: any) => {
      rawCalls.push(opts);
      return 'should not run';
    },
  };

  const ext = loadPatchedExtensionFns(mockCtx, { useActivePreset: true });
  const result = await ext.callLLM('Return ONLY valid JSON.', 'Generate caption', 80);

  assert.equal(quietCalls.length, 1);
  assert.equal(rawCalls.length, 0);
  assert.equal(quietCalls[0].responseLength, null, 'Must not pass restrictive 80-token cap when preset is active');
  assert.equal(quietCalls[0].removeReasoning, true);
  assert.ok(
    !String(quietCalls[0].quietPrompt).includes('Preset Rule 15:'),
    'Must NOT duplicate the preset body inside quietPrompt when native generateQuietPrompt runs',
  );
  assert.equal(result, '{"caption":"kopi time!"}');
  assert.equal(ext.state.lastPresetRun.path, 'quiet');
  assert.equal(ext.state.lastPresetRun.orderSourceId, 100001);
});

test('ACTUAL extension/index.js callLLM falls back to full multi-role structured generateRaw when generateQuietPrompt rejects', async () => {
  const demo = buildDemoTauriPreset();
  const rawCalls: any[] = [];

  const mockCtx = {
    mainApi: 'openai',
    name1: 'Syaheem',
    name2: 'Alin',
    extensionSettings: {},
    saveSettingsDebounced: () => {},
    getPresetManager: () => ({ getSelectedPresetName: () => demo.presetName }),
    substituteParams: (s: string) => s.replace(/\{\{char\}\}/gi, 'Alin').replace(/\{\{user\}\}/gi, 'Syaheem'),
    chatCompletionSettings: {
      preset_settings_openai: demo.presetName,
      prompts: demo.prompts,
      prompt_order: demo.prompt_order,
    },
    chat: [
      { is_user: true, is_system: false, name: 'Syaheem', mes: 'Wanna grab coffee?' },
      { is_user: false, is_system: false, name: 'Alin', mes: 'Sure, meet me in 10 mins!' },
    ],
    generateQuietPrompt: async () => {
      throw new Error('Provider rejected trailing system message');
    },
    generateRaw: async (opts: any) => {
      rawCalls.push(opts);
      return '{"comments":[{"author":"nadia_kl","text":"jom kopi!"}]}';
    },
  };

  const ext = loadPatchedExtensionFns(mockCtx, { useActivePreset: true });
  const result = await ext.callLLM('Return ONLY valid JSON.', 'Generate comments', 320);

  assert.equal(rawCalls.length, 1);
  assert.ok(Array.isArray(rawCalls[0].prompt), 'Fallback generateRaw must send structured role-preserving messages[]');
  const msgs = rawCalls[0].prompt as Array<{ role: string; content: string }>;
  assert.equal(msgs[msgs.length - 1].role, 'user', 'Last message must be user role for Chutes/Anthropic/Gemma compatibility');
  assert.ok(
    msgs.some((m) => m.content.includes('CRITICAL POST-HISTORY RULE')),
    'Full untruncated post-history preset prompt must be included in structured fallback',
  );
  assert.equal(rawCalls[0].responseLength, null);
  assert.equal(ext.state.lastPresetRun.path, 'raw_preset');
  assert.ok(result.includes('nadia_kl'));
});
