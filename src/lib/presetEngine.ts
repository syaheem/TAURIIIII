export interface RawPromptEntry {
  identifier: string;
  name?: string;
  role?: 'system' | 'user' | 'assistant' | string;
  content?: string;
  enabled?: boolean;
  marker?: boolean;
  injection_position?: number;
  injection_depth?: number;
  injection_order?: number;
}

export interface RawPromptOrderItem {
  identifier: string;
  enabled?: boolean;
}

export interface RawPromptOrderBlock {
  character_id: number | string;
  order: RawPromptOrderItem[];
}

export interface SimulatedPresetInput {
  presetName: string;
  apiMode?: string;
  characterId?: number | string | null;
  characterName?: string;
  userName?: string;
  reasoningEffort?: string;
  showThoughts?: boolean;
  prompts: RawPromptEntry[];
  prompt_order: RawPromptOrderBlock[];
  main_prompt?: string;
  nsfw_prompt?: string;
  jailbreak_prompt?: string;
  recentChat?: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export interface ResolvedPromptEntry {
  identifier: string;
  name: string;
  role: 'system' | 'user' | 'assistant';
  placement: 'pre_chat' | 'depth' | 'post_chat';
  injectionDepth: number | null;
  injectionOrder: number;
  chars: number;
  content: string;
}

export interface ResolvedPresetSnapshot {
  presetName: string;
  apiMode: string;
  orderSourceId: number | string | null;
  enabledCount: number;
  disabledCount: number;
  totalChars: number;
  entries: ResolvedPromptEntry[];
  preChatMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  postChatMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  hasReasoningEnabled: boolean;
}

export interface DiffLine {
  type: 'ctx' | 'add' | 'del' | 'hunk' | 'meta';
  text: string;
}

const MARKER_IDS = new Set([
  'chatHistory',
  'worldInfoBefore',
  'worldInfoAfter',
  'charDescription',
  'charPersonality',
  'scenario',
  'dialogueExamples',
  'personaDescription',
  'enhanceDefinitions',
]);

export function stripReasoningBlocks(raw: string): string {
  let s = String(raw || '').replace(/^\uFEFF/, '');
  s = s.replace(/<(think|thinking|thought|reasoning)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  s = s.replace(/<\|thought>[\s\S]*?(?:<\/\|thought>|<thought\|>)/gi, '');
  s = s.replace(/<\|channel>\s*thought[\s\S]*?<channel\|>/gi, '');
  s = s.replace(/^[\s\S]*?(?:<\/(think|thinking|thought|reasoning)>|<\/\|thought>|<thought\|>|<channel\|>)/i, '');
  s = s.replace(/^\s*(?:<(think|thinking|thought|reasoning)\b[^>]*>|<\|thought>|<\|channel>\s*thought)[\s\S]*$/gi, '');
  return s.trim();
}

function escapeRawControlCharsInJsonStrings(input: string): string {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inString) {
      if (escaped) {
        out += ch;
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        out += ch;
        escaped = true;
        continue;
      }
      if (ch === '"') {
        out += ch;
        inString = false;
        continue;
      }
      const code = ch.charCodeAt(0);
      if (ch === '\r') {
        if (input[i + 1] === '\n') i++;
        out += '\\n';
        continue;
      }
      if (ch === '\n') {
        out += '\\n';
        continue;
      }
      if (ch === '\t') {
        out += '\\t';
        continue;
      }
      if (code < 0x20) {
        out += `\\u${code.toString(16).padStart(4, '0')}`;
        continue;
      }
      out += ch;
    } else {
      if (ch === '"') inString = true;
      out += ch;
    }
  }
  return out;
}

function stripTrailingCommasOutsideStrings(input: string): string {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === ',') {
      let j = i + 1;
      while (j < input.length && /\s/.test(input[j])) j++;
      if (j < input.length && (input[j] === '}' || input[j] === ']')) {
        continue;
      }
    }
    out += ch;
  }
  return out;
}

function balanceTruncatedJson(input: string): string {
  const stack: Array<'}' | ']'> = [];
  let inString = false;
  let escaped = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      stack.push('}');
    } else if (ch === '[') {
      stack.push(']');
    } else if (ch === '}' || ch === ']') {
      if (stack.length > 0 && stack[stack.length - 1] === ch) {
        stack.pop();
      }
    }
  }

  let repaired = input;
  if (inString) {
    if (escaped) repaired = repaired.slice(0, -1);
    repaired += '"';
  }

  // Clean dangling truncated object keys/colons/commas at the tail when brackets remain open
  if (stack.length > 0) {
    repaired = repaired.replace(/,\s*$/, '');
    repaired = repaired.replace(/,\s*"(?:[^"\\]|\\.)*"\s*:\s*$/, '');
    repaired = repaired.replace(/^\s*\{\s*"(?:[^"\\]|\\.)*"\s*:\s*$/, '{');
    if (stack[stack.length - 1] === '}') {
      repaired = repaired.replace(/,\s*"(?:[^"\\]|\\.)*"\s*$/, '');
      repaired = repaired.replace(/\{\s*"(?:[^"\\]|\\.)*"\s*$/, '{');
    }
    repaired = stripTrailingCommasOutsideStrings(repaired.replace(/,\s*$/, ''));
    while (stack.length > 0) {
      repaired += stack.pop();
    }
  }
  return repaired;
}

function extractOuterJsonSlice(s: string): string {
  const firstObj = s.indexOf('{');
  const firstArr = s.indexOf('[');
  let start = -1;
  let openChar: '{' | '[' = '{';
  let closeChar: '}' | ']' = '}';

  if (firstObj >= 0 && (firstArr < 0 || firstObj < firstArr)) {
    start = firstObj;
    openChar = '{';
    closeChar = '}';
  } else if (firstArr >= 0) {
    start = firstArr;
    openChar = '[';
    closeChar = ']';
  }
  if (start < 0) return s;

  const lastClose = s.lastIndexOf(closeChar);
  if (lastClose > start) {
    // Only slice to lastClose if balanced or outer boundary; if truncated, keep through end
    const slice = s.slice(start, lastClose + 1);
    // Check if there are unclosed inner structures after lastClose (e.g. truncated second array item)
    const tail = s.slice(lastClose + 1).trim();
    if (!tail || !/["[\]{},:]/.test(tail)) {
      return slice;
    }
  }
  return s.slice(start);
}

function escapeUnescapedInnerQuotes(input: string): string {
  let out = '';
  let inString = false;
  let escaped = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (!inString) {
      if (ch === '"') inString = true;
      out += ch;
      continue;
    }

    if (escaped) {
      out += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      out += ch;
      escaped = true;
      continue;
    }
    if (ch !== '"') {
      out += ch;
      continue;
    }

    // Determine whether this '"' closes the JSON string or is an unescaped inner quote
    let j = i + 1;
    while (j < input.length && /\s/.test(input[j])) j++;
    const next = j < input.length ? input[j] : '';

    let isClosing = next === '' || next === '}' || next === ']' || next === ':';
    if (next === ',') {
      let k = j + 1;
      while (k < input.length && /\s/.test(input[k])) k++;
      const afterComma = input.slice(k);
      isClosing = /^(?:["{\[\-0-9}\]]|(?:true|false|null)\b)/.test(afterComma);
    }

    if (isClosing) {
      out += '"';
      inString = false;
    } else {
      out += '\\"';
    }
  }

  return out;
}

export function cleanJsonBlock<T = Record<string, unknown>>(raw: string): T {
  let s = stripReasoningBlocks(String(raw || '').replace(/^\uFEFF/, ''));
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    s = fenced[1].trim();
  } else {
    // Handle unclosed opening code fence at start (e.g. truncated response)
    s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  }

  try {
    return JSON.parse(s) as T;
  } catch {
    // Continue to outer extraction + deterministic repair
  }

  const candidate = extractOuterJsonSlice(s);
  const attempts: string[] = [candidate];

  const escapedStrings = escapeRawControlCharsInJsonStrings(candidate);
  const noTrailing = stripTrailingCommasOutsideStrings(escapedStrings);
  attempts.push(noTrailing);
  attempts.push(balanceTruncatedJson(noTrailing));

  let lastErr: unknown = null;
  for (const attempt of attempts) {
    try {
      return JSON.parse(attempt) as T;
    } catch (err) {
      lastErr = err;
    }
  }

  // Strict last-resort fallback: escape unescaped inner '"' inside JSON string values
  const innerQuotesFixed = escapeUnescapedInnerQuotes(noTrailing);
  const lastResortAttempts = [innerQuotesFixed, balanceTruncatedJson(innerQuotesFixed)];
  for (const attempt of lastResortAttempts) {
    try {
      return JSON.parse(attempt) as T;
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof Error ? lastErr : new SyntaxError('Failed to parse JSON');
}

export function shouldPrependContinuationPrefill(
  text: string,
  pref: string,
  strictJson = false,
): boolean {
  const trimmedText = String(text || '').trim();
  const visiblePref = stripReasoningBlocks(String(pref || '')).trim();
  if (!visiblePref) return false;
  if (!trimmedText) return true;

  if (strictJson) {
    if (trimmedText.startsWith('{') || trimmedText.startsWith('[')) {
      return false;
    }
    try {
      const parsed = cleanJsonBlock(trimmedText);
      if (parsed && typeof parsed === 'object') {
        return false;
      }
    } catch {
      // Not valid standalone JSON yet; allow continuation prefill
    }
  }

  const sample = visiblePref.slice(0, Math.min(20, visiblePref.length)).toLowerCase();
  return !trimmedText.toLowerCase().startsWith(sample);
}

export function expandMacros(text: string, charName = 'Alin', userName = 'User'): string {
  return String(text || '')
    .replace(/\{\{\/\/[\s\S]*?\}\}/g, '')
    .replace(/\{\{char\}\}/gi, charName)
    .replace(/\{\{user\}\}/gi, userName)
    .trim();
}

export function resolvePresetSnapshot(input: SimulatedPresetInput): ResolvedPresetSnapshot {
  const promptById = new Map<string, RawPromptEntry>();
  for (const p of input.prompts || []) {
    if (p && p.identifier) promptById.set(p.identifier, p);
  }

  const orderList = Array.isArray(input.prompt_order) ? input.prompt_order : [];
  const findByCharId = (targetId: number | string) =>
    orderList.find((o) => o && String(o.character_id) === String(targetId) && Array.isArray(o.order) && o.order.length > 0);

  let chosen = findByCharId(100001);
  if (!chosen && input.characterId !== undefined && input.characterId !== null) {
    chosen = findByCharId(input.characterId);
  }
  if (!chosen) chosen = findByCharId(100000);
  if (!chosen) chosen = orderList.find((o) => o && Array.isArray(o.order) && o.order.length > 0);

  const activeOrder = chosen?.order || [];
  const orderSourceId = chosen ? chosen.character_id : null;

  const entries: ResolvedPromptEntry[] = [];
  const preChatMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];
  const postChatRelative: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];
  const postChatDepth: ResolvedPromptEntry[] = [];
  let disabledCount = 0;
  let totalChars = 0;

  const charName = input.characterName || 'Alin';
  const userName = input.userName || 'You';

  const processPrompt = (p: RawPromptEntry, enabledOverride: boolean | undefined, afterChat: boolean) => {
    if (!p || p.marker || MARKER_IDS.has(p.identifier)) return;
    const isEnabled = enabledOverride !== undefined ? enabledOverride !== false : p.enabled !== false;
    if (!isEnabled) {
      disabledCount++;
      return;
    }
    const content = expandMacros(p.content || '', charName, userName);
    if (!content) return;

    const role: 'system' | 'user' | 'assistant' =
      p.role === 'user' || p.role === 'assistant' || p.role === 'system' ? p.role : 'system';
    const isInChat = Number(p.injection_position) === 1;
    const injectionDepth = Number.isFinite(Number(p.injection_depth)) ? Number(p.injection_depth) : 4;
    const injectionOrder = Number.isFinite(Number(p.injection_order)) ? Number(p.injection_order) : 100;
    const placement: 'pre_chat' | 'depth' | 'post_chat' = isInChat ? 'depth' : afterChat ? 'post_chat' : 'pre_chat';

    totalChars += content.length;
    const entry: ResolvedPromptEntry = {
      identifier: p.identifier,
      name: String(p.name || p.identifier || 'Prompt').trim(),
      role,
      placement,
      injectionDepth: isInChat ? injectionDepth : null,
      injectionOrder,
      chars: content.length,
      content,
    };
    entries.push(entry);

    if (isInChat) postChatDepth.push(entry);
    else if (afterChat) postChatRelative.push({ role, content });
    else preChatMessages.push({ role, content });
  };

  if (activeOrder.length) {
    let seenChatHistory = false;
    for (const item of activeOrder) {
      if (!item || !item.identifier) continue;
      if (item.identifier === 'chatHistory') {
        seenChatHistory = true;
        continue;
      }
      if (MARKER_IDS.has(item.identifier)) continue;
      const p = promptById.get(item.identifier);
      if (!p) continue;
      processPrompt(p, item.enabled, seenChatHistory);
    }
  } else if (input.prompts.length) {
    for (const p of input.prompts) processPrompt(p, p.enabled, false);
  } else {
    for (const key of ['main_prompt', 'nsfw_prompt', 'jailbreak_prompt'] as const) {
      const content = expandMacros(input[key] || '', charName, userName);
      if (!content) continue;
      totalChars += content.length;
      const placement = key === 'jailbreak_prompt' ? 'post_chat' : 'pre_chat';
      entries.push({
        identifier: key,
        name: key,
        role: 'system',
        placement,
        injectionDepth: null,
        injectionOrder: 100,
        chars: content.length,
        content,
      });
      if (placement === 'post_chat') postChatRelative.push({ role: 'system', content });
      else preChatMessages.push({ role: 'system', content });
    }
  }

  postChatDepth.sort((a, b) => (b.injectionDepth ?? 0) - (a.injectionDepth ?? 0) || a.injectionOrder - b.injectionOrder);
  const postChatMessages = [
    ...postChatDepth.map((e) => ({ role: e.role, content: e.content })),
    ...postChatRelative,
  ];

  const effort = String(input.reasoningEffort || '').trim().toLowerCase();
  const hasReasoningEnabled =
    Boolean(input.showThoughts) ||
    (Boolean(effort) && effort !== 'none' && effort !== 'off' && effort !== 'disabled' && effort !== 'min');

  return {
    presetName: input.presetName || 'Active Preset',
    apiMode: input.apiMode || 'openai',
    orderSourceId,
    enabledCount: entries.length,
    disabledCount,
    totalChars,
    entries,
    preChatMessages,
    postChatMessages,
    hasReasoningEnabled,
  };
}

/**
 * Simulates the OLD v3.5.0 buggy resolver for side-by-side comparison in the Preset Simulator.
 */
export function resolveLegacyV35Preset(input: SimulatedPresetInput): {
  orderSourceId: number | string | null;
  enabledCount: number;
  truncatedChars: number;
  rawTotalChars: number;
  leakedDisabledTopLevel: boolean;
  unexpandedMacroCount: number;
} {
  const promptById = new Map<string, RawPromptEntry>();
  for (const p of input.prompts || []) {
    if (p && p.identifier) promptById.set(p.identifier, p);
  }
  const orderList = Array.isArray(input.prompt_order) ? input.prompt_order : [];
  // The exact v3.5.0 bug: single .find() matching 100001 || 100000 grabs 100000 first when earlier in array
  const chosen =
    orderList.find((o) => o && (o.character_id === 100001 || o.character_id === 100000)) || orderList[0] || null;
  const activeOrder = chosen?.order || [];
  const parts: string[] = [];

  for (const item of activeOrder) {
    const p = promptById.get(item.identifier);
    if (!p || p.marker || MARKER_IDS.has(p.identifier)) continue;
    if (item.enabled === false || (item.enabled === undefined && p.enabled === false)) continue;
    const txt = String(p.content || '').trim();
    if (txt) parts.push(txt);
  }

  let leakedDisabledTopLevel = false;
  for (const k of ['main_prompt', 'nsfw_prompt', 'jailbreak_prompt'] as const) {
    const val = String(input[k] || '').trim();
    if (val && !parts.includes(val)) {
      parts.push(val);
      leakedDisabledTopLevel = true;
    }
  }

  const joined = parts.join('\n\n');
  const sliced = joined.slice(0, 4000);
  const macroMatches = sliced.match(/\{\{[^}]+\}\}/g) || [];
  return {
    orderSourceId: chosen ? chosen.character_id : null,
    enabledCount: parts.length,
    truncatedChars: Math.max(0, joined.length - sliced.length),
    rawTotalChars: joined.length,
    leakedDisabledTopLevel,
    unexpandedMacroCount: macroMatches.length,
  };
}

export function buildDemoTauriPreset(): SimulatedPresetInput {
  const longStyleGuide = [
    'Write {{char}} in grounded, natural, conversational cadence with zero purple prose or melodramatic clichés.',
    'Keep internal monologue subtle and avoid repeating {{user}}\'s sentences verbatim.',
    'Honor every continuity fact established across the conversation and maintain authentic Malaysian-English casual phrasing whenever {{char}} relaxes.',
    ' '.repeat(10),
    ...Array.from(
      { length: 28 },
      (_, idx) =>
        `Preset Rule ${idx + 1}: Maintain strict character voice consistency for {{char}} when interacting with {{user}}, preserving realistic everyday pacing, grounded sensory details, and zero AI-isms.`,
    ),
  ].join('\n');

  return {
    presetName: 'Gemma 4 Roleplay Master (v2)',
    apiMode: 'openai',
    characterId: 4,
    characterName: 'Alin',
    userName: 'Syaheem',
    reasoningEffort: 'medium',
    showThoughts: true,
    main_prompt: 'LEGACY DEFAULT MAIN PROMPT THAT USER DISABLED IN 100001',
    jailbreak_prompt: 'DISABLED LEGACY JAILBREAK THAT SHOULD NOT RE-INJECT',
    prompts: [
      {
        identifier: 'main',
        name: 'Main System Prompt',
        role: 'system',
        enabled: true,
        content:
          '{{// Author note comment}}You are roleplaying as {{char}} interacting naturally with {{user}}. Obey every formatting and pacing constraint below.',
      },
      {
        identifier: 'style_rules',
        name: 'Voice & Anti-Slop Style Rules (Long)',
        role: 'system',
        enabled: true,
        content: longStyleGuide,
      },
      {
        identifier: 'nsfw',
        name: 'Legacy Auxiliary Prompt (Disabled)',
        role: 'system',
        enabled: false,
        content: 'DISABLED AUXILIARY PROMPT SHOULD NEVER RUN.',
      },
      {
        identifier: 'chatHistory',
        name: 'Chat History',
        marker: true,
        content: '',
      },
      {
        identifier: 'depth_voice',
        name: 'In-Chat Voice Anchor (Depth 1)',
        role: 'system',
        enabled: true,
        injection_position: 1,
        injection_depth: 1,
        injection_order: 100,
        content: 'Reminder for {{char}}: Stay concise, warm, and authentic to your current mood with {{user}}.',
      },
      {
        identifier: 'post_history_rules',
        name: 'Post-History Style Enforcer',
        role: 'system',
        enabled: true,
        content:
          'CRITICAL POST-HISTORY RULE: Never switch into generic stiff English or robotic narration. Follow {{char}}\'s exact voice and tone.',
      },
      {
        identifier: 'jailbreak',
        name: 'Legacy Jailbreak (Turned Off)',
        role: 'system',
        enabled: false,
        content: 'DISABLED LEGACY JAILBREAK THAT SHOULD NOT RE-INJECT',
      },
    ],
    // Notice 100000 appears BEFORE 100001 — just like real SillyTavern / TauriTavern presets!
    prompt_order: [
      {
        character_id: 100000,
        order: [
          { identifier: 'main', enabled: true },
          { identifier: 'nsfw', enabled: true },
          { identifier: 'chatHistory', enabled: true },
          { identifier: 'jailbreak', enabled: true },
        ],
      },
      {
        character_id: 100001,
        order: [
          { identifier: 'main', enabled: true },
          { identifier: 'style_rules', enabled: true },
          { identifier: 'nsfw', enabled: false },
          { identifier: 'chatHistory', enabled: true },
          { identifier: 'depth_voice', enabled: true },
          { identifier: 'post_history_rules', enabled: true },
          { identifier: 'jailbreak', enabled: false },
        ],
      },
    ],
    recentChat: [
      { role: 'user', content: 'Just grabbed iced latte from the corner cafe, you free later?' },
      { role: 'assistant', content: 'Wait seriously? Save me a sip lah, I am wrapping up my desk stuff now.' },
    ],
  };
}

export function parseUnifiedDiff(diffText: string): DiffLine[] {
  return String(diffText || '')
    .split('\n')
    .map((line) => {
      if (line.startsWith('@@')) return { type: 'hunk' as const, text: line };
      if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff ')) {
        return { type: 'meta' as const, text: line };
      }
      if (line.startsWith('+')) return { type: 'add' as const, text: line };
      if (line.startsWith('-')) return { type: 'del' as const, text: line };
      return { type: 'ctx' as const, text: line };
    });
}

// --- Per-Subsystem Connection Profile Routing & Token Cache Helpers (R4) ---

export interface NormalizedConnectionProfile {
  kind: 'profile' | 'modelTarget';
  id: string;
  name: string;
  mode: string;
  api: string;
  model: string;
  preset: string;
  secretId: string;
  apiUrl: string;
  customApiFormat: string;
  raw: Record<string, unknown>;
}

export interface SubsystemProfileResolution {
  mode: 'active' | 'dedicated';
  profile: NormalizedConnectionProfile | null;
  configuredId: string;
  selectedId: string;
}

export interface ProfileScopedPayloadResult {
  isTextCompletion: boolean;
  mode: 'tc' | 'cc';
  api: string;
  source: string;
  model: string;
  secretId: string;
  apiUrl: string;
  payload: Record<string, unknown>;
}

export interface ChatCompletionUsage {
  hasUsage: boolean;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cachedTokens: number;
  reasoningTokens: number;
}

const SOURCE_MODEL_FIELD_MAP: Record<string, string> = {
  custom: 'custom_model',
  openai: 'openai_model',
  openrouter: 'openrouter_model',
  makersuite: 'google_model',
  google: 'google_model',
  claude: 'claude_model',
  anthropic: 'claude_model',
  mistralai: 'mistralai_model',
  groq: 'groq_model',
  deepseek: 'deepseek_model',
  cohere: 'cohere_model',
  perplexity: 'perplexity_model',
  xai: 'xai_model',
  zai: 'zai_model',
  chutes: 'chutes_model',
  moonshot: 'moonshot_model',
  siliconflow: 'siliconflow_model',
  minimax: 'minimax_model',
  pollinations: 'pollinations_model',
  vertexai: 'vertexai_model',
  aimlapi: 'aimlapi_model',
  nanogpt: 'nanogpt_model',
  electronhub: 'electronhub_model',
  azure_openai: 'azure_openai_model',
  ai21: 'ai21_model',
  blockentropy: 'blockentropy_model',
};

const PROVIDER_ENDPOINT_FIELDS = [
  'zai_endpoint',
  'opencode_endpoint',
  'siliconflow_endpoint',
  'minimax_endpoint',
  'moonshot_endpoint',
  'pollinations_endpoint',
  'vertexai_region',
] as const;

function toEntriesList(collection: unknown): Record<string, unknown>[] {
  if (Array.isArray(collection)) {
    return collection.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'));
  }
  if (collection && typeof collection === 'object') {
    return Object.values(collection as Record<string, unknown>).filter(
      (x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'),
    );
  }
  return [];
}

function normalizeProfileEntry(
  raw: Record<string, unknown>,
  kind: 'profile' | 'modelTarget',
): NormalizedConnectionProfile | null {
  const id = String(raw.id || '').trim();
  if (!id) return null;
  const secretRef =
    raw.secretRef && typeof raw.secretRef === 'object' ? (raw.secretRef as Record<string, unknown>) : null;
  const secretId = String(raw['secret-id'] || raw.secretId || secretRef?.id || '').trim();
  const api = String(raw.api || raw.chatCompletionSource || '').trim();
  const model = String(raw.model || raw.selectedItem || '').trim();
  const name = String(raw.displayName || raw.name || id).trim();
  const mode = String(raw.mode || (kind === 'modelTarget' ? 'cc' : 'cc')).trim();
  const preset = String(raw.preset || '').trim();
  const apiUrl = String(raw['api-url'] || raw.custom_url || raw.apiUrl || '').trim();
  const customApiFormat = String(raw['custom-api-format'] || raw.customApiFormat || '').trim();

  return {
    kind,
    id,
    name,
    mode,
    api,
    model,
    preset,
    secretId,
    apiUrl,
    customApiFormat,
    raw,
  };
}

export function listAvailableConnectionProfiles(ctx: Record<string, any> | null | undefined): NormalizedConnectionProfile[] {
  const cm = ctx?.extensionSettings?.connectionManager;
  if (!cm || typeof cm !== 'object') return [];

  const result: NormalizedConnectionProfile[] = [];
  const seen = new Set<string>();

  for (const item of toEntriesList(cm.profiles)) {
    const isTarget = item.kind === 'tauritavern.modelTarget';
    const norm = normalizeProfileEntry(item, isTarget ? 'modelTarget' : 'profile');
    if (norm && !seen.has(norm.id)) {
      seen.add(norm.id);
      result.push(norm);
    }
  }

  for (const target of toEntriesList(cm.modelTargets)) {
    const norm = normalizeProfileEntry(target, 'modelTarget');
    if (norm && !seen.has(norm.id)) {
      seen.add(norm.id);
      result.push(norm);
    }
  }

  return result;
}

export function resolveSubsystemProfile(
  ctx: Record<string, any> | null | undefined,
  settings: Record<string, any> | null | undefined,
  subsystem: string,
): SubsystemProfileResolution {
  const configuredId = String(settings?.connectionProfiles?.[subsystem] || '').trim();
  const selectedId = String(ctx?.extensionSettings?.connectionManager?.selectedProfile || '').trim();

  if (!configuredId || configuredId === selectedId) {
    return { mode: 'active', profile: null, configuredId, selectedId };
  }

  const available = listAvailableConnectionProfiles(ctx);
  const found = available.find((p) => p.id === configuredId) || available.find((p) => p.name === configuredId) || null;
  if (!found) {
    return { mode: 'active', profile: null, configuredId, selectedId };
  }

  return { mode: 'dedicated', profile: found, configuredId, selectedId };
}

export function buildProfileScopedPayload(
  ctx: Record<string, any> | null | undefined,
  profileOrRaw: NormalizedConnectionProfile | Record<string, unknown> | null | undefined,
  messages: Array<{ role: string; content: unknown }>,
  opts: {
    maxTokens?: number;
    temperature?: number;
    stream?: boolean;
    imageInlining?: boolean;
    prompt?: string;
  } = {},
): ProfileScopedPayloadResult {
  const norm =
    profileOrRaw && 'raw' in profileOrRaw && typeof profileOrRaw.raw === 'object' && profileOrRaw.raw !== null
      ? (profileOrRaw as NormalizedConnectionProfile)
      : normalizeProfileEntry((profileOrRaw as Record<string, unknown>) || {}, 'profile');

  const raw = norm?.raw || ((profileOrRaw as Record<string, unknown>) || {});
  const api = norm?.api || String(raw.api || raw.chatCompletionSource || '');
  const modeRaw = norm?.mode || String(raw.mode || 'cc');
  const apiMapEntry = api && ctx?.CONNECT_API_MAP && typeof ctx.CONNECT_API_MAP === 'object' ? ctx.CONNECT_API_MAP[api] : null;

  const isTextCompletion =
    modeRaw === 'tc' ||
    apiMapEntry?.selected === 'textgenerationwebui' ||
    apiMapEntry?.type === 'tc';

  const source = String(apiMapEntry?.source || raw.chatCompletionSource || api || 'custom');
  const model = norm?.model || String(raw.model || raw.selectedItem || '');
  const secretRef =
    raw.secretRef && typeof raw.secretRef === 'object' ? (raw.secretRef as Record<string, unknown>) : null;
  const secretId = norm?.secretId || String(raw['secret-id'] || raw.secretId || secretRef?.id || '');
  const apiUrl = norm?.apiUrl || String(raw['api-url'] || raw.custom_url || raw.apiUrl || '');
  const customApiFormat =
    norm?.customApiFormat || String(raw['custom-api-format'] || raw.customApiFormat || '');
  const presetName = norm?.preset || String(raw.preset || '');

  const clonedMessages = Array.isArray(messages)
    ? messages.map((m) => ({
        role: m.role,
        content: Array.isArray(m.content) ? m.content.map((p) => (p && typeof p === 'object' ? { ...p } : p)) : m.content,
      }))
    : [];

  const payload: Record<string, unknown> = {
    stream: Boolean(opts.stream),
  };

  if (isTextCompletion) {
    payload.api_type = source;
    payload.prompt =
      typeof opts.prompt === 'string'
        ? opts.prompt
        : clonedMessages
            .map((m) => {
              const txt = typeof m.content === 'string' ? m.content : JSON.stringify(m.content);
              return `${m.role}: ${txt}`;
            })
            .join('\n\n');
    payload.messages = clonedMessages;
    if (apiUrl) payload.api_url = apiUrl;
  } else {
    payload.chat_completion_source = source;
    payload.messages = clonedMessages;
    if (apiUrl) payload.custom_url = apiUrl;
  }

  if (model) {
    payload.model = model;
    const sourceModelField = SOURCE_MODEL_FIELD_MAP[source] || `${source}_model`;
    payload[sourceModelField] = model;
  }
  if (secretId) payload.secret_id = secretId;
  if (customApiFormat) payload.custom_api_format = customApiFormat;
  if (typeof raw.proxy === 'string' && raw.proxy) payload.proxy = raw.proxy;

  for (const field of PROVIDER_ENDPOINT_FIELDS) {
    if (raw[field] !== undefined && raw[field] !== null && raw[field] !== '') {
      payload[field] = raw[field];
    }
  }

  // Non-destructively inspect named preset parameters without mutating ctx.chatCompletionSettings
  if (presetName) {
    try {
      const pm = typeof ctx?.getPresetManager === 'function' ? ctx.getPresetManager('openai') : null;
      const presetObj =
        typeof pm?.getCompletionPresetByName === 'function' ? pm.getCompletionPresetByName(presetName) : null;
      if (presetObj && typeof presetObj === 'object') {
        if (typeof presetObj.temperature === 'number') payload.temperature = presetObj.temperature;
        else if (typeof presetObj.temp_openai === 'number') payload.temperature = presetObj.temp_openai;
        if (typeof presetObj.top_p === 'number') payload.top_p = presetObj.top_p;
        if (typeof presetObj.top_k === 'number') payload.top_k = presetObj.top_k;
        if (typeof presetObj.frequency_penalty === 'number') payload.frequency_penalty = presetObj.frequency_penalty;
        if (typeof presetObj.presence_penalty === 'number') payload.presence_penalty = presetObj.presence_penalty;
        if (typeof presetObj.repetition_penalty === 'number') payload.repetition_penalty = presetObj.repetition_penalty;
        if (opts.maxTokens === undefined) {
          const pMax = Number(presetObj.openai_max_tokens ?? presetObj.max_tokens);
          if (Number.isFinite(pMax) && pMax > 0) payload.max_tokens = pMax;
        }
      }
    } catch {
      // Ignore preset lookup errors in isolated contexts
    }
  }

  if (typeof opts.maxTokens === 'number' && Number.isFinite(opts.maxTokens) && opts.maxTokens > 0) {
    payload.max_tokens = Math.round(opts.maxTokens);
  }
  if (typeof opts.temperature === 'number' && Number.isFinite(opts.temperature)) {
    payload.temperature = opts.temperature;
  }
  if (typeof opts.imageInlining === 'boolean') {
    payload.image_inlining = opts.imageInlining;
  }

  return {
    isTextCompletion,
    mode: isTextCompletion ? 'tc' : 'cc',
    api,
    source,
    model,
    secretId,
    apiUrl,
    payload,
  };
}

export function extractChatCompletionUsage(rawResponse: unknown): ChatCompletionUsage {
  const obj = rawResponse && typeof rawResponse === 'object' ? (rawResponse as Record<string, any>) : null;
  const usage = obj?.usage || obj?.data?.usage || null;
  if (!usage || typeof usage !== 'object') {
    return {
      hasUsage: false,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      cachedTokens: 0,
      reasoningTokens: 0,
    };
  }
  const num = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };
  const promptTokens = num(usage.prompt_tokens ?? usage.input_tokens);
  const completionTokens = num(usage.completion_tokens ?? usage.output_tokens);
  const totalTokens = num(usage.total_tokens) || promptTokens + completionTokens;
  const cachedTokens = num(
    usage.prompt_tokens_details?.cached_tokens ?? usage.cached_tokens ?? usage.cache_read_input_tokens,
  );
  const reasoningTokens = num(usage.completion_tokens_details?.reasoning_tokens ?? usage.reasoning_tokens);

  return {
    hasUsage: true,
    promptTokens,
    completionTokens,
    totalTokens,
    cachedTokens,
    reasoningTokens,
  };
}
