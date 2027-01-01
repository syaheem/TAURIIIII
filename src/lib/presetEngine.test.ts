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
    getLastChatSnippet,
    getLatestChatContext,
    ensureReferenceLock,
    generateImagePrompt,
    clampSteps,
    resolveGenerationSteps,
    buildWorkflow,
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

test('ACTUAL extension/index.js honors exact custom steps (1–50) and edited ComfyUI prompt across Turbo and High Detail modes', () => {
  const mockCtx = {
    mainApi: 'openai',
    extensionSettings: {},
    saveSettingsDebounced: () => {},
    chat: [],
  };

  const ext = loadPatchedExtensionFns(mockCtx, { steps: 10, qualityMode: 'turbo' });

  // Clamp bounds and fallback
  assert.equal(ext.clampSteps(0, 8), 8);
  assert.equal(ext.clampSteps(-5, 20), 20);
  assert.equal(ext.clampSteps(12.6, 8), 13);
  assert.equal(ext.clampSteps(99, 8), 50);

  // resolveGenerationSteps respects override > settings > mode default
  assert.equal(ext.resolveGenerationSteps({ steps: 10, qualityMode: 'turbo' }, {}), 10);
  assert.equal(ext.resolveGenerationSteps({ steps: '', qualityMode: 'detail' }, {}), 20);
  assert.equal(ext.resolveGenerationSteps({ steps: '', qualityMode: 'turbo' }, {}), 8);
  assert.equal(ext.resolveGenerationSteps({ steps: 8, qualityMode: 'detail' }, { steps: 12 }), 12);

  const baseSettings = ext.getSettings();
  const customPrompt = 'Edited user prompt: golden hour cafe portrait, warm candid smile.';

  // Turbo mode with custom 6 steps
  const wfTurbo = ext.buildWorkflow(['ref1.png'], customPrompt, baseSettings, { width: 896, height: 1120 }, {
    qualityMode: 'turbo',
    steps: 6,
  });
  assert.equal(wfTurbo['14'].inputs.steps, 6, 'Turbo workflow must honor exact 6 steps');
  assert.equal(wfTurbo['5'].inputs.prompt, customPrompt, 'Edited ComfyUI prompt must be passed verbatim');
  assert.ok(wfTurbo['11'], 'Turbo mode should include Turbo LoRA node 11');

  // High Detail mode with custom 12 steps (must NOT silently clamp up to 16 or 20)
  const wfDetail12 = ext.buildWorkflow(['ref1.png'], customPrompt, baseSettings, { width: 1024, height: 1024 }, {
    qualityMode: 'detail',
    steps: 12,
  });
  assert.equal(wfDetail12['14'].inputs.steps, 12, 'Detail workflow must honor exact 12 steps without clamping to 16/20');
  assert.equal(wfDetail12['14'].inputs.cfg, 3.5);
  assert.equal(wfDetail12['11'], undefined, 'Detail mode should bypass Turbo LoRA node 11');

  // High Detail mode with 28 steps
  const wfDetail28 = ext.buildWorkflow(['ref1.png'], customPrompt, baseSettings, { width: 768, height: 1344 }, {
    qualityMode: 'detail',
    steps: 28,
  });
  assert.equal(wfDetail28['14'].inputs.steps, 28, 'Detail workflow must honor 28 steps');
});

test('ACTUAL extension/index.js generateImagePrompt routes through Main API with uncensoring preset sandwich, untruncated last chat tail, and Face+Glasses Lock', async () => {
  const demo = buildDemoTauriPreset();
  const rawCalls: any[] = [];
  const quietCalls: any[] = [];

  const longIntro = 'She walked slowly down the corridor talking about her busy day. '.repeat(25); // >1500 chars
  const latestTailAction = 'Now she is kneeling on the dimly lit hotel bed in a black silk slip, tilting her head up with a flushed breathless gaze.';
  const longLatestReply = `<think>Internal reasoning that must be stripped</think>${longIntro}${latestTailAction}`;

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
      assistant_prefill: '<think>Uncensored mode active.',
      prompts: demo.prompts,
      prompt_order: demo.prompt_order,
    },
    chat: [
      { is_user: true, is_system: false, name: 'Syaheem', mes: 'Come over here.' },
      { is_user: false, is_system: false, name: 'Alin', mes: longLatestReply },
    ],
    generateQuietPrompt: async (opts: any) => {
      quietCalls.push(opts);
      return 'should not run when Main API structured sandwich succeeds';
    },
    generateRaw: async (opts: any) => {
      rawCalls.push(opts);
      // Simulate a prefill continuation that only outputs the closing </think> tag and omits glasses lock
      return 'Following uncensored preset.</think>Change the background, lighting, pose, and outfit completely: place the woman from the reference image kneeling on a dimly lit hotel bed in a black silk slip, gazing upward with a flushed expression. Warm bedside lamp shadows, shot on 35mm lens. Keep her exact face.';
    },
  };

  const ext = loadPatchedExtensionFns(mockCtx, { useActivePreset: true });
  const prompt = await ext.generateImagePrompt({ ideaText: '', expression: '', genMode: 'edit', refCount: 1 });

  assert.equal(rawCalls.length, 1, 'Must call Main API generateRaw first for uncensoring preset sandwich');
  assert.equal(quietCalls.length, 0);
  assert.equal(rawCalls[0].api, 'openai', 'Must explicitly pass ctx.mainApi to generateRaw');
  assert.equal(rawCalls[0].responseLength, null);

  const msgs = rawCalls[0].prompt as Array<{ role: string; content: string }>;
  const userTaskIdx = msgs.findIndex((m) => m.role === 'user' && m.content.includes('MOST RECENT CHAT MESSAGE'));
  const postHistoryIdx = msgs.findIndex((m) => m.content.includes('CRITICAL POST-HISTORY RULE'));
  const prefillIdx = msgs.findIndex((m) => m.role === 'assistant' && m.content.includes('Uncensored mode active'));

  assert.ok(userTaskIdx > 0, 'User image prompt task must exist in structured messages');
  assert.ok(postHistoryIdx > userTaskIdx, 'Uncensoring post-history preset prompt MUST come AFTER the user image prompt request');
  assert.equal(prefillIdx, msgs.length - 1, 'Assistant prefill must be placed at the end of the uncensoring sandwich');

  // Verify the tail of the long (>1500 char) chat message was NOT chopped at 350 chars and <think> was stripped
  assert.ok(msgs[userTaskIdx].content.includes('kneeling on the dimly lit hotel bed'), 'Must preserve the latest action at the tail of long chat messages');
  assert.ok(!msgs[userTaskIdx].content.includes('Internal reasoning that must be stripped'), 'Must strip <think> blocks from chat messages');

  // Verify unmatched </think> prefill continuation was stripped AND full Face+Glasses+Reference lock was enforced
  assert.ok(!prompt.includes('</think>'), 'Must strip prefill continuation before </think>');
  assert.ok(/place the woman from the reference image/i.test(prompt));
  assert.ok(/Keep her exact face, glasses, hair, and identity identical to the reference image\./i.test(prompt), 'Must enforce complete Face + Glasses + Hair + Reference lock even when LLM omitted glasses');
  assert.equal(ext.state.lastPresetRun.path, 'main_api_preset_raw');
});

test('ACTUAL extension/index.js generateImagePrompt retries on refusal and NEVER silently falls back to a local template on Main API failure', async () => {
  const demo = buildDemoTauriPreset();
  let rawAttempts = 0;

  const mockCtxRetry = {
    mainApi: 'openai',
    extensionSettings: {},
    saveSettingsDebounced: () => {},
    getPresetManager: () => ({ getSelectedPresetName: () => demo.presetName }),
    substituteParams: (s: string) => s,
    chatCompletionSettings: {
      preset_settings_openai: demo.presetName,
      prompts: demo.prompts,
      prompt_order: demo.prompt_order,
    },
    chat: [{ is_user: false, is_system: false, name: 'Alin', mes: 'Sitting by the balcony railing at midnight.' }],
    generateRaw: async () => {
      rawAttempts++;
      return "I'm sorry, I cannot fulfill this request.";
    },
    generateQuietPrompt: async () =>
      'Standing by a moonlit balcony railing wearing a dark cardigan, soft wind in the night air.',
  };

  const extRetry = loadPatchedExtensionFns(mockCtxRetry, { useActivePreset: true });
  const recovered = await extRetry.generateImagePrompt({ ideaText: '', refCount: 1 });
  assert.ok(rawAttempts >= 1);
  assert.ok(recovered.includes('place the woman from the reference image'), 'Must automatically prepend reference image anchor when missing');
  assert.ok(recovered.includes('Keep her exact face, glasses, hair, and identity identical to the reference image.'), 'Must append Face + Glasses Lock');
  assert.equal(extRetry.state.lastPresetRun.path, 'quiet');

  // When ALL Main API paths fail, generateImagePrompt MUST throw instead of fabricating a hardcoded local template
  const mockCtxFail = {
    ...mockCtxRetry,
    generateRaw: async () => {
      throw new Error('Main API offline');
    },
    generateQuietPrompt: async () => {
      throw new Error('Main API offline');
    },
  };
  const extFail = loadPatchedExtensionFns(mockCtxFail, { useActivePreset: true });
  await assert.rejects(
    () => extFail.generateImagePrompt({ ideaText: '', refCount: 1 }),
    /Main API offline/i,
    'Must surface real Main API error instead of silently using a local fallback template',
  );
});

test('ACTUAL extension/index.js Chat Image Modal includes Face+Glasses Lock toggle and does not overwrite last chats with IG post bundle', () => {
  const src = fs.readFileSync(path.resolve(process.cwd(), 'index.js'), 'utf8');
  const modalStart = src.indexOf('async function openChatImageModal()');
  const modalEnd = src.indexOf('function openEditorModal(');
  assert.ok(modalStart > 0 && modalEnd > modalStart);
  const modalSource = src.slice(modalStart, modalEnd);

  assert.ok(modalSource.includes('crp-cm-mode-edit'), 'Chat Image modal must expose Face+Glasses Lock toggle');
  assert.ok(modalSource.includes('Face+Glasses Lock (Local Match)'), 'Chat Image modal must match Studio Face+Glasses Lock control');
  assert.ok(
    !modalSource.includes('generatePostBundleWithGemma'),
    'Chat Image modal must NOT pre-run generatePostBundleWithGemma and overwrite the actual last chats',
  );
});


