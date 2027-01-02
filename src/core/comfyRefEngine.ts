export const EXT_VERSION = '3.5.0';
export const MAX_REFS = 3;

export type FormatPresetKey = 'post' | 'square' | 'story';
export type GenMode = 'edit' | 'new_scene';
export type QualityMode = 'turbo' | 'detail';
export type CaptionStyle = 'story' | 'prose';
export type AutoPostBehavior = 'draft' | 'publish_story' | 'publish_post';
export type SubsystemId = 'plotDirector' | 'imagePrompt' | 'charGram' | 'whatsapp' | 'vision';

export interface ConnectionProfilesConfig {
  plotDirector: string;
  imagePrompt: string;
  charGram: string;
  whatsapp: string;
  vision: string;
}

export interface FormatPreset {
  key: FormatPresetKey;
  label: string;
  width: number;
  height: number;
}

export const FORMAT_PRESETS: Record<FormatPresetKey, FormatPreset> = {
  post: { key: 'post', label: 'Post 4:5', width: 896, height: 1120 },
  square: { key: 'square', label: 'Square 1:1', width: 1024, height: 1024 },
  story: { key: 'story', label: 'Story 9:16', width: 768, height: 1344 },
};

export interface ExpressionChip {
  id: string;
  label: string;
}

export const EXPRESSION_CHIPS: ExpressionChip[] = [
  { id: '', label: 'Auto' },
  { id: 'warm genuine smile looking directly at the camera with slightly crinkled smiling eyes', label: 'Warm Smile' },
  { id: 'wide joyful open-mouth laugh with eyes happily squinted and head tilted slightly back', label: 'Big Laugh' },
  { id: 'soft shy half-smile glancing sideways at the camera with a faint blush', label: 'Shy Glance' },
  { id: 'playful winking expression with a cheeky smirk', label: 'Wink' },
  { id: 'calm relaxed sleepy gaze with softly parted lips and relaxed brows', label: 'Sleepy Calm' },
  { id: 'bright excited beaming grin with wide sparkling eyes and raised brows', label: 'Excited' },
  { id: 'candid thoughtful look gazing off-camera toward the window', label: 'Looking Away' },
  { id: 'cute slight pout with furrowed brows looking straight into the lens', label: 'Pouting' },
  { id: 'curious surprised expression with wide eyes and raised eyebrows', label: 'Surprised' },
  { id: 'confident composed gentle smile with steady direct eye contact', label: 'Confident' },
];

export const NEGATIVE_TURBO_PROMPT = 'teeth, showing teeth, visible teeth, open mouth showing teeth';
export const NEGATIVE_DETAIL_PROMPT =
  'teeth, showing teeth, visible teeth, open mouth showing teeth, blurry, low quality, distorted face, deformed eyes, changed glasses shape, missing glasses, extra fingers, deformed hands, bad anatomy, watermark, text overlay, logo';
export const STRICT_FACE_FREEZE_NEGATIVE_BOOST =
  'altered gaze, changed head angle, side profile, rear view, turned away face, closed eyes, parted lips, asymmetrical eyes, distorted glasses, any facial change, expression change, smiling differently, mouth open, widened eyes, narrowed eyes, raised eyebrows, tilted head change, morphed face, face drift, age change, lip shape change, eye shape change';

export interface ExtensionSettings {
  schemaVersion: number;
  comfyUrl: string;
  genMode: GenMode;
  qualityMode: QualityMode;
  formatPreset: FormatPresetKey;
  captionStyle: CaptionStyle;
  steps: number;
  cfg: number;
  resolution: number;
  sendToChat: boolean;
  selectedIds: string[];
  autoOnReply: boolean;
  autoPostEnabled: boolean;
  autoPostEvery: number;
  autoPostBehavior: AutoPostBehavior;
  autoStatusEnabled: boolean;
  autoReplyComments: boolean;
  useActivePreset: boolean;
  strictFaceFreeze?: boolean;
  connectionProfiles?: ConnectionProfilesConfig;
  commentDirection: string;
  unetName: string;
  clipName: string;
  vaeName: string;
  loraName: string;
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  schemaVersion: 2,
  comfyUrl: '',
  genMode: 'edit',
  qualityMode: 'turbo',
  formatPreset: 'post',
  captionStyle: 'story',
  steps: 8,
  cfg: 1.0,
  resolution: 1024,
  sendToChat: true,
  selectedIds: [],
  autoOnReply: false,
  autoPostEnabled: false,
  autoPostEvery: 4,
  autoPostBehavior: 'draft',
  autoStatusEnabled: true,
  autoReplyComments: true,
  useActivePreset: true,
  strictFaceFreeze: true,
  connectionProfiles: {
    plotDirector: '',
    imagePrompt: '',
    charGram: '',
    whatsapp: '',
    vision: '',
  },
  commentDirection: '',
  unetName: 'qwen-image-2.1-step90000-Q4_K_M.gguf',
  clipName: 'Qwen3VL-8B-Instruct-Q4_K_M.gguf',
  vaeName: 'qwen_image_2.1_vae_bf16.safetensors',
  loraName: 'chatrlabs-omni-turbo-8step-fp32.safetensors',
};

export interface ReferencePhoto {
  id: string;
  name: string;
  dataUrl: string;
  createdAt: number;
}

export interface IgComment {
  id: string;
  author: string;
  text: string;
  isUser: boolean;
  createdAt: number;
}

export interface IgPost {
  id: string;
  dataUrl: string;
  caption: string;
  location: string;
  prompt: string;
  likes: number;
  liked: boolean;
  createdAt: number;
  comments: IgComment[];
}

export interface IgStory {
  id: string;
  dataUrl: string;
  caption: string;
  prompt: string;
  createdAt: number;
}

export interface IgDraft {
  id: string;
  dataUrl: string;
  caption: string;
  location: string;
  prompt: string;
  format: FormatPresetKey;
  createdAt: number;
}

export interface IgProfile {
  displayName: string;
  handle: string;
  bio: string;
  followers: number;
  following: number;
  statusNote: string;
  statusUpdatedAt: number;
  avatarRefId: string;
}

export interface IgData {
  charId: string;
  profile: IgProfile;
  posts: IgPost[];
  stories: IgStory[];
  drafts: IgDraft[];
}

export interface ChatMessage {
  id: string;
  name: string;
  isUser: boolean;
  isSystem?: boolean;
  mes: string;
  image?: string;
  imageTitle?: string;
  sendDate: number;
}

export interface PersonaContext {
  charName: string;
  userName: string;
  userPersona: string;
  activePreset: string;
  description: string;
  personality: string;
  scenario: string;
  lorebook: string[];
}

export function normalizeBaseUrl(url: string): string {
  return String(url || '').trim().replace(/\/+$/, '');
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function timeAgo(ts: number, now = Date.now()): string {
  const diff = Math.max(0, Math.floor((now - (ts || now)) / 1000));
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export function stripAgeMentions(text: string): string {
  return String(text || '')
    .replace(/\b\d{1,2}[\s-]*(year[s]?[\s-]*old|yr[s]?[\s-]*old|y\.?o\.?)\b/gi, '')
    .replace(/\b(in\s+(her|his|their)\s+(early|mid|late)?\s*(teens|twenties|thirties|forties|fifties|\d0s))\b/gi, '')
    .replace(/\b(aged?\s+\d{1,2}|teenage[r]?|adolescent|youthful|young|elderly|middle-aged|minor|girl|boy)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+,/g, ',')
    .trim();
}

export interface ReferenceAnalysis {
  hash?: string;
  shotScale: 'close_up_selfie' | 'chest_up' | 'waist_up' | 'three_quarter' | 'full_body' | string;
  headOrientation: string;
  gazeDirection: string;
  frozenExpression: string;
  compatibleAngles: string;
  forbiddenAngles: string;
  summary?: string;
  aspectRatio?: number;
}

export interface MultiRefCompatibilityBlock {
  refCount: number;
  shotScale: string;
  headOrientation: string;
  gazeDirection: string;
  frozenExpression: string;
  compatibleAngles: string;
  forbiddenAngles: string;
  promptText: string;
}

export function stripExpressionMutations(text: string): string {
  const raw = String(text || '');
  if (!raw.trim()) return '';

  // Protect any existing lock footer clauses before stripping expression/gaze/head mutations
  const protectedClauses: string[] = [];
  let s = raw.replace(
    /(?:Keep her exact (?:face|original facial expression)[^.]*\.|Closed-mouth natural expression,\s*no visible teeth\.)/gi,
    (match) => {
      const token = `__CRP_LOCK_${protectedClauses.length}__`;
      protectedClauses.push(match);
      return token;
    },
  );

  s = s
    .replace(
      /\b(wide\s+joyful\s+open[-\s]?mouth\s+laugh|open[-\s]?mouth\s+laugh|open\s+mouth|mouth\s+wide\s+open|mouth\s+agape|parted\s+lips|softly\s+parted\s+lips|pursed\s+lips|biting\s+(?:her|his|their)\s+lip|lip\s+bite)\b/gi,
      '',
    )
    .replace(
      /\b(warm\s+genuine\s+smile|soft\s+shy\s+half[-\s]?smile|confident\s+composed\s+gentle\s+smile|bright\s+excited\s+beaming\s+grin|beaming\s+grin|wide\s+grin|cheeky\s+smirk|playful\s+winking\s+expression|cute\s+slight\s+pout|curious\s+surprised\s+expression|surprised\s+expression|shocked\s+expression|angry\s+expression|sad\s+expression)\b/gi,
      '',
    )
    .replace(
      /\b(soft\s+smile|gentle\s+smile|slight\s+smile|warm\s+smile|shy\s+smile|faint\s+smile|half[-\s]?smile|angry\s+glare|cold\s+glare|icy\s+glare|fierce\s+glare|glaring)\b/gi,
      '',
    )
    .replace(
      /\b(smiling\s+widely|smiling\s+warmly|smiling\s+softly|smiling\s+gently|big\s+smile|wide\s+smile|bright\s+smile|laughing\s+out\s+loud|laughing|giggling|grinning|smirking|pouting|winking|frowning|scowling|grimacing|crying|sobbing|screaming|snarling|squinting)\b/gi,
      '',
    )
    .replace(
      /\b(closed\s+eyes|eyes\s+closed|shut\s+eyes|eyes\s+shut|eyes\s+happily\s+squinted|slightly\s+crinkled\s+smiling\s+eyes|crinkled\s+eyes|wide\s+sparkling\s+eyes|widened\s+eyes|narrowed\s+eyes|raised\s+eyebrows|raised\s+brows|furrowed\s+brows|relaxed\s+brows)\b/gi,
      '',
    )
    .replace(
      /\b(head\s+tilted\s+back|head\s+tilted\s+down|head\s+tilted\s+sharply|tilted\s+head|turned\s+away\s+head|head\s+turned\s+away|looking\s+away|gazing\s+off[-\s]?camera(?:\s+toward\s+[^,.]*)?|glancing\s+sideways(?:\s+at\s+[^,.]*)?|averted\s+gaze|averted\s+eyes|sideways\s+glance)\b/gi,
      '',
    )
    .replace(/\b(?:with|and)\s*(?=[,.]|$)/gi, '')
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/,\s*\./g, '.')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s,;]+/g, '')
    .trim();

  protectedClauses.forEach((clause, idx) => {
    s = s.replace(`__CRP_LOCK_${idx}__`, clause);
  });

  return s.replace(/\s{2,}/g, ' ').trim();
}

export function computeDataUrlFingerprint(dataUrl: string): string {
  const s = String(dataUrl || '');
  if (!s) return '';
  const len = s.length;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;

  const mix = (code: number) => {
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (code + 0x517cc1b7), 0x85ebca6b) >>> 0;
  };

  if (len <= 4096) {
    for (let i = 0; i < len; i++) mix(s.charCodeAt(i));
  } else {
    const headEnd = 128;
    const tailStart = len - 128;
    for (let i = 0; i < headEnd; i++) mix(s.charCodeAt(i));
    const stride = Math.max(1, Math.floor((tailStart - headEnd) / 128));
    for (let i = headEnd; i < tailStart; i += stride) {
      mix(s.charCodeAt(i));
    }
    for (let i = tailStart; i < len; i++) mix(s.charCodeAt(i));
  }

  return `${len}:${h1.toString(36)}_${h2.toString(36)}`;
}

const SHOT_SCALE_RANK: Record<string, number> = {
  close_up_selfie: 0,
  chest_up: 1,
  waist_up: 2,
  three_quarter: 3,
  full_body: 4,
};

function normalizeAnalysisEntry(entry: ReferenceAnalysis | string): ReferenceAnalysis {
  if (typeof entry !== 'string') {
    return {
      shotScale: entry.shotScale || 'chest_up',
      headOrientation: entry.headOrientation || 'front-facing eye-level',
      gazeDirection: entry.gazeDirection || 'direct eye contact into lens',
      frozenExpression: entry.frozenExpression || 'calm original closed-mouth expression',
      compatibleAngles:
        entry.compatibleAngles ||
        'front-facing or gentle 3/4 eye-level close-up / chest-up / waist-up framing keeping her face clearly visible',
      forbiddenAngles:
        entry.forbiddenAngles ||
        'rear views, 90-degree side profiles, turned-away head, head tilted sharply back, extreme overhead/underneath angles, open-mouth laughing',
      summary: entry.summary,
      hash: entry.hash,
      aspectRatio: entry.aspectRatio,
    };
  }

  const text = entry.trim();
  const lower = text.toLowerCase();
  let shotScale = 'chest_up';
  if (/close[-\s]?up|selfie|headshot|head and/i.test(lower)) shotScale = 'close_up_selfie';
  else if (/chest[-\s]?up|shoulders/i.test(lower)) shotScale = 'chest_up';
  else if (/waist[-\s]?up|medium/i.test(lower)) shotScale = 'waist_up';
  else if (/3\/4|three[-\s]?quarter/i.test(lower)) shotScale = 'three_quarter';
  else if (/full[-\s]?body|full length/i.test(lower)) shotScale = 'full_body';

  const headOrientation = /3\/4|three[-\s]?quarter/i.test(lower)
    ? 'slight 3/4 front-facing eye-level'
    : 'front-facing eye-level';
  const gazeDirection = /looking away|off[-\s]?camera|sideways/i.test(lower)
    ? 'soft off-camera gaze matching reference'
    : 'direct eye contact into lens';

  const compatibleByScale: Record<string, string> = {
    close_up_selfie:
      'close-up selfie, chest-up, or upper-torso framing at eye-level or gentle 15-degree angle with face centered',
    chest_up:
      'chest-up, waist-up, or seated upper-body 3/4 framing at natural eye-level with face clearly visible',
    waist_up:
      'chest-up, waist-up, or seated 3/4 framing with torso turned gently while head stays naturally angled toward camera',
    three_quarter:
      'waist-up or three-quarter framing keeping her face clearly visible and aligned with the reference head angle',
    full_body:
      'medium, three-quarter, or full-body framing while keeping her face clearly visible and naturally oriented',
  };

  return {
    shotScale,
    headOrientation,
    gazeDirection,
    frozenExpression: 'calm original closed-mouth expression matching reference',
    compatibleAngles: compatibleByScale[shotScale] || compatibleByScale.chest_up,
    forbiddenAngles:
      'rear views, 90-degree side profiles, turned-away head, head tilted sharply back, extreme bird-eye or worm-eye angles, open-mouth laughing',
    summary: text,
  };
}

function contradictsPrimaryAnchor(forbiddenItem: string, primary: ReferenceAnalysis): boolean {
  const f = forbiddenItem.toLowerCase();
  const gaze = String(primary.gazeDirection || '').toLowerCase();
  const head = String(primary.headOrientation || '').toLowerCase();

  const primaryDirectCameraGaze =
    /(direct|into\s+(?:the\s+)?(?:camera|lens)|eye\s+contact|looking\s+at\s+(?:the\s+)?camera|camera[- ]facing)/i.test(
      `${head} ${gaze}`,
    );
  if (
    primaryDirectCameraGaze &&
    /(direct\b.*\bgaze|front[- ]?facing\s+gaze|front\s+gaze|eye\s+contact|gazing\s+at\s+(?:the\s+)?camera|looking\s+(?:directly\s+)?at\s+(?:the\s+)?(?:camera|lens)|direct\s+(?:camera\s+)?look)/i.test(
      f,
    )
  ) {
    return true;
  }

  const primaryFrontFacing = /\bfront[- ]?facing\b|\bstraight[- ]on\b/i.test(head);
  if (
    primaryFrontFacing &&
    (/\bfront[- ]?facing\b|\bfront\s+(?:angle|view|pose|shot|orientation)\b|\bstraight[- ]on\b/i.test(f) ||
      /\bfront\s+gaze\b/i.test(f))
  ) {
    return true;
  }

  if (/\beye[- ]?level\b/i.test(head) && /\beye[- ]?level\b/i.test(f)) {
    return true;
  }

  if (/(?:3\/4|three[- ]?quarter)/i.test(head) && /(?:3\/4|three[- ]?quarter)/i.test(f)) {
    return true;
  }

  const primaryOffCamera = /(?:off[- ]?camera|looking\s+away|sideways)/i.test(gaze);
  if (primaryOffCamera && /(?:off[- ]?camera|looking\s+away|sideways|averted\s+gaze)/i.test(f)) {
    return true;
  }

  return false;
}

export function buildMultiRefCompatibilityBlock(
  analyses: Array<ReferenceAnalysis | string | null | undefined>,
): MultiRefCompatibilityBlock {
  const normalized = (Array.isArray(analyses) ? analyses : [])
    .filter((item): item is ReferenceAnalysis | string => {
      if (!item) return false;
      if (typeof item === 'string') return item.trim().length > 0;
      return true;
    })
    .slice(0, MAX_REFS)
    .map(normalizeAnalysisEntry);

  if (normalized.length === 0) {
    const fallback = normalizeAnalysisEntry('chest-up front-facing eye-level portrait');
    const promptText = [
      'REFERENCE COMPATIBILITY CONSTRAINTS (MANDATORY):',
      `- Shot Scale: ${fallback.shotScale}`,
      `- Head Orientation: ${fallback.headOrientation}`,
      `- Gaze Direction: ${fallback.gazeDirection}`,
      `- Frozen Expression: ${fallback.frozenExpression}`,
      `- Compatible Poses & Camera Angles: ${fallback.compatibleAngles}`,
      `- Forbidden Angles & Expression Shifts: ${fallback.forbiddenAngles}`,
    ].join('\n');
    return {
      refCount: 0,
      shotScale: fallback.shotScale,
      headOrientation: fallback.headOrientation,
      gazeDirection: fallback.gazeDirection,
      frozenExpression: fallback.frozenExpression,
      compatibleAngles: fallback.compatibleAngles,
      forbiddenAngles: fallback.forbiddenAngles,
      promptText,
    };
  }

  const primary = normalized[0];
  let tightestScale = primary.shotScale;
  for (const item of normalized) {
    const curRank = SHOT_SCALE_RANK[tightestScale] ?? 1;
    const nextRank = SHOT_SCALE_RANK[item.shotScale] ?? 1;
    if (nextRank < curRank) tightestScale = item.shotScale;
  }

  const compatParts = Array.from(
    new Set(normalized.map((a) => a.compatibleAngles.trim()).filter(Boolean)),
  );
  const forbidSet = new Set<string>();
  const baseForbidden = [
    'rear views',
    '90-degree side profiles',
    'turned-away head',
    'altered gaze',
    'open-mouth laughing',
    'changed facial expression',
  ];
  for (const f of baseForbidden) forbidSet.add(f);
  normalized.forEach((item, idx) => {
    for (const part of item.forbiddenAngles.split(',')) {
      const cleaned = part.trim();
      if (!cleaned) continue;
      if (idx > 0 && contradictsPrimaryAnchor(cleaned, primary)) continue;
      forbidSet.add(cleaned);
    }
  });

  const compatibleAngles = compatParts.join(' | ');
  const forbiddenAngles = Array.from(forbidSet).join(', ');
  const promptText = [
    `REFERENCE COMPATIBILITY CONSTRAINTS (${normalized.length} REF${normalized.length > 1 ? 'S' : ''} — ANCHORED TO REF #1):`,
    `- Shot Scale: ${tightestScale}`,
    `- Head Orientation: ${primary.headOrientation}`,
    `- Gaze Direction: ${primary.gazeDirection}`,
    `- Frozen Expression: ${primary.frozenExpression}`,
    `- Compatible Poses & Camera Angles: ${compatibleAngles}`,
    `- Forbidden Angles & Expression Shifts: ${forbiddenAngles}`,
  ].join('\n');

  return {
    refCount: normalized.length,
    shotScale: tightestScale,
    headOrientation: primary.headOrientation,
    gazeDirection: primary.gazeDirection,
    frozenExpression: primary.frozenExpression,
    compatibleAngles,
    forbiddenAngles,
    promptText,
  };
}

export function ensureIdentityLock(rawPrompt: string, refCount = 1, strictFaceFreeze = false): string {
  const refsTag = refCount > 1 ? 'the reference images' : 'the reference image';
  const freezeLine = strictFaceFreeze
    ? `Keep her exact original facial expression, eyes, mouth, and head features 100% unchanged from ${refsTag}; do NOT alter her expression, smile, or mouth. Closed-mouth natural expression, no visible teeth.`
    : 'Closed-mouth natural expression, no visible teeth.';
  const lockLine = `Keep her exact face, glasses, hair, and identity identical to ${refsTag}. ${freezeLine}`;
  let cleaned = stripAgeMentions(String(rawPrompt || '').replace(/^["'`]+|["'`]+$/g, '').trim());
  if (strictFaceFreeze) cleaned = stripExpressionMutations(cleaned);
  if (!cleaned) return '';
  if (/keep her exact face/i.test(cleaned)) {
    if (strictFaceFreeze && !/original facial expression/i.test(cleaned)) {
      return `${cleaned} ${freezeLine}`;
    }
    return /no visible teeth/i.test(cleaned) ? cleaned : `${cleaned} Closed-mouth natural expression, no visible teeth.`;
  }
  return `${cleaned} ${lockLine}`;
}

export function cleanJsonBlock<T = Record<string, unknown>>(raw: string): T {
  let s = String(raw || '').trim();
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) s = fenced[1].trim();
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start >= 0 && end > start) s = s.slice(start, end + 1);
  return JSON.parse(s) as T;
}

export function buildActivePresetSystemPrompt(presetText: string, taskSystemPrompt: string, useActivePreset = true): string {
  const trimmedPreset = useActivePreset ? String(presetText || '').trim().slice(0, 4000) : '';
  if (!trimmedPreset) return taskSystemPrompt;
  return `[PRIMARY AUTHORITY — ACTIVE CHAT COMPLETION PRESET]\nFollow every rule, tone, style, and instruction in this preset FIRST before anything else. If any extension task rule below conflicts with this preset, revise your output to follow the preset.\n\n${trimmedPreset}\n\n[SECONDARY EXTENSION TASK]\n${taskSystemPrompt}`;
}

export function computeEditDims(imgW: number, imgH: number, res: number): { width: number; height: number } {
  const safeRes = Number(res) || 1024;
  const targetArea = safeRes * safeRes;
  const ratio = Math.min(4, Math.max(0.25, (imgW || 1024) / (imgH || 1024)));
  return {
    width: Math.max(256, 32 * Math.round(Math.sqrt(targetArea * ratio) / 32)),
    height: Math.max(256, 32 * Math.round(Math.sqrt(targetArea / ratio) / 32)),
  };
}

export interface ComfyWorkflowNode {
  class_type: string;
  inputs: Record<string, unknown>;
}

export type ComfyWorkflowGraph = Record<string, ComfyWorkflowNode>;

export function buildWorkflow(
  uploadedNames: string[],
  promptText: string,
  settings: ExtensionSettings,
  dims?: { width: number; height: number },
  overrides: { qualityMode?: QualityMode; seed?: number; strictFaceFreeze?: boolean; steps?: number } = {},
): ComfyWorkflowGraph {
  const seed = overrides.seed ?? Math.floor(Math.random() * 2147483647);
  const res = Number(settings.resolution) || 1024;
  const qualityMode = overrides.qualityMode || settings.qualityMode || 'turbo';
  const isDetail = qualityMode === 'detail';
  const strictFaceFreeze = overrides.strictFaceFreeze === true;

  const outW = dims?.width || res;
  const outH = dims?.height || res;
  const steps = overrides.steps
    ? Math.max(1, Math.min(50, Math.round(overrides.steps)))
    : isDetail
      ? Math.max(16, Number(settings.steps) > 12 ? Number(settings.steps) : 20)
      : Number(settings.steps) || 8;
  const cfg = isDetail ? 3.5 : Number(settings.cfg) || 1.0;
  const baseNeg = isDetail ? NEGATIVE_DETAIL_PROMPT : NEGATIVE_TURBO_PROMPT;
  const negPrompt = strictFaceFreeze ? `${baseNeg}, ${STRICT_FACE_FREEZE_NEGATIVE_BOOST}` : baseNeg;

  const teInputs: Record<string, unknown> = {
    clip: ['3', 0],
    vae: ['4', 0],
    prompt: promptText,
    negative_prompt: negPrompt,
    resolution: res,
  };

  const wf: ComfyWorkflowGraph = {
    '3': {
      class_type: 'CLIPLoaderGGUF',
      inputs: {
        clip_name: settings.clipName,
        type: 'qwen_image',
      },
    },
    '4': {
      class_type: 'VAELoader',
      inputs: {
        vae_name: settings.vaeName,
      },
    },
    '5': {
      class_type: 'TextEncodeQwenImage21',
      inputs: teInputs,
    },
    '9': {
      class_type: 'EmptyLatentImage',
      inputs: {
        width: outW,
        height: outH,
        batch_size: 1,
      },
    },
    '10': {
      class_type: 'UnetLoaderGGUF',
      inputs: {
        unet_name: settings.unetName,
      },
    },
    '12': {
      class_type: 'QwenImage21Cache',
      inputs: {
        model: isDetail ? ['10', 0] : ['11', 0],
        device: 'auto',
        dtype: 'default',
      },
    },
    '13': {
      class_type: 'ModelSamplingFlux',
      inputs: {
        model: ['12', 0],
        max_shift: strictFaceFreeze ? 0.65 : 0.6935483870967742,
        base_shift: strictFaceFreeze ? 0.45 : 0.5,
        width: outW,
        height: outH,
      },
    },
    '14': {
      class_type: 'KSampler',
      inputs: {
        model: ['13', 0],
        positive: ['5', 0],
        negative: ['5', 1],
        latent_image: ['9', 0],
        seed,
        steps,
        cfg,
        sampler_name: 'euler',
        scheduler: 'simple',
        denoise: 1.0,
      },
    },
    '15': {
      class_type: 'VAEDecode',
      inputs: {
        samples: ['14', 0],
        vae: ['4', 0],
      },
    },
    '16': {
      class_type: 'SaveImage',
      inputs: {
        images: ['15', 0],
        filename_prefix: 'tauritavern_ig_edit',
      },
    },
  };

  if (!isDetail) {
    wf['11'] = {
      class_type: 'LoraLoaderModelOnly',
      inputs: {
        model: ['10', 0],
        lora_name: settings.loraName,
        strength_model: 1.0,
      },
    };
  }

  uploadedNames.slice(0, MAX_REFS).forEach((fname, idx) => {
    const loadId = String(100 + idx * 2);
    const alphaId = String(101 + idx * 2);
    wf[loadId] = {
      class_type: 'LoadImage',
      inputs: { image: fname },
    };
    wf[alphaId] = {
      class_type: 'JoinImageWithAlpha',
      inputs: {
        image: [loadId, 0],
        alpha: [loadId, 1],
      },
    };
    wf['5'].inputs[`images.image_${idx + 1}`] = [alphaId, 0];
  });

  return wf;
}

export function getLastChatSnippet(chat: ChatMessage[], maxMsgs = 3): string {
  const collected: string[] = [];
  for (let i = chat.length - 1; i >= 0 && collected.length < maxMsgs; i--) {
    const m = chat[i];
    if (!m || m.isSystem || typeof m.mes !== 'string') continue;
    const clean = m.mes.replace(/\[Shared IG Post[^\]]*\]/gi, '').replace(/\*+/g, '').trim();
    if (!clean) continue;
    collected.unshift(`${m.isUser ? 'User' : m.name || 'Character'}: ${clean.slice(0, 350)}`);
  }
  return collected.join('\n');
}

export function toggleRefSelection(
  selectedIds: string[],
  targetId: string,
  maxRefs = MAX_REFS,
): { next: string[]; error: string | null } {
  const existingIdx = selectedIds.indexOf(targetId);
  if (existingIdx >= 0) {
    return { next: selectedIds.filter((id) => id !== targetId), error: null };
  }
  if (selectedIds.length >= maxRefs) {
    return { next: selectedIds, error: `Max ${maxRefs} reference photos selected.` };
  }
  return { next: [...selectedIds, targetId], error: null };
}

export function calculateFollowerGrowth(
  currentFollowers: number,
  event: 'chat_turn' | 'story' | 'post',
  randomSeed = Math.random(),
): number {
  const base = Number.isFinite(currentFollowers) ? currentFollowers : 8000;
  const r = Math.min(0.9999, Math.max(0, randomSeed));
  if (event === 'chat_turn') return base + (2 + Math.floor(r * 14));
  if (event === 'story') return base + (8 + Math.floor(r * 28));
  return base + (20 + Math.floor(r * 56));
}

export function buildImagePromptFromScene(params: {
  ideaText?: string;
  recentChat?: string;
  expression?: string;
  refCount?: number;
}): string {
  const refCount = Math.max(1, params.refCount || 1);
  const refsTag = refCount > 1 ? 'the reference images' : 'the reference image';
  const rawScene = (params.ideaText || '').trim() || (params.recentChat || '').trim() || 'relaxing beside a sunlit balcony window holding an iced coffee';
  const cleanedScene = stripAgeMentions(
    rawScene
      .replace(/^(User|Alin|Kaklin|Character):\s*/gim, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 220),
  );
  const expr = params.expression
    ? params.expression
    : 'warm relaxed natural expression matching the moment';

  const body = `Change the background, lighting, pose, and outfit completely: place the woman from ${refsTag} in a fresh candid pose inspired by this moment (${cleanedScene}), with a ${expr}. She is wearing a tailored everyday linen outfit and neatly draped chiffon hijab that fits the setting. Detailed authentic environment with soft natural directional light, waist-up medium framing, realistic skin texture, shot on a 35mm lens with shallow depth of field and subtle film grain.`;
  return ensureIdentityLock(body, refCount);
}

export interface SimulatedPostBundle {
  idea: string;
  caption: string;
  location: string;
  format: FormatPresetKey;
  expression: string;
}

const STORY_CAPTIONS_POOL: SimulatedPostBundle[] = [
  {
    idea: 'Seated by a corner wooden cafe table holding an iced oat latte while glancing softly toward the sunlit glass window, wearing an olive linen shirt and soft cream shawl',
    caption: 'Finally got my kopi fix after a chaotic morning lah. Why does iced oat latte always taste 10x better when it rains outside?',
    location: 'Bangsar, Kuala Lumpur',
    format: 'post',
    expression: EXPRESSION_CHIPS[1].id,
  },
  {
    idea: 'Leaning gently on a sunlit apartment balcony surrounded by tropical monstera plants holding a ceramic mug, wearing a casual sand cardigan and taupe chiffon shawl',
    caption: 'Golden hour hitting the balcony just right today. Slow evening, zero rush, just vibes.',
    location: 'Mont Kiara, KL',
    format: 'post',
    expression: EXPRESSION_CHIPS[7].id,
  },
  {
    idea: 'Candid evening table view at a glowing outdoor street terrace with iced matcha and an open paperback novel, wearing a relaxed denim overshirt and slate shawl',
    caption: 'Post-rain KL air + matcha + two chapters before heading back. Perfect wind-down.',
    location: 'APW Bangsar',
    format: 'story',
    expression: EXPRESSION_CHIPS[5].id,
  },
];

const PROSE_CAPTIONS_POOL: SimulatedPostBundle[] = [
  {
    idea: 'Seated quietly near a wide bookstore window holding a warm ceramic cup in both hands, soft afternoon shadows across a wooden table, wearing a tailored charcoal cardigan and sage shawl',
    caption: 'Some afternoons move slower than the rest of the week, and honestly I needed this one. Sitting by the window watching KL traffic blur past while the rain cools the glass makes everything feel manageable again. Still figuring out half my plans, still grateful for quiet corners like this.',
    location: 'Zhongshan Building, KL',
    format: 'post',
    expression: EXPRESSION_CHIPS[7].id,
  },
  {
    idea: 'Standing beside a sunlit courtyard archway holding a woven tote bag and iced coffee, candid natural three-quarter turn toward the camera, wearing an ivory blouse and soft mocha hijab',
    caption: 'Caught myself smiling at nothing in particular halfway down the walkway. Funny how one good conversation can reset your entire mood for the rest of the day. Keeping this little golden-hour pocket in my camera roll for the busier weeks ahead.',
    location: 'Publika Courtyard, KL',
    format: 'post',
    expression: EXPRESSION_CHIPS[1].id,
  },
];

export function simulatePostBundle(
  captionStyle: CaptionStyle,
  customDirection: string,
  turnIndex = 0,
): SimulatedPostBundle {
  const pool = captionStyle === 'prose' ? PROSE_CAPTIONS_POOL : STORY_CAPTIONS_POOL;
  const pick = pool[Math.abs(turnIndex) % pool.length];
  const dir = customDirection.trim();
  if (!dir) return { ...pick };
  return {
    idea: stripAgeMentions(
      `Candid waist-up photograph showing her ${dir}, dressed naturally for the moment with realistic ambient lighting and shallow depth of field`,
    ),
    caption:
      captionStyle === 'prose'
        ? `Took a quick breather for ${dir.toLowerCase()} and honestly did not expect the evening to turn out this nice. Sometimes the unplanned detours end up being the best part of the week.`
        : `Quick little moment — ${dir.toLowerCase()}! Seriously needed this today lah.`,
    location: pick.location,
    format: pick.format,
    expression: pick.expression,
  };
}

export function simulateStatusNote(recentChat: string, seed = 0): string {
  const lower = recentChat.toLowerCase();
  if (lower.includes('coffee') || lower.includes('latte') || lower.includes('kopi')) {
    return 'Iced latte mode ON today';
  }
  if (lower.includes('rain') || lower.includes('hujan')) {
    return 'KL rain + cozy playlist';
  }
  if (lower.includes('dinner') || lower.includes('eat') || lower.includes('makan')) {
    return 'Thinking about supper already';
  }
  const defaults = [
    'Need kopi ASAP lah',
    'Golden hour balcony check',
    'Halfway through my book',
    'Slow afternoon in KL',
  ];
  return defaults[Math.abs(seed) % defaults.length];
}

export function simulateBio(charName: string): string {
  return `${charName} · KL\nCoffee, quiet corners & half-finished books.\nDMs slow when I'm on kopi break.`;
}

export function simulateFollowerComments(params: {
  direction?: string;
  userComment?: string;
  userName?: string;
  handle: string;
  seed?: number;
}): Array<{ author: string; text: string }> {
  const { direction = '', userComment = '', userName = 'You', handle, seed = 0 } = params;
  if (userComment.trim()) {
    const lower = userComment.toLowerCase();
    if (lower.includes('coffee') || lower.includes('kopi') || lower.includes('latte')) {
      return [{ author: handle, text: `Haha ${userName} you know me too well lah, next round on you okay!` }];
    }
    if (lower.includes('where') || lower.includes('location') || lower.includes('mana')) {
      return [{ author: handle, text: `Near Bangsar! I'll drop you the pin in chat later ${userName}.` }];
    }
    return [{ author: handle, text: `Aww thanks ${userName}! Was literally just thinking about what we talked about earlier.` }];
  }

  const d = direction.toLowerCase();
  if (d.includes('teas') || d.includes('roast') || d.includes('joke')) {
    return [
      { author: 'hana.zlkfl', text: 'Kaklin another iced latte?! Your blood type is oat milk already' },
      { author: 'amirul_kl', text: 'Alin always finding the aesthetic corner seat before anyone else' },
      { author: 'nadia.mnr', text: 'Wait did you actually read the book or just prop it for the pic Kaklin??' },
    ];
  }
  if (d.includes('location') || d.includes('place') || d.includes('cafe')) {
    return [
      { author: 'farah_azman', text: 'Kaklin drop the cafe name please!! Lighting looks so good' },
      { author: 'syafiq.roams', text: 'Eh Alin is that the new spot near APW? Looks super chill' },
      { author: 'bella.k', text: 'Need to go here this weekend, save me a table Kaklin!' },
    ];
  }
  if (d.includes('hype') || d.includes('sweet') || d.includes('compliment')) {
    return [
      { author: 'aisyah.r', text: 'Kaklin glowing!! The shawl color suits you so much' },
      { author: 'danial_h', text: 'Effortless aesthetic as always Alin' },
      { author: 'sofia.lin', text: 'Main character energy fr, love the frames too Kaklin!' },
    ];
  }

  const sets = [
    [
      { author: 'hana.zlkfl', text: 'Kaklin the lighting here is unreal lah, what lens is that?' },
      { author: 'farah_azman', text: 'Alin always has the best coffee spots in KL, drop the pin!' },
      { author: 'amirul_kl', text: 'Rare calm weekday energy from Kaklin, love to see it' },
    ],
    [
      { author: 'nadia.mnr', text: 'Love this shawl tone on you Kaklin!' },
      { author: 'syafiq.roams', text: 'Alin did you try the almond croissant there? Best one in Bangsar' },
      { author: 'aisyah.r', text: 'So cozy!! Save me a seat next time Kaklin' },
    ],
  ];
  return sets[Math.abs(seed) % sets.length];
}

export function simulateCharChatReply(userMessage: string, charName: string): string {
  const lower = userMessage.toLowerCase();
  if (lower.includes('coffee') || lower.includes('cafe') || lower.includes('latte') || lower.includes('kopi')) {
    return `Just took a sip of my iced oat latte by the window — honestly the rain outside makes this corner feel way too cozy to leave. You grabbing coffee too or still stuck at your desk?`;
  }
  if (lower.includes('pic') || lower.includes('photo') || lower.includes('selfie') || lower.includes('post')) {
    return `Wait let me fix my glasses first haha. I was actually thinking of posting a quick shot to CharGram in a bit — tap Generate from Chat if you want to see the scene right now!`;
  }
  if (lower.includes('story') || lower.includes('ig') || lower.includes('chargram')) {
    return `Check my CharGram feed lah! I just updated my status note and left a few drafts in Studio if you want to tweak the prompt before I publish.`;
  }
  return `Haha fair point! I'm leaning by the balcony watching the KL sky turn amber right now — feels like the kind of evening worth snapping a quick 35mm shot for ${charName}'s feed.`;
}

export async function testComfyConnection(baseUrl: string): Promise<string> {
  const clean = normalizeBaseUrl(baseUrl);
  if (!clean) throw new Error('Enter a ComfyUI URL first.');
  const res = await fetch(`${clean}/system_stats`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const dev = data?.devices?.[0];
  const vramGB = dev?.vram_total ? (dev.vram_total / 1024 ** 3).toFixed(1) : '?';
  return `${dev?.name || 'GPU'} (${vramGB} GB VRAM) · ComfyUI ${data?.system?.comfyui_version || ''}`;
}
