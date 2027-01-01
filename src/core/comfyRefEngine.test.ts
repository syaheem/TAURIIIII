import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  NEGATIVE_DETAIL_PROMPT,
  NEGATIVE_TURBO_PROMPT,
  buildActivePresetSystemPrompt,
  buildImagePromptFromScene,
  buildWorkflow,
  calculateFollowerGrowth,
  cleanJsonBlock,
  computeEditDims,
  ensureIdentityLock,
  getLastChatSnippet,
  simulateFollowerComments,
  stripAgeMentions,
  toggleRefSelection,
} from './comfyRefEngine';

test('stripAgeMentions removes age numbers, ranges, and age descriptors cleanly', () => {
  const input = 'A young 24-year-old woman in her mid twenties smiling, aged 22, youthful girl';
  const out = stripAgeMentions(input);
  assert.doesNotMatch(out, /24-year-old|twenties|aged 22|young|youthful|girl/i);
  assert.match(out, /woman/i);
  assert.match(out, /smiling/i);
});

test('ensureIdentityLock appends face, glasses, hair lock and no-teeth directive when missing', () => {
  const prompt = ensureIdentityLock('Standing at a KL cafe holding an iced latte', 2);
  assert.match(prompt, /Keep her exact face, glasses, hair, and identity identical to the reference images/i);
  assert.match(prompt, /no visible teeth/i);
});

test('computeEditDims preserves aspect ratio and aligns output to multiples of 32', () => {
  const dims = computeEditDims(800, 1200, 1024);
  assert.equal(dims.width % 32, 0);
  assert.equal(dims.height % 32, 0);
  assert.ok(dims.height > dims.width);
  assert.ok(dims.width >= 256 && dims.height >= 256);
});

test('buildWorkflow turbo mode includes LoraLoaderModelOnly and unconditionally wires VAE to TextEncodeQwenImage21', () => {
  const wf = buildWorkflow(['ref_1.png', 'ref_2.png'], 'test prompt', DEFAULT_SETTINGS, { width: 896, height: 1120 }, { seed: 42 });
  assert.ok(wf['11'], 'Turbo mode must include LoRA node 11');
  assert.equal(wf['11'].class_type, 'LoraLoaderModelOnly');
  assert.deepEqual(wf['12'].inputs.model, ['11', 0]);
  assert.deepEqual(wf['5'].inputs.vae, ['4', 0]);
  assert.equal(wf['5'].inputs.negative_prompt, NEGATIVE_TURBO_PROMPT);
  assert.equal(wf['14'].inputs.steps, 8);
  assert.equal(wf['14'].inputs.cfg, 1.0);
  assert.deepEqual(wf['5'].inputs['images.image_1'], ['101', 0]);
  assert.deepEqual(wf['5'].inputs['images.image_2'], ['103', 0]);
});

test('buildWorkflow detail mode bypasses LoRA node 11, uses 20 steps, CFG 3.5, and detail negative prompt', () => {
  const wf = buildWorkflow(
    ['ref_1.png'],
    'detail prompt',
    { ...DEFAULT_SETTINGS, qualityMode: 'detail' },
    { width: 896, height: 1120 },
    { seed: 7 },
  );
  assert.equal(wf['11'], undefined, 'Detail mode must bypass LoRA node 11');
  assert.deepEqual(wf['12'].inputs.model, ['10', 0]);
  assert.deepEqual(wf['5'].inputs.vae, ['4', 0]);
  assert.equal(wf['5'].inputs.negative_prompt, NEGATIVE_DETAIL_PROMPT);
  assert.equal(wf['14'].inputs.steps, 20);
  assert.equal(wf['14'].inputs.cfg, 3.5);
});

test('buildActivePresetSystemPrompt places active preset FIRST as primary authority', () => {
  const result = buildActivePresetSystemPrompt('Always speak warm Manglish.', 'Write an IG caption.', true);
  const presetPos = result.indexOf('[PRIMARY AUTHORITY — ACTIVE CHAT COMPLETION PRESET]');
  const taskPos = result.indexOf('[SECONDARY EXTENSION TASK]');
  assert.ok(presetPos === 0);
  assert.ok(taskPos > presetPos);
});

test('cleanJsonBlock parses fenced JSON responses reliably', () => {
  const parsed = cleanJsonBlock<{ caption: string }>('Here you go:\n```json\n{"caption":"kopi time"}\n```');
  assert.equal(parsed.caption, 'kopi time');
});

test('toggleRefSelection enforces MAX_REFS = 3 and allows deselection', () => {
  const r1 = toggleRefSelection(['a', 'b', 'c'], 'd', 3);
  assert.equal(r1.next.length, 3);
  assert.ok(r1.error);

  const r2 = toggleRefSelection(['a', 'b', 'c'], 'b', 3);
  assert.deepEqual(r2.next, ['a', 'c']);
  assert.equal(r2.error, null);
});

test('calculateFollowerGrowth increases followers organically per event', () => {
  assert.equal(calculateFollowerGrowth(8000, 'chat_turn', 0.5), 8009);
  assert.equal(calculateFollowerGrowth(8000, 'story', 0.5), 8022);
  assert.equal(calculateFollowerGrowth(8000, 'post', 0.5), 8048);
});

test('getLastChatSnippet skips empty & system messages and keeps last 3 non-empty messages', () => {
  const snippet = getLastChatSnippet(
    [
      { id: '1', name: 'User', isUser: true, mes: 'First message', sendDate: 1 },
      { id: '2', name: 'Sys', isUser: false, isSystem: true, mes: 'System notice', sendDate: 2 },
      { id: '3', name: 'Alin', isUser: false, mes: '[Shared IG Post — alin.kl: test]', sendDate: 3 },
      { id: '4', name: 'Alin', isUser: false, mes: 'Second message', sendDate: 4 },
      { id: '5', name: 'User', isUser: true, mes: 'Third message', sendDate: 5 },
    ],
    3,
  );
  assert.match(snippet, /First message/);
  assert.match(snippet, /Second message/);
  assert.match(snippet, /Third message/);
  assert.doesNotMatch(snippet, /System notice/);
});

test('simulateFollowerComments references Kaklin/Alin and honors custom direction', () => {
  const comments = simulateFollowerComments({ direction: 'teasing about coffee', handle: 'alin.kl' });
  assert.ok(comments.length >= 3);
  assert.ok(comments.some((c) => /kaklin|alin/i.test(c.text)));
});

test('buildImagePromptFromScene outputs English edit template with lock line', () => {
  const p = buildImagePromptFromScene({
    ideaText: 'drinking matcha at a 23 year old cafe patio',
    expression: 'warm genuine smile',
    refCount: 1,
  });
  assert.match(p, /Change the background, lighting, pose, and outfit completely/i);
  assert.match(p, /Keep her exact face, glasses, hair, and identity identical/i);
  assert.doesNotMatch(p, /23 year old/i);
});
