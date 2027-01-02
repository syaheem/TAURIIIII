import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  NEGATIVE_DETAIL_PROMPT,
  NEGATIVE_TURBO_PROMPT,
  STRICT_FACE_FREEZE_NEGATIVE_BOOST,
  buildActivePresetSystemPrompt,
  buildImagePromptFromScene,
  buildMultiRefCompatibilityBlock,
  buildWorkflow,
  calculateFollowerGrowth,
  cleanJsonBlock,
  computeDataUrlFingerprint,
  computeEditDims,
  ensureIdentityLock,
  getLastChatSnippet,
  simulateFollowerComments,
  stripAgeMentions,
  stripExpressionMutations,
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

test('stripExpressionMutations removes subtle expression/gaze/eye mutations while keeping lock footers intact', () => {
  const cases = [
    {
      input:
        'Seated at a wooden table wearing an olive blouse with a soft smile, closed eyes, parted lips, looking away toward the window. Keep her exact face, glasses, hair, and identity identical to the reference image.',
      forbidden: [/soft smile/i, /closed eyes/i, /parted lips/i, /looking away/i],
      kept: [/olive blouse/i, /Keep her exact face, glasses, hair, and identity identical to the reference image\./],
    },
    {
      input:
        'Standing in warm lamplight with an angry glare, furrowed brows, and pursed lips. Keep her exact original facial expression, eyes, mouth, and head features 100% unchanged from the reference image.',
      forbidden: [/angry glare/i, /furrowed brows/i, /pursed lips/i],
      kept: [/warm lamplight/i, /Keep her exact original facial expression, eyes, mouth, and head features 100% unchanged/],
    },
  ];

  for (const c of cases) {
    const out = stripExpressionMutations(c.input);
    for (const pat of c.forbidden) assert.doesNotMatch(out, pat);
    for (const pat of c.kept) assert.match(out, pat);
  }
});

test('ensureIdentityLock enforces strict expression freeze when strictFaceFreeze is true', () => {
  const locked = ensureIdentityLock(
    'Holding an iced kopi in a cream cardigan, soft smile, looking away',
    2,
    true,
  );
  assert.doesNotMatch(locked, /soft smile|looking away/i);
  assert.match(locked, /cream cardigan/i);
  assert.match(locked, /Keep her exact original facial expression, eyes, mouth, and head features 100% unchanged/i);
  assert.match(locked, /no visible teeth/i);
});

test('buildWorkflow gates STRICT_FACE_FREEZE_NEGATIVE_BOOST and tighter Flux shift strictly behind strictFaceFreeze === true', () => {
  const wfDefault = buildWorkflow(['ref_1.png'], 'p', DEFAULT_SETTINGS, { width: 896, height: 1120 }, { seed: 1 });
  assert.equal(wfDefault['5'].inputs.negative_prompt, NEGATIVE_TURBO_PROMPT);
  assert.equal(wfDefault['13'].inputs.max_shift, 0.6935483870967742);
  assert.equal(wfDefault['13'].inputs.base_shift, 0.5);

  const wfFrozen = buildWorkflow(
    ['ref_1.png'],
    'p',
    DEFAULT_SETTINGS,
    { width: 896, height: 1120 },
    { seed: 1, strictFaceFreeze: true },
  );
  assert.equal(wfFrozen['5'].inputs.negative_prompt, `${NEGATIVE_TURBO_PROMPT}, ${STRICT_FACE_FREEZE_NEGATIVE_BOOST}`);
  assert.equal(wfFrozen['13'].inputs.max_shift, 0.65);
  assert.equal(wfFrozen['13'].inputs.base_shift, 0.45);
});

test('computeDataUrlFingerprint is deterministic for short and long dataUrls and invalidates on edits', () => {
  const shortA = 'data:image/png;base64,AAAA1111BBBB';
  const shortB = 'data:image/png;base64,AAAA1111BBBC';
  assert.equal(computeDataUrlFingerprint(shortA), computeDataUrlFingerprint(shortA));
  assert.notEqual(computeDataUrlFingerprint(shortA), computeDataUrlFingerprint(shortB));

  const longBase = `data:image/jpeg;base64,${'ABCD'.repeat(1600)}`;
  const longEditedMid = `${longBase.slice(0, 3200)}ZZZZ${longBase.slice(3204)}`;
  assert.equal(computeDataUrlFingerprint(longBase), computeDataUrlFingerprint(longBase));
  assert.notEqual(computeDataUrlFingerprint(longBase), computeDataUrlFingerprint(longEditedMid));
  assert.equal(computeDataUrlFingerprint(''), '');
});

test('buildMultiRefCompatibilityBlock caps at MAX_REFS=3, intersects tightest shotScale, and merges forbidden angles', () => {
  const block = buildMultiRefCompatibilityBlock([
    {
      shotScale: 'waist_up',
      headOrientation: 'front-facing eye-level',
      gazeDirection: 'direct eye contact',
      frozenExpression: 'calm closed-mouth smile',
      compatibleAngles: 'waist-up 3/4 seated',
      forbiddenAngles: 'extreme overhead',
    },
    'tight close-up selfie looking at camera',
    {
      shotScale: 'full_body',
      headOrientation: '3/4 tilt',
      gazeDirection: 'camera',
      frozenExpression: 'neutral',
      compatibleAngles: 'medium framing',
      forbiddenAngles: 'tilted back',
    },
    {
      shotScale: 'full_body',
      headOrientation: 'ignored 4th ref',
      gazeDirection: 'ignored',
      frozenExpression: 'ignored',
      compatibleAngles: 'ignored_fourth_angle',
      forbiddenAngles: 'ignored_fourth_forbidden',
    },
  ]);

  assert.equal(block.refCount, 3);
  assert.equal(block.shotScale, 'close_up_selfie', 'Must pick tightest shot scale across selected refs');
  assert.match(block.promptText, /3 REFS — ANCHORED TO REF #1/);
  assert.match(block.promptText, /calm closed-mouth smile/);
  assert.match(block.forbiddenAngles, /extreme overhead/i);
  assert.match(block.forbiddenAngles, /tilted back/i);
  assert.doesNotMatch(block.promptText, /ignored_fourth_angle/);

  const emptyBlock = buildMultiRefCompatibilityBlock([null, undefined, '']);
  assert.equal(emptyBlock.refCount, 0);
  assert.match(emptyBlock.promptText, /REFERENCE COMPATIBILITY CONSTRAINTS/);
});

test('buildMultiRefCompatibilityBlock filters secondary forbiddenAngles that contradict Ref #1 anchor while preserving valid constraints', () => {
  const block = buildMultiRefCompatibilityBlock([
    {
      shotScale: 'chest_up',
      headOrientation: 'front-facing eye-level',
      gazeDirection: 'directly into camera',
      frozenExpression: 'calm closed-mouth look',
      compatibleAngles: 'eye-level front portrait',
      forbiddenAngles: 'rear view',
    },
    {
      shotScale: 'waist_up',
      headOrientation: 'slight 3/4',
      gazeDirection: 'camera',
      frozenExpression: 'neutral',
      compatibleAngles: 'waist-up',
      forbiddenAngles: 'direct front-facing gaze, extreme high angle',
    },
  ]);

  assert.doesNotMatch(block.forbiddenAngles, /direct front-facing gaze/i);
  assert.doesNotMatch(block.promptText, /direct front-facing gaze/i);
  assert.match(block.forbiddenAngles, /extreme high angle/i);
  assert.match(block.forbiddenAngles, /rear view/i);
});
