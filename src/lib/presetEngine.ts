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
  let s = String(raw || '');
  s = s.replace(/<(think|thinking|thought|reasoning)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  s = s.replace(/<\|thought>[\s\S]*?(?:<\/\|thought>|<thought\|>)/gi, '');
  s = s.replace(/<\|channel>\s*thought[\s\S]*?<channel\|>/gi, '');
  s = s.replace(/^[\s\S]*?(?:<\/(think|thinking|thought|reasoning)>|<\/\|thought>|<thought\|>|<channel\|>)/i, '');
  s = s.replace(/^\s*(?:<(think|thinking|thought|reasoning)\b[^>]*>|<\|thought>|<\|channel>\s*thought)[\s\S]*$/gi, '');
  return s.trim();
}

export function cleanJsonBlock<T = Record<string, unknown>>(raw: string): T {
  let s = stripReasoningBlocks(raw);
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) s = fenced[1].trim();
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start >= 0 && end > start) s = s.slice(start, end + 1);
  return JSON.parse(s) as T;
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
