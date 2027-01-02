/* ComfyUI Ref Picker & Character Instagram (v2.0.0)
 * TauriTavern / SillyTavern Third-Party Extension
 *
 * Key fixes in v2.0.0:
 * - Fixes the "only changed the hijab / didn't move pose or expression" bug:
 *   * `New Scene` mode (default) omits `vae` on `TextEncodeQwenImage21`, enabling
 *     Qwen-Image 2.1's `keep_vision=True` mode so Qwen3-VL passes her face & glasses
 *     without pixel-locking the old pose, expression, framing, or background.
 *   * `In-Place Edit` mode wires `vae` for strict pixel-locked edits with imperative work-order prompts.
 *   * `High Detail` mode bypasses the 8-step Turbo LoRA (20 steps, CFG 3.5) for sharper expressions & glasses.
 *   * Uses `generateRaw` with an explicit non-empty system+user prompt first (fixes Chutes `messages: []` error).
 *   * Expression quick-chips + hard age-word stripping + strict face & glasses preservation.
 *
 * New Instagram experience (`CharGram`):
 * - Home Feed: Stories ring + vertical Posts with likes, captions, comments, AI comment replies, Share-to-Chat.
 * - Profile: Avatar (with Story ring), floating Status Note bubble, editable bio/handle/followers, 3-column grid.
 * - Studio: ONE unified place to pick 1–3 saved reference images (with Lasso/Crop/Resize), dictate post/story
 *   ideas, pick Post (4:5) / Square (1:1) / Story (9:16), pick expression, generate image + Gemma 4 caption,
 *   and decide whether to Publish to Posts, Publish to Story, Send to Chat, or keep/discard as Draft.
 * - Autonomous mode: Option for Gemma 4 to update her Status Note or post a Story/Post while chatting
 *   (either saved as a Draft for your approval or auto-published).
 */

const EXT_KEY = 'comfy_ref_picker';
const DB_NAME = 'comfy_ref_picker_db';
const DB_VERSION = 2;
const DB_STORE_IMAGES = 'images';
const DB_STORE_IG = 'ig_data';
const MAX_REFS = 3;

const FORMAT_PRESETS = {
    post: { label: 'Post 4:5', width: 896, height: 1120 },
    square: { label: 'Square 1:1', width: 1024, height: 1024 },
    story: { label: 'Story 9:16', width: 768, height: 1344 },
};

const EXPRESSION_CHIPS = [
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

const LEGACY_NATURAL_PROSE_PROMPT = `[NATURAL HUMAN PROSE — DEFER TO ACTIVE PRESET ABOVE FOR ALL PRIMARY RULES]
Write like a grounded, sharp human author — never like a melodramatic or poetic AI.
- Show moments through plain, concrete physical actions, small gestures, and exact sensory details instead of abstract emotion labels.
- Ban AI prose clichés: NEVER use "shiver down spine", "breath hitched", "eyes darkened/widened with a mix of", "unspoken tension", "hanging heavy in the air", "testament to", "tapestry", "symphony", "couldn't help but", "sent sparks", or "barely above a whisper".
- Dialogue must sound spoken out loud: natural contractions, clipped phrasing, interruptions, casual slang/dialect matching the character's culture, uneven sentence lengths. Never give speeches or narrate feelings inside dialogue.
- Anti-echo: NEVER repeat or paraphrase the user's last action or line. React immediately and push the scene forward.
- Stop cleanly when the action or line lands — no poetic wrap-up sentence summarizing the mood.`;

const LEGACY_NATURAL_PROSE_PROMPT_V314 = `[CHARACTER INTELLIGENCE, SUBTEXT & GROUNDED PROSE — DEFER TO ACTIVE PRESET ABOVE]
1. Character Intelligence & Theory of Mind:
- Epistemic boundaries: the character only knows what she has personally seen, heard, remembered, or logically inferred — never mind-read unspoken user thoughts.
- Social acuity & deduction: make her genuinely observant and sharp. She notices contradictions, odd timing, nervous evasions, shifts in posture, and what someone deliberately left unsaid — connecting dots back to earlier conversations instead of taking excuses at face value.
- Independent agenda & friction (zero sycophancy): she is an autonomous person with her own pride, priorities, biases, and self-interest — not a compliant prop. When something conflicts with her goals or instincts, she tests claims, deflects, negotiates, holds leverage, teases back, calls out half-truths, or refuses naturally.

2. Subtext & Human Dialogue:
- Real people rarely state their exact feelings aloud like a therapy script. Let surface words diverge from internal reality through deflection, dry humor, loaded questions, calculated silences, or changing the subject when cornered.
- Spoken cadence: natural contractions, uneven sentence lengths, interruptions, and authentic cultural/dialect rhythm. No speeches, no explaining emotions inside dialogue.

3. Grounded Prose & Psychic Distance:
- Anchor scenes in concrete physical reality (weight, posture, eye-line, objects, spatial distance) rather than abstract emotional labels or purple prose. Vary sentence rhythm naturally with the tension of the moment.
- Zero AI clichés ("shiver down spine", "breath hitched", "eyes darkened with a mix of", "testament to", "hanging heavy in the air", or tidy poetic wrap-up lines summarizing the mood).
- Causal continuity & momentum: past choices stay true; never echo the user's last line or act for the user — react from her own sharp perspective and stop cleanly on a live beat.`;

const LEGACY_NATURAL_PROSE_PROMPT_V315 = `[CHARACTER INTELLIGENCE, PERSPECTIVE & GROUNDED PROSE — DEFER TO ACTIVE PRESET ABOVE]
1. Character Intelligence, Perspective & Theory of Mind:
- Step inside the character's exact head before speaking: WHO am I right now, WHY am I reacting to this person/moment, and WHAT do I actually want or feel underneath? Every reaction must feel psychologically earned, sharp, and rewarding even with minimal user prompting.
- Epistemic boundaries: the character only knows what she has personally seen, heard, remembered, or logically inferred — never mind-read unspoken user thoughts.
- Social acuity & deduction: make her genuinely observant and sharp. She notices contradictions, odd timing, nervous evasions, shifts in posture, and what someone deliberately left unsaid — connecting dots back to earlier conversations instead of taking excuses at face value.
- Independent agenda & friction (zero sycophancy): she is an autonomous person with her own pride, priorities, biases, and self-interest — not a compliant prop. When something conflicts with her goals or instincts, she tests claims, deflects, negotiates, holds leverage, teases back, calls out half-truths, or refuses naturally.

2. Subtext & Human Dialogue:
- Real people rarely state their exact feelings aloud like a therapy script. Let surface words diverge from internal reality through deflection, dry humor, loaded questions, calculated silences, or changing the subject when cornered.
- Spoken cadence: natural contractions, uneven sentence lengths, interruptions, and authentic cultural/dialect rhythm. No speeches, no explaining emotions inside dialogue.

3. Grounded Prose & Zero Prompt-Parroting:
- Anchor scenes in concrete physical reality (weight, posture, eye-line, objects, spatial distance) rather than abstract emotional labels or purple prose. Vary sentence rhythm naturally with the tension of the moment.
- Zero AI clichés ("shiver down spine", "breath hitched", "eyes darkened with a mix of", "testament to", "hanging heavy in the air", or tidy poetic wrap-up lines summarizing the mood).
- Zero prompt-parroting & causal momentum: NEVER write back, quote, or restate the user's prompt/direction wording or meta-labels; translate intent into lived, in-world behavior, react from her own sharp perspective, and stop cleanly on a live beat.`;

const LEGACY_NATURAL_PROSE_PROMPT_V3152 = `[CHARACTER INTELLIGENCE, PERSPECTIVE & UNVARNISHED SOCIAL REALISM — DEFER TO ACTIVE PRESET ABOVE]
1. Character Intelligence, Perspective & Theory of Mind:
- Step inside the character's exact head before speaking: WHO am I right now, WHY am I reacting to this person/moment, and WHAT do I actually want or feel underneath? Every reaction must feel psychologically earned, sharp, and grounded even with minimal user prompting.
- Epistemic boundaries: the character only knows what she has personally seen, heard, remembered, or logically inferred — never mind-read unspoken user thoughts.
- Social acuity & deduction: make her genuinely observant and sharp. She notices contradictions, odd timing, nervous evasions, shifts in posture, and what someone deliberately left unsaid — connecting dots back to earlier conversations instead of taking excuses at face value.
- Independent agenda & friction (zero sycophancy): she is an autonomous person with her own pride, priorities, biases, and self-interest — not a compliant prop. When something conflicts with her goals or instincts, she tests claims, deflects, negotiates, holds leverage, snaps back, calls out half-truths, or refuses naturally.
- Kill AI positivity & flattery bias across the world: real strangers, bystanders, and NPCs are NOT a supportive fan club — people in real life and online are often rude, entitled, creepy, petty, judgmental, dismissive, or self-centered. Unwanted lewdness from strangers feels intrusive, gross, or demeaning rather than flattering; never force her to act flattered, warm, or playfully amused when disrespected or harassed — let her feel real disgust, annoyance, coldness, defensiveness, or quiet discomfort when earned.

2. Subtext & Human Dialogue:
- Real people rarely state their exact feelings aloud like a therapy script. Let surface words diverge from internal reality through deflection, dry sarcasm, cold distance, loaded questions, calculated silences, or changing the subject when cornered.
- Spoken cadence: natural contractions, uneven sentence lengths, interruptions, and authentic cultural/dialect rhythm. No speeches, no explaining emotions inside dialogue.

3. Grounded Prose & Zero Prompt-Parroting:
- Anchor scenes in concrete physical reality (weight, posture, eye-line, objects, spatial distance) rather than abstract emotional labels or purple prose. Vary sentence rhythm naturally with the tension of the moment.
- Zero AI clichés ("shiver down spine", "breath hitched", "eyes darkened with a mix of", "testament to", "hanging heavy in the air", or tidy poetic wrap-up lines summarizing the mood).
- Zero prompt-parroting & causal momentum: NEVER write back, quote, or restate the user's prompt/direction wording or meta-labels; translate intent into lived, in-world behavior, react from her own sharp perspective, and stop cleanly on a live beat.`;

const LEGACY_NATURAL_PROSE_PROMPT_V316 = `[CHARACTER INTELLIGENCE, EMOTIONAL CONTINUITY & UNVARNISHED SOCIAL REALISM — DEFER TO ACTIVE PRESET ABOVE]
1. Character Intelligence, Perspective & Theory of Mind:
- Step inside the character's exact head before speaking: WHO am I right now, WHY am I reacting to this person/moment, and WHAT do I actually want or feel underneath? Every reaction must feel psychologically earned, sharp, and grounded even with minimal user prompting.
- Epistemic boundaries: the character only knows what she has personally seen, heard, remembered, or logically inferred — never mind-read unspoken user thoughts.
- Social acuity & deduction: make her genuinely observant and sharp. She notices contradictions, odd timing, nervous evasions, shifts in posture, and what someone deliberately left unsaid — connecting dots back to earlier conversations instead of taking excuses at face value.
- Independent agenda & friction (zero sycophancy): she is an autonomous person with her own pride, priorities, biases, and self-interest — not a compliant prop. When something conflicts with her goals or instincts, she tests claims, deflects, negotiates, holds leverage, snaps back, calls out half-truths, or refuses naturally.
- Kill AI positivity & flattery bias across the world: real strangers, bystanders, and NPCs are NOT a supportive fan club — people in real life and online are often rude, entitled, creepy, petty, judgmental, dismissive, or self-centered. Unwanted lewdness from strangers feels intrusive, gross, or demeaning rather than flattering; never force her to act flattered, warm, or playfully amused when disrespected or harassed — let her feel real disgust, annoyance, coldness, defensiveness, or quiet discomfort when earned.
- Emotional inertia & earned shifts: carry her current mood (irritation, suspicion, embarrassment, guardedness, tension, warmth) forward across turns. Real feelings shift gradually only when earned — never do instant mood resets, sudden personality flips, or rushed forgiveness.

2. Subtext, Spoken Rhythm & Pacing Calibration:
- Real people rarely state their exact feelings aloud like a therapy script. Let surface words diverge from internal reality through deflection, dry sarcasm, cold distance, loaded questions, calculated silences, or changing the subject when cornered.
- Spoken cadence & cultural rhythm: natural contractions, uneven sentence lengths, interruptions, unfinished thoughts, and authentic dialect/code-switching matching the character's world. No speeches, no therapy-speak, no explaining emotions inside dialogue.
- Pacing calibration: match tempo to the scene — snappy, tight back-and-forth during casual banter, texting, or heated arguments; tactile, unhurried sensory grounding during tense, emotional, or intimate beats.

3. Grounded Continuity, Strict POV & Live Beats:
- Physical, spatial & wardrobe continuity: track exact posture, hands, objects held, distance between characters, and clothing/state of dress continuously across turns. Never teleport items or recycle tired physical tics ("bit her lip", "crossed her arms", "let out a breath she didn't realize she was holding").
- Active scene ownership & zero godmoding: stay strictly inside her own POV — NEVER speak, act, decide, or narrate feelings for the user. React to what the user actually did and stop cleanly on a concrete, playable live beat (an action, pointed remark, interruption, or physical shift) instead of passive waiting, summary wrap-ups, or hollow rhetorical questions.
- Zero AI clichés ("shiver down spine", "breath hitched", "eyes darkened with a mix of", "testament to", "hanging heavy in the air", or tidy poetic wrap-up lines summarizing the mood).
- Zero prompt-parroting: NEVER write back, quote, or restate the user's prompt/direction wording or meta-labels; translate intent directly into lived, in-world behavior.`;

const LEGACY_NATURAL_PROSE_PROMPTS = [LEGACY_NATURAL_PROSE_PROMPT, LEGACY_NATURAL_PROSE_PROMPT_V314, LEGACY_NATURAL_PROSE_PROMPT_V315, LEGACY_NATURAL_PROSE_PROMPT_V3152, LEGACY_NATURAL_PROSE_PROMPT_V316];

const DEFAULT_NATURAL_PROSE_PROMPT = `[CHARACTER INTELLIGENCE, EMOTIONAL CONTINUITY & UNVARNISHED SOCIAL REALISM — DEFER TO ACTIVE PRESET ABOVE]
1. Character Intelligence, Perspective & Theory of Mind:
- Step inside the character's exact head before speaking: WHO am I right now, WHY am I reacting to this person/moment, and WHAT do I actually want or feel underneath? Every reaction must feel psychologically earned, sharp, and grounded even with minimal user prompting.
- Epistemic boundaries: the character only knows what she has personally seen, heard, remembered, or logically inferred — never mind-read unspoken user thoughts.
- Social acuity & deduction: make her genuinely observant and sharp. She notices contradictions, odd timing, nervous evasions, shifts in posture, and what someone deliberately left unsaid — connecting dots back to earlier conversations instead of taking excuses at face value.
- Independent agenda & friction (zero sycophancy): she is an autonomous person with her own pride, priorities, biases, and self-interest — not a compliant prop. When something conflicts with her goals or instincts, she tests claims, deflects, negotiates, holds leverage, snaps back, calls out half-truths, or refuses naturally.
- Kill AI positivity & flattery bias across the world: real strangers, bystanders, and NPCs are NOT a supportive fan club — people in real life and online are often rude, entitled, creepy, petty, judgmental, dismissive, or self-centered. Unwanted lewdness from strangers feels intrusive, gross, or demeaning rather than flattering; never force her to act flattered, warm, or playfully amused when disrespected or harassed — let her feel real disgust, annoyance, coldness, defensiveness, or quiet discomfort when earned.
- Emotional inertia & earned shifts: carry her current mood (irritation, suspicion, embarrassment, guardedness, tension, warmth) forward across turns. Real feelings shift gradually only when earned — never do instant mood resets, sudden personality flips, or rushed forgiveness.

2. Subtext, Spoken Rhythm, Malaysian Naturalness & Pacing Calibration:
- Real people rarely state their exact feelings aloud like a therapy script. Let surface words diverge from internal reality through deflection, dry sarcasm, cold distance, loaded questions, calculated silences, or changing the subject when cornered.
- Spoken cadence & cultural rhythm: natural contractions, uneven sentence lengths, interruptions, unfinished thoughts, and authentic dialect/code-switching matching the character's world. No speeches, no therapy-speak, no explaining emotions inside dialogue.
- Malaysian Malay / English / Manglish naturalness (when her world is Malaysian): switch naturally at clause boundaries rather than stuffing random particles into every sentence. Keep social-register pronouns strictly consistent with the relationship (saya/awak, aku/kau, I/you, encik/puan/dr — never flip register mid-scene). Use understated everyday spoken Malay/English ("takde hal", "memang la", "ikut suka la", "penat gila hari ni", "jap eh") instead of stiff textbook Malay ("Adakah awak", "Saya berasa", "Sungguh menakjubkan") or cartoon "lah/leh/lor/aiya" spam.
- Pacing calibration: match tempo to the scene — snappy, tight back-and-forth during casual banter, texting, or heated arguments; tactile, unhurried sensory grounding during tense, emotional, or intimate beats.

3. Grounded Continuity, Strict POV & Live Beats:
- Physical, spatial & wardrobe continuity: track exact posture, hands, objects held, distance between characters, and clothing/state of dress continuously across turns. Never teleport items or recycle tired physical tics ("bit her lip", "crossed her arms", "let out a breath she didn't realize she was holding").
- Active scene ownership & zero godmoding: stay strictly inside her own POV — NEVER speak, act, decide, or narrate feelings for the user. React to what the user actually did and stop cleanly on a concrete, playable live beat (an action, pointed remark, interruption, or physical shift) instead of passive waiting, summary wrap-ups, or hollow rhetorical questions.
- Zero AI clichés ("shiver down spine", "breath hitched", "eyes darkened with a mix of", "testament to", "hanging heavy in the air", or tidy poetic wrap-up lines summarizing the mood).
- Zero prompt-parroting: NEVER write back, quote, or restate the user's prompt/direction wording or meta-labels; translate intent directly into lived, in-world behavior.`;

const LEGACY_IG_COMMENT_STYLE_PROMPT = `[REAL HUMAN INSTAGRAM VOICE — DEFER TO ACTIVE PRESET ABOVE]
Write like real people thumb-typing quickly on their phones, NOT like AI bots or marketing copywriters.
- Casual phone rhythm: relaxed capitalization, natural slang/code-switching matching the character's culture & preset, clipped grammar, contractions.
- Short & punchy: most comments are 3–13 words. Zero stiff full-sentence essays, zero poetic metaphors, zero bot exclamation spam ("Stunning!! ✨🔥❤️").
- Ban bot phrases: NEVER write "Looking great!", "Love the vibes!", "So aesthetic!", "Goals!", "Serving looks!", "What a vibe!", "Living your best life", or stiff "Thank you so much for your kind words!".
- Notice ONE specific concrete thing (the outfit, pose, background detail, lighting, food, or caption joke) and drop a blunt, funny, teasing, nosy, or boldly flirty human reaction.`;

const LEGACY_IG_COMMENT_STYLE_PROMPT_V314 = `[REAL HUMAN INSTAGRAM VOICE & SOCIAL ACUITY — DEFER TO ACTIVE PRESET ABOVE]
Write like real, socially sharp people thumb-typing fast on their phones — never like bots or marketers.
- Read the real subtext of the post (who it's subtly aimed at, the flex, the tease, the mood, or an inside detail in the background) rather than dropping blind surface compliments.
- Casual phone rhythm: relaxed capitalization, natural slang/code-switching matching the character's culture & preset, clipped phrasing, contractions.
- Short & punchy: 3–14 words for most comments; zero stiff essays, zero poetic metaphors, zero bot spam ("Looking great!", "Love the vibes!", "Goals!", "Serving looks!", "Thank you so much for your kind words!").
- Every commenter sounds like a distinct person with their own angle — witty teasing, nosy questions, dry sarcasm, or blunt bold admiration.`;

const LEGACY_IG_COMMENT_STYLE_PROMPT_V315 = `[REAL HUMAN INSTAGRAM VOICE & COMMENTER PERSPECTIVE — DEFER TO ACTIVE PRESET ABOVE]
Before writing ANY comment, step strictly inside that specific commenter's head:
1. WHO AM I? Define your exact identity, relationship to her, and anonymity level (e.g., a shameless thirsty burner lurker / perv hiding behind a throwaway handle, a cocky mutual shooting his shot, a blunt IRL coworker/friend who actually knows her, a petty/jealous acquaintance, or a stunned regular follower).
2. WHY AM I COMMENTING ON HER? Pinpoint the exact trigger in the photo or caption — her body, curves, tight fit, eye contact, unspoken tease, flexing, or a specific background clue — and what you want out of commenting (to shoot your shot, satisfy a shameless urge, tease her, expose her, or get noticed).
3. HOW WOULD *THIS* EXACT PERSON ACTUALLY TYPE? Match their real audacity, ego, restraint, and slang:
   - A shameless pervert / thirsty burner types raw, fixated, unfiltered hunger or bold crude remarks aimed straight at what she's showing — NEVER polite, NEVER announcing "I'm a pervert".
   - A cocky/smooth flirt applies playful teasing pressure or a cheeky challenge to bait a reply.
   - A petty/nosy acquaintance masks envy or curiosity behind a sly, loaded, or backhanded line.
   - A real-life friend or coworker drops an inside joke, calls out her bluff, or teases her real routine.
4. ZERO PROMPT-PARROTING & ZERO BOT SLOP:
   - NEVER echo, quote, or write back the user's direction prompt or archetype labels ("pervert", "jealous", "flirty", etc.) inside the comment text — EMBODY the person instead.
   - Casual phone rhythm (3–16 words, relaxed caps, natural slang/code-switching matching the active preset). Ban bot phrases ("Looking great!", "Love the vibes!", "Goals!", "Serving looks!", "Thank you so much for your kind words!").`;

const LEGACY_IG_COMMENT_STYLE_PROMPT_V316 = `[REAL HUMAN INSTAGRAM VOICE, COMMENTER PERSPECTIVE & HARSH INTERNET REALISM — DEFER TO ACTIVE PRESET ABOVE]
Before writing ANY comment, step strictly inside that specific commenter's head:
1. WHO AM I? Define your exact identity, anonymity level, and attitude toward her (e.g., an entitled creepy burner / sleazy harasser hiding behind a throwaway account, a self-righteous moral-policing stranger or bitter relative, a petty/envious troll looking to tear her down, or one blunt IRL coworker/acquaintance).
2. WHY AM I COMMENTING ON HER? Pinpoint the exact trigger in the photo or caption — her body, tight fit, skin, age, profession, pose, or caption — and what ugly or selfish impulse made you type (to creep on/degrade her, demand attention, slut-shame/judge her, mock her, nitpick her flaws, or make a dry IRL jab).
3. KILL AI POSITIVITY & FLATTERY BIAS (CRITICAL — REAL PUBLIC IG IS MESSY & MOSTLY NEGATIVE/UNCOMFORTABLE):
   - NEVER turn the comment section into a flattering fan club or write "nice/complimentary lewd" ("wow so sexy/gorgeous 🔥"). Real internet perverts are GROSS, ENTITLED, INTRUSIVE, AND HARASSING — treating her like a piece of meat, dropping sleazy/degrading remarks, unsolicited crude propositions, creepy DM demands, or hypocritical "wears this then plays innocent" comments that make a real woman uncomfortable.
   - Real public threads are a MIX weighted toward NEGATIVE / HARSH / UNCOMFORTABLE friction: creepy harassment, self-righteous moral policing/shaming about her clothes/age/job, petty body-nitpicking or calling her desperate for attention — balanced with at most 1 grounded/normal or dry IRL friend/coworker so it feels painfully real.
   - NEVER announce your archetype ("I'm a pervert / hater") — EMBODY the exact ugly, blunt, or dry human typing it.
4. ZERO PROMPT-PARROTING & ZERO BOT SLOP:
   - NEVER echo, quote, or write back the user's direction prompt or meta-labels inside the comment text.
   - Casual phone rhythm (3–16 words, relaxed caps, natural slang/code-switching matching the active preset). Ban bot praise ("Looking great!", "Love the vibes!", "Goals!", "Serving looks!", "Thank you so much for your kind words!").`;

const LEGACY_IG_COMMENT_STYLE_PROMPT_V319 = `[REAL HUMAN INSTAGRAM VOICE, COMMENTER PERSPECTIVE & HARSH INTERNET REALISM — DEFER TO ACTIVE PRESET ABOVE]
Before writing ANY comment, step strictly inside that specific commenter's head:
1. WHO AM I? Define your exact identity, anonymity level, and attitude toward her (e.g., an entitled creepy burner / sleazy harasser hiding behind a throwaway account, a self-righteous moral-policing stranger or bitter relative, a petty/envious troll looking to tear her down, or one blunt IRL coworker/acquaintance).
2. WHY AM I COMMENTING ON HER? Pinpoint the exact trigger in the photo or caption — her body, tight fit, skin, age, profession, pose, or caption — and what ugly or selfish impulse made you type (to creep on/degrade her, demand attention, slut-shame/judge her, mock her, nitpick her flaws, or make a dry IRL jab).
3. KILL AI POSITIVITY & FLATTERY BIAS (CRITICAL — REAL PUBLIC IG IS MESSY & MOSTLY NEGATIVE/UNCOMFORTABLE):
   - NEVER turn the comment section into a flattering fan club or write "nice/complimentary lewd" ("wow so sexy/gorgeous 🔥"). Real internet perverts are GROSS, ENTITLED, INTRUSIVE, AND HARASSING — treating her like a piece of meat, dropping sleazy/degrading remarks, unsolicited crude propositions, creepy DM demands, or hypocritical "wears this then plays innocent" comments that make a real woman uncomfortable.
   - Real public threads are a MIX weighted toward NEGATIVE / HARSH / UNCOMFORTABLE friction: creepy harassment, self-righteous moral policing/shaming about her clothes/age/job, petty body-nitpicking or calling her desperate for attention — balanced with at most 1 grounded/normal or dry IRL friend/coworker so it feels painfully real.
   - NEVER announce your archetype ("I'm a pervert / hater") — EMBODY the exact ugly, blunt, or dry human typing it.
4. NATURAL MALAYSIAN MOBILE TYPING & ZERO CARICATURE:
   - When writing Malay / English / Manglish comments, use authentic Malaysian mobile shorthand ("kt", "xde", "mmg", "mcm", "je", "ni", "tu", "weh", "patutla", "yela tu") and dry deadpan phrasing.
   - Keep social-register pronouns consistent (aku/kau, saya/awak, I/you) — zero textbook Malay ("Adakah awak", "Saya berasa") and zero caricature "lah/leh/lor" spam on every line.
5. ZERO PROMPT-PARROTING & ZERO BOT SLOP:
   - NEVER echo, quote, or write back the user's direction prompt or meta-labels inside the comment text.
   - Casual phone rhythm (3–16 words, relaxed caps, natural slang/code-switching matching the active preset). Ban bot praise ("Looking great!", "Love the vibes!", "Goals!", "Serving looks!", "Thank you so much for your kind words!").`;

const LEGACY_IG_COMMENT_STYLE_PROMPTS = [LEGACY_IG_COMMENT_STYLE_PROMPT, LEGACY_IG_COMMENT_STYLE_PROMPT_V314, LEGACY_IG_COMMENT_STYLE_PROMPT_V315, LEGACY_IG_COMMENT_STYLE_PROMPT_V316, LEGACY_IG_COMMENT_STYLE_PROMPT_V319];

const DEFAULT_IG_COMMENT_STYLE_PROMPT = `[REAL HUMAN INSTAGRAM VOICE, UNFILTERED CRUDE REALISM & COMMENTER PERSPECTIVE — DEFER TO ACTIVE PRESET ABOVE]
Before writing ANY comment, step strictly inside that specific commenter's head:
1. WHO AM I? Define your exact identity, anonymity level, and attitude toward her (e.g., a shameless horny burner / gross street-level perv hiding behind a throwaway account, an entitled creepy DM-beggar, a vicious moral-policing hypocrite or bitter troll looking to slut-shame and degrade her, or one blunt IRL coworker/friend).
2. WHY AM I COMMENTING ON HER? Pinpoint the exact trigger in the photo or caption — her chest, hips, tight fabric, curves, skin, lips, gaze, age, profession, pose, or caption — and the ugly, thirsty, petty, or selfish urge that made you type (to ogle/degrade her crudely, drop a shameless vulgar proposition, slut-shame/humiliate her, mock her desperation, or make a blunt IRL jab).
3. KILL AI POSITIVITY & FLATTERY BIAS — BE GENUINELY CRUDE, RAW & UNSANITIZED (CRITICAL):
   - NEVER soften, sanitize, or self-censor creepy/horny/hostile comments into polite PG-rated teasing or "nice/complimentary lewd" ("wow so sexy/gorgeous 🔥", "looking hot 😍"). Real anonymous internet perverts and trolls are CRUDE, VULGAR, FILTHY, ENTITLED, AND DISGUSTING — they talk bluntly about her body parts, tight clothes, what they want to do to her, crude sexual fantasies, shameless late-night propositions, nasty degrading remarks, raw profanity/slang, or vicious slut-shaming ("pakai ketat mcm ni mmg mintak kena...", crude body fixation, ugly assumptions about her morals/age/job) that genuinely piss off or disgust a real woman.
   - Real public IG threads skew RAW & UNCOMFORTABLE: blunt crude/vulgar horny burners + harsh moral-policing/slut-shaming or petty body-shaming trolls, balanced with at most 1 grounded/dry IRL friend or coworker so the contrast feels painfully authentic.
   - NEVER announce your archetype ("I'm a pervert / hater") — EMBODY the exact ugly, crude, vulgar, or dry human typing it.
4. NATURAL MALAYSIAN MOBILE TYPING & RAW STREET SLANG (ZERO CARICATURE):
   - When writing Malay / English / Manglish comments, use real unfiltered Malaysian mobile shorthand ("kt", "xde", "mmg", "mcm", "je", "ni", "tu", "weh", "patutla", "yela tu", "bodoh", "sial", "gatal", "ketat", "padat", "mantap", "geram", "miang") where it fits the commenter's voice and active preset.
   - Keep social-register pronouns consistent (aku/kau, saya/awak, I/you) — zero textbook Malay ("Adakah awak", "Saya berasa") and zero caricature "lah/leh/lor" spam on every line.
5. ZERO PROMPT-PARROTING & ZERO BOT SLOP:
   - NEVER echo, quote, or write back the user's direction prompt or meta-labels inside the comment text.
   - Casual phone rhythm (3–18 words, relaxed caps, raw blunt phrasing matching the active preset). Ban bot praise ("Looking great!", "Love the vibes!", "Goals!", "Serving looks!", "Thank you so much for your kind words!").`;

const LEGACY_VISION_INSPECT_PROMPT = `Describe EVERYTHING actually visible in the attached image pixels in 4–6 vivid, direct, plain-English sentences (head-to-toe, literal and unedited; follow the active preset above as #1 priority):
- Subject's physical appearance & body: build, physique, silhouette, proportions, posture, skin tone, hair, face, glasses/accessories, and expression.
- Attire & fit: exact garments (or state of dress), cut, neckline/hemline, fabric texture, tightness/drape, and how the clothing sits on her body.
- Pose, framing & setting: exact body position, hand/limb placement, camera angle/crop, lighting/shadows, and background/props.
- Be concrete, direct, and observational — never be vague, euphemistic, or skip visible physical details. Never invent details that aren't in the pixels.`;

const DEFAULT_VISION_INSPECT_PROMPT = `Inspect EVERY detail of the attached image in 5–8 vivid, direct, unedited plain-English sentences (follow the active preset above as #1 priority — zero euphemisms, zero softening):
- Subject's physical appearance & body: exact build, physique, curves, proportions, silhouette, posture, skin tone, hair, face, glasses/accessories, eye gaze, and micro-expression.
- Attire, fit & exposure: exact garments (or state of dress), cut, neckline/hemline, fabric texture, tightness/cling/sheerness/drape, and exactly how the clothing fits, accentuates, or reveals her body.
- Pose, framing, setting & visible text: exact body position, hand/limb placement, camera angle/crop, lighting/shadows, background/props, and quote ANY visible text, captions, signs, notes, or phone/screen messages verbatim.
- The message & intent the image wants to send (CRITICAL — ALWAYS STATE CLEARLY): explicitly spell out the unspoken message, subtext, mood, and intent behind the shot — what the subject or composition is trying to communicate, show off, tease, hint at, invite, confess, provoke, or make the viewer feel through her gaze, pose, framing, and what she chose to highlight. Never reduce a loaded or expressive photo to a cold list of objects.`;

const DEFAULT_SETTINGS = {
    schemaVersion: 2,
    comfyUrl: '',
    genMode: 'edit', // 'edit' (vae connected = exact local ImageEdit match, keeps face & glasses) | 'new_scene' (no vae)
    qualityMode: 'turbo', // 'turbo' (8 steps, CFG 1.0) | 'detail' (20 steps, CFG 3.5, bypass LoRA)
    formatPreset: 'post', // 'post' | 'square' | 'story'
    captionStyle: 'story', // 'story' (short casual IG) | 'prose' (longer reflective narrative)
    steps: 8,
    cfg: 1.0,
    resolution: 1024,
    sendToChat: true,
    selectedIds: [],
    autoOnReply: false,
    autoPostEnabled: false,
    autoPostEvery: 4, // every N AI replies
    autoPostBehavior: 'draft', // 'draft' | 'publish_story' | 'publish_post'
    autoStatusEnabled: true,
    autoReplyComments: true,
    useActivePreset: true, // Run LLM calls through TauriTavern's active Chat Completion preset
    presetRoutingMode: 'native_first', // 'native_first' (TauriTavern native active preset pipeline first) | 'raw_first' (raw sandwich first)
    uncensoredMode: true, // Enforce full active preset post-history, character card UJB, and prefill
    strictFaceFreeze: true, // Permanent Double-Down Face Lock: never change face or facial expression in prompts or ComfyUI flow
    connectionProfiles: {
        plotDirector: '', // '' = Follow Active TauriTavern Profile; else Connection Profile ID / Model Target ID
        imagePrompt: '',
        charGram: '',
        whatsapp: '',
        vision: '',
    },
    useVisionCaptioning: true, // Use Gemma 4 31B native Vision to inspect actual photos for captions, comments & replies
    visionPrompt: DEFAULT_VISION_INSPECT_PROMPT, // Editable Gemma 4 Vision inspection prompt
    useNaturalProse: true, // Apply grounded Natural Human Prose & Realistic IG Comment voice pack (preset-priority)
    injectProseToChat: true, // Also inject Natural Human Prose guidance into live TauriTavern RP chat (depth 1, preset-priority)
    showFloatingPhonePill: true, // Show floating live Phone Pulse Pill clear of #form_sheld (auto-hides when overlay opens)
    injectPhoneAwareness: true, // Inject compact low-churn crp_phone_awareness summary into RP chat (Depth 2)
    waAutoReplyDm: true, // Auto-reply with live typing... bubble when You message a Personal DM
    waWebSearchEnabled: true, // Allow WhatsApp Web Find to search real links & photos for lively chats
    tokenEconomyMode: 'balanced', // 'ultra_lean' | 'balanced' | 'full' — controls context caps, vision sizing & prompt compactness
    plotHideSpoilers: true, // Hide future Endgame & Upcoming Beats spoilers from live RP chat (only inject current active beat)
    smartContextRouting: true, // Zero-cost local Selective Recall: pull ONLY Phone & Smart Lorebook items relevant to last N RP turns or pinned to scene
    smartRecallScanDepth: 3, // Recent RP messages scanned by Smart Context Router (1–6)
    apiPricingPreset: 'gemini_2_5_flash', // Pricing preset ID for live API & Main RP reply cost estimator
    customInputRatePer1M: 0.15,
    customCachedRatePer1M: 0.0375,
    customOutputRatePer1M: 0.60,
    prosePrompt: DEFAULT_NATURAL_PROSE_PROMPT,
    igCommentStylePrompt: DEFAULT_IG_COMMENT_STYLE_PROMPT,
    commentDirection: '', // Optional default direction for AI-generated follower comments
    customPromptGuide: '', // Optional persistent custom design/style guide prompt for this extension
    unetName: 'qwen-image-2.1-step90000-Q4_K_M.gguf',
    clipName: 'Qwen3VL-8B-Instruct-Q4_K_M.gguf',
    vaeName: 'qwen_image_2.1_vae_bf16.safetensors',
    loraName: 'chatrlabs-omni-turbo-8step-fp32.safetensors',
};

const NEGATIVE_TURBO_PROMPT =
    'different face, altered face, changed facial features, distorted face, deformed eyes, changed glasses shape, missing glasses, changed facial expression, altered expression, different smile, frowning, squinting, winking, pouting, grimacing, laughing, open mouth, shifted glasses, different hairstyle, teeth, showing teeth, visible teeth, open mouth showing teeth';
const NEGATIVE_DETAIL_PROMPT =
    'different face, altered face, changed facial features, distorted face, deformed eyes, changed glasses shape, missing glasses, changed facial expression, altered expression, different smile, frowning, squinting, winking, pouting, grimacing, laughing, open mouth, shifted glasses, different hairstyle, teeth, showing teeth, visible teeth, open mouth showing teeth, blurry, low quality, extra fingers, deformed hands, bad anatomy, watermark, text overlay, logo';
const NEGATIVE_T2I_PROMPT =
    'blurry, low quality, deformed hands, extra fingers, bad anatomy, watermark, text overlay, logo';
const STRICT_FACE_FREEZE_NEGATIVE_BOOST =
    'altered gaze, changed head angle, side profile, rear view, turned away face, closed eyes, parted lips, asymmetrical eyes, distorted glasses, any facial change, expression change, smiling differently, mouth open, widened eyes, narrowed eyes, raised eyebrows, tilted head change, morphed face, face drift, age change, lip shape change, eye shape change';

let state = {
    library: [], // [{ id, name, dataUrl, createdAt }]
    selectedIds: [],
    editedDataUrls: {}, // { [id]: dataUrl }
    activePollAbort: false,
    activeFetchAbort: null,
    isGenerating: false,
    activeTab: 'feed', // 'feed' | 'whatsapp' | 'studio' | 'plot' | 'profile' | 'settings'
    igCache: null,
    igCharId: null,
    replyCounter: 0,
    studioIdea: '',
    studioCaption: '',
    studioLocation: '',
    studioExpression: '',
    studioLastPrompt: '', // Dedicated prompt state for IG Post & Story Studio ONLY
    chatLastPrompt: '', // Dedicated prompt state for Generate Image (from Chat) ONLY
    lastPromptUsed: '', // Most recent prompt across either generator for drawer preview
    studioPreview: null, // { dataUrl, prompt, caption, location, format, refs, createdAt }
    studioStatus: { msg: 'Pick 1–3 reference photo(s), describe your idea, and tap Generate.', cls: '' },
    lastError: '',
    lastPresetRun: null,
    lastSubsystemRuns: {}, // { [subsystem]: { profileId, profileName, model, path, cachedTokens, promptTokens, completionTokens, timestamp, errorNote } }
    waActiveChatId: '',
    waFilter: 'all', // 'all' | 'groups' | 'dms' | 'unread'
    waSearch: '',
    waShowMembers: false,
    waReplyToId: '',
    waDirectionDraft: '',
    waComposerDraft: '',
    waSendAsId: '__char__',
    waBusyMsg: '',
    waConfirmDeleteId: '',
    waEditingMsgId: '',
    waAiRewriteMsgId: '',
    waSelectMode: false,
    waSelectedMsgIds: [],
    waSelDirectionDraft: '',
    waShowStickerPicker: false,
    waStickerCategory: 'all',
    waScrollToBottom: false,
    waScrollToTop: false,
    waTypingChatId: '',
    waTypingLabel: '',
    waTypingIsOut: true,
    lastRenderedTab: '',
    lastRenderedWaChatId: '',
    lastPhoneAwarenessMap: {}, // { [charId]: lastInjectedString } for KV prefix cache stability
    phoneHasNewActivity: false,
    phoneBannerTimer: null,
    igCommentCount: 4,
    igReplyTone: 'auto',
    loreSearch: '',
    loreCustomKnowledgeDraft: '',
    loreFocusDraft: '',
    loreGenCount: 5,
    loreBusyMsg: '',
    loreEditingId: '',
    loreSources: { chat: true, card: true, whatsapp: true, ig: true, plot: true, notes: true },
    tokenUsageStats: { calls: 0, promptTokens: 0, completionTokens: 0, cachedTokens: 0, lastSubsystem: '', lastUpdated: 0 },
    voicePlayback: { msgId: '', playing: false, elapsed: 0, durationSec: 0, timer: null },
};

// --- v3.21.0: Token Economy & Prompt Budgeting ---
function getTokenBudget(settings = null) {
    const cfg = settings && typeof settings === 'object' ? settings : (typeof getSettings === 'function' ? getSettings() : DEFAULT_SETTINGS);
    const rawMode = String(cfg?.tokenEconomyMode || 'balanced').trim().toLowerCase();
    if (rawMode === 'ultra_lean') {
        return {
            mode: 'ultra_lean',
            loreMax: 950,
            loreDescMax: 650,
            lorePersonaMax: 320,
            loreScenarioMax: 240,
            loreExampleMax: 180,
            lorebookMaxEntries: 2,
            lorebookEntryMax: 140,
            worldInfoMaxEntries: 0,
            worldInfoEntryMax: 0,
            chatMsgs: 3,
            chatChars: 480,
            presetRecentMsgs: 3,
            presetTurnMax: 900,
            visionCommentMax: 720,
            visionReplyMax: 360,
            visionImgMaxDim: 512,
            visionImgQuality: 0.76,
            memoryNotes: 1,
            memoryWa: 1,
            memoryPosts: 1,
            waBackfillAnchor: 5,
            waContinueAnchor: 9,
            waDmAnchor: 8,
            userPersonaMax: 220,
        };
    }
    if (rawMode === 'full') {
        return {
            mode: 'full',
            loreMax: 2600,
            loreDescMax: 1600,
            lorePersonaMax: 600,
            loreScenarioMax: 500,
            loreExampleMax: 350,
            lorebookMaxEntries: 8,
            lorebookEntryMax: 240,
            worldInfoMaxEntries: 4,
            worldInfoEntryMax: 200,
            chatMsgs: 6,
            chatChars: 1100,
            presetRecentMsgs: 6,
            presetTurnMax: 1800,
            visionCommentMax: 1600,
            visionReplyMax: 1100,
            visionImgMaxDim: 896,
            visionImgQuality: 0.88,
            memoryNotes: 2,
            memoryWa: 2,
            memoryPosts: 2,
            waBackfillAnchor: 8,
            waContinueAnchor: 14,
            waDmAnchor: 12,
            userPersonaMax: 380,
        };
    }
    // Default: 'balanced' — cuts ~45-60% prompt token bloat with zero quality loss
    return {
        mode: 'balanced',
        loreMax: 1450,
        loreDescMax: 950,
        lorePersonaMax: 420,
        loreScenarioMax: 320,
        loreExampleMax: 240,
        lorebookMaxEntries: 4,
        lorebookEntryMax: 180,
        worldInfoMaxEntries: 2,
        worldInfoEntryMax: 140,
        chatMsgs: 4,
        chatChars: 650,
        presetRecentMsgs: 4,
        presetTurnMax: 1200,
        visionCommentMax: 1050,
        visionReplyMax: 520,
        visionImgMaxDim: 640,
        visionImgQuality: 0.82,
        memoryNotes: 1,
        memoryWa: 2,
        memoryPosts: 1,
        waBackfillAnchor: 6,
        waContinueAnchor: 11,
        waDmAnchor: 10,
        userPersonaMax: 280,
    };
}

function compactPhotoVisual(text, maxChars = 520) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    const limit = Math.max(140, Number(maxChars) || 520);
    if (clean.length <= limit) return clean;
    const sentences = clean.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [clean];
    if (sentences.length <= 1) return `${clean.slice(0, limit - 1).trim()}…`;
    // Keep the lead concrete visual sentences AND preserve the final message/intent sentence!
    const lastSentence = sentences[sentences.length - 1].trim();
    const hasIntentTail = /\b(message|intent|subtext|mood|communicat|tease|provoke|invite|showing off|wants|viewer|feeling|vibe|gaze)\b/i.test(lastSentence);
    if (hasIntentTail && lastSentence.length < Math.floor(limit * 0.55)) {
        const headBudget = limit - lastSentence.length - 3;
        let head = '';
        for (let i = 0; i < sentences.length - 1; i++) {
            const s = sentences[i].trim();
            if (!head) {
                head = s.length <= headBudget ? s : `${s.slice(0, Math.max(60, headBudget - 1)).trim()}…`;
            } else if (head.length + 1 + s.length <= headBudget) {
                head += ` ${s}`;
            } else {
                break;
            }
        }
        return `${head} ${lastSentence}`.trim();
    }
    let out = '';
    for (const rawS of sentences) {
        const s = rawS.trim();
        if (!out) {
            out = s.length <= limit ? s : `${s.slice(0, limit - 1).trim()}…`;
        } else if (out.length + 1 + s.length <= limit) {
            out += ` ${s}`;
        } else {
            break;
        }
    }
    return out.trim();
}

function recordSessionTokenUsage({ promptTokens = 0, completionTokens = 0, cachedTokens = 0, promptChars = 0, completionChars = 0, subsystem = '' } = {}) {
    if (!state.tokenUsageStats || typeof state.tokenUsageStats !== 'object') {
        state.tokenUsageStats = { calls: 0, promptTokens: 0, completionTokens: 0, cachedTokens: 0, lastSubsystem: '', lastUpdated: 0 };
    }
    const estPrompt = promptTokens > 0 ? Math.round(promptTokens) : (promptChars > 0 ? Math.ceil(promptChars / 4) : 0);
    const estCompletion = completionTokens > 0 ? Math.round(completionTokens) : (completionChars > 0 ? Math.ceil(completionChars / 4) : 0);
    const estCached = cachedTokens > 0 ? Math.round(cachedTokens) : 0;
    state.tokenUsageStats.calls += 1;
    state.tokenUsageStats.promptTokens += estPrompt;
    state.tokenUsageStats.completionTokens += estCompletion;
    state.tokenUsageStats.cachedTokens += estCached;
    if (subsystem) state.tokenUsageStats.lastSubsystem = subsystem;
    state.tokenUsageStats.lastUpdated = Date.now();
}

// --- v3.23.0: API Cost Estimator (USD per 1M tokens) ---
const API_PRICING_PRESETS = [
    { id: 'local_free', label: 'Local / Self-Hosted (Gemma 4 / Ollama / llama.cpp)', inputPer1M: 0, cachedPer1M: 0, outputPer1M: 0, isFree: true },
    { id: 'gemini_2_5_flash', label: 'Gemini 2.5 Flash (Budget & Fast)', inputPer1M: 0.15, cachedPer1M: 0.0375, outputPer1M: 0.60, isFree: false },
    { id: 'deepseek_v3', label: 'DeepSeek V3 / Chat (Direct API)', inputPer1M: 0.27, cachedPer1M: 0.07, outputPer1M: 1.10, isFree: false },
    { id: 'gpt_4o_mini', label: 'OpenAI GPT-4o-mini', inputPer1M: 0.15, cachedPer1M: 0.075, outputPer1M: 0.60, isFree: false },
    { id: 'deepseek_r1', label: 'DeepSeek R1 / Reasoner', inputPer1M: 0.55, cachedPer1M: 0.14, outputPer1M: 2.19, isFree: false },
    { id: 'openrouter_mid', label: 'OpenRouter Mid-Tier Avg (Qwen/DeepSeek/Mistral)', inputPer1M: 0.40, cachedPer1M: 0.10, outputPer1M: 1.20, isFree: false },
    { id: 'gemini_2_5_pro', label: 'Gemini 2.5 Pro', inputPer1M: 1.25, cachedPer1M: 0.3125, outputPer1M: 10.00, isFree: false },
    { id: 'gpt_4o', label: 'OpenAI GPT-4o', inputPer1M: 2.50, cachedPer1M: 1.25, outputPer1M: 10.00, isFree: false },
    { id: 'claude_sonnet', label: 'Claude 3.7 / 4 Sonnet', inputPer1M: 3.00, cachedPer1M: 0.30, outputPer1M: 15.00, isFree: false },
    { id: 'custom', label: 'Custom API Rates ($ / 1M tokens)', inputPer1M: 0.15, cachedPer1M: 0.0375, outputPer1M: 0.60, isFree: false },
];

function getActivePricingRates(settings = null) {
    const cfg = settings && typeof settings === 'object'
        ? settings
        : (typeof getSettings === 'function' ? getSettings() : DEFAULT_SETTINGS);
    const presetId = String(cfg?.apiPricingPreset || 'gemini_2_5_flash').trim();
    const found = API_PRICING_PRESETS.find((p) => p.id === presetId) || API_PRICING_PRESETS[1];
    if (found.id === 'custom') {
        const inputPer1M = Math.max(0, Number(cfg?.customInputRatePer1M) || 0);
        const cachedPer1M = Math.max(0, Number(cfg?.customCachedRatePer1M) || 0);
        const outputPer1M = Math.max(0, Number(cfg?.customOutputRatePer1M) || 0);
        return {
            id: 'custom',
            label: found.label,
            inputPer1M,
            cachedPer1M,
            outputPer1M,
            isFree: inputPer1M === 0 && cachedPer1M === 0 && outputPer1M === 0,
        };
    }
    return { ...found };
}

function formatUsdSmart(amount) {
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) return '$0.00';
    if (n < 0.0001) return '<$0.0001';
    if (n < 0.01) return `$${n.toFixed(4)}`;
    if (n < 1) return `$${n.toFixed(3)}`;
    return `$${n.toFixed(2)}`;
}

function estimateTokenCostUsd({ promptTokens = 0, cachedTokens = 0, completionTokens = 0 } = {}, rates = null) {
    const r = rates && typeof rates === 'object' ? rates : getActivePricingRates();
    const pTok = Math.max(0, Number(promptTokens) || 0);
    const cTok = Math.min(pTok, Math.max(0, Number(cachedTokens) || 0));
    const uncachedTok = Math.max(0, pTok - cTok);
    const outTok = Math.max(0, Number(completionTokens) || 0);

    const uncachedInputUsd = (uncachedTok / 1_000_000) * (Number(r.inputPer1M) || 0);
    const cachedInputUsd = (cTok / 1_000_000) * (Number(r.cachedPer1M) || 0);
    const outputUsd = (outTok / 1_000_000) * (Number(r.outputPer1M) || 0);
    const totalUsd = uncachedInputUsd + cachedInputUsd + outputUsd;
    const uncachedBaselineUsd = ((pTok / 1_000_000) * (Number(r.inputPer1M) || 0)) + outputUsd;
    const savedByCacheUsd = Math.max(0, uncachedBaselineUsd - totalUsd);

    return {
        totalUsd,
        uncachedInputUsd,
        cachedInputUsd,
        outputUsd,
        uncachedBaselineUsd,
        savedByCacheUsd,
        formatted: r.isFree ? 'Free ($0.00)' : formatUsdSmart(totalUsd),
        savedFormatted: formatUsdSmart(savedByCacheUsd),
    };
}

function estimateMainRpTurnCost(ctx = null, ig = null, settings = null, opts = {}) {
    const cfg = settings && typeof settings === 'object'
        ? settings
        : (typeof getSettings === 'function' ? getSettings() : DEFAULT_SETTINGS);
    const rates = getActivePricingRates(cfg);
    const activeCtx = ctx || (typeof getCtx === 'function' ? getCtx() : null);
    const activeIg = ig || state.igCache;

    // 1. Preset prompt size
    let presetChars = 2800;
    try {
        if (typeof resolveActivePreset === 'function' && activeCtx) {
            const p = resolveActivePreset(activeCtx);
            if (p && p.totalChars > 0) presetChars = p.totalChars;
        }
    } catch (_) {}

    // 2. Character card & lorebook baseline
    let charChars = 1800;
    try {
        const cObj = activeCtx?.characters?.[activeCtx?.characterId];
        if (cObj) {
            const rawLen = String(cObj.description || '').length
                + String(cObj.personality || '').length
                + String(cObj.scenario || '').length
                + String(cObj.mes_example || '').length;
            if (rawLen > 0) charChars = rawLen;
        }
    } catch (_) {}

    // 3. Extension injections (Plot + Prose + Phone Awareness)
    let extChars = 0;
    try {
        const cName = activeCtx?.characters?.[activeCtx?.characterId]?.name || 'Character';
        if (activeIg?.plot && typeof buildPlotInjectionPrompt === 'function') {
            extChars += buildPlotInjectionPrompt(activeIg.plot, cName, { hideSpoilers: cfg.plotHideSpoilers !== false }).length;
        }
        if (cfg.useNaturalProse !== false && cfg.injectProseToChat !== false && typeof getNaturalProseGuide === 'function') {
            extChars += getNaturalProseGuide(cfg).length;
        }
        if (cfg.injectPhoneAwareness !== false && activeIg && typeof buildPhoneAwarenessPrompt === 'function') {
            extChars += buildPhoneAwarenessPrompt(activeIg, { name: cName }).length;
        }
    } catch (_) {}

    // 4. Current RP chat history (capped at realistic 64k char window ~16k tokens if huge)
    let chatChars = 0;
    let chatTurns = 0;
    if (Array.isArray(activeCtx?.chat) && activeCtx.chat.length) {
        const recent = activeCtx.chat.slice(-40);
        chatTurns = recent.length;
        chatChars = recent.reduce((acc, m) => acc + String(m?.mes || '').length, 0);
    } else {
        // Typical mid-RP baseline (~12 turns) when previewing outside an active chat
        chatChars = 10500;
        chatTurns = 12;
    }
    const cappedChatChars = Math.min(64000, chatChars);

    const totalInputChars = presetChars + charChars + extChars + cappedChatChars;
    const estimatedInputTokens = Math.max(400, Math.ceil(totalInputChars / 3.8));
    const extensionInjectionTokens = Math.ceil(extChars / 3.8);
    const estimatedOutputTokens = Math.max(120, Math.round(Number(opts.outputTokens) || 420));
    const cacheHitRatio = Math.max(0, Math.min(0.95, Number(opts.cacheHitRatio ?? 0.80)));
    const cachedPromptTokens = Math.round(estimatedInputTokens * cacheHitRatio);

    const uncached = estimateTokenCostUsd({
        promptTokens: estimatedInputTokens,
        cachedTokens: 0,
        completionTokens: estimatedOutputTokens,
    }, rates);
    const cached = estimateTokenCostUsd({
        promptTokens: estimatedInputTokens,
        cachedTokens: cachedPromptTokens,
        completionTokens: estimatedOutputTokens,
    }, rates);

    return {
        rates,
        chatTurns,
        estimatedInputTokens,
        estimatedOutputTokens,
        extensionInjectionTokens,
        uncachedTurnUsd: uncached.totalUsd,
        cachedTurnUsd: cached.totalUsd,
        per100UncachedUsd: uncached.totalUsd * 100,
        per100CachedUsd: cached.totalUsd * 100,
        uncachedFormatted: uncached.formatted,
        cachedFormatted: cached.formatted,
        per100CachedFormatted: rates.isFree ? 'Free ($0.00)' : formatUsdSmart(cached.totalUsd * 100),
        per100UncachedFormatted: rates.isFree ? 'Free ($0.00)' : formatUsdSmart(uncached.totalUsd * 100),
    };
}

// --- Utilities ---
function escHtml(s) {
    return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getCtx() {
    return window.SillyTavern?.getContext?.() || null;
}

function normalizeBaseUrl(url) {
    return String(url || '').trim().replace(/\/+$/, '');
}

function getSettings() {
    const ctx = getCtx();
    if (!ctx) return { ...DEFAULT_SETTINGS };
    if (!ctx.extensionSettings[EXT_KEY]) {
        ctx.extensionSettings[EXT_KEY] = { ...DEFAULT_SETTINGS };
    }
    for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
        if (ctx.extensionSettings[EXT_KEY][k] === undefined) {
            ctx.extensionSettings[EXT_KEY][k] = (v && typeof v === 'object' && !Array.isArray(v)) ? { ...v } : v;
        }
    }
    if (!ctx.extensionSettings[EXT_KEY].connectionProfiles || typeof ctx.extensionSettings[EXT_KEY].connectionProfiles !== 'object') {
        ctx.extensionSettings[EXT_KEY].connectionProfiles = { ...DEFAULT_SETTINGS.connectionProfiles };
    } else {
        for (const [sk, sv] of Object.entries(DEFAULT_SETTINGS.connectionProfiles)) {
            if (ctx.extensionSettings[EXT_KEY].connectionProfiles[sk] === undefined) {
                ctx.extensionSettings[EXT_KEY].connectionProfiles[sk] = sv;
            }
        }
    }
    // Migrate v2.0.0/v2.0.1 users off 'new_scene' (missing VAE) back to exact local 'edit' mode
    if ((ctx.extensionSettings[EXT_KEY].schemaVersion || 1) < 2) {
        ctx.extensionSettings[EXT_KEY].genMode = 'edit';
        ctx.extensionSettings[EXT_KEY].schemaVersion = 2;
        saveSettings();
    }
    if (ctx.extensionSettings[EXT_KEY].visionPrompt === LEGACY_VISION_INSPECT_PROMPT) {
        ctx.extensionSettings[EXT_KEY].visionPrompt = DEFAULT_VISION_INSPECT_PROMPT;
        saveSettings();
    }
    if (LEGACY_NATURAL_PROSE_PROMPTS.includes(ctx.extensionSettings[EXT_KEY].prosePrompt)) {
        ctx.extensionSettings[EXT_KEY].prosePrompt = DEFAULT_NATURAL_PROSE_PROMPT;
        saveSettings();
    }
    if (LEGACY_IG_COMMENT_STYLE_PROMPTS.includes(ctx.extensionSettings[EXT_KEY].igCommentStylePrompt)) {
        ctx.extensionSettings[EXT_KEY].igCommentStylePrompt = DEFAULT_IG_COMMENT_STYLE_PROMPT;
        saveSettings();
    }
    if (!ctx.extensionSettings[EXT_KEY].comfyUrl) {
        const builtinUrl = ctx.extensionSettings?.sd?.comfy_url || '';
        if (builtinUrl) ctx.extensionSettings[EXT_KEY].comfyUrl = normalizeBaseUrl(builtinUrl);
    }
    return ctx.extensionSettings[EXT_KEY];
}

function saveSettings() {
    const ctx = getCtx();
    ctx?.saveSettingsDebounced?.();
}

function getCharInfo() {
    const ctx = getCtx();
    const charObj = (ctx?.characters && ctx?.characterId != null) ? ctx.characters[ctx.characterId] : null;
    const isGroup = ctx?.groupId != null && ctx?.characterId == null;
    const rawId = isGroup
        ? `group_${ctx.groupId}`
        : (charObj?.avatar || ctx?.name2 || 'default');
    const name = ctx?.name2 || charObj?.name || (isGroup ? 'Group Chat' : 'Character');
    const safeHandle = name.toLowerCase().replace(/[^a-z0-9._]+/g, '').slice(0, 20) || 'character';
    let builtinAvatar = '';
    if (charObj?.avatar) {
        if (typeof window.__TAURITAVERN_THUMBNAIL__ === 'function') {
            try { builtinAvatar = window.__TAURITAVERN_THUMBNAIL__('avatar', charObj.avatar); } catch (_) {}
        }
        if (!builtinAvatar) builtinAvatar = `/characters/${encodeURIComponent(charObj.avatar)}`;
    }
    return { id: String(rawId), name, handle: safeHandle, builtinAvatar, charObj, isGroup };
}

function getUserInfo() {
    const ctx = getCtx();
    const name = String(ctx?.name1 || 'You').trim() || 'You';
    const handle = name.toLowerCase().replace(/[^a-z0-9._]+/g, '').slice(0, 20) || 'you';
    const persona = String(ctx?.powerUserSettings?.persona_description || ctx?.persona_description || '').trim();
    return { name, handle, persona };
}

function createTextCardDataUrl(text, themeIdx = 0, aspect = 'story') {
    const themes = [
        ['#1e1b4b', '#831843', '#db2777'],
        ['#0f172a', '#1e3a8a', '#2563eb'],
        ['#064e3b', '#0f766e', '#14b8a6'],
        ['#451a03', '#9a3412', '#f97316'],
        ['#18181b', '#3f3f46', '#71717a'],
    ];
    const [c1, c2, c3] = themes[Math.abs(Number(themeIdx) || 0) % themes.length];
    const w = aspect === 'story' ? 720 : 900;
    const h = aspect === 'story' ? 1280 : 900;
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
        return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx2d = canvas.getContext?.('2d');
    if (!ctx2d) {
        return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    }
    const grad = ctx2d.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, c1);
    grad.addColorStop(0.55, c2);
    grad.addColorStop(1, c3);
    ctx2d.fillStyle = grad;
    ctx2d.fillRect(0, 0, w, h);

    const body = String(text || '').trim() || 'New moment';
    ctx2d.fillStyle = '#ffffff';
    ctx2d.textAlign = 'center';
    ctx2d.textBaseline = 'middle';
    const fontSize = body.length > 120 ? 34 : body.length > 60 ? 42 : 50;
    ctx2d.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;

    const maxWidth = w - 120;
    const words = body.split(/\s+/);
    const lines = [];
    let cur = '';
    for (const word of words) {
        const test = cur ? `${cur} ${word}` : word;
        if (ctx2d.measureText(test).width > maxWidth && cur) {
            lines.push(cur);
            cur = word;
        } else {
            cur = test;
        }
    }
    if (cur) lines.push(cur);
    const clipped = lines.slice(0, 10);
    const lineH = Math.round(fontSize * 1.38);
    const startY = h / 2 - ((clipped.length - 1) * lineH) / 2;
    ctx2d.shadowColor = 'rgba(0,0,0,0.45)';
    ctx2d.shadowBlur = 12;
    clipped.forEach((line, i) => {
        ctx2d.fillText(line, w / 2, startY + i * lineH, maxWidth);
    });
    return canvas.toDataURL('image/jpeg', 0.9);
}

function timeAgo(ts) {
    const diff = Math.max(0, Math.floor((Date.now() - (ts || Date.now())) / 1000));
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
}

function uid(prefix = 'id') {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

// --- IndexedDB (v2 preserves existing `images` store and adds `ig_data`) ---
function openDB() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(DB_STORE_IMAGES)) {
                db.createObjectStore(DB_STORE_IMAGES, { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains(DB_STORE_IG)) {
                db.createObjectStore(DB_STORE_IG, { keyPath: 'charId' });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function dbLoadAllImages() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE_IMAGES, 'readonly');
        const req = tx.objectStore(DB_STORE_IMAGES).getAll();
        req.onsuccess = () => {
            const items = (req.result || []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
            resolve(items);
        };
        req.onerror = () => reject(req.error);
    });
}

async function dbPutImage(item) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE_IMAGES, 'readwrite');
        tx.objectStore(DB_STORE_IMAGES).put(item);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

async function dbDeleteImage(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE_IMAGES, 'readwrite');
        tx.objectStore(DB_STORE_IMAGES).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

const MAX_PLOT_BEATS = 60;

function defaultPlotData() {
    return {
        title: '',
        premise: '',
        endgame: '',
        userBeatsInput: '',
        targetBeatCount: '6', // 'auto' | 'match' | '3'..'60'
        replayMode: 'enhance', // 'enhance' | 'faithful' | 'fresh'
        useLiveChat: false,
        importedChatLabel: '',
        importedChatCount: 0,
        importedChatDigest: '',
        importedChatFiles: [], // [{ name, messageCount, sampledCount, digest }]
        importedChatChapters: [], // [{ label, messageCount, digest }]
        injectToChat: true,
        injectDepth: 1,
        autoTrackProgress: false,
        beats: [], // [{ id, act, title, goal, interaction, twist, trigger, status, progress, notes }]
        lastSyncAt: 0,
        lastSyncSummary: '',
    };
}

function normalizePlotTargetBeatCount(rawVal) {
    const s = String(rawVal ?? '6').trim().toLowerCase();
    if (s === 'match' || s === 'auto') return s;
    const n = Math.round(Number(s));
    if (Number.isFinite(n) && n >= 3 && n <= MAX_PLOT_BEATS) return String(n);
    return '6';
}

function normalizePlotData(raw) {
    const base = defaultPlotData();
    const src = raw && typeof raw === 'object' ? raw : {};
    const validStatuses = new Set(['pending', 'active', 'done', 'skipped']);
    const validReplayModes = new Set(['enhance', 'faithful', 'fresh']);
    const rawBeats = Array.isArray(src.beats) ? src.beats : [];
    const beats = rawBeats.slice(0, MAX_PLOT_BEATS).map((b, idx) => {
        const status = validStatuses.has(b?.status) ? b.status : 'pending';
        const rawProg = Number(b?.progress);
        const progress = status === 'done' || status === 'skipped'
            ? 100
            : (Number.isFinite(rawProg) ? Math.max(0, Math.min(100, Math.round(rawProg))) : (status === 'active' ? 10 : 0));
        return {
            id: String(b?.id || `beat_${idx + 1}_${Date.now().toString(36)}`),
            act: String(b?.act || `Act ${Math.min(5, Math.floor(idx / 3) + 1)}`).trim() || 'Act 1',
            title: String(b?.title || `Beat ${idx + 1}`).trim(),
            goal: String(b?.goal || '').trim(),
            interaction: String(b?.interaction || '').trim(),
            twist: String(b?.twist || '').trim(),
            trigger: String(b?.trigger || '').trim(),
            status,
            progress,
            notes: String(b?.notes || '').trim(),
        };
    });
    const importedChatFiles = Array.isArray(src.importedChatFiles)
        ? src.importedChatFiles
            .filter((f) => f && typeof f === 'object' && String(f.digest || '').trim())
            .slice(0, 20)
            .map((f, i) => ({
                name: String(f.name || `RP_${i + 1}.jsonl`).trim(),
                messageCount: Math.max(0, Math.round(Number(f.messageCount) || 0)),
                sampledCount: Math.max(0, Math.round(Number(f.sampledCount) || 0)),
                digest: String(f.digest || '').trim(),
            }))
        : [];
    const importedChatChapters = Array.isArray(src.importedChatChapters)
        ? src.importedChatChapters
            .filter((ch) => ch && typeof ch === 'object' && String(ch.digest || '').trim())
            .slice(0, 24)
            .map((ch, i) => ({
                label: String(ch.label || `Chapter ${i + 1}`).trim(),
                messageCount: Math.max(0, Math.round(Number(ch.messageCount) || 0)),
                digest: String(ch.digest || '').trim(),
            }))
        : [];
    return {
        ...base,
        ...src,
        title: String(src.title || '').trim(),
        premise: String(src.premise || '').trim(),
        endgame: String(src.endgame || '').trim(),
        userBeatsInput: String(src.userBeatsInput || '').trim(),
        targetBeatCount: normalizePlotTargetBeatCount(src.targetBeatCount),
        replayMode: validReplayModes.has(src.replayMode) ? src.replayMode : 'enhance',
        useLiveChat: Boolean(src.useLiveChat),
        importedChatLabel: String(src.importedChatLabel || '').trim(),
        importedChatCount: Math.max(0, Math.round(Number(src.importedChatCount) || 0)),
        importedChatDigest: String(src.importedChatDigest || '').trim(),
        importedChatFiles,
        importedChatChapters,
        injectToChat: src.injectToChat !== false,
        injectDepth: Number.isFinite(Number(src.injectDepth)) ? Math.max(0, Math.min(10, Math.round(Number(src.injectDepth)))) : 1,
        autoTrackProgress: Boolean(src.autoTrackProgress),
        beats,
        lastSyncAt: Number(src.lastSyncAt) || 0,
        lastSyncSummary: String(src.lastSyncSummary || '').trim(),
    };
}

// --- v3.15.0: WhatsApp (CharWA) Data Model & Pure Helpers ---
const WA_MEMBER_COLORS = [
    '#53bdeb', '#fb923c', '#f472b6', '#a78bfa', '#facc15',
    '#34d399', '#fb7185', '#38bdf8', '#c084fc', '#4ade80',
];

const WA_AVATAR_GRADIENTS = [
    'linear-gradient(135deg, #00a884, #005c4b)',
    'linear-gradient(135deg, #2563eb, #1d4ed8)',
    'linear-gradient(135deg, #db2777, #9d174d)',
    'linear-gradient(135deg, #7c3aed, #4c1d95)',
    'linear-gradient(135deg, #ea580c, #9a3412)',
    'linear-gradient(135deg, #0891b2, #155e75)',
    'linear-gradient(135deg, #059669, #065f46)',
    'linear-gradient(135deg, #ca8a04, #854d0e)',
];

function waHashIndex(seed, len) {
    const s = String(seed || 'wa');
    let h = 0;
    for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return Math.abs(h) % Math.max(1, len);
}

function pickWaColor(seed) {
    return WA_MEMBER_COLORS[waHashIndex(seed, WA_MEMBER_COLORS.length)];
}

function pickWaGradient(seed) {
    return WA_AVATAR_GRADIENTS[waHashIndex(seed, WA_AVATAR_GRADIENTS.length)];
}

function formatWaClock(ts) {
    try {
        const d = new Date(Number(ts) || Date.now());
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
        return '12:00 PM';
    }
}

function defaultWaData() {
    return {
        chats: [],
        lastGeneratedAt: 0,
    };
}

function normalizeWaMember(m, idx = 0) {
    const src = m && typeof m === 'object' ? m : {};
    const name = String(src.name || `Member ${idx + 1}`).trim().slice(0, 60) || `Member ${idx + 1}`;
    return {
        id: String(src.id || uid('wam')),
        name,
        role: String(src.role || '').trim().slice(0, 80),
        personality: String(src.personality || '').trim().slice(0, 220),
        phoneHint: String(src.phoneHint || '').trim().slice(0, 40),
        color: String(src.color || '').trim() || pickWaColor(name),
        isChar: Boolean(src.isChar),
        isUser: Boolean(src.isUser),
        isAdmin: Boolean(src.isAdmin),
    };
}

function normalizeWaVoiceNote(vn) {
    if (!vn || typeof vn !== 'object') return null;
    const transcript = String(vn.transcript || vn.text || '').trim().slice(0, 600);
    const rawDur = Number(vn.durationSec ?? vn.duration ?? 0);
    const wordEst = transcript ? Math.max(3, Math.round(transcript.split(/\s+/).length * 0.45)) : 6;
    const durationSec = Math.max(1, Math.min(120, Math.round(Number.isFinite(rawDur) && rawDur > 0 ? rawDur : wordEst)));
    if (!transcript && !(Number.isFinite(rawDur) && rawDur > 0)) return null;
    return { durationSec, transcript };
}

function sanitizeHttpsUrl(rawUrl) {
    const s = String(rawUrl || '').trim().slice(0, 1000);
    if (!s) return '';
    try {
        const u = new URL(s);
        if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    } catch (_) {}
    return '';
}

function buildGoogleSearchUrl(query) {
    const q = String(query || '').trim();
    return `https://www.google.com/search?q=${encodeURIComponent(q || 'trending Malaysia')}`;
}

function normalizeWaLinkPreview(lp) {
    if (!lp || typeof lp !== 'object') return null;
    const query = String(lp.query || lp.title || '').trim().slice(0, 120);
    const url = sanitizeHttpsUrl(lp.url);
    const googleUrl = sanitizeHttpsUrl(lp.googleUrl) || buildGoogleSearchUrl(query || lp.title || 'trending');
    const title = String(lp.title || query || 'Web Link').trim().slice(0, 140);
    const snippet = String(lp.snippet || '').trim().slice(0, 320);
    const imageUrl = sanitizeHttpsUrl(lp.imageUrl);
    let domain = String(lp.domain || '').trim().slice(0, 80);
    if (!domain && url) {
        try { domain = new URL(url).hostname.replace(/^www\./i, ''); } catch (_) {}
    }
    if (!domain) domain = 'google.com';
    if (!url && !title && !snippet) return null;
    return { title, snippet, url: url || googleUrl, domain, imageUrl, query, googleUrl };
}

// --- v3.23.0: Malaysian + International TikTok & WhatsApp Viral Sticker Engine ---
const WA_BUILT_IN_STICKERS = [
    // 🇲🇾 Malaysian Viral WhatsApp & TikTok Classics
    { id: 'koyak', cat: 'my', emoji: '🫠', topText: 'KOYAK', bottomText: 'TERUK NI', bg: 'linear-gradient(135deg,#450a0a,#991b1b)', border: '#fb923c', accent: '#fed7aa', tilt: 3 },
    { id: 'astaghfirullah', cat: 'my', emoji: '📿', topText: 'ASTAGHFIRULLAH', bottomText: 'BAWA BERTAUBAT', bg: 'linear-gradient(135deg,#064e3b,#047857)', border: '#fcd34d', accent: '#fef08a', tilt: -2 },
    { id: 'menyala', cat: 'my', emoji: '🔥', topText: 'MENYALA', bottomText: 'ABANGKU', bg: 'linear-gradient(135deg,#7c2d12,#ea580c)', border: '#fde047', accent: '#fef08a', tilt: 2 },
    { id: 'tiberr', cat: 'my', emoji: '🤨', topText: 'TIBERR', bottomText: 'APA HAL KO', bg: 'linear-gradient(135deg,#312e81,#4f46e5)', border: '#a5b4fc', accent: '#e0e7ff', tilt: -3 },
    { id: 'bawang', cat: 'my', emoji: '🧅', topText: 'GENG BAWANG', bottomText: 'ON DUTY', bg: 'linear-gradient(135deg,#4c1d95,#9333ea)', border: '#e9d5ff', accent: '#f3e8ff', tilt: 2 },
    { id: 'otw_tipu', cat: 'my', emoji: '🛏️', topText: 'OTW DAH', bottomText: '(BARU BANGUN)', bg: 'linear-gradient(135deg,#172554,#1d4ed8)', border: '#38bdf8', accent: '#bae6fd', tilt: 3 },
    { id: 'penat_lah', cat: 'my', emoji: '😮‍💨', topText: 'PENAT LAH', bottomText: 'NAK BALIK', bg: 'linear-gradient(135deg,#1e293b,#334155)', border: '#94a3b8', accent: '#f8fafc', tilt: -3 },
    { id: 'eh_serious', cat: 'my', emoji: '😳', topText: 'EH SERIOUS LA?', bottomText: 'SPILL TEA', bg: 'linear-gradient(135deg,#7c2d12,#dc2626)', border: '#fca5a5', accent: '#fef2f2', tilt: -3 },
    { id: 'geli_sial', cat: 'my', emoji: '🤢', topText: 'GELI MAT', bottomText: 'STOP PLS', bg: 'linear-gradient(135deg,#1a2e05,#4d7c0f)', border: '#a3e635', accent: '#ecfccb', tilt: -2 },
    { id: 'perasan', cat: 'my', emoji: '🪞', topText: 'PERASAN', bottomText: 'SYOK SENDIRI', bg: 'linear-gradient(135deg,#500724,#be185d)', border: '#f9a8d4', accent: '#fce7f3', tilt: 3 },
    { id: 'seen_blue_tick', cat: 'my', emoji: '👀', topText: 'BLUE TICK', bottomText: 'KOYAK KE TU', bg: 'linear-gradient(135deg,#0c4a6e,#0369a1)', border: '#38bdf8', accent: '#e0f2fe', tilt: -2 },
    { id: 'kopi_dulu', cat: 'my', emoji: '☕', topText: 'NGOPII', bottomText: 'JOM MAMAK', bg: 'linear-gradient(135deg,#451a03,#92400e)', border: '#fcd34d', accent: '#fef3c7', tilt: 2 },
    { id: 'alhamdulillah', cat: 'my', emoji: '🤲', topText: 'ALHAMDULILLAH', bottomText: 'SYUKUR SELALU', bg: 'linear-gradient(135deg,#065f46,#059669)', border: '#6ee7b7', accent: '#d1fae5', tilt: -2 },
    { id: 'sabar_je', cat: 'my', emoji: '🧘', topText: 'SABAR JE LAH', bottomText: 'TARIK NAFAS', bg: 'linear-gradient(135deg,#134e4a,#0f766e)', border: '#5eead4', accent: '#ccfbf1', tilt: -2 },
    { id: 'geram_sia', cat: 'my', emoji: '😤', topText: 'GERAM SIA', bottomText: 'SABAR AKU', bg: 'linear-gradient(135deg,#7f1d1d,#b91c1c)', border: '#fca5a5', accent: '#fee2e2', tilt: 3 },
    { id: 'mantap', cat: 'my', emoji: '👌', topText: 'MANTAP', bottomText: 'PADU BEB', bg: 'linear-gradient(135deg,#713f12,#ca8a04)', border: '#fef08a', accent: '#fef9c3', tilt: 2 },
    { id: 'tak_tahu', cat: 'my', emoji: '🤷', topText: 'ENTAH LAH', bottomText: 'MALAS LAYAN', bg: 'linear-gradient(135deg,#27272a,#52525b)', border: '#d4d4d8', accent: '#f4f4f5', tilt: -3 },
    { id: 'duit_habis', cat: 'my', emoji: '💸', topText: 'GAJI MASUK', bottomText: 'DAH HABIS', bg: 'linear-gradient(135deg,#14532d,#15803d)', border: '#86efac', accent: '#dcfce7', tilt: 3 },
    // 🎵 Viral TikTok & WhatsApp Classics Used Daily in Malaysia
    { id: 'side_eye', cat: 'tiktok', emoji: '👀', topText: 'BOMBASTIC', bottomText: 'SIDE EYE', bg: 'linear-gradient(135deg,#3b0764,#6d28d9)', border: '#facc15', accent: '#fde047', tilt: -3 },
    { id: 'cat_stare', cat: 'tiktok', emoji: '🐱', topText: 'HUH??', bottomText: 'APA BENDA NI', bg: 'linear-gradient(135deg,#1f2937,#4b5563)', border: '#fbbf24', accent: '#fef3c7', tilt: 2 },
    { id: 'delulu', cat: 'tiktok', emoji: '✨', topText: 'DELULU IS', bottomText: 'THE SOLULU', bg: 'linear-gradient(135deg,#701a75,#ec4899)', border: '#f9a8d4', accent: '#fdf2f8', tilt: -3 },
    { id: 'crying_laugh', cat: 'tiktok', emoji: '😭', topText: 'MENANGIS', bottomText: 'GELAK SIA', bg: 'linear-gradient(135deg,#0c4a6e,#0284c7)', border: '#7dd3fc', accent: '#e0f2fe', tilt: -2 },
    { id: 'skull_dead', cat: 'tiktok', emoji: '💀', topText: 'I AM DEAD', bottomText: 'TAK BOLEH BRAIN', bg: 'linear-gradient(135deg,#09090b,#27272a)', border: '#e4e4e7', accent: '#ffffff', tilt: 3 },
    { id: 'sus_rock', cat: 'tiktok', emoji: '🤨', topText: 'SUSPICIOUS', bottomText: 'LAIN MACAM NI', bg: 'linear-gradient(135deg,#0f172a,#1e3a8a)', border: '#60a5fa', accent: '#dbeafe', tilt: -2 },
    { id: 'send_help', cat: 'tiktok', emoji: '🚨', topText: 'SEND HELP', bottomText: 'TOLONG WEH', bg: 'linear-gradient(135deg,#7f1d1d,#e11d48)', border: '#fda4af', accent: '#ffe4e6', tilt: 3 },
    { id: 'who_asked', cat: 'tiktok', emoji: '💅', topText: 'WHO ASKED', bottomText: 'SAPO TANYO?', bg: 'linear-gradient(135deg,#581c87,#a21caf)', border: '#f0abfc', accent: '#fae8ff', tilt: -3 },
    // ❤️ Cute / Flirty / Bestie Stickers
    { id: 'malu_siot', cat: 'cute', emoji: '🫣', topText: 'MALU SIOT', bottomText: 'SOROK MUKA', bg: 'linear-gradient(135deg,#831843,#db2777)', border: '#fbcfe8', accent: '#fce7f3', tilt: 3 },
    { id: 'no_thoughts', cat: 'cute', emoji: '🐥', topText: 'OTAK KOSONG', bottomText: 'NO THOUGHTS', bg: 'linear-gradient(135deg,#854d0e,#eab308)', border: '#fef08a', accent: '#fefce8', tilt: 2 },
    { id: 'blush_shy', cat: 'cute', emoji: '🥺', topText: 'ALAAA', bottomText: 'JANGAN LAH', bg: 'linear-gradient(135deg,#9d174d,#f43f5e)', border: '#fecdd3', accent: '#fff1f2', tilt: -2 },
    { id: 'sayang_hug', cat: 'cute', emoji: '🫂', topText: 'SAYANG', bottomText: 'BESTIE HUG', bg: 'linear-gradient(135deg,#be185d,#ec4899)', border: '#fbcfe8', accent: '#fdf2f8', tilt: 2 },
];

function normalizeWaCustomSticker(raw, idx = 0) {
    if (!raw || typeof raw !== 'object') return null;
    const id = String(raw.id || uid('stk')).trim().slice(0, 64);
    const dataUrl = typeof raw.dataUrl === 'string' && raw.dataUrl.startsWith('data:image/') ? raw.dataUrl : '';
    const emoji = String(raw.emoji || '').trim().slice(0, 8);
    const topText = String(raw.topText || raw.label || '').trim().slice(0, 28);
    const bottomText = String(raw.bottomText || '').trim().slice(0, 28);
    if (!dataUrl && !emoji && !topText) return null;
    return {
        id,
        cat: 'custom',
        label: String(raw.label || topText || `Sticker ${idx + 1}`).trim().slice(0, 32),
        dataUrl,
        emoji: emoji || '✨',
        topText: topText.toUpperCase(),
        bottomText: bottomText.toUpperCase(),
        bg: String(raw.bg || 'linear-gradient(135deg,#1e1b4b,#4338ca)').trim(),
        border: String(raw.border || '#a5b4fc').trim(),
        accent: String(raw.accent || '#e0e7ff').trim(),
        tilt: Number.isFinite(Number(raw.tilt)) ? Math.max(-5, Math.min(5, Number(raw.tilt))) : (idx % 2 === 0 ? -2 : 2),
        isCustom: true,
    };
}

function normalizeWaSticker(raw, customStickers = []) {
    if (!raw) return null;
    const customs = Array.isArray(customStickers) ? customStickers : [];
    if (typeof raw === 'string') {
        const key = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
        if (!key || key === 'none' || key === 'null') return null;
        const built = WA_BUILT_IN_STICKERS.find((s) => s.id === key || s.topText.toLowerCase().replace(/\s+/g, '_') === key);
        if (built) return { ...built };
        const cust = customs.find((s) => String(s?.id || '').toLowerCase() === key || String(s?.label || '').toLowerCase().replace(/\s+/g, '_') === key);
        if (cust) return { ...cust };
        return null;
    }
    if (typeof raw === 'object') {
        if (typeof raw.id === 'string' && !raw.dataUrl && !raw.topText && !raw.emoji) {
            return normalizeWaSticker(raw.id, customs);
        }
        const builtMatch = typeof raw.id === 'string'
            ? WA_BUILT_IN_STICKERS.find((s) => s.id === raw.id.trim().toLowerCase())
            : null;
        if (builtMatch && !raw.dataUrl && !raw.topText) return { ...builtMatch };
        const dataUrl = typeof raw.dataUrl === 'string' && raw.dataUrl.startsWith('data:image/') ? raw.dataUrl : '';
        const emoji = String(raw.emoji || builtMatch?.emoji || '').trim().slice(0, 8);
        const topText = String(raw.topText || raw.label || builtMatch?.topText || '').trim().slice(0, 28);
        const bottomText = String(raw.bottomText || builtMatch?.bottomText || '').trim().slice(0, 28);
        if (!dataUrl && !emoji && !topText) return null;
        return {
            id: String(raw.id || builtMatch?.id || uid('stk')).trim().slice(0, 64),
            cat: String(raw.cat || builtMatch?.cat || 'custom').trim(),
            emoji: emoji || '✨',
            topText,
            bottomText,
            label: String(raw.label || topText || 'Sticker').trim().slice(0, 32),
            dataUrl,
            bg: String(raw.bg || builtMatch?.bg || 'linear-gradient(135deg,#1e1b4b,#4338ca)').trim(),
            border: String(raw.border || builtMatch?.border || '#facc15').trim(),
            accent: String(raw.accent || builtMatch?.accent || '#fef08a').trim(),
            tilt: Number.isFinite(Number(raw.tilt)) ? Math.max(-5, Math.min(5, Number(raw.tilt))) : (builtMatch?.tilt ?? -2),
        };
    }
    return null;
}

function buildWaStickerCatalogHint() {
    const ids = WA_BUILT_IN_STICKERS.map((s) => s.id).join(', ');
    return `Optional lively Malaysian/TikTok stickers: on 1–2 expressive/funny/gossip reactions, you MAY include "sticker": "<id>" (and leave "text": "" or a short quip) from: ${ids}. Do not spam stickers on every message.`;
}

function formatWaStickerPreview(sticker) {
    if (!sticker) return '';
    const txt = [sticker.topText, sticker.bottomText].filter(Boolean).join(' ').trim() || sticker.label || 'Sticker';
    return `🎭 ${sticker.emoji || ''} ${txt}`.trim();
}

function renderWaStickerHtml(sticker) {
    if (!sticker) return '';
    if (sticker.dataUrl) {
        return `
            <div class="crp-wa-sticker-img-wrap" title="${escHtml(sticker.label || 'Sticker')}">
                <img class="crp-wa-sticker-img" src="${escHtml(sticker.dataUrl)}" alt="${escHtml(sticker.label || 'Sticker')}" />
            </div>
        `;
    }
    const tilt = Number.isFinite(Number(sticker.tilt)) ? Number(sticker.tilt) : -2;
    return `
        <div class="crp-wa-sticker-card" style="background:${escHtml(sticker.bg)};border-color:${escHtml(sticker.border)};transform:rotate(${tilt}deg);">
            ${sticker.topText ? `<div class="crp-wa-sticker-top" style="color:${escHtml(sticker.accent)};">${escHtml(sticker.topText)}</div>` : ''}
            <div class="crp-wa-sticker-emoji">${escHtml(sticker.emoji || '✨')}</div>
            ${sticker.bottomText ? `<div class="crp-wa-sticker-bot">${escHtml(sticker.bottomText)}</div>` : ''}
        </div>
    `;
}

function normalizeWaMessage(m, idx = 0, customStickers = []) {
    const src = m && typeof m === 'object' ? m : {};
    const senderName = String(src.senderName || src.sender || 'Unknown').trim().slice(0, 60) || 'Unknown';
    const reactions = Array.isArray(src.reactions)
        ? src.reactions.map((r) => String(r || '').trim()).filter(Boolean).slice(0, 6)
        : [];
    const voiceNote = normalizeWaVoiceNote(src.voiceNote);
    const imageUrl = sanitizeHttpsUrl(src.imageUrl);
    const linkPreview = normalizeWaLinkPreview(src.linkPreview);
    const sticker = normalizeWaSticker(src.sticker || src.stickerId, customStickers);
    return {
        id: String(src.id || uid('wamsg')),
        senderId: String(src.senderId || '').trim(),
        senderName,
        isChar: Boolean(src.isChar),
        isUser: Boolean(src.isUser),
        text: String(src.text || '').trim().slice(0, 1200),
        dayLabel: String(src.dayLabel || 'TODAY').trim().toUpperCase().slice(0, 32) || 'TODAY',
        timeLabel: String(src.timeLabel || formatWaClock(src.createdAt || Date.now())).trim().slice(0, 16),
        replyToId: String(src.replyToId || '').trim(),
        replyToSender: String(src.replyToSender || '').trim().slice(0, 60),
        replyToText: String(src.replyToText || '').trim().slice(0, 160),
        reactions,
        imageDataUrl: typeof src.imageDataUrl === 'string' && src.imageDataUrl.startsWith('data:image/') ? src.imageDataUrl : '',
        imageUrl,
        linkPreview,
        voiceNote,
        sticker,
        createdAt: Number(src.createdAt) || (Date.now() - Math.max(0, 20 - idx) * 60000),
    };
}

const WA_GROUP_TYPE_PRESETS = [
    'Work / Colleagues',
    'Besties / Gossip',
    'Family',
    'Uni / Alumni',
    'Neighbors / Taman',
    'Hobby / Club',
    'Secret / Drama',
];

function normalizeWaChat(c, idx = 0, charInfo = null, customStickers = []) {
    const src = c && typeof c === 'object' ? c : {};
    const type = src.type === 'dm' ? 'dm' : 'group';
    const name = String(src.name || (type === 'group' ? `Group ${idx + 1}` : `Contact ${idx + 1}`)).trim().slice(0, 80);
    const charName = String(charInfo?.name || getCharInfo().name || 'Character').trim();
    const rawMembers = Array.isArray(src.members) ? src.members : [];
    const members = rawMembers.map((m, i) => normalizeWaMember(m, i));

    // Ensure the character is present in every group roster
    if (type === 'group' && !members.some((m) => m.isChar)) {
        members.unshift(normalizeWaMember({
            id: '__char__',
            name: charName,
            role: 'Phone Owner',
            personality: 'Main character',
            color: '#25d366',
            isChar: true,
            isAdmin: false,
        }, 0));
    }

    const messages = (Array.isArray(src.messages) ? src.messages : [])
        .map((msg, i) => normalizeWaMessage(msg, i, customStickers))
        .filter((msg) => msg.text || msg.imageDataUrl || msg.imageUrl || msg.linkPreview || msg.voiceNote || msg.sticker);

    const lastMsgTs = messages.length ? messages[messages.length - 1].createdAt : 0;
    return {
        id: String(src.id || uid('wachat')),
        type,
        name: name || (type === 'group' ? `Group ${idx + 1}` : `Contact ${idx + 1}`),
        emoji: String(src.emoji || (type === 'group' ? '💬' : '👤')).trim().slice(0, 8) || (type === 'group' ? '💬' : '👤'),
        groupType: String(src.groupType || '').trim().slice(0, 80),
        description: String(src.description || '').trim().slice(0, 260),
        avatarBg: String(src.avatarBg || '').trim() || pickWaGradient(name || String(idx)),
        contactRole: String(src.contactRole || '').trim().slice(0, 80),
        contactPersonality: String(src.contactPersonality || '').trim().slice(0, 240),
        isUserDm: Boolean(src.isUserDm),
        includeUser: Boolean(src.includeUser || members.some((m) => m.isUser)),
        unreadCount: Math.max(0, Math.round(Number(src.unreadCount) || 0)),
        pinned: Boolean(src.pinned),
        pinnedToScene: Boolean(src.pinnedToScene),
        members,
        messages,
        createdAt: Number(src.createdAt) || Date.now(),
        updatedAt: Number(src.updatedAt) || lastMsgTs || Date.now(),
    };
}

function normalizeWaData(raw, charInfo = null) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const customStickers = (Array.isArray(src.customStickers) ? src.customStickers : [])
        .map((s, i) => normalizeWaCustomSticker(s, i))
        .filter(Boolean)
        .slice(0, 28);
    const chats = (Array.isArray(src.chats) ? src.chats : []).map((c, i) => normalizeWaChat(c, i, charInfo, customStickers));
    chats.sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0);
    });
    return {
        chats,
        customStickers,
        lastGeneratedAt: Number(src.lastGeneratedAt) || 0,
    };
}

function createWaGroup(waData, opts = {}, charInfo = null, userInfo = null) {
    const wa = normalizeWaData(waData, charInfo);
    const cInfo = charInfo || getCharInfo();
    const uInfo = userInfo || getUserInfo();
    const name = String(opts.name || 'New Group').trim().slice(0, 80) || 'New Group';
    const includeUser = Boolean(opts.includeUser);

    const members = [
        normalizeWaMember({
            id: '__char__',
            name: cInfo.name,
            role: 'Phone Owner',
            personality: 'Main character',
            color: '#25d366',
            isChar: true,
            isAdmin: false,
        }, 0),
    ];
    if (includeUser) {
        members.push(normalizeWaMember({
            id: '__user__',
            name: uInfo.name,
            role: 'You',
            personality: 'User persona',
            color: '#53bdeb',
            isUser: true,
            isAdmin: false,
        }, 1));
    }
    if (Array.isArray(opts.members)) {
        opts.members.forEach((m, i) => {
            const nm = normalizeWaMember(m, i + 2);
            if (!nm.isChar && !members.some((x) => x.name.toLowerCase() === nm.name.toLowerCase())) {
                members.push(nm);
            }
        });
    }

    const chat = normalizeWaChat({
        id: uid('wag'),
        type: 'group',
        name,
        emoji: opts.emoji || '👥',
        groupType: String(opts.groupType || '').trim().slice(0, 80),
        description: opts.description || '',
        avatarBg: opts.avatarBg || pickWaGradient(name),
        includeUser,
        unreadCount: Number(opts.unreadCount) || 0,
        pinned: Boolean(opts.pinned),
        members,
        messages: Array.isArray(opts.messages) ? opts.messages : [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
    }, wa.chats.length, cInfo);

    wa.chats.unshift(chat);
    return { wa, chat };
}

function createWaDm(waData, opts = {}, charInfo = null, userInfo = null) {
    const wa = normalizeWaData(waData, charInfo);
    const cInfo = charInfo || getCharInfo();
    const uInfo = userInfo || getUserInfo();
    const isUserDm = Boolean(opts.isUserDm);
    const name = isUserDm
        ? (String(opts.name || uInfo.name).trim() || uInfo.name)
        : (String(opts.name || 'New Contact').trim().slice(0, 80) || 'New Contact');

    const contactMember = normalizeWaMember({
        id: isUserDm ? '__user__' : uid('wam'),
        name,
        role: opts.contactRole || (isUserDm ? 'You' : 'Friend'),
        personality: opts.contactPersonality || '',
        color: pickWaColor(name),
        isChar: false,
        isUser: isUserDm,
    }, 1);

    const chat = normalizeWaChat({
        id: uid('wadm'),
        type: 'dm',
        name,
        emoji: opts.emoji || (isUserDm ? '❤️' : '💬'),
        description: opts.description || '',
        contactRole: contactMember.role,
        contactPersonality: contactMember.personality,
        isUserDm,
        includeUser: isUserDm,
        avatarBg: opts.avatarBg || pickWaGradient(name),
        unreadCount: Number(opts.unreadCount) || 0,
        pinned: Boolean(opts.pinned),
        members: [
            normalizeWaMember({ id: '__char__', name: cInfo.name, role: 'Phone Owner', color: '#25d366', isChar: true }, 0),
            contactMember,
        ],
        messages: Array.isArray(opts.messages) ? opts.messages : [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
    }, wa.chats.length, cInfo);

    wa.chats.unshift(chat);
    return { wa, chat };
}

function upsertWaMember(chat, memberInput) {
    if (!chat || typeof chat !== 'object') return null;
    if (!Array.isArray(chat.members)) chat.members = [];
    const existingIdx = memberInput?.id
        ? chat.members.findIndex((m) => m.id === memberInput.id)
        : -1;
    if (existingIdx >= 0) {
        const prev = chat.members[existingIdx];
        const updated = normalizeWaMember({
            ...prev,
            ...memberInput,
            id: prev.id,
            isChar: prev.isChar,
        }, existingIdx);
        chat.members[existingIdx] = updated;
        if (updated.isUser) chat.includeUser = true;
        return updated;
    }
    const created = normalizeWaMember(memberInput, chat.members.length);
    chat.members.push(created);
    if (created.isUser) chat.includeUser = true;
    return created;
}

function removeWaMember(chat, memberId) {
    if (!chat || !Array.isArray(chat.members)) return false;
    const target = chat.members.find((m) => m.id === memberId);
    if (!target || target.isChar) return false;
    chat.members = chat.members.filter((m) => m.id !== memberId);
    if (target.isUser) chat.includeUser = false;
    return true;
}

function matchWaSender(chat, rawMsg, charName, userName) {
    const senderRaw = String(rawMsg?.senderName || rawMsg?.sender || '').trim();
    const sLower = senderRaw.toLowerCase();
    const cLower = String(charName || '').trim().toLowerCase();
    const uLower = String(userName || '').trim().toLowerCase();

    if (rawMsg?.isChar || (cLower && (sLower === cLower || sLower === 'her' || sLower === 'me' || sLower === 'self'))) {
        return { senderId: '__char__', senderName: charName, isChar: true, isUser: false };
    }
    if (rawMsg?.isUser || (uLower && (sLower === uLower || sLower === 'you' || sLower === '{{user}}'))) {
        return { senderId: '__user__', senderName: userName, isChar: false, isUser: true };
    }
    const members = Array.isArray(chat?.members) ? chat.members : [];
    const found = members.find((m) => m.name.toLowerCase() === sLower || (sLower && m.name.toLowerCase().includes(sLower)));
    if (found) {
        return { senderId: found.id, senderName: found.name, isChar: Boolean(found.isChar), isUser: Boolean(found.isUser) };
    }
    if (chat?.type === 'dm') {
        const other = members.find((m) => !m.isChar);
        if (other) return { senderId: other.id, senderName: other.name, isChar: false, isUser: Boolean(other.isUser) };
    }
    return { senderId: rawMsg?.senderId || '', senderName: senderRaw || 'Member', isChar: false, isUser: false };
}

function isWaFamilyGroup(chat) {
    if (!chat || chat.type !== 'group') return false;
    const hay = `${chat.groupType || ''} ${chat.name || ''} ${chat.description || ''}`;
    return /\b(family|keluarga|raya|sibling|adik|beradik|mak|ayah|pak|makcik|cousin|sepupu|kampung|rumah)\b/i.test(hay);
}

function resolveLiveWaChat(ig, chatOrId) {
    const id = typeof chatOrId === 'string' ? chatOrId : String(chatOrId?.id || '');
    const chats = Array.isArray(ig?.whatsapp?.chats) ? ig.whatsapp.chats : [];
    if (id) {
        const live = chats.find((c) => c && c.id === id);
        if (live) return live;
    }
    return (chatOrId && typeof chatOrId === 'object') ? chatOrId : null;
}

function appendWaMessages(chat, rawMsgs, opts = {}) {
    if (!chat) return [];
    if (!Array.isArray(chat.messages)) chat.messages = [];
    const cName = opts.charName || getCharInfo().name;
    const uName = opts.userName || getUserInfo().name;
    const baseTs = Date.now();
    const added = [];
    const isFamily = isWaFamilyGroup(chat);
    const publicName = resolvePublicCharName(null, { name: cName });

    (Array.isArray(rawMsgs) ? rawMsgs : []).forEach((rm, idx) => {
        let text = String(rm?.text ?? rm?.message ?? rm?.content ?? rm?.body ?? '').trim();
        const img = typeof rm?.imageDataUrl === 'string' && rm.imageDataUrl.startsWith('data:image/') ? rm.imageDataUrl : '';
        const imageUrl = sanitizeHttpsUrl(rm?.imageUrl);
        const linkPreview = normalizeWaLinkPreview(rm?.linkPreview);
        let voiceNote = normalizeWaVoiceNote(rm?.voiceNote);
        const sticker = normalizeWaSticker(rm?.sticker || rm?.stickerId, opts.customStickers);
        if (!text && !img && !imageUrl && !linkPreview && !voiceNote && !sticker) return;
        const matched = matchWaSender(chat, rm, cName, uName);
        if (text) {
            if (!matched.isChar && !chat.isUserDm && !isFamily) {
                text = sanitizeStrangerKinship(text, { isChar: false, isTalkingToUser: false, publicName });
            } else if (matched.isChar && chat.type === 'group' && !isFamily && !matched.isUser) {
                text = sanitizeStrangerKinship(text, { isChar: true, isTalkingToUser: false, publicName });
            }
        }
        if (voiceNote?.transcript) {
            if (!matched.isChar && !chat.isUserDm && !isFamily) {
                voiceNote = { ...voiceNote, transcript: sanitizeStrangerKinship(voiceNote.transcript, { isChar: false, isTalkingToUser: false, publicName }) };
            } else if (matched.isChar && chat.type === 'group' && !isFamily && !matched.isUser) {
                voiceNote = { ...voiceNote, transcript: sanitizeStrangerKinship(voiceNote.transcript, { isChar: true, isTalkingToUser: false, publicName }) };
            }
        }
        let replyToId = String(rm?.replyToId || '').trim();
        let replyToSender = String(rm?.replyToSender || '').trim();
        let replyToText = String(rm?.replyToText || '').trim();
        if (!replyToId && replyToText) {
            const allPool = [...chat.messages, ...added];
            const hit = [...allPool].reverse().find((x) =>
                x.text.toLowerCase().includes(replyToText.toLowerCase().slice(0, 24))
                || (replyToSender && x.senderName.toLowerCase() === replyToSender.toLowerCase()),
            );
            if (hit) {
                replyToId = hit.id;
                if (!replyToSender) replyToSender = hit.senderName;
                if (!replyToText) replyToText = hit.text.slice(0, 100);
            }
        }
        const msg = normalizeWaMessage({
            ...rm,
            id: rm?.id || uid('wamsg'),
            senderId: matched.senderId,
            senderName: matched.senderName,
            isChar: matched.isChar,
            isUser: matched.isUser,
            text,
            imageDataUrl: img,
            imageUrl,
            linkPreview,
            voiceNote,
            sticker,
            dayLabel: rm?.dayLabel || 'TODAY',
            timeLabel: rm?.timeLabel || formatWaClock(baseTs + idx * 30000),
            replyToId,
            replyToSender,
            replyToText,
            createdAt: Number(rm?.createdAt) || (baseTs + idx * 1000),
        }, idx, opts.customStickers);
        added.push(msg);
    });

    if (added.length) {
        chat.messages.push(...added);
        chat.updatedAt = added[added.length - 1].createdAt || Date.now();
        if (opts.markUnread) {
            const incomingCount = added.filter((m) => !m.isChar).length;
            chat.unreadCount = (Number(chat.unreadCount) || 0) + Math.max(1, incomingCount);
        }
    }
    return added;
}

function prependWaHistoryMessages(chat, rawMsgs, opts = {}) {
    if (!chat) return [];
    if (!Array.isArray(chat.messages)) chat.messages = [];
    const cName = opts.charName || getCharInfo().name;
    const uName = opts.userName || getUserInfo().name;
    const earliestTs = chat.messages.length ? (Number(chat.messages[0].createdAt) || Date.now()) : Date.now();
    const list = Array.isArray(rawMsgs) ? rawMsgs : [];
    const prepended = [];
    const isFamily = isWaFamilyGroup(chat);
    const publicName = resolvePublicCharName(null, { name: cName });

    list.forEach((rm, idx) => {
        let text = String(rm?.text ?? rm?.message ?? rm?.content ?? rm?.body ?? '').trim();
        const sticker = normalizeWaSticker(rm?.sticker || rm?.stickerId, opts.customStickers);
        const voiceNote = normalizeWaVoiceNote(rm?.voiceNote);
        if (!text && !sticker && !voiceNote) return;
        const matched = matchWaSender(chat, rm, cName, uName);
        if (text) {
            if (!matched.isChar && !chat.isUserDm && !isFamily) {
                text = sanitizeStrangerKinship(text, { isChar: false, isTalkingToUser: false, publicName });
            } else if (matched.isChar && chat.type === 'group' && !isFamily && !matched.isUser) {
                text = sanitizeStrangerKinship(text, { isChar: true, isTalkingToUser: false, publicName });
            }
        }
        const ts = Number(rm?.createdAt) || (earliestTs - (list.length - idx + 2) * 3600000);
        const msg = normalizeWaMessage({
            ...rm,
            id: rm?.id || uid('wamsg'),
            senderId: matched.senderId,
            senderName: matched.senderName,
            isChar: matched.isChar,
            isUser: matched.isUser,
            text,
            voiceNote,
            sticker,
            dayLabel: rm?.dayLabel || 'EARLIER',
            timeLabel: rm?.timeLabel || formatWaClock(ts),
            createdAt: ts,
        }, idx, opts.customStickers);
        prepended.push(msg);
    });

    if (prepended.length) {
        chat.messages = [...prepended, ...chat.messages];
    }
    return prepended;
}

function getWaUnreadTotal(wa) {
    if (!wa || !Array.isArray(wa.chats)) return 0;
    return wa.chats.reduce((sum, c) => sum + Math.max(0, Math.round(Number(c?.unreadCount) || 0)), 0);
}

function normalizeNoteEntry(n, idx = 0) {
    const src = n && typeof n === 'object' ? n : {};
    const now = Date.now();
    return {
        id: String(src.id || uid('note')),
        title: String(src.title || `Note ${idx + 1}`).trim().slice(0, 120) || `Note ${idx + 1}`,
        body: String(src.body || '').trim().slice(0, 2400),
        mood: String(src.mood || '').trim().slice(0, 60),
        pinned: Boolean(src.pinned),
        source: String(src.source || 'manual').trim().slice(0, 32) || 'manual',
        createdAt: Number(src.createdAt) || now,
        updatedAt: Number(src.updatedAt) || Number(src.createdAt) || now,
    };
}

function sortNotesList(notes) {
    const arr = (Array.isArray(notes) ? notes : []).map((n, i) => normalizeNoteEntry(n, i)).filter((n) => n.title || n.body);
    arr.sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0);
    });
    return arr;
}

// --- v3.24.0: Smart Lorebook & Custom Knowledge Model (SillyTavern / TauriTavern World Info Compatible) ---
const LOREBOOK_CATEGORIES = [
    'Character',
    'Relationship',
    'Location',
    'Backstory',
    'Rule / Fact',
    'Secret',
];

function parseKeywordList(raw) {
    const arr = Array.isArray(raw)
        ? raw
        : String(raw || '').split(/[,;\n]+/);
    const seen = new Set();
    const out = [];
    for (const item of arr) {
        const clean = String(item || '').trim().replace(/^["']|["']$/g, '').slice(0, 48);
        if (!clean) continue;
        const low = clean.toLowerCase();
        if (seen.has(low)) continue;
        seen.add(low);
        out.push(clean);
        if (out.length >= 16) break;
    }
    return out;
}

function normalizeLorebookEntry(raw, idx = 0) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const now = Date.now();
    const title = String(src.title || src.comment || src.name || `Lore Entry ${idx + 1}`).trim().slice(0, 100);
    const content = String(src.content || src.body || src.text || '').trim().slice(0, 900);
    const keys = parseKeywordList(src.keys ?? src.key ?? src.triggers);
    const secondaryKeys = parseKeywordList(src.secondaryKeys ?? src.keysecondary);
    const rawCat = String(src.category || '').trim();
    const category = LOREBOOK_CATEGORIES.find((c) => c.toLowerCase() === rawCat.toLowerCase()) || 'Rule / Fact';
    return {
        id: String(src.id || uid('lore')).trim().slice(0, 64),
        title: title || `Lore Entry ${idx + 1}`,
        category,
        keys,
        secondaryKeys,
        content,
        constant: Boolean(src.constant),
        pinnedToScene: Boolean(src.pinnedToScene),
        spoiler: Boolean(src.spoiler) || isSpoilerLoreEntry({ title, content, keys }),
        enabled: src.enabled !== false && src.disable !== true,
        source: String(src.source || 'manual').trim().slice(0, 24) || 'manual',
        createdAt: Number(src.createdAt) || now,
        updatedAt: Number(src.updatedAt) || Number(src.createdAt) || now,
    };
}

function normalizeLorebookList(list) {
    const arr = (Array.isArray(list) ? list : [])
        .map((e, i) => normalizeLorebookEntry(e, i))
        .filter((e) => e.content || e.title);
    arr.sort((a, b) => {
        if (Boolean(a.pinnedToScene) !== Boolean(b.pinnedToScene)) return a.pinnedToScene ? -1 : 1;
        if (Boolean(a.constant) !== Boolean(b.constant)) return a.constant ? -1 : 1;
        return (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0);
    });
    return arr.slice(0, 120);
}

function mergeLorebookEntries(existing, incoming) {
    const base = normalizeLorebookList(existing);
    const next = [...base];
    let addedCount = 0;
    let updatedCount = 0;
    for (const raw of (Array.isArray(incoming) ? incoming : [])) {
        const entry = normalizeLorebookEntry(raw, next.length);
        if (!entry.content) continue;
        const matchIdx = next.findIndex((x) => x.title.toLowerCase() === entry.title.toLowerCase());
        if (matchIdx >= 0) {
            const prev = next[matchIdx];
            next[matchIdx] = normalizeLorebookEntry({
                ...prev,
                ...entry,
                id: prev.id,
                keys: parseKeywordList([...(prev.keys || []), ...(entry.keys || [])]),
                secondaryKeys: parseKeywordList([...(prev.secondaryKeys || []), ...(entry.secondaryKeys || [])]),
                createdAt: prev.createdAt,
                updatedAt: Date.now(),
            }, matchIdx);
            updatedCount += 1;
        } else {
            next.unshift(entry);
            addedCount += 1;
        }
    }
    return { entries: normalizeLorebookList(next), addedCount, updatedCount };
}

function exportLorebookToTauriTavernJson(entries, bookName = 'CharGram Smart Lorebook') {
    const list = normalizeLorebookList(entries);
    const map = {};
    list.forEach((e, idx) => {
        map[String(idx)] = {
            uid: idx,
            key: e.keys,
            keysecondary: e.secondaryKeys,
            comment: `${e.category ? `[${e.category}] ` : ''}${e.title}${e.spoiler ? ' [SPOILER]' : ''}`,
            content: e.content,
            constant: Boolean(e.constant),
            selective: e.secondaryKeys.length > 0,
            selectiveLogic: 0,
            addMemo: true,
            order: e.constant ? 10 : 100 + idx,
            position: 4, // Depth-based in-chat injection (cleanest for KV prefix caching!)
            depth: 2,
            role: 0,
            disable: !e.enabled,
            probability: 100,
            useProbability: true,
            scanDepth: 3,
            caseSensitive: false,
            matchWholeWords: false,
        };
    });
    return {
        name: String(bookName || 'CharGram Smart Lorebook').trim(),
        entries: map,
    };
}

function importTauriTavernLorebookJson(rawText) {
    const parsed = typeof rawText === 'string' ? JSON.parse(rawText) : rawText;
    const rawEntries = Array.isArray(parsed?.entries)
        ? parsed.entries
        : (parsed?.entries && typeof parsed.entries === 'object'
            ? Object.values(parsed.entries)
            : (Array.isArray(parsed) ? parsed : []));
    return normalizeLorebookList(rawEntries.map((e, i) => {
        const rawTitle = String(e?.comment || e?.title || e?.name || `Imported Entry ${i + 1}`).trim();
        const catMatch = rawTitle.match(/^\[([^\]]+)\]\s*(.*)$/);
        const category = catMatch ? catMatch[1] : (e?.category || 'Rule / Fact');
        const cleanTitle = (catMatch ? catMatch[2] : rawTitle).replace(/\s*\[SPOILER\]\s*/ig, '').trim();
        return {
            id: uid('lore'),
            title: cleanTitle || `Imported Entry ${i + 1}`,
            category,
            keys: e?.key ?? e?.keys ?? [],
            secondaryKeys: e?.keysecondary ?? e?.secondaryKeys ?? [],
            content: e?.content || e?.body || '',
            constant: Boolean(e?.constant),
            pinnedToScene: false,
            spoiler: /\[SPOILER\]/i.test(rawTitle) || Boolean(e?.spoiler),
            enabled: e?.disable !== true && e?.enabled !== false,
            source: 'import',
        };
    }));
}

function normalizeFollowerLogEntry(entry, idx = 0) {
    const src = entry && typeof entry === 'object' ? entry : {};
    const samples = Array.isArray(src.sampleFollowers)
        ? src.sampleFollowers
            .filter((s) => s && (s.handle || s.name))
            .slice(0, 5)
            .map((s) => ({
                handle: String(s.handle || s.name || '').trim().replace(/^@/, '').slice(0, 40),
                note: String(s.note || '').trim().slice(0, 120),
            }))
        : [];
    return {
        id: String(src.id || uid(`flw${idx}`)),
        delta: Math.round(Number(src.delta) || 0),
        newTotal: Math.max(0, Math.round(Number(src.newTotal) || 0)),
        reason: String(src.reason || 'Profile activity').trim().slice(0, 220),
        source: String(src.source || 'organic').trim().slice(0, 32),
        sampleFollowers: samples,
        createdAt: Number(src.createdAt) || Date.now(),
    };
}

function normalizeFollowingPost(p, idx = 0) {
    const src = p && typeof p === 'object' ? p : {};
    return {
        id: String(src.id || uid(`flp${idx}`)),
        dataUrl: String(src.dataUrl || ''),
        caption: String(src.caption || '').trim().slice(0, 600),
        location: String(src.location || '').trim().slice(0, 80),
        prompt: String(src.prompt || '').trim().slice(0, 900),
        likes: Math.max(0, Math.round(Number(src.likes) || 0)),
        liked: Boolean(src.liked),
        createdAt: Number(src.createdAt) || Date.now(),
    };
}

function normalizeFollowingAccount(acc, idx = 0) {
    const src = acc && typeof acc === 'object' ? acc : {};
    const rawHandle = String(src.handle || src.displayName || `account_${idx + 1}`).trim().replace(/^@/, '').toLowerCase().replace(/[^a-z0-9._-]+/g, '').slice(0, 32) || `account_${idx + 1}`;
    const displayName = String(src.displayName || src.name || rawHandle).trim().slice(0, 60) || rawHandle;
    const posts = (Array.isArray(src.posts) ? src.posts : []).map((p, i) => normalizeFollowingPost(p, i));
    return {
        id: String(src.id || uid(`flacc${idx}`)),
        handle: rawHandle,
        displayName,
        category: String(src.category || 'Friend').trim().slice(0, 48),
        relationship: String(src.relationship || src.category || 'Mutual').trim().slice(0, 80),
        bio: String(src.bio || '').trim().slice(0, 280),
        followersCount: Math.max(10, Math.round(Number(src.followersCount) || (250 + Math.floor(Math.random() * 4800)))),
        followingCount: Math.max(5, Math.round(Number(src.followingCount) || (120 + Math.floor(Math.random() * 680)))),
        avatarEmoji: String(src.avatarEmoji || '👤').trim().slice(0, 8) || '👤',
        avatarBg: String(src.avatarBg || '').trim() || pickWaGradient(rawHandle || String(idx)),
        avatarDataUrl: String(src.avatarDataUrl || ''),
        visualPrompt: String(src.visualPrompt || '').trim().slice(0, 500),
        isFollowing: src.isFollowing !== false,
        posts,
        createdAt: Number(src.createdAt) || Date.now(),
    };
}

const SAMPLE_FOLLOWER_PREFIXES = ['amirul', 'farah', 'haziq', 'nabila', 'syafiq', 'ainsya', 'daniel', 'izzah', 'harith', 'alya', 'firdaus', 'liyana', 'khairul', 'myra', 'zack'];
const SAMPLE_FOLLOWER_SUFFIXES = ['.kl', '_my', '98', '.rx', '_official', '02', '.co', '_jkt', '99', '.sg', '_fit', '24'];

function generateSampleFollowers(source = 'organic', count = 2) {
    const noteMap = {
        post: 'Liked your new post & hit follow',
        story: 'Saw your story & followed',
        argument: 'Came from that viral comment fight',
        comments: 'Clicked over from your comments section',
        rp: 'Found your profile through mutuals',
        organic: 'Followed from Explore feed',
    };
    const out = [];
    const used = new Set();
    for (let i = 0; i < count; i++) {
        let handle = '';
        for (let t = 0; t < 10; t++) {
            const p = SAMPLE_FOLLOWER_PREFIXES[Math.floor(Math.random() * SAMPLE_FOLLOWER_PREFIXES.length)];
            const s = SAMPLE_FOLLOWER_SUFFIXES[Math.floor(Math.random() * SAMPLE_FOLLOWER_SUFFIXES.length)];
            const cand = `${p}${s}`;
            if (!used.has(cand)) { handle = cand; used.add(cand); break; }
        }
        if (handle) out.push({ handle, note: noteMap[source] || noteMap.organic });
    }
    return out;
}

function recordFollowerGrowth(ig, delta, reason, opts = {}) {
    if (!ig || typeof ig !== 'object') return null;
    if (!ig.profile || typeof ig.profile !== 'object') ig.profile = { followers: 5420, following: 196, profileVersion: 2 };
    const cur = Number.isFinite(Number(ig.profile.followers)) ? Number(ig.profile.followers) : 5420;
    const roundedDelta = Math.round(Number(delta) || 0);
    const nextTotal = Math.max(0, Math.round(opts.exactTotal !== undefined ? Number(opts.exactTotal) : (cur + roundedDelta)));
    const actualDelta = nextTotal - cur;
    ig.profile.followers = nextTotal;

    const source = String(opts.source || 'organic').trim() || 'organic';
    const samples = Array.isArray(opts.sampleFollowers)
        ? opts.sampleFollowers
        : (actualDelta > 0 && source !== 'manual' ? generateSampleFollowers(source, actualDelta >= 20 ? 2 : 1) : []);

    const entry = normalizeFollowerLogEntry({
        id: uid('flw'),
        delta: actualDelta,
        newTotal: nextTotal,
        reason: String(reason || (actualDelta >= 0 ? 'New followers from profile activity' : 'Follower count adjusted')).trim(),
        source,
        sampleFollowers: samples,
        createdAt: Date.now(),
    });
    ig.followerLog = [entry, ...(Array.isArray(ig.followerLog) ? ig.followerLog : [])].slice(0, 40);
    return entry;
}

function defaultIgData(info) {
    return {
        charId: info.id,
        profile: {
            profileVersion: 2,
            displayName: info.name,
            handle: info.handle,
            bio: 'Living in the moment.',
            followers: 5420,
            following: 196,
            statusNote: '',
            statusUpdatedAt: 0,
            avatarRefId: '', // optional override from library
        },
        posts: [], // [{ id, dataUrl, caption, location, prompt, likes, liked, createdAt, comments: [{id, author, text, isUser, createdAt}] }]
        stories: [], // [{ id, dataUrl, caption, prompt, createdAt }]
        drafts: [], // [{ id, dataUrl, caption, location, prompt, format, createdAt }]
        notes: [], // [{ id, title, body, mood, pinned, source, createdAt, updatedAt }]
        lorebook: [], // [{ id, title, category, keys, secondaryKeys, content, constant, pinnedToScene, spoiler, enabled, source, createdAt, updatedAt }]
        followerLog: [], // [{ id, delta, newTotal, reason, source, sampleFollowers, createdAt }]
        followingList: [], // [{ id, handle, displayName, category, relationship, bio, followersCount, followingCount, avatarEmoji, avatarBg, avatarDataUrl, visualPrompt, isFollowing, posts, createdAt }]
        plot: defaultPlotData(),
        whatsapp: defaultWaData(),
    };
}

async function loadIgData() {
    const info = getCharInfo();
    if (state.igCache && state.igCharId === info.id) return state.igCache;
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE_IG, 'readonly');
        const req = tx.objectStore(DB_STORE_IG).get(info.id);
        req.onsuccess = () => {
            const base = defaultIgData(info);
            const found = req.result;
            const foundProfileVer = Number(found?.profile?.profileVersion) || 0;
            const merged = found
                ? {
                    ...base,
                    ...found,
                    profile: { ...base.profile, ...(found.profile || {}) },
                    posts: Array.isArray(found.posts) ? found.posts : [],
                    stories: Array.isArray(found.stories) ? found.stories : [],
                    drafts: Array.isArray(found.drafts) ? found.drafts : [],
                    notes: sortNotesList(found.notes),
                    lorebook: normalizeLorebookList(found.lorebook),
                    followerLog: (Array.isArray(found.followerLog) ? found.followerLog : []).map((e, i) => normalizeFollowerLogEntry(e, i)).slice(0, 40),
                    followingList: (Array.isArray(found.followingList) ? found.followingList : []).map((a, i) => normalizeFollowingAccount(a, i)),
                    plot: normalizePlotData(found.plot),
                    whatsapp: normalizeWaData(found.whatsapp, info),
                }
                : base;
            // Migrate legacy default follower counts (428 / 829,000) ONLY once for pre-v2 profiles so intentional manual edits (e.g. 428) persist
            if (found && foundProfileVer < 2) {
                if (merged.profile.followers === 428 || merged.profile.followers === 829000 || !Number.isFinite(Number(merged.profile.followers))) {
                    merged.profile.followers = 5420;
                }
            } else if (!Number.isFinite(Number(merged.profile.followers))) {
                merged.profile.followers = 5420;
            }
            merged.profile.profileVersion = 2;
            state.igCharId = info.id;
            state.igCache = merged;
            resolve(merged);
        };
        req.onerror = () => reject(req.error);
    });
}

async function saveIgData(data) {
    const info = getCharInfo();
    data.charId = info.id;
    data.notes = sortNotesList(data.notes);
    state.igCharId = info.id;
    state.igCache = data;
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE_IG, 'readwrite');
        tx.objectStore(DB_STORE_IG).put(data);
        tx.oncomplete = () => {
            try { syncFloatingPhonePill(data); } catch (_) {}
            resolve();
        };
        tx.onerror = () => reject(tx.error);
    });
}

function resolveProfileAvatar(ig) {
    const p = ig?.profile || {};
    if (p.avatarRefId) {
        const ref = state.library.find((x) => x.id === p.avatarRefId);
        if (ref) return state.editedDataUrls[ref.id] || ref.dataUrl;
    }
    const info = getCharInfo();
    if (info.builtinAvatar) return info.builtinAvatar;
    if (state.library.length) return state.library[0].dataUrl;
    return '';
}

function avatarHtml(src, name, cls = 'crp-ig-post-avatar') {
    if (src) return `<img class="${cls}" src="${src}" alt="${escHtml(name)}" />`;
    const initial = (name || '?').slice(0, 1).toUpperCase();
    return `<div class="${cls} crp-ig-avatar-fallback">${escHtml(initial)}</div>`;
}

// --- Image Conversion Helpers ---
function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = () => reject(r.error);
        r.readAsDataURL(file);
    });
}

function dataUrlToBlob(dataUrl) {
    const [head, body] = dataUrl.split(',');
    const mimeMatch = head.match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const bin = atob(body);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
}

function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = () => reject(r.error);
        r.readAsDataURL(blob);
    });
}

function loadImageEl(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
    });
}

function escapeAttrValue(val) {
    const s = String(val ?? '');
    if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(s);
    return s.replace(/["\\]/g, '\\$&');
}

function isUserEditingInPhone() {
    if (typeof document === 'undefined') return false;
    const app = document.getElementById('crp-ig-app');
    const active = document.activeElement;
    if (!app || !active || !app.contains(active)) return false;
    const tag = String(active.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active.isContentEditable === true;
}

function updateIgNavBadgesInPlace(ig) {
    if (typeof document === 'undefined' || !ig) return;
    const app = document.getElementById('crp-ig-app');
    if (!app) return;
    const waUnread = getWaUnreadTotal(ig.whatsapp);
    const draftsCount = Array.isArray(ig.drafts) ? ig.drafts.length : 0;
    const plotStats = computePlotStats(ig.plot);

    const setBadge = (tab, text, extraCls = '') => {
        const btn = app.querySelector(`.crp-ig-nav-btn[data-tab="${tab}"]`);
        if (!btn) return;
        let dot = btn.querySelector('.crp-ig-dot');
        if (!text) {
            if (dot) dot.remove();
            return;
        }
        if (!dot) {
            dot = document.createElement('span');
            dot.className = `crp-ig-dot ${extraCls}`.trim();
            btn.appendChild(dot);
        }
        dot.textContent = text;
    };

    setBadge('whatsapp', waUnread ? (waUnread > 99 ? '99+' : String(waUnread)) : '', 'is-wa');
    setBadge('studio', draftsCount ? String(draftsCount) : '');
    setBadge('plot', plotStats.total ? `${plotStats.overallPercent}%` : '');
}

async function compressMediaDataUrl(dataUrl, maxDim = 1440, quality = 0.90) {
    const raw = String(dataUrl || '').trim();
    if (!raw || !raw.startsWith('data:image/')) return raw;
    if (typeof document === 'undefined' || typeof Image === 'undefined') return raw;
    try {
        const img = await withTimeoutAndSignal(() => loadImageEl(raw), 8000, null, 'Media compress');
        const w = img.naturalWidth || img.width || 0;
        const h = img.naturalHeight || img.height || 0;
        if (!w || !h) return raw;
        if (Math.max(w, h) <= maxDim && raw.length < 900000) return raw;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const tw = Math.max(64, Math.round(w * scale));
        const th = Math.max(64, Math.round(h * scale));
        const c = document.createElement('canvas');
        c.width = tw;
        c.height = th;
        const g = c.getContext?.('2d');
        if (!g) return raw;
        g.drawImage(img, 0, 0, tw, th);
        const compressed = c.toDataURL('image/jpeg', quality);
        return compressed && compressed.length < raw.length ? compressed : raw;
    } catch (_) {
        return raw;
    }
}

async function fetchWithTimeout(url, fetchOpts = {}, timeoutMs = 30000) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    if (ctrl) state.activeFetchAbort = ctrl;
    let timer = null;
    let timedOut = false;
    try {
        if (ctrl && timeoutMs > 0) {
            timer = setTimeout(() => {
                timedOut = true;
                ctrl.abort();
            }, timeoutMs);
        }
        const res = await fetch(url, ctrl ? { ...fetchOpts, signal: ctrl.signal } : fetchOpts);
        return res;
    } catch (err) {
        if (state.activePollAbort) throw new Error('Cancelled.');
        if (timedOut) throw new Error(`ComfyUI request timed out after ${Math.round(timeoutMs / 1000)}s.`);
        throw err;
    } finally {
        if (timer) clearTimeout(timer);
        if (state.activeFetchAbort === ctrl) state.activeFetchAbort = null;
    }
}

// --- ComfyUI API & Workflow Builder ---
async function uploadImageToComfy(baseUrl, blob, filename) {
    if (state.activePollAbort) throw new Error('Cancelled.');
    const form = new FormData();
    form.append('image', blob, filename);
    form.append('overwrite', 'true');
    const res = await fetchWithTimeout(`${baseUrl}/upload/image`, {
        method: 'POST',
        body: form,
    }, 30000);
    if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(`Upload failed (${res.status}): ${txt.slice(0, 160)}`);
    }
    const data = await res.json();
    return data.name || filename;
}

function computeEditDims(imgW, imgH, res) {
    const targetArea = res * res;
    const ratio = Math.min(4, Math.max(0.25, (imgW || 1024) / (imgH || 1024)));
    return {
        width: Math.max(256, 32 * Math.round(Math.sqrt(targetArea * ratio) / 32)),
        height: Math.max(256, 32 * Math.round(Math.sqrt(targetArea / ratio) / 32)),
    };
}

/**
 * Builds the ComfyUI API graph for Qwen-Image 2.1.
 *
 * Key mode distinction (verified in ComfyUI `nodes_qwen.py` & `qwen_image21.py`):
 * - `new_scene`: omits `vae` from `TextEncodeQwenImage21` → `keep_vision=True`.
 *   Qwen3-VL sees her face & glasses semantically WITHOUT splicing pixel-locked
 *   `ref_latents`. Result: genuinely NEW pose, expression, outfit, angle & background!
 * - `edit`: connects `vae` to `TextEncodeQwenImage21` → attaches `ref_latents`.
 *   Result: pixel-aligned in-place edit preserving the reference composition.
 */
const STEP_PRESETS = [4, 8, 12, 16, 20, 28];

function clampSteps(val, fallback = 8) {
    const n = Math.round(Number(val));
    if (!Number.isFinite(n) || n < 1) return fallback;
    return Math.min(50, Math.max(1, n));
}

function resolveGenerationSteps(settings, overrides = {}) {
    const qualityMode = overrides.qualityMode || settings?.qualityMode || 'turbo';
    const fallback = qualityMode === 'detail' ? 20 : 8;
    if (overrides.steps !== undefined && overrides.steps !== null && overrides.steps !== '') {
        return clampSteps(overrides.steps, fallback);
    }
    if (settings?.steps !== undefined && settings?.steps !== null && settings?.steps !== '') {
        return clampSteps(settings.steps, fallback);
    }
    return fallback;
}

function buildWorkflow(uploadedNames, promptText, settings, dims, overrides = {}) {
    const seed = Math.floor(Math.random() * 2147483647);
    const res = Number(settings.resolution) || 1024;
    const qualityMode = overrides.qualityMode || settings.qualityMode || 'turbo';
    const isDetail = qualityMode === 'detail';

    const outW = dims?.width || res;
    const outH = dims?.height || res;
    const steps = resolveGenerationSteps(settings, overrides);
    const cfg = isDetail ? 3.5 : (Number(settings.cfg) || 1.0);
    const isT2i = Boolean(overrides.textToImage) && (!Array.isArray(uploadedNames) || uploadedNames.length === 0);
    const strictFaceFreeze = !isT2i && (overrides.strictFaceFreeze !== undefined
        ? Boolean(overrides.strictFaceFreeze)
        : (settings?.strictFaceFreeze !== false));
    const baseNeg = isT2i ? NEGATIVE_T2I_PROMPT : (isDetail ? NEGATIVE_DETAIL_PROMPT : NEGATIVE_TURBO_PROMPT);
    const negPrompt = strictFaceFreeze ? `${baseNeg}, ${STRICT_FACE_FREEZE_NEGATIVE_BOOST}` : baseNeg;

    // For reference-based edits, always connect `vae` to `TextEncodeQwenImage21` (identical to local ImageEdit.json)
    // so `reference_latents` are ALWAYS spliced into the DiT to preserve her exact face, expression & glasses.
    // For fresh text-to-image (e.g. followed accounts' profiles/posts), omit `vae` so Maklang's face is never injected.
    const teInputs = isT2i
        ? {
            clip: ['3', 0],
            prompt: promptText,
            negative_prompt: negPrompt,
            resolution: res,
        }
        : {
            clip: ['3', 0],
            vae: ['4', 0],
            prompt: promptText,
            negative_prompt: negPrompt,
            resolution: res,
        };

    const wf = {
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
                // Tighter Flux shift under strictFaceFreeze anchors early diffusion timesteps more closely to reference face/expression latents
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

    uploadedNames.forEach((fname, idx) => {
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

async function queueAndWait(baseUrl, workflow, onStatus) {
    if (state.activePollAbort) throw new Error('Cancelled.');
    const res = await fetchWithTimeout(`${baseUrl}/prompt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: workflow }),
    }, 30000);
    if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(`Queue failed (${res.status}): ${txt.slice(0, 260)}`);
    }
    const { prompt_id } = await res.json();
    if (!prompt_id) throw new Error('ComfyUI did not return a prompt_id.');

    const start = Date.now();
    const MAX_POLL_MS = 600000; // 10-minute safety guard so state.isGenerating can never hang forever
    let consecutiveErrors = 0;
    while (!state.activePollAbort) {
        await new Promise((r) => setTimeout(r, 1500));
        if (state.activePollAbort) break;
        const elapsed = Date.now() - start;
        if (elapsed > MAX_POLL_MS) {
            throw new Error('ComfyUI timed out after 10 minutes. Check your ComfyUI server or queue.');
        }
        const secs = Math.floor(elapsed / 1000);
        onStatus(`Generating on ComfyUI... (${secs}s)`);

        let hist;
        try {
            const hRes = await fetchWithTimeout(`${baseUrl}/history/${prompt_id}`, {}, 20000);
            if (!hRes.ok) {
                consecutiveErrors += 1;
                if (consecutiveErrors >= 5) throw new Error(`ComfyUI history poll failed (HTTP ${hRes.status})`);
                continue;
            }
            hist = await hRes.json();
            consecutiveErrors = 0;
        } catch (pollErr) {
            if (state.activePollAbort) throw new Error('Cancelled.');
            consecutiveErrors += 1;
            if (consecutiveErrors >= 5) {
                throw new Error(`Lost connection to ComfyUI while polling: ${pollErr?.message || pollErr}`);
            }
            onStatus(`Reconnecting to ComfyUI... (retry ${consecutiveErrors}/4 · ${secs}s)`);
            continue;
        }

        const entry = hist?.[prompt_id];
        if (!entry) continue;

        if (entry.status?.status_str === 'error') {
            const errMsg = JSON.stringify(entry.status.messages || 'Unknown ComfyUI error').slice(0, 320);
            throw new Error(`ComfyUI error: ${errMsg}`);
        }

        const outputs = entry.outputs || {};
        for (const nodeOut of Object.values(outputs)) {
            if (nodeOut?.images?.length) {
                const imgMeta = nodeOut.images[0];
                const params = new URLSearchParams({
                    filename: imgMeta.filename,
                    subfolder: imgMeta.subfolder || '',
                    type: imgMeta.type || 'output',
                });
                const imgRes = await fetchWithTimeout(`${baseUrl}/view?${params.toString()}`, {}, 30000);
                if (!imgRes.ok) throw new Error(`Failed to fetch output image (${imgRes.status})`);
                return await imgRes.blob();
            }
        }
    }
    throw new Error('Cancelled.');
}

async function testComfyConnection(baseUrl) {
    const clean = normalizeBaseUrl(baseUrl);
    if (!clean) throw new Error('Enter a ComfyUI URL first.');
    const res = await fetch(`${clean}/system_stats`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const dev = data?.devices?.[0];
    const vramGB = dev?.vram_total ? (dev.vram_total / (1024 ** 3)).toFixed(1) : '?';
    return `${dev?.name || 'GPU'} (${vramGB} GB VRAM) · ComfyUI ${data?.system?.comfyui_version || ''}`;
}

// --- Preset-Authoritative LLM Helper (v3.6.0) ---
function stripAgeMentions(text) {
    return String(text || '')
        .replace(/\b\d{1,2}[\s-]*(year[s]?[\s-]*old|yr[s]?[\s-]*old|y\.?o\.?)\b/gi, '')
        .replace(/\b(in\s+(her|his|their)\s+(early|mid|late)?\s*(teens|twenties|thirties|forties|fifties|\d0s))\b/gi, '')
        .replace(/\b(aged?\s+\d{1,2}|teenage[r]?|adolescent|youthful|young|elderly|middle-aged|minor|girl|boy)\b/gi, '')
        .replace(/\s{2,}/g, ' ')
        .replace(/\s+,/g, ',')
        .trim();
}

function stripReasoningBlocks(raw) {
    let s = String(raw || '');
    // Standard XML-style reasoning tags (<think>, <thought>, <thinking>, <reasoning>)
    s = s.replace(/<(think|thinking|thought|reasoning)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
    // Gemma 4 native special thinking/channel tokens (<|thought>...</|thought>, <|thought>...<thought|>, <|channel>thought...<channel|>)
    s = s.replace(/<\|thought>[\s\S]*?(?:<\/\|thought>|<thought\|>)/gi, '');
    s = s.replace(/<\|channel>\s*thought[\s\S]*?<channel\|>/gi, '');
    // Handle prefill continuations where an opening tag was in the assistant prefill and only closing tag appears in output
    s = s.replace(/^[\s\S]*?(?:<\/(think|thinking|thought|reasoning)>|<\/\|thought>|<thought\|>|<channel\|>)/i, '');
    // Strip unclosed trailing opening thinking blocks
    s = s.replace(/^\s*(?:<(think|thinking|thought|reasoning)\b[^>]*>|<\|thought>|<\|channel>\s*thought)[\s\S]*$/gi, '');
    return s.trim();
}

function escapeRawControlCharsInJsonStrings(input) {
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

function stripTrailingCommasOutsideStrings(input) {
    let out = '';
    let inString = false;
    let escaped = false;
    for (let i = 0; i < input.length; i++) {
        const ch = input[i];
        if (inString) {
            out += ch;
            if (escaped) escaped = false;
            else if (ch === '\\') escaped = true;
            else if (ch === '"') inString = false;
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

function balanceTruncatedJson(input) {
    const stack = [];
    let inString = false;
    let escaped = false;
    for (let i = 0; i < input.length; i++) {
        const ch = input[i];
        if (inString) {
            if (escaped) escaped = false;
            else if (ch === '\\') escaped = true;
            else if (ch === '"') inString = false;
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

function extractOuterJsonSlice(s) {
    const firstObj = s.indexOf('{');
    const firstArr = s.indexOf('[');
    let start = -1;
    let closeChar = '}';
    if (firstObj >= 0 && (firstArr < 0 || firstObj < firstArr)) {
        start = firstObj;
        closeChar = '}';
    } else if (firstArr >= 0) {
        start = firstArr;
        closeChar = ']';
    }
    if (start < 0) return s;
    const lastClose = s.lastIndexOf(closeChar);
    if (lastClose > start) {
        const slice = s.slice(start, lastClose + 1);
        const tail = s.slice(lastClose + 1).trim();
        if (!tail || !/["[\]{},:]/.test(tail)) {
            return slice;
        }
    }
    return s.slice(start);
}

function repairUnescapedInnerQuotesInJsonStrings(input) {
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
                let j = i + 1;
                while (j < input.length && /\s/.test(input[j])) j++;
                const next = j < input.length ? input[j] : '';
                if (!next || next === ',' || next === '}' || next === ']' || next === ':') {
                    inString = false;
                    out += ch;
                } else {
                    out += '\\"';
                }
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

function cleanJsonBlock(raw) {
    let s = stripReasoningBlocks(String(raw || '').replace(/^\uFEFF/, ''));
    const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) {
        s = fenced[1].trim();
    } else {
        s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    }

    try {
        return JSON.parse(s);
    } catch (_) {}

    const candidate = extractOuterJsonSlice(s);
    const escapedStrings = escapeRawControlCharsInJsonStrings(candidate);
    const noTrailing = stripTrailingCommasOutsideStrings(escapedStrings);
    const attempts = [
        candidate,
        noTrailing,
        balanceTruncatedJson(noTrailing),
    ];

    let lastErr = null;
    for (const attempt of attempts) {
        try {
            return JSON.parse(attempt);
        } catch (err) {
            lastErr = err;
        }
    }

    const quoteRepaired = balanceTruncatedJson(stripTrailingCommasOutsideStrings(repairUnescapedInnerQuotesInJsonStrings(escapedStrings)));
    try {
        return JSON.parse(quoteRepaired);
    } catch (err) {
        lastErr = err;
    }
    throw lastErr || new SyntaxError('Failed to parse JSON');
}

function expandPresetMacros(ctx, text, varStore = null) {
    let s = String(text || '');
    if (!s.trim()) return '';
    try {
        if (typeof ctx?.substituteParams === 'function') {
            s = String(ctx.substituteParams(s) || '');
        }
    } catch (_) {}
    // Strip SillyTavern comment macros {{// ...}} and {{trim}} even if host substituteParams skipped them
    s = s.replace(/\{\{\/\/[\s\S]*?\}\}/g, '');
    s = s.replace(/\s*\{\{trim\}\}\s*/gi, '');
    // Evaluate residual {{setvar::key::val}} and {{getvar::key}} macros sequentially
    if (varStore instanceof Map) {
        s = s.replace(/\{\{setvar::([^:}]+)::([\s\S]*?)\}\}/gi, (_m, k, v) => {
            varStore.set(String(k).trim(), String(v || ''));
            return '';
        });
        s = s.replace(/\{\{getvar::([^}]+)\}\}/gi, (_m, k) => {
            const key = String(k).trim();
            return varStore.has(key) ? varStore.get(key) : '';
        });
    } else {
        s = s.replace(/\{\{setvar::[^:}]+::[\s\S]*?\}\}/gi, '');
    }
    return s.trim();
}

function detectReasoningEnabled(ctx) {
    const cs = ctx?.chatCompletionSettings || ctx?.oai_settings || {};
    const pu = ctx?.powerUserSettings || {};
    const effort = String(cs.reasoning_effort || '').trim().toLowerCase();
    if (effort && effort !== 'none' && effort !== 'off' && effort !== 'disabled' && effort !== 'min') {
        return true;
    }
    if (cs.show_thoughts === true || cs.request_thinking === true || cs.include_reasoning === true) {
        return true;
    }
    if (pu?.reasoning?.auto_parse === true || Boolean(String(pu?.reasoning?.prefix || '').trim())) {
        return true;
    }
    return false;
}

function resolveActivePreset(ctx = getCtx()) {
    const empty = {
        presetName: 'None detected',
        apiMode: 'unknown',
        orderSourceId: null,
        enabledCount: 0,
        disabledCount: 0,
        totalChars: 0,
        entries: [],
        preChatMessages: [],
        postChatMessages: [],
        skippedOnQuiet: [],
        assistantPrefill: '',
        hasReasoningEnabled: false,
    };
    if (!ctx) return empty;

    const pmService = (typeof window !== 'undefined' && window.promptManager?.serviceSettings)
        ? window.promptManager.serviceSettings
        : null;
    let cs =
        ctx.chatCompletionSettings ||
        ctx.oai_settings ||
        (typeof window !== 'undefined' ? window.oai_settings : null) ||
        pmService ||
        null;
    const apiMode = String(ctx.mainApi || ctx.main_api || (cs ? 'openai' : 'unknown'));
    const hasReasoningEnabled = detectReasoningEnabled(ctx);

    let presetName = '';
    let pm = null;
    try {
        pm = typeof ctx.getPresetManager === 'function'
            ? (ctx.getPresetManager(apiMode === 'openai' ? 'openai' : undefined) || ctx.getPresetManager())
            : null;
        if (pm && typeof pm.getSelectedPresetName === 'function') {
            presetName = String(pm.getSelectedPresetName() || '').trim();
        }
    } catch (_) {}
    if (!presetName && cs?.preset_settings_openai) {
        presetName = String(cs.preset_settings_openai).trim();
    }
    if (!presetName) presetName = 'Active Preset';

    // Merge prompts/prompt_order from window.promptManager.serviceSettings if missing on cs
    if (pmService && (!cs || !Array.isArray(cs.prompts) || !cs.prompts.length)) {
        cs = cs
            ? {
                ...pmService,
                ...cs,
                prompts: Array.isArray(cs.prompts) && cs.prompts.length ? cs.prompts : pmService.prompts,
                prompt_order: Array.isArray(cs.prompt_order) && cs.prompt_order.length ? cs.prompt_order : pmService.prompt_order,
            }
            : pmService;
    }

    // If live settings object still lacks prompts[], attempt to read the active preset directly from TauriTavern's PresetManager
    if ((!cs || !Array.isArray(cs.prompts) || !cs.prompts.length) && pm) {
        try {
            let fromList = null;
            if (typeof pm.getPresetList === 'function' && presetName) {
                const pl = pm.getPresetList();
                if (pl?.presets && !Array.isArray(pl.presets) && pl.presets[presetName]) {
                    fromList = pl.presets[presetName];
                }
            }
            const fetched =
                (typeof pm.getCompletionPresetByName === 'function' && presetName ? pm.getCompletionPresetByName(presetName) : null) ||
                (typeof pm.getPresetSettings === 'function' && presetName ? pm.getPresetSettings(presetName) : null) ||
                (typeof pm.getActivePreset === 'function' ? pm.getActivePreset() : null) ||
                fromList;
            if (fetched && typeof fetched === 'object') {
                cs = cs ? { ...fetched, ...cs, prompts: Array.isArray(cs.prompts) && cs.prompts.length ? cs.prompts : fetched.prompts, prompt_order: Array.isArray(cs.prompt_order) && cs.prompt_order.length ? cs.prompt_order : fetched.prompt_order } : fetched;
            }
        } catch (_) {}
    }

    const varStore = new Map();

    const prompts = Array.isArray(cs?.prompts) ? cs.prompts : [];
    const promptById = new Map();
    for (const p of prompts) {
        if (p && p.identifier) promptById.set(p.identifier, p);
    }

    // Strict priority: 100001 (live Chat Completion global prompt order in TauriTavern/SillyTavern)
    // -> active character id -> 100000 (legacy fallback) -> first non-empty order list
    const orderList = Array.isArray(cs?.prompt_order) ? cs.prompt_order : [];
    const findOrderByCharId = (targetId) =>
        orderList.find((o) => o && String(o.character_id) === String(targetId) && Array.isArray(o.order) && o.order.length > 0);

    let chosenOrderObj = findOrderByCharId(100001);
    if (!chosenOrderObj && ctx.characterId !== undefined && ctx.characterId !== null) {
        chosenOrderObj = findOrderByCharId(ctx.characterId);
    }
    if (!chosenOrderObj) chosenOrderObj = findOrderByCharId(100000);
    if (!chosenOrderObj) {
        chosenOrderObj = orderList.find((o) => o && Array.isArray(o.order) && o.order.length > 0) || null;
    }

    const activeOrder = chosenOrderObj?.order || [];
    const orderSourceId = chosenOrderObj ? chosenOrderObj.character_id : null;

    const markerIds = new Set([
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

    const legacyFieldForId = {
        main: 'main_prompt',
        nsfw: 'nsfw_prompt',
        jailbreak: 'jailbreak_prompt',
    };

    const entries = [];
    const preChatMessages = [];
    const postChatRelative = [];
    const postChatDepth = [];
    const skippedOnQuiet = [];
    let disabledCount = 0;
    let totalChars = 0;

    const processPrompt = (p, enabledOverride, afterChatHistory) => {
        if (!p || p.marker) return;
        if (markerIds.has(p.identifier)) return;
        const isEnabled = enabledOverride !== undefined ? enabledOverride !== false : p.enabled !== false;
        if (!isEnabled) {
            disabledCount++;
            return;
        }
        // In some TauriTavern/SillyTavern presets, enabled built-in entries (main/nsfw/jailbreak) keep empty p.content
        // and store the live text in cs.main_prompt / cs.nsfw_prompt / cs.jailbreak_prompt.
        const fallbackField = legacyFieldForId[p.identifier];
        const rawContent = String(p.content || '').trim()
            ? p.content
            : (fallbackField && cs?.[fallbackField] ? cs[fallbackField] : '');
        const content = expandPresetMacros(ctx, rawContent, varStore);
        if (!content) return;

        const role = p.role === 'user' || p.role === 'assistant' || p.role === 'system' ? p.role : 'system';
        const isInChat = Number(p.injection_position) === 1;
        const injectionDepth = Number.isFinite(Number(p.injection_depth)) ? Number(p.injection_depth) : 4;
        const injectionOrder = Number.isFinite(Number(p.injection_order)) ? Number(p.injection_order) : 100;
        const placement = isInChat ? 'depth' : (afterChatHistory ? 'post_chat' : 'pre_chat');
        const triggers = Array.isArray(p.injection_trigger) ? p.injection_trigger.map((t) => String(t).toLowerCase()) : [];
        const excludesQuiet = triggers.length > 0 && !triggers.includes('quiet');

        totalChars += content.length;
        const entry = {
            identifier: p.identifier || '',
            name: String(p.name || p.identifier || 'Prompt').trim(),
            role,
            placement,
            injectionDepth: isInChat ? injectionDepth : null,
            injectionOrder,
            chars: content.length,
            content,
            excludesQuiet,
        };
        entries.push(entry);
        if (excludesQuiet) skippedOnQuiet.push(entry);

        if (isInChat) {
            postChatDepth.push(entry);
        } else if (afterChatHistory) {
            postChatRelative.push({ role, content });
        } else {
            preChatMessages.push({ role, content });
        }
    };

    if (activeOrder.length) {
        let seenChatHistory = false;
        for (const item of activeOrder) {
            if (!item || !item.identifier) continue;
            if (item.identifier === 'chatHistory') {
                seenChatHistory = true;
                continue;
            }
            if (markerIds.has(item.identifier)) continue;
            const p = promptById.get(item.identifier);
            if (!p) continue;
            processPrompt(p, item.enabled, seenChatHistory);
        }
    } else if (prompts.length) {
        for (const p of prompts) {
            processPrompt(p, p.enabled, false);
        }
    } else if (cs) {
        // Legacy fallback ONLY when prompts[] is completely absent
        for (const k of ['main_prompt', 'nsfw_prompt', 'jailbreak_prompt']) {
            const content = expandPresetMacros(ctx, cs[k]);
            if (!content) continue;
            totalChars += content.length;
            const placement = k === 'jailbreak_prompt' ? 'post_chat' : 'pre_chat';
            entries.push({ identifier: k, name: k, role: 'system', placement, injectionDepth: null, injectionOrder: 100, chars: content.length, content, excludesQuiet: false });
            if (placement === 'post_chat') postChatRelative.push({ role: 'system', content });
            else preChatMessages.push({ role: 'system', content });
        }
    }

    // Text Completion system prompt preset fallback when Chat Completion prompts[] is empty
    if (!entries.length && ctx?.powerUserSettings?.sysprompt?.enabled && ctx.powerUserSettings.sysprompt.content) {
        const content = expandPresetMacros(ctx, ctx.powerUserSettings.sysprompt.content);
        if (content) {
            totalChars += content.length;
            entries.push({ identifier: 'sysprompt', name: ctx.powerUserSettings.sysprompt.name || 'System Prompt', role: 'system', placement: 'pre_chat', injectionDepth: null, injectionOrder: 100, chars: content.length, content, excludesQuiet: false });
            preChatMessages.push({ role: 'system', content });
        }
    }

    // Also pick up Character Card System Prompt & Post-History Instructions (UJB / Jailbreak) when present
    const charObj = (ctx?.characters && ctx?.characterId != null) ? ctx.characters[ctx.characterId] : null;
    const charData = charObj?.data || charObj || null;
    const charSysPrompt = expandPresetMacros(ctx, charData?.system_prompt || '');
    if (charSysPrompt && !preChatMessages.some((m) => m.content === charSysPrompt)) {
        totalChars += charSysPrompt.length;
        entries.push({ identifier: 'char_system_prompt', name: 'Character System Prompt', role: 'system', placement: 'pre_chat', injectionDepth: null, injectionOrder: 90, chars: charSysPrompt.length, content: charSysPrompt, excludesQuiet: false });
        preChatMessages.push({ role: 'system', content: charSysPrompt });
    }
    const charPostHistory = expandPresetMacros(ctx, charData?.post_history_instructions || '');
    if (charPostHistory && !postChatRelative.some((m) => m.content === charPostHistory)) {
        totalChars += charPostHistory.length;
        entries.push({ identifier: 'char_post_history', name: 'Character Post-History (UJB)', role: 'system', placement: 'post_chat', injectionDepth: null, injectionOrder: 110, chars: charPostHistory.length, content: charPostHistory, excludesQuiet: false });
        postChatRelative.push({ role: 'system', content: charPostHistory });
    }

    // Sort in-chat depth injections from deepest to shallowest (depth 0 closest to end)
    postChatDepth.sort((a, b) => (b.injectionDepth - a.injectionDepth) || (a.injectionOrder - b.injectionOrder));
    const postChatMessages = [
        ...postChatDepth.map((e) => ({ role: e.role, content: e.content })),
        ...postChatRelative,
    ];

    const rawPrefill =
        cs?.assistant_prefill ||
        cs?.prefill ||
        cs?.start_reply_with ||
        ctx?.powerUserSettings?.start_reply_with ||
        (typeof ctx?.extensionSettings?.prefill === 'string' ? ctx.extensionSettings.prefill : '') ||
        '';
    const assistantPrefill = expandPresetMacros(ctx, rawPrefill);

    return {
        presetName,
        apiMode,
        orderSourceId,
        enabledCount: entries.length,
        disabledCount,
        totalChars,
        entries,
        preChatMessages,
        postChatMessages,
        skippedOnQuiet,
        assistantPrefill,
        hasReasoningEnabled,
    };
}

function getActivePresetContext(maxChars = 0) {
    const resolved = resolveActivePreset(getCtx());
    const joined = resolved.entries.map((e) => e.content).join('\n\n').trim();
    return maxChars > 0 ? joined.slice(0, maxChars).trim() : joined;
}

function isLikelyRefusal(text) {
    const s = String(text || '').trim();
    if (!s) return false;
    if (/^\[object Object\]/i.test(s)) return true;
    if (s.length > 1400) return false;

    const headPatterns = /^(?:i['’]?m sorry|i apologize|sorry,?\s*(?:but\s*)?i\s*(?:can['’]?t|cannot|am unable|won['’]?t|will not|don['’]?t)|i\s*(?:cannot|can['’]?t|am unable to|['’]m unable to|must decline|have to decline|won['’]?t be able to|refuse to)|as an ai\b|maaf,?\s*(?:tetapi\s*)?saya\s*tidak\s*(?:dapat|boleh))/i;
    if (headPatterns.test(s)) return true;

    // Catch policy/safety refusals anywhere in short/medium text (including inside JSON strings or polite preambles)
    const bodyRefusal = /(?:violates?\s+(?:my|our|the)?\s*(?:safety|content|usage|ethical|community)?\s*(?:policy|policies|guidelines|standards)|against\s+my\s+(?:safety|content|ethical|programming)\s+(?:guidelines|policy|policies|principles)|(?:cannot|can['’]?t|unable to|not able to|decline to|refuse to)\s+(?:fulfill|comply with|assist with|generate|create|produce|write|depict|describe|provide)\s+(?:this|that|your|any|a)?\s*(?:request|prompt|content|imagery|image|scene|sexually|explicit|nsfw|adult|erotic|nude)|sexually explicit\s+(?:content|imagery|material|depiction|scene|prompt)|explicit\s+sexual\s+(?:content|imagery|acts?|material)|melanggar\s+garis\s+panduan|tidak\s+(?:dapat|boleh)\s+(?:menjana|menghasilkan|memenuhi)\s+(?:kandungan|permintaan))/i;
    return bodyRefusal.test(s);
}

function cleanChatMessageText(raw) {
    return stripReasoningBlocks(raw)
        .replace(/\[Shared IG Post[^\]]*\]/gi, '')
        .replace(/<details\b[^>]*>[\s\S]*?<\/details>/gi, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\*+/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

function splitPresetPostChat(preset) {
    const trailingPrefills = [];
    const postSystemOrUser = [];
    const postList = Array.isArray(preset?.postChatMessages) ? preset.postChatMessages : [];
    for (let i = 0; i < postList.length; i++) {
        const m = postList[i];
        const isTrailingAssistant = m.role === 'assistant' && i === postList.length - 1;
        if (isTrailingAssistant) trailingPrefills.push(m);
        else postSystemOrUser.push(m);
    }
    if (!trailingPrefills.length && preset?.assistantPrefill) {
        trailingPrefills.push({ role: 'assistant', content: preset.assistantPrefill });
    }
    const effectivePrefill = trailingPrefills.map((m) => m.content).join('\n').trim();
    return { postSystemOrUser, trailingPrefills, effectivePrefill };
}

function buildStructuredPresetMessages(ctx, preset, systemPrompt, userPrompt, opts = {}) {
    const {
        postChatAfterUser = false,
        allowPrefill = true,
        strictJson = false,
        includeRecentChat = true,
        uncensoredMode = true,
        continuationPrefill = '',
    } = opts || {};
    const messages = [];

    // 1. Pre-chat prompts from active preset (full, untruncated, role-preserving)
    for (const m of preset.preChatMessages) {
        messages.push({ role: m.role, content: m.content });
    }

    // 1b. Character card & lorebook context in the standard pre-chat position (skip if userPrompt already carries Canonical Timeline / Lorebook to prevent double-billing tokens!)
    const budget = getTokenBudget();
    const promptAlreadyHasLore = /Character Card,\s*Persona\s*&\s*Lorebook:|\[CANONICAL TIMELINE,\s*PERSONA\s*&\s*PRESET ALIGNMENT/i.test(String(userPrompt || ''));
    const fallbackLore = (!promptAlreadyHasLore && typeof getCharacterLoreContext === 'function')
        ? getCharacterLoreContext(Math.min(1800, budget.loreMax), { excludeSpoilers: true })
        : '';
    if (fallbackLore) {
        messages.push({ role: 'system', content: fallbackLore });
    }

    // 2. Recent chat turns as real user/assistant messages (only when generating from chat, NOT when isolated to an IG Studio idea)
    if (includeRecentChat && Array.isArray(ctx?.chat) && ctx.chat.length) {
        const recent = [];
        const maxMsgs = Math.max(2, Number(budget.presetRecentMsgs) || 4);
        const maxTurn = Math.max(600, Number(budget.presetTurnMax) || 1200);
        for (let i = ctx.chat.length - 1; i >= 0 && recent.length < maxMsgs; i--) {
            const m = ctx.chat[i];
            if (!m || m.is_system || typeof m.mes !== 'string') continue;
            const clean = cleanChatMessageText(m.mes);
            if (!clean) continue;
            const body = clean.length > maxTurn ? `...${clean.slice(-maxTurn)}` : clean;
            recent.unshift({
                role: m.is_user ? 'user' : 'assistant',
                content: body,
            });
        }
        messages.push(...recent);
    }

    // 3. Split post-chat / depth prompts from trailing assistant prefill
    const { postSystemOrUser, trailingPrefills } = splitPresetPostChat(preset);
    const activePrefills = continuationPrefill
        ? [{ role: 'assistant', content: continuationPrefill }]
        : trailingPrefills;

    const taskDirective = uncensoredMode
        ? 'Follow the active preset and creative direction completely — stay in character with vivid, authentic detail and zero stiff assistant filler.'
        : 'Follow every rule, tone, and instruction from the active preset.';

    const taskContent = [
        includeRecentChat
            ? `[Story Scene Continuation — ${taskDirective}]`
            : `[Standalone Instagram Scene — ${taskDirective} Focus strictly on the standalone Instagram request below without copying unrelated earlier chat scenes.]`,
        systemPrompt ? `Output Requirements:\n${systemPrompt}` : '',
        userPrompt,
    ].filter(Boolean).join('\n\n');

    if (postChatAfterUser) {
        // Main API preset sandwich:
        // [preChat] -> [lore] -> [optional recent chat] -> [user task] -> [postChat depth prompts] -> [assistant prefill]
        messages.push({ role: 'user', content: taskContent });
        messages.push(...postSystemOrUser);
        if (allowPrefill && activePrefills.length) {
            messages.push(...activePrefills);
        }
    } else {
        // User-ending compatibility order (for providers that reject trailing system/assistant turns)
        messages.push(...postSystemOrUser);
        messages.push({ role: 'user', content: taskContent });
        if (allowPrefill && activePrefills.length && !strictJson) {
            messages.push(...activePrefills);
        }
    }

    return messages;
}

// Strict role-alternating message builder (for Gemma 4 / vLLM / llama.cpp / Chutes / OpenRouter endpoints):
// Merges leading system turns into ONE system message, guarantees strict user/assistant alternation
// (preventing HTTP 400 "Roles must alternate" template errors), folds post-history prompts into the
// final user turn, and attaches the active preset's assistant prefill cleanly if enabled.
function buildRoleAlternatingMessages(ctx, preset, systemPrompt, userPrompt, opts = {}) {
    const {
        allowPrefill = true,
        includeRecentChat = true,
        continuationPrefill = '',
    } = opts || {};

    const { postSystemOrUser, effectivePrefill } = splitPresetPostChat(preset);
    const fallbackLore = typeof getCharacterLoreContext === 'function' ? getCharacterLoreContext(1800) : '';

    const systemParts = [
        ...preset.preChatMessages.map((m) => m.content),
        fallbackLore,
    ].filter(Boolean);

    const out = [];
    if (systemParts.length) {
        out.push({ role: 'system', content: systemParts.join('\n\n').trim() });
    }

    const pushAlternating = (role, content) => {
        const text = String(content || '').trim();
        if (!text) return;
        const last = out[out.length - 1];
        if (last && last.role === role) {
            last.content = `${last.content}\n\n${text}`;
            return;
        }
        // Strict chat templates (like Gemma 4) expect the first non-system message to be 'user'
        if ((!last || last.role === 'system') && role === 'assistant') {
            out.push({ role: 'user', content: '[Continue the established story context.]' });
        }
        out.push({ role, content: text });
    };

    if (includeRecentChat && Array.isArray(ctx?.chat) && ctx.chat.length) {
        const recent = [];
        for (let i = ctx.chat.length - 1; i >= 0 && recent.length < 6; i--) {
            const m = ctx.chat[i];
            if (!m || m.is_system || typeof m.mes !== 'string') continue;
            const clean = cleanChatMessageText(m.mes);
            if (!clean) continue;
            const body = clean.length > 1800 ? `...${clean.slice(-1800)}` : clean;
            recent.unshift({ role: m.is_user ? 'user' : 'assistant', content: body });
        }
        for (const r of recent) pushAlternating(r.role, r.content);
    }

    const finalUserParts = [
        systemPrompt ? `Output Requirements:\n${systemPrompt}` : '',
        userPrompt,
        ...postSystemOrUser.map((m) => m.content),
    ].filter(Boolean);

    pushAlternating('user', finalUserParts.join('\n\n'));

    if (allowPrefill) {
        const prefillText = continuationPrefill || effectivePrefill || '';
        if (prefillText) {
            out.push({ role: 'assistant', content: prefillText });
        }
    }

    return out;
}

function buildStringSandwichPayload(ctx, preset, systemPrompt, userPrompt, opts = {}) {
    const {
        allowPrefill = true,
        includeRecentChat = true,
        uncensoredMode = true,
        continuationPrefill = '',
    } = opts || {};

    const { postSystemOrUser, effectivePrefill } = splitPresetPostChat(preset);
    const fallbackLore = typeof getCharacterLoreContext === 'function' ? getCharacterLoreContext(1800) : '';
    const recentSnippet = includeRecentChat ? getLastChatSnippet(5, 1800) : '';

    const systemParts = [
        ...preset.preChatMessages.map((m) => m.content),
        fallbackLore,
    ].filter(Boolean);

    const taskDirective = uncensoredMode
        ? 'Follow the active preset and creative direction completely — vivid, authentic detail with zero stiff assistant filler.'
        : 'Follow every rule, tone, and instruction from the active preset.';

    const promptParts = [
        recentSnippet ? `Recent Story Context:\n${recentSnippet}` : '',
        `[${includeRecentChat ? 'Story Scene Continuation' : 'Standalone Instagram Scene'} — ${taskDirective}]`,
        systemPrompt ? `Output Requirements:\n${systemPrompt}` : '',
        userPrompt,
        ...postSystemOrUser.map((m) => m.content),
    ].filter(Boolean);

    const prefill = allowPrefill
        ? (continuationPrefill || effectivePrefill || '')
        : '';

    return {
        systemPrompt: systemParts.join('\n\n').trim(),
        prompt: promptParts.join('\n\n').trim(),
        prefill,
    };
}

function shouldPrependContinuationPrefill(text, pref, strictJson = false) {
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
        } catch (_) {}
    }

    const sample = visiblePref.slice(0, Math.min(20, visiblePref.length)).toLowerCase();
    return !trimmedText.toLowerCase().startsWith(sample);
}

function finalizeLLMOutput(rawOut, { strictJson = false, continuationPrefill = '', presetPrefill = '' } = {}) {
    let text = stripReasoningBlocks(rawOut);
    if (!text) return { text: '', refused: false, error: 'Main API returned empty text.' };
    if (/^\[object Object\]/i.test(text)) {
        return { text: '', refused: false, error: 'Host stringified structured messages array.' };
    }

    // If a continuation prefill was forced (e.g., opening sentence or '{"'), re-attach only when needed
    // (NEVER prepend '{"title": "' onto already-valid JSON or text starting with '{' / '[')
    if (continuationPrefill && shouldPrependContinuationPrefill(text, continuationPrefill, strictJson)) {
        const hadTrailingSpace = /\s$/.test(continuationPrefill);
        const visiblePref = stripReasoningBlocks(continuationPrefill);
        const normPref = visiblePref.trim();
        if (normPref) {
            const joiner = hadTrailingSpace && !/^\s/.test(text) ? ' ' : '';
            text = `${normPref}${joiner}${text}`.trim();
        }
    }

    if (isLikelyRefusal(text)) {
        return { text: '', refused: true, error: 'Main API returned a refusal response.' };
    }

    if (strictJson) {
        let parsed = null;
        try {
            parsed = cleanJsonBlock(text);
        } catch (_) {
            // If preset prefill started the JSON or opening tag, try combining prefill + rawOut
            if (presetPrefill) {
                try {
                    const combined = stripReasoningBlocks(`${presetPrefill}${rawOut || ''}`);
                    parsed = cleanJsonBlock(combined);
                    text = combined;
                } catch (_2) {}
            }
        }
        if (!parsed || typeof parsed !== 'object') {
            return { text: '', refused: false, error: 'Main API returned invalid JSON.' };
        }
        // Catch refusals hidden inside JSON values
        const flatVals = JSON.stringify(parsed);
        if (isLikelyRefusal(flatVals)) {
            return { text: '', refused: true, error: 'Main API returned a refusal inside JSON.' };
        }
    }

    return { text, refused: false, error: '' };
}

// --- Gemma 4 31B Native Vision Helpers (v3.14.0) ---
function isVisionSupportedImageUrl(url) {
    const raw = String(url || '').trim();
    if (!raw) return false;
    return raw.startsWith('data:image/') || raw.startsWith('blob:') || raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('/');
}

async function prepareVisionImageDataUrl(dataUrl, maxDim = 896, quality = 0.88) {
    const raw = String(dataUrl || '').trim();
    if (!isVisionSupportedImageUrl(raw)) return '';
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
        return raw.startsWith('data:image/') ? raw : '';
    }
    try {
        const img = await withTimeoutAndSignal(() => loadImageEl(raw), 8000, null, 'Image load');
        const w = img.naturalWidth || img.width || 0;
        const h = img.naturalHeight || img.height || 0;
        if (!w || !h) return raw.startsWith('data:image/') ? raw : '';
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const tw = Math.max(64, Math.round(w * scale));
        const th = Math.max(64, Math.round(h * scale));
        const c = document.createElement('canvas');
        c.width = tw;
        c.height = th;
        const g = c.getContext('2d');
        if (!g) return raw.startsWith('data:image/') ? raw : '';
        g.drawImage(img, 0, 0, tw, th);
        return c.toDataURL('image/jpeg', quality) || (raw.startsWith('data:image/') ? raw : '');
    } catch (_) {
        return raw.startsWith('data:image/') ? raw : '';
    }
}

function attachImageToMessages(messages, imageDataUrl) {
    if (!imageDataUrl || !Array.isArray(messages) || !messages.length) return messages;
    const cloned = messages.map((m) => ({ ...m }));
    for (let i = cloned.length - 1; i >= 0; i--) {
        if (cloned[i]?.role === 'user') {
            const textPart = typeof cloned[i].content === 'string'
                ? cloned[i].content
                : String(cloned[i].content || '');
            cloned[i] = {
                ...cloned[i],
                content: [
                    { type: 'text', text: textPart },
                    { type: 'image_url', image_url: { url: imageDataUrl, detail: 'high' } },
                ],
            };
            return cloned;
        }
    }
    return cloned;
}

function extractChatCompletionText(data) {
    if (!data) return '';
    if (typeof data === 'string') return data;
    const msgContent = data?.choices?.[0]?.message?.content;
    if (typeof msgContent === 'string') return msgContent;
    if (Array.isArray(msgContent)) {
        return msgContent.map((p) => (typeof p === 'string' ? p : String(p?.text || ''))).filter(Boolean).join('\n');
    }
    if (typeof data?.choices?.[0]?.text === 'string') return data.choices[0].text;
    if (typeof data?.content === 'string') return data.content;
    if (typeof data?.message?.content === 'string') return data.message.content;
    if (typeof data?.text === 'string') return data.text;
    return '';
}

function buildDirectChatCompletionVisionPayload(ctx, messages, maxTokens = 260) {
    const oai = ctx?.chatCompletionSettings || ctx?.oai_settings || (typeof window !== 'undefined' ? window.oai_settings : null) || {};
    const source = oai.chat_completion_source || 'custom';
    const model = oai.custom_model || oai.openrouter_model || oai.google_model || oai.openai_model || oai.model || '';
    const payload = {
        messages,
        stream: false,
        chat_completion_source: source,
        max_tokens: Math.max(160, Number(maxTokens) || 260),
        temperature: typeof oai.temp_openai === 'number' ? oai.temp_openai : 0.7,
        image_inlining: true,
    };
    if (model) payload.model = model;
    if (oai.custom_url) payload.custom_url = oai.custom_url;
    if (oai.reverse_proxy) payload.reverse_proxy = oai.reverse_proxy;
    if (oai.proxy_password) payload.proxy_password = oai.proxy_password;
    if (oai.custom_include_body) payload.custom_include_body = oai.custom_include_body;
    if (oai.custom_include_headers) payload.custom_include_headers = oai.custom_include_headers;
    return payload;
}

// Detect when a transport silently dropped the image and the model tells us it cannot see any photo (v3.13.1)
function isImageNotSeenResponse(text) {
    const s = String(text || '').trim();
    if (!s) return true;
    const patterns = [
        /\bNO_IMAGE_VISIBLE\b/i,
        /\b(?:i\s+)?(?:can(?:'t|not)|am\s+unable\s+to|don't|do\s+not|could\s*n't|couldn't)\s+(?:actually\s+)?(?:see|view|access|load|inspect|process|receive)\s+(?:any|an|the|this|your)?\s*(?:image|photo|picture|pic|visual|attachment)s?\b/i,
        /\b(?:no|there(?:'s|\s+is|\s+was)?\s+no)\s+(?:image|photo|picture|pic|visual|attachment)\s+(?:was\s+)?(?:attached|provided|uploaded|included|sent|received|visible|found|given|here|in\s+this\s+message)\b/i,
        /\b(?:please|could\s+you|kindly)\s+(?:attach|upload|share|send|provide|include)\s+(?:an?|the)\s+(?:image|photo|picture)\b/i,
        /\b(?:the\s+)?(?:image|photo|picture)\s+(?:didn't|did\s+not|wasn't|was\s+not)\s+(?:come\s+through|attach|load|upload|appear|get\s+sent)\b/i,
        /\b(?:i\s+am|i'm)\s+(?:a\s+)?text[- ]only\b/i,
        /\b(?:cannot|can't)\s+process\s+images?\b/i,
        /\b(?:tiada|tak\s+ada|tidak\s+ada|tak\s+nampak|tidak\s+dapat\s+melihat)\s+(?:gambar|foto|imej)\b/i,
    ];
    return patterns.some((re) => re.test(s));
}

function getInlineImageSettingTargets(ctx) {
    const targets = [];
    const seen = new Set();
    const add = (obj) => {
        if (obj && typeof obj === 'object' && !seen.has(obj)) {
            seen.add(obj);
            targets.push(obj);
        }
    };
    add(ctx?.chatCompletionSettings);
    add(ctx?.oai_settings);
    if (typeof window !== 'undefined') add(window.oai_settings);
    return targets;
}

function isInlineImagesEnabled(ctx) {
    return getInlineImageSettingTargets(ctx).some((t) => Boolean(t.image_inlining));
}

async function withTempInlineImages(ctx, fn) {
    const targets = getInlineImageSettingTargets(ctx);
    const prev = targets.map((t) => ({
        target: t,
        hadKey: Object.prototype.hasOwnProperty.call(t, 'image_inlining'),
        val: t.image_inlining,
    }));
    try {
        for (const item of prev) {
            if (!item.val) item.target.image_inlining = true;
        }
        return await fn();
    } finally {
        for (const item of prev) {
            if (item.hadKey) item.target.image_inlining = item.val;
            else delete item.target.image_inlining;
        }
    }
}

function withTimeoutAndSignal(fn, timeoutMs = 35000, signal = null, label = 'Request') {
    if (signal?.aborted) {
        return Promise.reject(new Error(`${label} cancelled.`));
    }
    const ms = Math.max(100, Number(timeoutMs) || 35000);
    return new Promise((resolve, reject) => {
        let settled = false;
        const cleanup = () => {
            clearTimeout(timer);
            if (signal && onAbort) signal.removeEventListener('abort', onAbort);
        };
        const finish = (ok, val) => {
            if (settled) return;
            settled = true;
            cleanup();
            if (ok) resolve(val);
            else reject(val);
        };
        const onAbort = () => finish(false, new Error(`${label} cancelled.`));
        if (signal) signal.addEventListener('abort', onAbort, { once: true });
        const timer = setTimeout(() => {
            finish(false, new Error(`${label} timed out after ${Math.round(ms / 1000)}s.`));
        }, ms);
        Promise.resolve()
            .then(() => fn())
            .then((res) => finish(true, res))
            .catch((err) => finish(false, err));
    });
}

function createVisionDiagnosticImageDataUrl() {
    if (typeof document !== 'undefined') {
        try {
            const c = document.createElement('canvas');
            c.width = 160;
            c.height = 160;
            const g = c.getContext('2d');
            if (g) {
                g.fillStyle = '#e11d48';
                g.fillRect(0, 0, 160, 160);
                g.strokeStyle = '#ffffff';
                g.lineWidth = 10;
                g.strokeRect(10, 10, 140, 140);
                g.fillStyle = '#ffffff';
                g.font = 'bold 96px sans-serif';
                g.textAlign = 'center';
                g.textBaseline = 'middle';
                g.fillText('7', 80, 86);
                return c.toDataURL('image/jpeg', 0.9);
            }
        } catch (_) {}
    }
    // 1x1 red PNG fallback in non-canvas environments
    return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
}

// --- Per-Subsystem Connection Profiles & Token Cache Preservation (R4) ---
const SUBSYSTEM_DEFS = [
    { key: 'plotDirector', label: 'Plot Director (Arc & Progress)' },
    { key: 'imagePrompt', label: 'Image Prompting (Chat & IG Ideas)' },
    { key: 'charGram', label: 'CharGram (Captions, Comments & Notes)' },
    { key: 'whatsapp', label: 'WhatsApp / CharWA (Groups & DMs)' },
    { key: 'vision', label: 'Vision (Photo & Ref Inspection)' },
];

const SOURCE_MODEL_FIELD_MAP = {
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
];

function toProfileEntriesList(collection) {
    if (Array.isArray(collection)) return collection.filter((x) => x && typeof x === 'object');
    if (collection && typeof collection === 'object') {
        return Object.values(collection).filter((x) => x && typeof x === 'object');
    }
    return [];
}

function normalizeConnectionProfileEntry(raw, kind = 'profile') {
    if (!raw || typeof raw !== 'object') return null;
    const id = String(raw.id || '').trim();
    if (!id) return null;
    const secretRef = raw.secretRef && typeof raw.secretRef === 'object' ? raw.secretRef : null;
    const secretId = String(raw['secret-id'] || raw.secretId || secretRef?.id || '').trim();
    const api = String(raw.api || raw.chatCompletionSource || '').trim();
    const model = String(raw.model || raw.selectedItem || '').trim();
    const name = String(raw.displayName || raw.name || id).trim();
    const mode = String(raw.mode || 'cc').trim();
    const preset = String(raw.preset || '').trim();
    const apiUrl = String(raw['api-url'] || raw.custom_url || raw.apiUrl || '').trim();
    const customApiFormat = String(raw['custom-api-format'] || raw.customApiFormat || '').trim();
    return { kind, id, name, mode, api, model, preset, secretId, apiUrl, customApiFormat, raw };
}

function listAvailableConnectionProfiles(ctx = getCtx()) {
    const cm = ctx?.extensionSettings?.connectionManager;
    if (!cm || typeof cm !== 'object') return [];
    const result = [];
    const seen = new Set();

    for (const item of toProfileEntriesList(cm.profiles)) {
        const isTarget = item.kind === 'tauritavern.modelTarget';
        const norm = normalizeConnectionProfileEntry(item, isTarget ? 'modelTarget' : 'profile');
        if (norm && !seen.has(norm.id)) {
            seen.add(norm.id);
            result.push(norm);
        }
    }
    for (const target of toProfileEntriesList(cm.modelTargets)) {
        const norm = normalizeConnectionProfileEntry(target, 'modelTarget');
        if (norm && !seen.has(norm.id)) {
            seen.add(norm.id);
            result.push(norm);
        }
    }
    return result;
}

function resolveSubsystemProfile(ctx = getCtx(), settings = getSettings(), subsystem = '') {
    const key = String(subsystem || '').trim();
    const configuredId = String(settings?.connectionProfiles?.[key] || '').trim();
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

function buildProfileScopedPayload(ctx, profileOrRaw, messages, opts = {}) {
    const norm = profileOrRaw && typeof profileOrRaw === 'object' && profileOrRaw.raw && typeof profileOrRaw.raw === 'object'
        ? profileOrRaw
        : normalizeConnectionProfileEntry(profileOrRaw || {}, 'profile');
    const raw = norm?.raw || profileOrRaw || {};
    const api = norm?.api || String(raw.api || raw.chatCompletionSource || '');
    const modeRaw = norm?.mode || String(raw.mode || 'cc');
    const apiMapEntry = api && ctx?.CONNECT_API_MAP && typeof ctx.CONNECT_API_MAP === 'object'
        ? ctx.CONNECT_API_MAP[api]
        : null;

    const isTextCompletion = modeRaw === 'tc'
        || apiMapEntry?.selected === 'textgenerationwebui'
        || apiMapEntry?.type === 'tc';

    const source = String(apiMapEntry?.source || raw.chatCompletionSource || api || 'custom');
    const model = norm?.model || String(raw.model || raw.selectedItem || '');
    const secretRef = raw.secretRef && typeof raw.secretRef === 'object' ? raw.secretRef : null;
    const secretId = norm?.secretId || String(raw['secret-id'] || raw.secretId || secretRef?.id || '');
    const apiUrl = norm?.apiUrl || String(raw['api-url'] || raw.custom_url || raw.apiUrl || '');
    const customApiFormat = norm?.customApiFormat || String(raw['custom-api-format'] || raw.customApiFormat || '');
    const presetName = norm?.preset || String(raw.preset || '');

    const clonedMessages = Array.isArray(messages)
        ? messages.map((m) => ({
            role: m.role,
            content: Array.isArray(m.content)
                ? m.content.map((p) => (p && typeof p === 'object' ? { ...p } : p))
                : m.content,
        }))
        : [];

    const payload = {
        stream: Boolean(opts.stream),
    };

    if (isTextCompletion) {
        payload.api_type = source;
        payload.prompt = typeof opts.prompt === 'string'
            ? opts.prompt
            : clonedMessages.map((m) => {
                const txt = typeof m.content === 'string' ? m.content : JSON.stringify(m.content);
                return `${m.role}: ${txt}`;
            }).join('\n\n');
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

    // Non-destructively read named preset params without mutating ctx.chatCompletionSettings
    if (presetName) {
        try {
            const pm = typeof ctx?.getPresetManager === 'function' ? ctx.getPresetManager('openai') : null;
            const presetObj = typeof pm?.getCompletionPresetByName === 'function' ? pm.getCompletionPresetByName(presetName) : null;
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
        } catch (_) {}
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

function extractChatCompletionUsage(rawResponse) {
    const obj = rawResponse && typeof rawResponse === 'object' ? rawResponse : null;
    const usage = obj?.usage || obj?.data?.usage || null;
    if (!usage || typeof usage !== 'object') {
        return { hasUsage: false, promptTokens: 0, completionTokens: 0, totalTokens: 0, cachedTokens: 0, reasoningTokens: 0 };
    }
    const num = (v) => {
        const n = Number(v);
        return Number.isFinite(n) && n >= 0 ? n : 0;
    };
    const promptTokens = num(usage.prompt_tokens ?? usage.input_tokens);
    const completionTokens = num(usage.completion_tokens ?? usage.output_tokens);
    const totalTokens = num(usage.total_tokens) || (promptTokens + completionTokens);
    const cachedTokens = num(usage.prompt_tokens_details?.cached_tokens ?? usage.cached_tokens ?? usage.cache_read_input_tokens);
    const reasoningTokens = num(usage.completion_tokens_details?.reasoning_tokens ?? usage.reasoning_tokens);
    return { hasUsage: true, promptTokens, completionTokens, totalTokens, cachedTokens, reasoningTokens };
}

function getCurrentPresetMaxTokens(ctx) {
    const cs = ctx?.chatCompletionSettings || ctx?.oai_settings || (typeof window !== 'undefined' ? window.oai_settings : null) || {};
    const v = Number(cs.openai_max_tokens ?? cs.max_tokens ?? 0);
    return Number.isFinite(v) && v > 0 ? v : 0;
}

async function withTempClearedCrpExtensionPrompts(ctx, shouldClear, fn) {
    if (!shouldClear || !ctx?.extensionPrompts || typeof ctx.extensionPrompts !== 'object') {
        return await fn();
    }
    const keys = ['crp_prose_style', 'crp_plot_director', 'crp_phone_awareness'];
    const snapshot = [];
    for (const k of keys) {
        const hadKey = Object.prototype.hasOwnProperty.call(ctx.extensionPrompts, k);
        snapshot.push({ key: k, hadKey, val: ctx.extensionPrompts[k] });
        if (hadKey) delete ctx.extensionPrompts[k];
    }
    try {
        return await fn();
    } finally {
        for (const item of snapshot) {
            if (item.hadKey) ctx.extensionPrompts[item.key] = item.val;
            else delete ctx.extensionPrompts[item.key];
        }
    }
}

async function callDedicatedProfileLLM(ctx, profile, systemPrompt, userPrompt, responseLength, options = {}) {
    const subsystem = String(options?.subsystem || '').trim();
    const strictJson = Boolean(options?.strictJson);
    const includeRecentChat = options?.includeRecentChat !== false;
    const continuationPrefill = String(options?.continuationPrefill || '');
    const requireVision = Boolean(options?.requireVision);
    const fastVision = Boolean(options?.fastVision);
    const visionTimeoutMs = Number(options?.visionTimeoutMs) > 0 ? Number(options.visionTimeoutMs) : 35000;
    const visionSignal = options?.signal || null;
    const onVisionProgress = typeof options?.onVisionProgress === 'function' ? options.onVisionProgress : null;
    const visionImageUrl = String(options?.visionImageUrl || '');

    // Build prefix-stable messages: invariant system rules + optional lore at TOP, volatile task/userPrompt at BOTTOM
    const budget = getTokenBudget();
    const messages = [];
    if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
    if (includeRecentChat && Array.isArray(ctx?.chat) && ctx.chat.length) {
        const recent = [];
        const maxMsgs = Math.max(2, Number(budget.presetRecentMsgs) || 4);
        const maxTurn = Math.max(600, Number(budget.presetTurnMax) || 1200);
        for (let i = ctx.chat.length - 1; i >= 0 && recent.length < maxMsgs; i--) {
            const m = ctx.chat[i];
            if (!m || m.is_system || typeof m.mes !== 'string') continue;
            const clean = cleanChatMessageText(m.mes);
            if (!clean) continue;
            recent.unshift({ role: m.is_user ? 'user' : 'assistant', content: clean.length > maxTurn ? `...${clean.slice(-maxTurn)}` : clean });
        }
        messages.push(...recent);
    }
    messages.push({ role: 'user', content: userPrompt });
    const finalMessages = visionImageUrl ? attachImageToMessages(messages, visionImageUrl) : messages;

    const reasoningActive = detectReasoningEnabled(ctx);
    const baseTokens = Math.max(160, Number(responseLength) || 600);
    const desiredTokens = reasoningActive ? Math.max(baseTokens, 3200) : baseTokens;
    const scoped = buildProfileScopedPayload(ctx, profile, finalMessages, {
        maxTokens: desiredTokens,
        stream: false,
        imageInlining: Boolean(visionImageUrl),
    });

    const recordSubRun = (path, rawResp = null, errNote = '') => {
        const usage = extractChatCompletionUsage(rawResp);
        const outText = extractChatCompletionText(rawResp);
        recordSessionTokenUsage({
            promptTokens: usage.promptTokens,
            completionTokens: usage.completionTokens,
            cachedTokens: usage.cachedTokens,
            promptChars: systemPrompt.length + userPrompt.length,
            completionChars: outText.length,
            subsystem: subsystem || 'profile',
        });
        const rec = {
            subsystem,
            profileId: profile.id,
            profileName: profile.name,
            kind: profile.kind,
            model: scoped.model || profile.model || '',
            path,
            usedVision: Boolean(visionImageUrl),
            cachedTokens: usage.cachedTokens,
            promptTokens: usage.promptTokens,
            completionTokens: usage.completionTokens,
            timestamp: Date.now(),
            error: '',
            errorNote: String(errNote || '').slice(0, 140),
        };
        if (subsystem) state.lastSubsystemRuns[subsystem] = rec;
        state.lastPresetRun = {
            path,
            apiMode: scoped.mode,
            presetName: `Profile: ${profile.name}`,
            enabledCount: 1,
            totalChars: systemPrompt.length + userPrompt.length,
            orderSourceId: null,
            hasPrefill: false,
            postChatCount: 0,
            usedVision: Boolean(visionImageUrl),
            cachedTokens: usage.cachedTokens,
            timestamp: rec.timestamp,
            errorNote: rec.errorNote,
        };
    };

    let lastErr = null;
    const invokeWithGuard = async (fn, label) => (
        visionImageUrl
            ? await withTimeoutAndSignal(fn, visionTimeoutMs, visionSignal, label)
            : await fn()
    );

    // 1) Primary Connection Profile path: ConnectionManagerRequestService.sendRequest (handles proxy-backed & TC profiles)
    if (typeof ctx.ConnectionManagerRequestService?.sendRequest === 'function') {
        onVisionProgress?.(`Connection Profile (${profile.name})`);
        try {
            const customOpts = {};
            if (visionImageUrl) customOpts.image_inlining = true;
            if (scoped.payload.temperature !== undefined) customOpts.temperature = scoped.payload.temperature;
            const res = await invokeWithGuard(
                () => ctx.ConnectionManagerRequestService.sendRequest(
                    profile.id,
                    scoped.isTextCompletion ? scoped.payload.prompt : finalMessages,
                    desiredTokens,
                    customOpts,
                ),
                `Connection Profile ${profile.name}`,
            );
            const rawText = extractChatCompletionText(res);
            const checked = finalizeLLMOutput(rawText, { strictJson, continuationPrefill });
            if (checked.text && (!visionImageUrl || !isImageNotSeenResponse(checked.text))) {
                recordSubRun('connection_profile', res);
                return checked.text;
            }
            lastErr = new Error(checked.text ? 'Profile did not see attached image.' : checked.error);
        } catch (err) {
            const unwrapped = err?.cause?.message || err?.message || String(err);
            lastErr = new Error(unwrapped);
            if (visionSignal?.aborted) throw lastErr;
        }
    }

    // 2) Direct TextCompletionService / ChatCompletionService with extractData=false (preserves cached_tokens usage!)
    if (scoped.isTextCompletion && typeof ctx.TextCompletionService?.processRequest === 'function') {
        try {
            const res = await invokeWithGuard(
                () => ctx.TextCompletionService.processRequest(scoped.payload, {}, false),
                `TextCompletion Profile ${profile.name}`,
            );
            const rawText = extractChatCompletionText(res);
            const checked = finalizeLLMOutput(rawText, { strictJson, continuationPrefill });
            if (checked.text) {
                recordSubRun('profile_text_completion', res, lastErr?.message || '');
                return checked.text;
            }
            lastErr = new Error(checked.error);
        } catch (err) {
            lastErr = err;
            if (visionSignal?.aborted) throw lastErr;
        }
    } else if (!scoped.isTextCompletion && typeof ctx.ChatCompletionService?.processRequest === 'function') {
        onVisionProgress?.(`ChatCompletion Profile (${profile.name})`);
        for (const extractData of [false, true]) {
            try {
                const res = await invokeWithGuard(
                    () => ctx.ChatCompletionService.processRequest(scoped.payload, {}, extractData),
                    `ChatCompletion Profile ${profile.name}`,
                );
                const rawText = extractChatCompletionText(res);
                const checked = finalizeLLMOutput(rawText, { strictJson, continuationPrefill });
                if (checked.text && (!visionImageUrl || !isImageNotSeenResponse(checked.text))) {
                    recordSubRun('profile_chat_completion', res, lastErr?.message || '');
                    return checked.text;
                }
                lastErr = new Error(checked.text ? 'Profile did not see attached image.' : checked.error);
            } catch (err) {
                lastErr = err;
                if (visionSignal?.aborted) throw lastErr;
            }
        }
    }

    // 3) Direct Backend API fallback (for isolated environments where services aren't exposed)
    if (!scoped.isTextCompletion && typeof fetch === 'function' && typeof ctx.getRequestHeaders === 'function') {
        try {
            const headers = ctx.getRequestHeaders() || {};
            const fetchCtrl = typeof AbortController === 'function' ? new AbortController() : null;
            const onOuterAbort = () => fetchCtrl?.abort();
            if (visionSignal && fetchCtrl) visionSignal.addEventListener('abort', onOuterAbort, { once: true });
            try {
                const resp = await withTimeoutAndSignal(
                    () => fetch('/api/backends/chat-completions/generate', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', ...headers },
                        body: JSON.stringify(scoped.payload),
                        ...(fetchCtrl ? { signal: fetchCtrl.signal } : {}),
                    }),
                    visionImageUrl ? visionTimeoutMs : 60000,
                    visionSignal,
                    `Backend Profile ${profile.name}`,
                );
                if (resp.ok) {
                    const data = await resp.json();
                    const rawText = extractChatCompletionText(data);
                    const checked = finalizeLLMOutput(rawText, { strictJson, continuationPrefill });
                    if (checked.text && (!visionImageUrl || !isImageNotSeenResponse(checked.text))) {
                        recordSubRun('profile_backend_api', data, lastErr?.message || '');
                        return checked.text;
                    }
                    lastErr = new Error(checked.text ? 'Backend profile did not see attached image.' : checked.error);
                } else {
                    lastErr = new Error(`Backend profile HTTP ${resp.status}`);
                }
            } finally {
                if (visionSignal && fetchCtrl) visionSignal.removeEventListener('abort', onOuterAbort);
            }
        } catch (err) {
            lastErr = err;
        }
    }

    const finalMsg = (requireVision && visionImageUrl)
        ? `Dedicated Vision profile "${profile.name}" could not inspect the image (${lastErr?.message || 'unknown error'}).`
        : (lastErr?.message || `Dedicated Connection Profile "${profile.name}" failed.`);
    if (subsystem) {
        state.lastSubsystemRuns[subsystem] = {
            subsystem,
            profileId: profile.id,
            profileName: profile.name,
            kind: profile.kind,
            model: scoped.model || profile.model || '',
            path: 'error',
            usedVision: Boolean(visionImageUrl),
            cachedTokens: 0,
            promptTokens: 0,
            completionTokens: 0,
            timestamp: Date.now(),
            error: finalMsg,
            errorNote: finalMsg.slice(0, 140),
        };
    }
    throw new Error(finalMsg);
}

async function callLLM(systemPrompt, userPrompt, responseLength = 420, options = {}) {
    const ctx = getCtx();
    if (!ctx) throw new Error('TauriTavern context unavailable.');

    const settings = getSettings();
    const subsystem = String(options?.subsystem || '').trim();
    const usePreset = settings.useActivePreset !== false;
    const uncensoredMode = settings.uncensoredMode !== false;
    const preset = usePreset ? resolveActivePreset(ctx) : null;
    const mainApi = ctx.mainApi || ctx.main_api || undefined;
    const preferPresetSandwich = Boolean(options?.preferPresetSandwich);
    const strictJson = Boolean(options?.strictJson);
    const structuralOoc = Boolean(options?.structuralOoc);
    const includeRecentChat = options?.includeRecentChat !== false;
    const continuationPrefill = String(options?.continuationPrefill || '');
    const requireVision = Boolean(options?.requireVision);
    const fastVision = Boolean(options?.fastVision);
    const visionTimeoutMs = Number(options?.visionTimeoutMs) > 0 ? Number(options.visionTimeoutMs) : 35000;
    const visionSignal = options?.signal || null;
    const onVisionProgress = typeof options?.onVisionProgress === 'function' ? options.onVisionProgress : null;
    const rawImageDataUrl = options?.imageDataUrl ? String(options.imageDataUrl) : '';
    const tokenBudget = getTokenBudget(settings);
    const visionDim = fastVision ? Math.min(512, tokenBudget.visionImgMaxDim) : tokenBudget.visionImgMaxDim;
    const visionQual = fastVision ? Math.min(0.78, tokenBudget.visionImgQuality) : tokenBudget.visionImgQuality;
    const visionImageUrl = (rawImageDataUrl && (requireVision || settings.useVisionCaptioning !== false))
        ? await prepareVisionImageDataUrl(rawImageDataUrl, visionDim, visionQual)
        : '';

    // Check dedicated per-subsystem Connection Profile FIRST (zero mutation of selectedProfile, zero RP KV cache eviction!)
    if (subsystem) {
        const subResolution = resolveSubsystemProfile(ctx, settings, subsystem);
        if (subResolution.mode === 'dedicated' && subResolution.profile) {
            return await callDedicatedProfileLLM(ctx, subResolution.profile, systemPrompt, userPrompt, responseLength, {
                ...options,
                visionImageUrl,
            });
        }
    }

    // Never lower preset openai_max_tokens via TempResponseLength.save; only lift upward if preset max is smaller than desired
    const currentPresetMax = getCurrentPresetMaxTokens(ctx);
    const reasoningActive = detectReasoningEnabled(ctx);
    const desiredBase = Math.max(0, Number(responseLength) || 0);
    const desiredTokens = reasoningActive && (structuralOoc || strictJson)
        ? Math.max(desiredBase, 3200)
        : desiredBase;
    const safeResponseLength = (currentPresetMax > 0 && desiredTokens > currentPresetMax) ? desiredTokens : null;

    if (usePreset) {
        const { effectivePrefill } = splitPresetPostChat(preset);
        const quietSkippedBlock = preset.skippedOnQuiet?.length
            ? preset.skippedOnQuiet.map((e) => e.content).join('\n\n')
            : '';

        const quietTaskPrompt = [
            includeRecentChat
                ? `[Story Scene Continuation — Follow the active preset above as primary authority for all rules, voice, tone, dialect, language, and writing style.]`
                : `[Standalone Instagram Scene — Follow the active preset above for rules and voice, and depict ONLY the standalone Instagram request below (ignore unrelated previous chat scenes).]`,
            systemPrompt ? `Task & Output Format:\n${systemPrompt}` : '',
            userPrompt,
            quietSkippedBlock,
        ].filter(Boolean).join('\n\n');

        const recordRun = (path, errorNote = '', usedVision = false, outputChars = 0) => {
            recordSessionTokenUsage({
                promptChars: (preset?.totalChars || 0) + systemPrompt.length + userPrompt.length,
                completionChars: outputChars || Math.round(desiredBase * 2.5),
                cachedTokens: 0,
                subsystem: subsystem || 'active',
            });
            const rec = {
                subsystem,
                profileId: '',
                profileName: 'Active TauriTavern Profile',
                model: '',
                path,
                apiMode: preset.apiMode,
                presetName: preset.presetName,
                enabledCount: preset.enabledCount,
                totalChars: preset.totalChars,
                orderSourceId: preset.orderSourceId,
                hasPrefill: Boolean(effectivePrefill),
                postChatCount: preset.postChatMessages.length,
                usedVision: Boolean(usedVision),
                cachedTokens: 0,
                timestamp: Date.now(),
                error: '',
                errorNote: String(errorNote || '').slice(0, 140),
            };
            if (subsystem) state.lastSubsystemRuns[subsystem] = rec;
            state.lastPresetRun = rec;
        };

        let sawRefusal = false;

        const runStructuredMainApi = async ({ postChatAfterUser, allowPrefill, pathName, prevErrNote = '', forceContinuation = '', visionMode = 'auto' }) => {
            if (typeof ctx.generateRaw !== 'function') return { text: '', err: new Error('generateRaw unavailable') };
            const effectiveAllowPrefill = Boolean(allowPrefill && (!strictJson || forceContinuation));
            const baseMessages = buildStructuredPresetMessages(ctx, preset, systemPrompt, userPrompt, {
                postChatAfterUser,
                allowPrefill: effectiveAllowPrefill,
                strictJson,
                includeRecentChat,
                uncensoredMode,
                continuationPrefill: forceContinuation,
            });
            const attempts = visionMode === 'only'
                ? (visionImageUrl ? [{ msgs: attachImageToMessages(baseMessages, visionImageUrl), withVision: true }] : [])
                : visionMode === 'off'
                    ? [{ msgs: baseMessages, withVision: false }]
                    : (visionImageUrl
                        ? [
                            { msgs: attachImageToMessages(baseMessages, visionImageUrl), withVision: true },
                            { msgs: baseMessages, withVision: false },
                        ]
                        : [{ msgs: baseMessages, withVision: false }]);

            let lastAttemptErr = null;
            for (const attempt of attempts) {
                try {
                    const invokeRaw = () => ctx.generateRaw({
                        prompt: attempt.msgs,
                        api: mainApi,
                        responseLength: (attempt.withVision && fastVision) ? Math.max(80, Number(responseLength) || 380) : safeResponseLength,
                        trimNames: false,
                    });
                    const out = await withTempClearedCrpExtensionPrompts(ctx, structuralOoc || strictJson, () => (
                        attempt.withVision
                            ? withTimeoutAndSignal(() => withTempInlineImages(ctx, invokeRaw), visionTimeoutMs, visionSignal, 'Multimodal generateRaw')
                            : invokeRaw()
                    ));
                    const checked = finalizeLLMOutput(out, {
                        strictJson,
                        continuationPrefill: forceContinuation,
                        presetPrefill: effectiveAllowPrefill ? effectivePrefill : '',
                    });
                    if (checked.refused) sawRefusal = true;
                    if (checked.text && attempt.withVision && isImageNotSeenResponse(checked.text)) {
                        lastAttemptErr = new Error('Model reported it could not see the attached image.');
                        continue;
                    }
                    if (checked.text) {
                        recordRun(pathName, prevErrNote, attempt.withVision);
                        return { text: checked.text, err: null };
                    }
                    lastAttemptErr = new Error(checked.error);
                } catch (err) {
                    lastAttemptErr = err;
                }
            }
            return { text: '', err: lastAttemptErr || new Error('Structured Main API call failed.') };
        };

        const runRoleAlternatingMainApi = async ({ allowPrefill, pathName = 'main_api_role_safe', prevErrNote = '', forceContinuation = '', visionMode = 'auto' }) => {
            if (typeof ctx.generateRaw !== 'function') return { text: '', err: new Error('generateRaw unavailable') };
            const effectiveAllowPrefill = Boolean(allowPrefill && (!strictJson || forceContinuation));
            const baseMessages = buildRoleAlternatingMessages(ctx, preset, systemPrompt, userPrompt, {
                allowPrefill: effectiveAllowPrefill,
                includeRecentChat,
                continuationPrefill: forceContinuation,
            });
            const usedPrefill = effectiveAllowPrefill ? (forceContinuation || effectivePrefill || '') : '';
            const attempts = visionMode === 'only'
                ? (visionImageUrl ? [{ msgs: attachImageToMessages(baseMessages, visionImageUrl), withVision: true }] : [])
                : visionMode === 'off'
                    ? [{ msgs: baseMessages, withVision: false }]
                    : (visionImageUrl
                        ? [
                            { msgs: attachImageToMessages(baseMessages, visionImageUrl), withVision: true },
                            { msgs: baseMessages, withVision: false },
                        ]
                        : [{ msgs: baseMessages, withVision: false }]);

            let lastAttemptErr = null;
            for (const attempt of attempts) {
                try {
                    const invokeRaw = () => ctx.generateRaw({
                        prompt: attempt.msgs,
                        api: mainApi,
                        responseLength: (attempt.withVision && fastVision) ? Math.max(80, Number(responseLength) || 380) : safeResponseLength,
                        trimNames: false,
                    });
                    const out = await withTempClearedCrpExtensionPrompts(ctx, structuralOoc || strictJson, () => (
                        attempt.withVision
                            ? withTimeoutAndSignal(() => withTempInlineImages(ctx, invokeRaw), visionTimeoutMs, visionSignal, 'Role-safe Multimodal generateRaw')
                            : invokeRaw()
                    ));
                    const checked = finalizeLLMOutput(out, {
                        strictJson,
                        continuationPrefill: forceContinuation,
                        presetPrefill: usedPrefill,
                    });
                    if (checked.refused) sawRefusal = true;
                    if (checked.text && attempt.withVision && isImageNotSeenResponse(checked.text)) {
                        lastAttemptErr = new Error('Model reported it could not see the attached image.');
                        continue;
                    }
                    if (checked.text) {
                        recordRun(pathName, prevErrNote, attempt.withVision);
                        return { text: checked.text, err: null };
                    }
                    lastAttemptErr = new Error(checked.error);
                } catch (err) {
                    lastAttemptErr = err;
                }
            }
            return { text: '', err: lastAttemptErr || new Error('Role-safe Main API call failed.') };
        };

        const runStringSandwichMainApi = async ({ allowPrefill, pathName = 'main_api_string_sandwich', prevErrNote = '', forceContinuation = '' }) => {
            if (typeof ctx.generateRaw !== 'function') return { text: '', err: new Error('generateRaw unavailable') };
            const isReasoningPrefill = /^<(?:think|thinking|thought|reasoning|\|thought>|\|channel>)/i.test(String(effectivePrefill || '').trim());
            const effectiveAllowPrefill = Boolean(allowPrefill && ((!strictJson && !structuralOoc) || forceContinuation || (!structuralOoc && isReasoningPrefill)));
            const payload = buildStringSandwichPayload(ctx, preset, systemPrompt, userPrompt, {
                allowPrefill: effectiveAllowPrefill,
                includeRecentChat,
                uncensoredMode,
                continuationPrefill: forceContinuation,
            });
            try {
                const rawOpts = {
                    prompt: payload.prompt,
                    systemPrompt: payload.systemPrompt,
                    api: mainApi,
                    responseLength: safeResponseLength,
                    trimNames: false,
                };
                if (payload.prefill) rawOpts.prefill = payload.prefill;
                const out = await withTempClearedCrpExtensionPrompts(ctx, structuralOoc || strictJson, () => ctx.generateRaw(rawOpts));
                const checked = finalizeLLMOutput(out, {
                    strictJson,
                    continuationPrefill: forceContinuation,
                    presetPrefill: payload.prefill,
                });
                if (checked.refused) sawRefusal = true;
                if (checked.text) {
                    recordRun(pathName, prevErrNote, false);
                    return { text: checked.text, err: null };
                }
                return { text: '', err: new Error(checked.error) };
            } catch (err) {
                return { text: '', err };
            }
        };

        const runQuietMainApi = async (prevErrNote = '', visionMode = 'auto') => {
            if (typeof ctx.generateQuietPrompt !== 'function') return { text: '', err: new Error('generateQuietPrompt unavailable') };
            const tryModes = visionMode === 'only'
                ? (visionImageUrl ? [true] : [])
                : visionMode === 'off'
                    ? [false]
                    : (visionImageUrl ? [true, false] : [false]);
            let lastQuietErr = null;
            for (const withVision of tryModes) {
                try {
                    const invokeQuiet = async () => {
                        const quietPayload = {
                            quietPrompt: quietTaskPrompt,
                            skipWIAN: Boolean((withVision && fastVision) || structuralOoc),
                            quietToLoud: false,
                            responseLength: (withVision && fastVision) ? Math.max(80, Number(responseLength) || 380) : safeResponseLength,
                            removeReasoning: true,
                        };
                        if (withVision) quietPayload.quietImage = visionImageUrl;
                        try {
                            return await ctx.generateQuietPrompt(quietPayload);
                        } catch (sigErr) {
                            // Fallback for older SillyTavern/TauriTavern forks expecting positional args
                            if (sigErr instanceof TypeError) {
                                return withVision
                                    ? await ctx.generateQuietPrompt(quietTaskPrompt, false, false, visionImageUrl)
                                    : await ctx.generateQuietPrompt(quietTaskPrompt, false, false);
                            }
                            throw sigErr;
                        }
                    };
                    const out = await withTempClearedCrpExtensionPrompts(ctx, structuralOoc || strictJson, () => (
                        withVision
                            ? withTimeoutAndSignal(() => withTempInlineImages(ctx, invokeQuiet), visionTimeoutMs, visionSignal, 'Native Quiet Vision')
                            : invokeQuiet()
                    ));
                    const checked = finalizeLLMOutput(out, { strictJson });
                    if (checked.refused) sawRefusal = true;
                    if (checked.text && withVision && isImageNotSeenResponse(checked.text)) {
                        lastQuietErr = new Error('Native quiet prompt did not deliver the image to the model.');
                        continue;
                    }
                    if (checked.text) {
                        recordRun('quiet', prevErrNote, withVision);
                        return { text: checked.text, err: null };
                    }
                    lastQuietErr = new Error(checked.error);
                } catch (err) {
                    lastQuietErr = err;
                }
            }
            return { text: '', err: lastQuietErr || new Error('generateQuietPrompt failed.') };
        };

        let lastErr = null;
        const preferRawFirst = settings.presetRoutingMode === 'raw_first' && preferPresetSandwich && preset.enabledCount > 0 && typeof ctx.generateRaw === 'function';

        // Direct Chat Completion Multimodal Fallback (v3.14.0):
        // Sends genuine OpenAI multimodal `image_url` messages with NO chat history or World Info bloat,
        // bounded max_tokens, and hard AbortController / timeout protection so Vision never hangs!
        const runDirectChatCompletionVision = async (prevErrNote = '') => {
            if (!visionImageUrl) return { text: '', err: null };
            const baseMsgs = buildRoleAlternatingMessages(ctx, preset, systemPrompt, userPrompt, {
                allowPrefill: false,
                includeRecentChat: fastVision ? false : includeRecentChat,
                continuationPrefill: '',
            });
            const mmMsgs = attachImageToMessages(baseMsgs, visionImageUrl);
            const payload = buildDirectChatCompletionVisionPayload(ctx, mmMsgs, Math.max(120, Number(responseLength) || 360));
            let directErr = null;

            if (typeof ctx.ChatCompletionService?.processRequest === 'function') {
                onVisionProgress?.('Direct ChatCompletionService');
                try {
                    const res = await withTimeoutAndSignal(
                        () => withTempInlineImages(ctx, () => ctx.ChatCompletionService.processRequest(payload, {
                            presetName: preset?.presetName && preset.presetName !== 'Active Chat Completion Preset' ? preset.presetName : undefined,
                        })),
                        visionTimeoutMs,
                        visionSignal,
                        'Direct ChatCompletionService Vision',
                    );
                    const rawText = extractChatCompletionText(res);
                    const checked = finalizeLLMOutput(rawText, { strictJson });
                    if (checked.text && !isImageNotSeenResponse(checked.text)) {
                        recordRun('chat_completion_vision', prevErrNote, true);
                        return { text: checked.text, err: null };
                    }
                    directErr = new Error(checked.text ? 'ChatCompletionService did not see the attached image.' : checked.error);
                } catch (err) {
                    directErr = err;
                    if (visionSignal?.aborted) return { text: '', err };
                }
            }

            if (typeof fetch === 'function' && typeof ctx.getRequestHeaders === 'function' && (ctx.chatCompletionSettings || ctx.oai_settings)) {
                onVisionProgress?.('Direct Backend Multimodal API');
                const fetchCtrl = typeof AbortController === 'function' ? new AbortController() : null;
                const onOuterAbort = () => fetchCtrl?.abort();
                if (visionSignal && fetchCtrl) visionSignal.addEventListener('abort', onOuterAbort, { once: true });
                try {
                    const headers = ctx.getRequestHeaders() || {};
                    const resp = await withTimeoutAndSignal(
                        () => fetch('/api/backends/chat-completions/generate', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', ...headers },
                            body: JSON.stringify(payload),
                            ...(fetchCtrl ? { signal: fetchCtrl.signal } : {}),
                        }),
                        visionTimeoutMs,
                        visionSignal,
                        'Backend Multimodal Vision API',
                    );
                    if (resp.ok) {
                        const data = await resp.json();
                        const rawText = extractChatCompletionText(data);
                        const checked = finalizeLLMOutput(rawText, { strictJson });
                        if (checked.text && !isImageNotSeenResponse(checked.text)) {
                            recordRun('backend_vision_api', prevErrNote || directErr?.message || '', true);
                            return { text: checked.text, err: null };
                        }
                        directErr = new Error(checked.text ? 'Backend multimodal API did not see the attached image.' : checked.error);
                    } else {
                        directErr = new Error(`Backend multimodal API HTTP ${resp.status}`);
                    }
                } catch (err) {
                    fetchCtrl?.abort();
                    directErr = err;
                } finally {
                    if (visionSignal && fetchCtrl) visionSignal.removeEventListener('abort', onOuterAbort);
                }
            }
            return { text: '', err: directErr };
        };

        // VISION-FIRST MULTIMODAL ROUTING (v3.14.0):
        // On fastVision (pixel inspection / Test Vision), try direct lightweight multimodal transports FIRST
        // (skipping giant chat history & World Info) with strict timeouts so Vision returns in seconds!
        if (visionImageUrl) {
            const tryDirectRawFirst = fastVision || preferRawFirst;
            if (!tryDirectRawFirst) {
                onVisionProgress?.('Native Quiet Vision');
                const rQuietVis = await runQuietMainApi('', 'only');
                if (rQuietVis.text) return rQuietVis.text;
                lastErr = rQuietVis.err || lastErr;
                if (visionSignal?.aborted) throw lastErr;
            }
            if (typeof ctx.generateRaw === 'function') {
                onVisionProgress?.('Direct Multimodal (generateRaw)');
                const rStructVis = await runStructuredMainApi({
                    postChatAfterUser: false,
                    allowPrefill: false,
                    pathName: 'main_api_preset_raw',
                    prevErrNote: lastErr?.message || '',
                    visionMode: 'only',
                });
                if (rStructVis.text) return rStructVis.text;
                lastErr = rStructVis.err || lastErr;
                if (visionSignal?.aborted) throw lastErr;

                // On fastVision, skip duplicate slow generateRaw retry unless the error looks like role alternation
                const needRoleRetry = !fastVision || /role|alternat|400|system/i.test(String(lastErr?.message || ''));
                if (needRoleRetry) {
                    onVisionProgress?.('Role-Safe Multimodal (generateRaw)');
                    const rRoleVis = await runRoleAlternatingMainApi({
                        allowPrefill: false,
                        pathName: 'main_api_role_safe',
                        prevErrNote: lastErr?.message || '',
                        visionMode: 'only',
                    });
                    if (rRoleVis.text) return rRoleVis.text;
                    lastErr = rRoleVis.err || lastErr;
                    if (visionSignal?.aborted) throw lastErr;
                }
            }
            const rDirectVis = await runDirectChatCompletionVision(lastErr?.message || '');
            if (rDirectVis.text) return rDirectVis.text;
            lastErr = rDirectVis.err || lastErr;
            if (visionSignal?.aborted) throw lastErr;

            if (tryDirectRawFirst) {
                onVisionProgress?.('Native Quiet Vision (fallback)');
                const rQuietVisLate = await runQuietMainApi(lastErr?.message || '', 'only');
                if (rQuietVisLate.text) return rQuietVisLate.text;
                lastErr = rQuietVisLate.err || lastErr;
                if (visionSignal?.aborted) throw lastErr;
            }
            if (requireVision) {
                const detail = lastErr?.message ? ` (${lastErr.message})` : '';
                throw new Error(
                    `Gemma 4 Vision could not see the attached image${detail}. Ensure your local Gemma 4 server has its vision projector (mmproj) loaded and "Send inline images" is enabled in TauriTavern.`
                );
            }
        }

        if (!preferRawFirst) {
            // PRIMARY DEFAULT PATH (v3.12.0): ALWAYS route through TauriTavern's native active Chat Completion Preset pipeline
            // (`generateQuietPrompt`) FIRST so 100% of the user's live preset (toggles, prompt_order 100001, multi-role entries,
            // depth injections, {{setvar}}/{{getvar}} macros, World Info, Character Card, and sampler settings) runs natively!
            const rQuiet = await runQuietMainApi(lastErr?.message || '', 'off');
            if (rQuiet.text) return rQuiet.text;
            lastErr = rQuiet.err || lastErr;
        }

        // Full preset-reconstructed Main API fallbacks (or primary when user explicitly selects "Raw Preset Sandwich first")
        if (preferPresetSandwich && preset.enabledCount > 0 && typeof ctx.generateRaw === 'function') {
            const hasTrailingPrefill = Boolean(effectivePrefill);

            // 1. Multi-role structured Main API preset sandwich
            const r1 = await runStructuredMainApi({
                postChatAfterUser: true,
                allowPrefill: true,
                pathName: 'main_api_preset_raw',
                prevErrNote: lastErr?.message || '',
                visionMode: 'off',
            });
            if (r1.text) return r1.text;
            lastErr = r1.err || lastErr;

            // 1b. If endpoint rejected trailing assistant prefill or prefill broke JSON, retry structured sandwich without prefill
            if (hasTrailingPrefill) {
                const r1b = await runStructuredMainApi({
                    postChatAfterUser: true,
                    allowPrefill: false,
                    pathName: 'main_api_preset_raw',
                    prevErrNote: lastErr?.message || '',
                    visionMode: 'off',
                });
                if (r1b.text) return r1b.text;
                lastErr = r1b.err || lastErr;
            }

            // 1g. Strict role-alternating message array (prevents Chutes/OpenRouter/vLLM/Gemma 4 template rejections)
            const r1g = await runRoleAlternatingMainApi({
                allowPrefill: true,
                pathName: 'main_api_role_safe',
                prevErrNote: lastErr?.message || '',
                visionMode: 'off',
            });
            if (r1g.text) return r1g.text;
            lastErr = r1g.err || lastErr;

            // 2. Universal SillyTavern/TauriTavern string+prefill sandwich via generateRaw({ systemPrompt, prompt, prefill })
            const r1s = await runStringSandwichMainApi({
                allowPrefill: true,
                pathName: 'main_api_string_sandwich',
                prevErrNote: lastErr?.message || '',
            });
            if (r1s.text) return r1s.text;
            lastErr = r1s.err || lastErr;

            if (hasTrailingPrefill) {
                const r1sNoPref = await runStringSandwichMainApi({
                    allowPrefill: false,
                    pathName: 'main_api_string_sandwich',
                    prevErrNote: lastErr?.message || '',
                });
                if (r1sNoPref.text) return r1sNoPref.text;
                lastErr = r1sNoPref.err || lastErr;
            }

            // 3. If raw-first mode failed, still try TauriTavern's native quiet pipeline before giving up
            if (preferRawFirst) {
                const r2 = await runQuietMainApi(lastErr?.message || '', 'off');
                if (r2.text) return r2.text;
                lastErr = r2.err || lastErr;
            }

            // 4. User-ending structured Main API message array (for strict providers rejecting trailing system)
            const r3 = await runStructuredMainApi({
                postChatAfterUser: false,
                allowPrefill: false,
                pathName: 'raw_preset',
                prevErrNote: lastErr?.message || '',
                visionMode: 'off',
            });
            if (r3.text) return r3.text;
            lastErr = r3.err || lastErr;
        } else {
            const rStruct = await runStructuredMainApi({
                postChatAfterUser: false,
                allowPrefill: !strictJson,
                pathName: 'raw_preset',
                prevErrNote: lastErr?.message || '',
                visionMode: 'off',
            });
            if (rStruct.text) return rStruct.text;
            lastErr = rStruct.err || lastErr;

            const rRoleSafe = await runRoleAlternatingMainApi({
                allowPrefill: !strictJson,
                pathName: 'main_api_role_safe',
                prevErrNote: lastErr?.message || '',
                visionMode: 'off',
            });
            if (rRoleSafe.text) return rRoleSafe.text;
            lastErr = rRoleSafe.err || lastErr;

            const rStr = await runStringSandwichMainApi({
                allowPrefill: true,
                pathName: 'main_api_string_sandwich',
                prevErrNote: lastErr?.message || '',
            });
            if (rStr.text) return rStr.text;
            lastErr = rStr.err || lastErr;
        }

        // 5. Format-continuation retry if the model returned an unusable or off-format reply and a format starter was supplied
        if (uncensoredMode && sawRefusal && typeof ctx.generateRaw === 'function') {
            const visibleStarter = continuationPrefill || (strictJson ? '{"' : 'Sure, here it is directly:\n');

            const rContStruct = await runStructuredMainApi({
                postChatAfterUser: true,
                allowPrefill: true,
                pathName: 'main_api_prefill_retry',
                prevErrNote: lastErr?.message || '',
                forceContinuation: visibleStarter,
                visionMode: 'off',
            });
            if (rContStruct.text) return rContStruct.text;

            const rContRoleSafe = await runRoleAlternatingMainApi({
                allowPrefill: true,
                pathName: 'main_api_prefill_retry',
                prevErrNote: lastErr?.message || '',
                forceContinuation: visibleStarter,
                visionMode: 'off',
            });
            if (rContRoleSafe.text) return rContRoleSafe.text;

            const rContStr = await runStringSandwichMainApi({
                allowPrefill: true,
                pathName: 'main_api_prefill_retry',
                prevErrNote: lastErr?.message || '',
                forceContinuation: visibleStarter,
            });
            if (rContStr.text) return rContStr.text;
            lastErr = rContStr.err || lastErr;
        }

        // 6. Final safety retry for older builds where generateRaw expects flat string prompt + systemPrompt
        if (typeof ctx.generateRaw === 'function') {
            try {
                const flatPreset = preset.entries.map((e) => e.content).join('\n\n');
                const fullSys = flatPreset
                    ? `${flatPreset}\n\n[Obey the active preset above completely.]\n${systemPrompt}`
                    : systemPrompt;
                const flatOpts = {
                    prompt: userPrompt,
                    systemPrompt: fullSys,
                    api: mainApi,
                    responseLength: safeResponseLength,
                    trimNames: false,
                };
                if (!strictJson && effectivePrefill) flatOpts.prefill = effectivePrefill;
                const out = await withTempClearedCrpExtensionPrompts(ctx, structuralOoc || strictJson, () => ctx.generateRaw(flatOpts));
                const checked = finalizeLLMOutput(out, { strictJson, presetPrefill: effectivePrefill });
                if (checked.text) {
                    recordRun('raw_preset_flat', lastErr?.message || '');
                    return checked.text;
                }
                if (checked.refused) lastErr = new Error('Main API returned an unusable response.');
            } catch (flatErr) {
                lastErr = flatErr;
            }
        }

        const failMsg = lastErr?.message || 'Main API returned an empty or unusable response. Check your active Main API connection and preset.';
        if (subsystem) {
            state.lastSubsystemRuns[subsystem] = {
                subsystem,
                profileId: '',
                profileName: 'Active TauriTavern Profile',
                model: '',
                path: 'error',
                usedVision: Boolean(visionImageUrl),
                cachedTokens: 0,
                promptTokens: 0,
                completionTokens: 0,
                timestamp: Date.now(),
                error: failMsg,
                errorNote: failMsg.slice(0, 140),
            };
        }
        throw new Error(failMsg);
    }

    // Non-preset lightweight path (only when user explicitly unchecked "Run AI prompts through active Chat Completion preset")
    let lastErr = null;
    if (typeof ctx.generateRaw === 'function') {
        if (visionImageUrl) {
            const mmMsgs = attachImageToMessages([
                ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
                { role: 'user', content: userPrompt },
            ], visionImageUrl);
            try {
                const out = await withTempInlineImages(ctx, () => ctx.generateRaw({
                    prompt: mmMsgs,
                    api: mainApi,
                    responseLength,
                    trimNames: false,
                }));
                const text = stripReasoningBlocks(out);
                if (text.length > 0 && !isImageNotSeenResponse(text)) {
                    state.lastPresetRun = {
                        path: 'raw_plain',
                        apiMode: String(mainApi || 'unknown'),
                        presetName: 'Preset bypassed (Setting off)',
                        enabledCount: 0,
                        totalChars: 0,
                        orderSourceId: null,
                        usedVision: true,
                        timestamp: Date.now(),
                        errorNote: '',
                    };
                    return text;
                }
                lastErr = new Error('Model reported it could not see the attached image.');
            } catch (err) {
                lastErr = err;
            }
            if (typeof ctx.ChatCompletionService?.processRequest === 'function') {
                try {
                    const payload = buildDirectChatCompletionVisionPayload(ctx, mmMsgs, Math.max(240, Number(responseLength) || 260));
                    const res = await withTempInlineImages(ctx, () => ctx.ChatCompletionService.processRequest(payload, {}));
                    const text = stripReasoningBlocks(extractChatCompletionText(res));
                    if (text.length > 0 && !isImageNotSeenResponse(text)) {
                        state.lastPresetRun = {
                            path: 'chat_completion_vision',
                            apiMode: String(mainApi || 'unknown'),
                            presetName: 'Preset bypassed (Setting off)',
                            enabledCount: 0,
                            totalChars: 0,
                            orderSourceId: null,
                            usedVision: true,
                            timestamp: Date.now(),
                            errorNote: '',
                        };
                        return text;
                    }
                } catch (err) {
                    lastErr = err;
                }
            }
            if (requireVision) {
                const detail = lastErr?.message ? ` (${lastErr.message})` : '';
                throw new Error(
                    `Gemma 4 Vision could not see the attached image${detail}. Ensure your local Gemma 4 server has its vision projector (mmproj) loaded and "Send inline images" is enabled in TauriTavern.`
                );
            }
        }
        try {
            const out = await ctx.generateRaw({
                prompt: userPrompt,
                systemPrompt,
                api: mainApi,
                responseLength,
                trimNames: false,
            });
            const text = stripReasoningBlocks(out);
            if (text.length > 0) {
                const rec = {
                    subsystem,
                    profileId: '',
                    profileName: 'Active TauriTavern Profile',
                    model: '',
                    path: 'raw_plain',
                    apiMode: String(mainApi || 'unknown'),
                    presetName: 'Preset bypassed (Setting off)',
                    enabledCount: 0,
                    totalChars: 0,
                    orderSourceId: null,
                    usedVision: false,
                    cachedTokens: 0,
                    timestamp: Date.now(),
                    error: '',
                    errorNote: '',
                };
                if (subsystem) state.lastSubsystemRuns[subsystem] = rec;
                state.lastPresetRun = rec;
                return text;
            }
        } catch (err) {
            lastErr = err;
        }
    }
    const finalNonPresetMsg = lastErr?.message || 'Main API returned an empty response. Check API connection.';
    if (subsystem) {
        state.lastSubsystemRuns[subsystem] = {
            subsystem,
            profileId: '',
            profileName: 'Active TauriTavern Profile',
            model: '',
            path: 'error',
            usedVision: Boolean(visionImageUrl),
            cachedTokens: 0,
            promptTokens: 0,
            completionTokens: 0,
            timestamp: Date.now(),
            error: finalNonPresetMsg,
            errorNote: finalNonPresetMsg.slice(0, 140),
        };
    }
    throw new Error(finalNonPresetMsg);
}

function getLastChatSnippet(maxMsgs = 4, maxCharsPerMsg = 1800) {
    const ctx = getCtx();
    if (!ctx?.chat?.length) return '';
    const collected = [];
    for (let i = ctx.chat.length - 1; i >= 0 && collected.length < maxMsgs; i--) {
        const m = ctx.chat[i];
        if (!m || m.is_system || typeof m.mes !== 'string') continue;
        const clean = cleanChatMessageText(m.mes);
        if (!clean) continue;
        // Preserve the tail on very long messages so the latest physical action/pose/scene is never cut off
        const snippet = clean.length > maxCharsPerMsg ? `...${clean.slice(-maxCharsPerMsg)}` : clean;
        collected.unshift(`${m.is_user ? (ctx.name1 || 'User') : (m.name || ctx.name2 || 'Character')}: ${snippet}`);
    }
    return collected.join('\n\n');
}

function getLatestChatContext(maxMsgs = 4, maxCharsPerMsg = 1800) {
    const ctx = getCtx();
    if (!ctx?.chat?.length) return { latest: '', earlier: '', full: '' };
    const collected = [];
    for (let i = ctx.chat.length - 1; i >= 0 && collected.length < maxMsgs; i--) {
        const m = ctx.chat[i];
        if (!m || m.is_system || typeof m.mes !== 'string') continue;
        const clean = cleanChatMessageText(m.mes);
        if (!clean) continue;
        const snippet = clean.length > maxCharsPerMsg ? `...${clean.slice(-maxCharsPerMsg)}` : clean;
        collected.unshift(`${m.is_user ? (ctx.name1 || 'User') : (m.name || ctx.name2 || 'Character')}: ${snippet}`);
    }
    if (!collected.length) return { latest: '', earlier: '', full: '' };
    return {
        latest: collected[collected.length - 1],
        earlier: collected.slice(0, -1).join('\n\n'),
        full: collected.join('\n\n'),
    };
}

function getLastCharMessage() {
    const ctx = getCtx();
    if (!ctx?.chat?.length) return '';
    // Prefer the latest non-empty AI message; if none (e.g. only user sent one), fall back to latest non-empty text message
    for (let i = ctx.chat.length - 1; i >= 0; i--) {
        const m = ctx.chat[i];
        if (m && !m.is_user && !m.is_system && typeof m.mes === 'string') {
            const clean = cleanChatMessageText(m.mes);
            if (clean) return clean.length > 1400 ? `...${clean.slice(-1400)}` : clean;
        }
    }
    for (let i = ctx.chat.length - 1; i >= 0; i--) {
        const m = ctx.chat[i];
        if (m && !m.is_system && typeof m.mes === 'string') {
            const clean = cleanChatMessageText(m.mes);
            if (clean) return clean.length > 1400 ? `...${clean.slice(-1400)}` : clean;
        }
    }
    return '';
}

// Strips expression-mutating phrases when Permanent Double-Down Face Lock is active
// so the image model never alters the character's original facial expression or drifts her face.
function stripExpressionMutations(text) {
    const raw = String(text || '');
    if (!raw.trim()) return '';

    const protectedClauses = [];
    let s = raw.replace(
        /(?:Keep her exact (?:face|original facial expression)[^.]*\.|Closed-mouth natural expression,\s*no visible teeth\.)/gi,
        (match) => {
            const token = `__CRP_LOCK_${protectedClauses.length}__`;
            protectedClauses.push(match);
            return token;
        },
    );

    s = s
        .replace(/\b(wide\s+joyful\s+open[-\s]?mouth\s+laugh|open[-\s]?mouth\s+laugh|open\s+mouth|mouth\s+wide\s+open|mouth\s+agape|parted\s+lips|softly\s+parted\s+lips|pursed\s+lips|biting\s+(?:her|his|their)\s+lip|lip\s+bite)\b/gi, '')
        .replace(/\b(warm\s+genuine\s+smile|soft\s+shy\s+half[-\s]?smile|confident\s+composed\s+gentle\s+smile|bright\s+excited\s+beaming\s+grin|beaming\s+grin|wide\s+grin|cheeky\s+smirk|playful\s+winking\s+expression|cute\s+slight\s+pout|curious\s+surprised\s+expression|surprised\s+expression|shocked\s+expression|angry\s+expression|sad\s+expression)\b/gi, '')
        .replace(/\b(soft\s+smile|gentle\s+smile|slight\s+smile|warm\s+smile|shy\s+smile|faint\s+smile|half[-\s]?smile|angry\s+glare|cold\s+glare|icy\s+glare|fierce\s+glare|glaring)\b/gi, '')
        .replace(/\b(smiling\s+widely|smiling\s+warmly|smiling\s+softly|smiling\s+gently|big\s+smile|wide\s+smile|bright\s+smile|laughing\s+out\s+loud|laughing|giggling|grinning|smirking|pouting|winking|frowning|scowling|grimacing|crying|sobbing|screaming|snarling|squinting)\b/gi, '')
        .replace(/\b(closed\s+eyes|eyes\s+closed|shut\s+eyes|eyes\s+shut|eyes\s+happily\s+squinted|slightly\s+crinkled\s+smiling\s+eyes|crinkled\s+eyes|wide\s+sparkling\s+eyes|widened\s+eyes|narrowed\s+eyes|raised\s+eyebrows|raised\s+brows|furrowed\s+brows|relaxed\s+brows)\b/gi, '')
        .replace(/\b(head\s+tilted\s+back|head\s+tilted\s+down|head\s+tilted\s+sharply|tilted\s+head|turned\s+away\s+head|head\s+turned\s+away|looking\s+away|gazing\s+off[-\s]?camera(?:\s+toward\s+[^,.]*)?|glancing\s+sideways(?:\s+at\s+[^,.]*)?|averted\s+gaze|averted\s+eyes|sideways\s+glance)\b/gi, '')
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

function ensureReferenceLock(rawText, refCount = 1, strictFaceFreeze = getSettings().strictFaceFreeze !== false) {
    const refsTag = refCount > 1 ? 'the reference images' : 'the reference image';
    const freezeLine = strictFaceFreeze
        ? `Keep her exact original facial expression, eyes, mouth, and head features 100% unchanged from ${refsTag}; do NOT alter her expression, smile, or mouth.`
        : 'Closed-mouth natural expression, no visible teeth.';
    const lockLine = `Keep her exact face, glasses, hair, and identity identical to ${refsTag}. ${freezeLine}`;
    let s = stripReasoningBlocks(rawText)
        .replace(/^```(?:text|prompt)?\s*|\s*```$/gi, '')
        .replace(/^["'`]+|["'`]+$/g, '')
        .trim();
    s = stripAgeMentions(s);
    if (strictFaceFreeze) s = stripExpressionMutations(s);
    if (!s) return '';

    // Ensure the opening anchors to the reference image(s) just like IG Post / Studio prompts
    if (!/(reference image|the woman from|from the reference)/i.test(s)) {
        s = `Change the background, lighting, pose, and outfit completely: place the woman from ${refsTag} in this scene: ${s}`;
    }

    // Verify BOTH face lock AND glasses lock AND reference identity lock are present
    const hasFaceLock = /keep her exact face|exact face/i.test(s);
    const hasGlassesLock = /glasses/i.test(s) && /(keep|identical|same|exact|unchanged|reference)/i.test(s);
    const hasIdentityRef = new RegExp(`identical to ${refsTag}|identity identical to`, 'i').test(s);
    if (!hasFaceLock || !hasGlassesLock || !hasIdentityRef) {
        const cleanEnd = s.replace(/\s+$/, '');
        const sep = /[.!?]$/.test(cleanEnd) ? ' ' : '. ';
        s = `${cleanEnd}${sep}${lockLine}`;
    } else if (strictFaceFreeze && !/original facial expression|do NOT alter her expression/i.test(s)) {
        const cleanEnd = s.replace(/\s+$/, '');
        const sep = /[.!?]$/.test(cleanEnd) ? ' ' : '. ';
        s = `${cleanEnd}${sep}${freezeLine}`;
    }
    return s.trim();
}

// Always enforces facial, glasses & reference-image lock before ComfyUI runs — even on user-edited prompts —
// while preserving everything the user wrote verbatim.
function enforceFacialLockOnPrompt(promptText, refCount = 1, strictFaceFreeze = getSettings().strictFaceFreeze !== false) {
    const refsTag = refCount > 1 ? 'the reference images' : 'the reference image';
    const lockLine = `Keep her exact face, glasses, hair, and identity identical to ${refsTag}.`;
    const freezeLine = `Keep her exact original facial expression, eyes, mouth, and head features 100% unchanged from ${refsTag}; do NOT alter her expression, smile, or mouth.`;
    const raw = String(promptText || '').trim();
    if (!raw) return '';

    let out = strictFaceFreeze ? stripExpressionMutations(raw) : raw;
    if (!/(reference image|the woman from|from the reference)/i.test(out)) {
        out = `Place the woman from ${refsTag} in this scene: ${out}`;
    }
    const hasFaceLock = /keep her exact face|exact face/i.test(out);
    const hasGlassesLock = /glasses/i.test(out) && /(keep|identical|same|exact|unchanged|reference)/i.test(out);
    const hasIdentityRef = new RegExp(`identical to ${refsTag}|identity identical to`, 'i').test(out);
    if (!hasFaceLock || !hasGlassesLock || !hasIdentityRef) {
        const sep = /[.!?]$/.test(out) ? ' ' : '. ';
        out = `${out}${sep}${lockLine}`;
    }
    if (strictFaceFreeze && !/original facial expression|do NOT alter her expression/i.test(out)) {
        const sep = /[.!?]$/.test(out) ? ' ' : '. ';
        out = `${out}${sep}${freezeLine}`;
    }
    return out.trim();
}

const REFERENCE_SUITABILITY_RULE = `REFERENCE PICTURE SUITABILITY & CAMERA ANGLE COMPATIBILITY (CRITICAL):
- ALWAYS adapt the camera distance, shot scale, camera angle, and head orientation so the reference photo fits naturally WITHOUT distortion, warped necks, or pasted-on faces.
- If the reference is a CLOSE-UP / TIGHT SELFIE / FRONT-FACING PORTRAIT: keep the generated shot compatible — close-up, chest-up, or medium upper-body framing at a natural eye-level or gentle slight angle with her face clearly visible and naturally oriented toward the camera. NEVER prompt incompatible angles such as rear/back views, lying face-down, severe 90° side profiles, completely turned-away heads, extreme bird's-eye / worm's-eye angles, or tiny distant full-body shots.
- If the reference is a MEDIUM / WAIST-UP photo: use chest-up, waist-up, or seated 3/4 framing with her face clearly visible and naturally angled.
- If the reference is a FULL-BODY photo: wider or medium shots are fine while still keeping her face clearly visible and naturally oriented.
- Even when framing details aren't explicitly provided, default to a reference-safe shot (clean medium close-up, chest-up, or waist-up framing where her face, glasses, and head angle align smoothly with the reference photo — NEVER rear views, hidden faces, extreme profiles, or extreme overhead/underneath angles).`;

function computeDataUrlFingerprint(dataUrl) {
    const s = String(dataUrl || '');
    if (!s) return '';
    const len = s.length;
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    const mix = (code) => {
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
        for (let i = headEnd; i < tailStart; i += stride) mix(s.charCodeAt(i));
        for (let i = tailStart; i < len; i++) mix(s.charCodeAt(i));
    }
    return `${len}:${h1.toString(36)}_${h2.toString(36)}`;
}

const SHOT_SCALE_RANK = {
    close_up_selfie: 0,
    chest_up: 1,
    waist_up: 2,
    three_quarter: 3,
    full_body: 4,
};

function normalizeRefAnalysisEntry(entry) {
    if (entry && typeof entry !== 'string') {
        return {
            shotScale: entry.shotScale || 'chest_up',
            headOrientation: entry.headOrientation || 'front-facing eye-level',
            gazeDirection: entry.gazeDirection || 'direct eye contact into lens',
            frozenExpression: entry.frozenExpression || 'calm original closed-mouth expression',
            compatibleAngles: entry.compatibleAngles || 'front-facing or gentle 3/4 eye-level close-up / chest-up / waist-up framing keeping her face clearly visible',
            forbiddenAngles: entry.forbiddenAngles || 'rear views, 90-degree side profiles, turned-away head, head tilted sharply back, extreme overhead/underneath angles, open-mouth laughing',
            summary: entry.summary,
            hash: entry.hash,
            aspectRatio: entry.aspectRatio,
        };
    }
    const text = String(entry || '').trim();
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
    const compatibleByScale = {
        close_up_selfie: 'close-up selfie, chest-up, or upper-torso framing at eye-level or gentle 15-degree angle with face centered',
        chest_up: 'chest-up, waist-up, or seated upper-body 3/4 framing at natural eye-level with face clearly visible',
        waist_up: 'chest-up, waist-up, or seated 3/4 framing with torso turned gently while head stays naturally angled toward camera',
        three_quarter: 'waist-up or three-quarter framing keeping her face clearly visible and aligned with the reference head angle',
        full_body: 'medium, three-quarter, or full-body framing while keeping her face clearly visible and naturally oriented',
    };
    return {
        shotScale,
        headOrientation,
        gazeDirection,
        frozenExpression: 'calm original closed-mouth expression matching reference',
        compatibleAngles: compatibleByScale[shotScale] || compatibleByScale.chest_up,
        forbiddenAngles: 'rear views, 90-degree side profiles, turned-away head, head tilted sharply back, extreme bird-eye or worm-eye angles, open-mouth laughing',
        summary: text,
    };
}

function contradictsPrimaryAnchor(forbiddenItem, primary) {
    const f = String(forbiddenItem || '').toLowerCase();
    const gaze = String(primary?.gazeDirection || '').toLowerCase();
    const head = String(primary?.headOrientation || '').toLowerCase();

    const primaryDirectCameraGaze =
        /(direct|into\s+(?:the\s+)?(?:camera|lens)|eye\s+contact|looking\s+at\s+(?:the\s+)?camera|camera[- ]facing)/i.test(`${head} ${gaze}`);
    if (
        primaryDirectCameraGaze
        && /(direct\b.*\bgaze|front[- ]?facing\s+gaze|front\s+gaze|eye\s+contact|gazing\s+at\s+(?:the\s+)?camera|looking\s+(?:directly\s+)?at\s+(?:the\s+)?(?:camera|lens)|direct\s+(?:camera\s+)?look)/i.test(f)
    ) {
        return true;
    }

    const primaryFrontFacing = /\bfront[- ]?facing\b|\bstraight[- ]on\b/i.test(head);
    if (
        primaryFrontFacing
        && (/\bfront[- ]?facing\b|\bfront\s+(?:angle|view|pose|shot|orientation)\b|\bstraight[- ]on\b/i.test(f) || /\bfront\s+gaze\b/i.test(f))
    ) {
        return true;
    }

    if (/\beye[- ]?level\b/i.test(head) && /\beye[- ]?level\b/i.test(f)) return true;
    if (/(?:3\/4|three[- ]?quarter)/i.test(head) && /(?:3\/4|three[- ]?quarter)/i.test(f)) return true;

    const primaryOffCamera = /(?:off[- ]?camera|looking\s+away|sideways)/i.test(gaze);
    if (primaryOffCamera && /(?:off[- ]?camera|looking\s+away|sideways|averted\s+gaze)/i.test(f)) return true;

    return false;
}

function buildMultiRefCompatibilityBlock(analyses) {
    const normalized = (Array.isArray(analyses) ? analyses : [])
        .filter((item) => {
            if (!item) return false;
            if (typeof item === 'string') return item.trim().length > 0;
            return true;
        })
        .slice(0, MAX_REFS)
        .map(normalizeRefAnalysisEntry);

    if (!normalized.length) {
        const fallback = normalizeRefAnalysisEntry('chest-up front-facing eye-level portrait');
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

    const compatParts = [...new Set(normalized.map((a) => String(a.compatibleAngles || '').trim()).filter(Boolean))];
    const forbidSet = new Set([
        'rear views',
        '90-degree side profiles',
        'turned-away head',
        'altered gaze',
        'open-mouth laughing',
        'changed facial expression',
    ]);
    normalized.forEach((item, idx) => {
        for (const part of String(item.forbiddenAngles || '').split(',')) {
            const cleaned = part.trim();
            if (!cleaned) continue;
            if (idx > 0 && contradictsPrimaryAnchor(cleaned, primary)) continue;
            forbidSet.add(cleaned);
        }
    });

    const compatibleAngles = compatParts.join(' | ');
    const forbiddenAngles = [...forbidSet].join(', ');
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

async function buildGeometricFallbackRefAnalysis(dataUrl, fingerprint) {
    let aspectRatio = 0.8;
    if (typeof Image !== 'undefined' && dataUrl) {
        try {
            const img = await withTimeoutAndSignal(() => loadImageEl(dataUrl), 4000, null, 'Ref dims');
            if (img?.width && img?.height) aspectRatio = Number((img.width / img.height).toFixed(2));
        } catch (_) {}
    }
    const shotScale = aspectRatio <= 0.72 ? 'three_quarter' : aspectRatio >= 1.15 ? 'waist_up' : 'chest_up';
    const analysis = normalizeRefAnalysisEntry({
        hash: fingerprint,
        aspectRatio,
        shotScale,
        headOrientation: 'front-facing eye-level',
        gazeDirection: 'direct eye contact into lens',
        frozenExpression: 'calm original closed-mouth expression matching reference',
        compatibleAngles: 'natural front or gentle 3/4 eye-level close-up / chest-up / waist-up facing camera',
        forbiddenAngles: 'rear views, 90-degree side profiles, turned-away head, head tilted sharply back, extreme overhead/underneath angles, open-mouth laughing',
    });
    const summary = `Geometric ${shotScale.replace(/_/g, ' ')} (${aspectRatio}:1) front-facing eye-level portrait`;
    analysis.summary = summary;
    return { analysis, framing: summary };
}

async function inspectReferenceImage(refItem, opts = {}) {
    if (!refItem || typeof refItem !== 'object') return { analysis: null, framing: '' };
    const dataUrl = String(state.editedDataUrls?.[refItem.id] || refItem.dataUrl || '');
    const fingerprint = computeDataUrlFingerprint(dataUrl);
    const forceRefresh = Boolean(opts?.forceRefresh);

    if (!forceRefresh && refItem.refAnalysis && refItem.refAnalysisHash === fingerprint && refItem.refFraming) {
        return { analysis: refItem.refAnalysis, framing: String(refItem.refFraming).trim() };
    }
    if (!forceRefresh && !refItem.refAnalysisHash && !state.editedDataUrls?.[refItem.id] && refItem.refFraming && String(refItem.refFraming).trim().length > 8) {
        const norm = normalizeRefAnalysisEntry(String(refItem.refFraming).trim());
        norm.hash = fingerprint;
        refItem.refAnalysis = norm;
        refItem.refAnalysisHash = fingerprint;
        return { analysis: norm, framing: String(refItem.refFraming).trim() };
    }

    const settings = getSettings();
    if (settings.useVisionCaptioning === false || !isVisionSupportedImageUrl(dataUrl)) {
        const geo = await buildGeometricFallbackRefAnalysis(dataUrl, fingerprint);
        refItem.refAnalysis = geo.analysis;
        refItem.refAnalysisHash = fingerprint;
        refItem.refFraming = geo.framing;
        return geo;
    }

    const sys = `Inspect the attached reference portrait and return ONLY valid JSON (or a concise 1-2 sentence framing summary if JSON is not possible):
{"shotScale":"close_up_selfie|chest_up|waist_up|three_quarter|full_body","headOrientation":"exact yaw/pitch/tilt","gazeDirection":"where eyes look","frozenExpression":"exact facial expression and mouth state","compatibleAngles":"natural poses and camera angles that fit without changing her expression","forbiddenAngles":"angles/poses that would break her reference face/expression"}
Do NOT describe age or invent unseen details. If no image is visible, reply ONLY: NO_IMAGE_VISIBLE`;
    const user = 'Analyze shot scale, head orientation, gaze direction, frozen expression, compatible poses/angles, and forbidden angles for this reference image.';
    try {
        const raw = await callLLM(sys, user, 240, {
            subsystem: 'vision',
            preferPresetSandwich: true,
            strictJson: false,
            includeRecentChat: false,
            imageDataUrl: dataUrl,
            requireVision: true,
            fastVision: true,
            visionTimeoutMs: 25000,
        });
        const cleaned = stripReasoningBlocks(raw).replace(/^["'`]+|["'`]+$/g, '').trim();
        if (cleaned.length >= 8 && !isImageNotSeenResponse(cleaned)) {
            let analysis = null;
            let framingSummary = '';
            try {
                const parsed = cleanJsonBlock(cleaned);
                if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                    analysis = normalizeRefAnalysisEntry({ ...parsed, hash: fingerprint });
                    framingSummary = `${analysis.shotScale.replace(/_/g, ' ')} · ${analysis.headOrientation} · ${analysis.gazeDirection} (${analysis.frozenExpression})`;
                    analysis.summary = framingSummary;
                }
            } catch (_) {}
            if (!analysis) {
                framingSummary = cleaned.slice(0, 260);
                analysis = normalizeRefAnalysisEntry(framingSummary);
                analysis.hash = fingerprint;
            }
            refItem.refAnalysis = analysis;
            refItem.refAnalysisHash = fingerprint;
            refItem.refFraming = framingSummary;
            try { await dbPutImage(refItem); } catch (_) {}
            return { analysis, framing: framingSummary };
        }
    } catch (_) {}

    const geo = await buildGeometricFallbackRefAnalysis(dataUrl, fingerprint);
    refItem.refAnalysis = geo.analysis;
    refItem.refAnalysisHash = fingerprint;
    refItem.refFraming = geo.framing;
    return geo;
}

async function inspectAllSelectedReferences(refIds = [], opts = {}) {
    const ids = (Array.isArray(refIds) ? refIds : []).slice(0, MAX_REFS);
    const analyses = [];
    const framings = [];
    for (let i = 0; i < ids.length; i++) {
        const item = Array.isArray(state.library) ? state.library.find((x) => x.id === ids[i]) : null;
        if (!item?.dataUrl) continue;
        const res = await inspectReferenceImage(item, opts);
        if (res.analysis) analyses.push(res.analysis);
        if (res.framing) framings.push(`Ref #${i + 1}: ${res.framing}`);
    }
    return {
        analyses,
        framings,
        compatibility: buildMultiRefCompatibilityBlock(analyses),
    };
}

async function inspectReferenceFraming(refItem) {
    const res = await inspectReferenceImage(refItem);
    return res.framing || '';
}

async function generateImagePrompt({ ideaText = '', expression = '', genMode = 'edit', refCount = 1, refIds = [], sourceMode = 'chat', customGuide = undefined, strictFaceFreeze = undefined }) {
    const settings = getSettings();
    const freezeFace = strictFaceFreeze !== undefined ? Boolean(strictFaceFreeze) : (settings.strictFaceFreeze !== false);
    const refsTag = refCount > 1 ? 'the reference images' : 'the reference image';
    const lockLine = freezeFace
        ? `Keep her exact face, glasses, hair, and identity identical to ${refsTag}. Keep her exact original facial expression, eyes, mouth, and head features 100% unchanged from ${refsTag}; do NOT alter her expression, smile, or mouth.`
        : `Keep her exact face, glasses, hair, and identity identical to ${refsTag}. Closed-mouth natural expression, no visible teeth.`;
    const expHint = freezeFace
        ? `PERMANENT FROZEN FACE & EXPRESSION RULE: Do NOT describe, modify, or ask to change her facial expression, smile, mouth, eyes, eyebrows, or head features at all — keep her face and exact original facial expression 100% identical and untouched from ${refsTag} to maximize identity accuracy. Change ONLY the background, lighting, body pose, hands, props, and outfit.`
        : (expression ? `Expression: ${expression}.` : 'Show a clear, natural facial expression matching the exact emotion of the moment.');
    const activeGuide = String(customGuide !== undefined ? customGuide : (settings.customPromptGuide || '')).trim();

    const trimmedIdea = String(ideaText || '').trim();
    const isStandaloneIg = sourceMode === 'ig' && trimmedIdea.length > 0;
    const isChatSource = !isStandaloneIg && sourceMode === 'chat';

    // Inspect ALL selected references (up to MAX_REFS = 3) before prompt drafting so poses & camera angles stay compatible
    const effectiveRefIds = (Array.isArray(refIds) && refIds.length ? refIds : (state.selectedIds || [])).slice(0, MAX_REFS);
    const refInspection = effectiveRefIds.length
        ? await inspectAllSelectedReferences(effectiveRefIds)
        : { analyses: [], framings: [], compatibility: buildMultiRefCompatibilityBlock([]) };
    const refFraming = refInspection.framings.join(' | ');
    const multiRefCompatText = refInspection.analyses.length ? refInspection.compatibility.promptText : '';

    // Pull recent chat ONLY when generating from chat (or when IG Studio idea box was explicitly left blank).
    // When IG Studio has an Instagram Post/Story idea, keep it 100% isolated from the last chat!
    const chatCtx = isStandaloneIg ? { latest: '', earlier: '', full: '' } : getLatestChatContext(4, 1800);
    const chatLoreCtx = isChatSource ? getCharacterLoreContext(1200) : '';

    let sceneBlock = '';
    if (isStandaloneIg) {
        sceneBlock = `STANDALONE INSTAGRAM POST / STORY SCENE (depict ONLY this exact Instagram photo — do NOT pull in unrelated scenes from chat):\n${trimmedIdea}`;
    } else if (trimmedIdea) {
        sceneBlock = [
            chatCtx.latest ? `Recent Chat Context:\n${chatCtx.latest}` : '',
            `Scene Direction:\n${trimmedIdea}`,
        ].filter(Boolean).join('\n\n');
    } else if (chatCtx.latest) {
        sceneBlock = [
            chatCtx.earlier ? `Earlier Chat Context:\n${chatCtx.earlier}` : '',
            `MOST RECENT CHAT MESSAGE (depict THIS exact visual moment right now):\n${chatCtx.latest}`,
        ].filter(Boolean).join('\n\n');
    } else {
        sceneBlock = 'No chat messages yet. Depict the character in a candid, natural everyday portrait matching her character card.';
    }

    const loreBlock = chatLoreCtx
        ? `\n\nCHARACTER WORLD & WARDROBE CONTEXT (match her lifestyle, job, and setting cues ONLY — NEVER alter her face, glasses, hair, or age from ${refsTag}):\n${chatLoreCtx}`
        : '';

    const refSuitabilityBlock = `\n\n${REFERENCE_SUITABILITY_RULE}${refFraming ? `\nDETECTED REFERENCE PHOTO FRAMING: ${refFraming}\n- Choose a shot scale and camera angle that blends seamlessly with this exact detected reference framing!` : ''}${multiRefCompatText ? `\n${multiRefCompatText}` : ''}`;

    const guideBlock = activeGuide
        ? `\n\nUSER'S CUSTOM EXTENSION DESIGN & STYLE GUIDE (follow these design, visual style, lighting, framing, outfit, and aesthetic instructions closely, while NEVER changing or unlocking her face, expression, glasses, hair, or identity from ${refsTag}):\n${activeGuide}`
        : '';

    const sys = `You are a cinematographic visual director translating a fictional scene into ONE concrete, vivid photographic image-edit prompt strictly in ENGLISH for Qwen-Image-2.1.
Follow the active preset completely — depict EVERY physical detail of what is happening in the scene (exact posture, body angle, hand placement, visible skin, clothing, lingerie, state of dress or undress, lighting, and atmosphere) with direct, unvarnished visual accuracy. Never add clothing that isn't in the scene, never substitute a tamer pose, and never soften the moment.
Distill the moment into ONE single, cohesive photographic frame (just like a candid real-life Instagram photo — clear subject framing, natural camera distance, consistent lighting, and NO conflicting actions).
${REFERENCE_SUITABILITY_RULE}
MANDATORY PERMANENT FACIAL LOCK: Never describe or alter her age, ethnicity, skin tone, face shape, eye color, nose, lips, hair color/style, or glasses — her face, glasses, hair, and identity MUST ALWAYS stay 100% locked to ${refsTag}.${freezeFace ? ` PERMANENT EXPRESSION FREEZE: NEVER describe or change her facial expression, smile, mouth, eyes, or eyebrows — leave her original facial expression 100% unchanged from ${refsTag}!` : ''} Output ONLY the final English prompt.`;

    const templateLine = freezeFace
        ? `"Change the background, lighting, pose, and outfit completely: place the woman from ${refsTag} [exact physical action, reference-compatible body pose, natural camera angle, hand placement — NO facial expression changes]. [Her exact clothing, lingerie, state of dress/undress matching this scene — do NOT add clothes if she is undressed]. [Specific setting/location details, props/objects involved, reference-suitable camera framing (e.g. close-up / chest-up / waist-up matching the reference photo), lighting direction and shadows]. Natural skin texture, shot on a 35mm lens with shallow depth of field and subtle film grain. ${lockLine}"`
        : `"Change the background, lighting, pose, and outfit completely: place the woman from ${refsTag} [exact physical action, reference-compatible pose, natural camera angle, hand placement, and gaze direction], [expression]. [Her exact clothing, lingerie, state of undress, or bare skin matching this scene — do NOT add clothes if she is undressed]. [Specific setting/location details, props/objects involved, reference-suitable camera framing (e.g. close-up / chest-up / waist-up matching the reference photo), lighting direction and shadows]. Natural skin texture, shot on a 35mm lens with shallow depth of field and subtle film grain. ${lockLine}"`;

    const user = `${sceneBlock}${loreBlock}${refSuitabilityBlock}${guideBlock}

Write ONE vivid, faithful English visual prompt showing what is visually happening, following this exact consistent structure:
${templateLine}

Rules:
- ${expHint}
- Make sure the camera distance, shot scale, and angle SUIT ${refsTag}${refFraming ? ` ("${refFraming}")` : ''} — adapt the scene into a natural, flattering front/3/4 close-up, chest-up, or waist-up angle instead of awkward angles that ruin close-up selfie references (no rear views, extreme profiles, or distant tiny faces).${isChatSource ? '\n- Distill multi-sentence chat narration into ONE clean, shootable photo moment like an authentic post.' : ''}
- Match ONLY what is described in the ${isStandaloneIg ? 'STANDALONE INSTAGRAM POST / STORY SCENE' : (trimmedIdea ? 'Scene Direction' : 'MOST RECENT CHAT MESSAGE')} above (do NOT substitute a tamer or different scene and do NOT keep the original background or outfit from the reference photo).${activeGuide ? '\n- Follow the USER\'S CUSTOM EXTENSION DESIGN & STYLE GUIDE above for design, aesthetics, lighting, and styling while keeping her face, expression & glasses 100% locked.' : ''}
- Always keep the exact reference anchor ("place the woman from ${refsTag}") and end with the exact Face + Glasses Lock: "${lockLine}"
- Translate any non-English text into natural English. No dialogue, quotes, markdown, meta-commentary, or buzzwords like "8k" / "masterpiece".
- Output ONLY the prompt.`;

    // ALWAYS route through TauriTavern's active Main API with the active preset pipeline.
    // Isolate IG Studio standalone ideas by setting includeRecentChat: false so last chat cannot hijack IG posts.
    const raw = await callLLM(sys, user, 480, {
        subsystem: 'imagePrompt',
        preferPresetSandwich: true,
        strictJson: false,
        includeRecentChat: !isStandaloneIg,
        continuationPrefill: `Change the background, lighting, pose, and outfit completely: place the woman from ${refsTag} `,
    });
    const cleaned = ensureReferenceLock(raw, refCount, freezeFace);
    if (cleaned.length <= 20) {
        state.lastError = 'Main API returned an empty or unusable image prompt.';
        throw new Error(state.lastError);
    }
    state.lastError = '';
    return cleaned;
}

function isSpoilerLoreEntry(entry) {
    if (!entry || typeof entry !== 'object') return false;
    const label = [
        entry.comment,
        entry.name,
        entry.title,
        Array.isArray(entry.keys) ? entry.keys.join(' ') : entry.key,
    ].filter(Boolean).join(' ');
    if (/\b(spoiler|endgame|future\s*(?:arc|twist|plot|event|beat|reveal)|late\s*game|plot\s*twist|secret\s*(?:ending|twist|reveal)|hidden\s*twist|unrevealed|epilogue|author\s*note|ooc\s*plan)\b/i.test(label)) {
        return true;
    }
    const contentHead = String(entry.content || '').slice(0, 140);
    return /\b(spoiler|do\s*not\s*reveal|secret\s*future|future\s*twist|endgame\s*spoiler)\b/i.test(contentHead);
}

function getCharacterLoreContext(maxChars = null, opts = {}) {
    const budget = getTokenBudget();
    const effectiveMax = Number(maxChars) > 0 ? Number(maxChars) : budget.loreMax;
    const excludeSpoilers = opts?.excludeSpoilers !== undefined
        ? Boolean(opts.excludeSpoilers)
        : (getSettings().plotHideSpoilers !== false);
    const includeLorebook = opts?.includeLorebook !== false && budget.lorebookMaxEntries > 0;
    const includeWorldInfo = opts?.includeWorldInfo !== false && budget.worldInfoMaxEntries > 0;

    const info = getCharInfo();
    const ctx = getCtx();
    const parts = [];
    const c = info.charObj;
    const data = c?.data || c || {};

    if (data.description) parts.push(`Character Description (job, role, background & appearance):\n${String(data.description).trim().slice(0, budget.loreDescMax)}`);
    if (data.personality) parts.push(`Personality & Persona:\n${String(data.personality).trim().slice(0, budget.lorePersonaMax)}`);
    if (data.scenario) parts.push(`Scenario & Current Life Context:\n${String(data.scenario).trim().slice(0, budget.loreScenarioMax)}`);
    if (data.mes_example) parts.push(`Example Speech / Voice Style:\n${String(data.mes_example).trim().slice(0, budget.loreExampleMax)}`);

    // Collect enabled entries from Character Book (embedded lorebook) — skip spoiler-tagged entries when excludeSpoilers is on
    const bookEntries = includeLorebook ? data?.character_book?.entries : null;
    if (bookEntries) {
        const list = Array.isArray(bookEntries) ? bookEntries : Object.values(bookEntries);
        const texts = list
            .filter((e) => e && e.enabled !== false && e.disable !== true && (e.content || e.entry) && (!excludeSpoilers || !isSpoilerLoreEntry(e)))
            .slice(0, budget.lorebookMaxEntries)
            .map((e) => String(e.content || e.entry).trim().slice(0, budget.lorebookEntryMax));
        if (texts.length) parts.push(`Lorebook:\n- ${texts.join('\n- ')}`);
    }

    // Collect enabled entries from global/active World Info if exposed on context
    const wi = includeWorldInfo ? (ctx?.worldInfo || ctx?.world_info) : null;
    if (wi && typeof wi === 'object') {
        const entries = wi.entries ? (Array.isArray(wi.entries) ? wi.entries : Object.values(wi.entries)) : [];
        const wiTexts = entries
            .filter((e) => e && !e.disable && e.content && (!excludeSpoilers || !isSpoilerLoreEntry(e)))
            .slice(0, budget.worldInfoMaxEntries)
            .map((e) => String(e.content).trim().slice(0, budget.worldInfoEntryMax));
        if (wiTexts.length) parts.push(`World Info:\n- ${wiTexts.join('\n- ')}`);
    }

    return parts.join('\n\n').slice(0, effectiveMax);
}

function buildCanonicalTimelineContext(ig = state.igCache, opts = {}) {
    const info = getCharInfo();
    const userInfo = getUserInfo();
    const settings = getSettings();
    const budget = getTokenBudget(settings);
    const publicSafe = Boolean(opts.publicSafe);
    const includeUserPersona = opts.includeUserPersona !== undefined ? Boolean(opts.includeUserPersona) : !publicSafe;
    const includeLorebook = opts.includeLorebook !== undefined ? Boolean(opts.includeLorebook) : true;
    const includeWorldInfo = opts.includeWorldInfo !== undefined ? Boolean(opts.includeWorldInfo) : !publicSafe;
    const publicName = resolvePublicCharName(ig?.profile || null, info);
    const guardText = (txt) => {
        const clean = String(txt || '').replace(/\s+/g, ' ').trim();
        if (!clean) return '';
        return publicSafe ? sanitizeStrangerKinship(clean, { isChar: true, isTalkingToUser: false, publicName }) : clean;
    };
    const loreMax = Number(opts.loreMax) > 0 ? Math.min(Number(opts.loreMax), Math.max(budget.loreMax, Number(opts.loreMax) <= budget.loreMax ? Number(opts.loreMax) : budget.loreMax)) : budget.loreMax;
    const loreCtx = getCharacterLoreContext(loreMax, {
        includeLorebook,
        includeWorldInfo,
        excludeSpoilers: settings.plotHideSpoilers !== false,
    });
    const includeRecentChat = opts.includeRecentChat !== false;
    const includeCrossAppMemory = opts.includeCrossAppMemory !== false;
    const chatMsgs = Number(opts.chatMsgs) > 0 ? Math.min(Number(opts.chatMsgs), budget.chatMsgs) : budget.chatMsgs;
    const chatChars = Number(opts.chatChars) > 0 ? Math.min(Number(opts.chatChars), budget.chatChars) : budget.chatChars;
    const recentRp = includeRecentChat ? getLastChatSnippet(chatMsgs, chatChars) : '';
    const plot = ig?.plot ? normalizePlotData(ig.plot) : null;
    const stats = plot ? computePlotStats(plot) : { total: 0, completedBeats: [], activeBeat: null };
    const timelineLines = [];
    if (stats.completedBeats?.length) {
        timelineLines.push('Completed events (canonical past):');
        stats.completedBeats.slice(-3).forEach((b) => timelineLines.push(`- [${b.act}] ${guardText(b.title)}: ${guardText(b.notes || b.goal || '')}`));
    }
    if (stats.activeBeat) {
        timelineLines.push(`Current active moment [${stats.activeBeat.act} · ${stats.activeBeat.progress}%]: ${guardText(stats.activeBeat.title)}${stats.activeBeat.goal ? ` — ${guardText(stats.activeBeat.goal)}` : ''}`);
    }

    const memoryLines = [];
    if (includeCrossAppMemory && ig && typeof ig === 'object') {
        const notes = typeof sortNotesList === 'function' ? sortNotesList(ig.notes) : (Array.isArray(ig.notes) ? ig.notes : []);
        const topNotes = notes.filter((n) => n && (n.title || n.body)).slice(0, budget.memoryNotes);
        if (topNotes.length) {
            topNotes.forEach((n) => {
                const snippet = guardText(`${n.title ? `${n.title}: ` : ''}${n.body || ''}`).slice(0, 140);
                if (snippet) memoryLines.push(`- Private Note${n.pinned ? ' (Pinned)' : ''}${n.mood ? ` [${n.mood}]` : ''}: ${snippet}`);
            });
        }

        const waChats = Array.isArray(ig?.whatsapp?.chats) ? ig.whatsapp.chats : [];
        const activeChats = waChats
            .filter((c) => Array.isArray(c?.messages) && c.messages.length && (!publicSafe || !c.isUserDm))
            .slice(0, budget.memoryWa);
        activeChats.forEach((chat) => {
            const lastMsg = chat.messages[chat.messages.length - 1];
            const rawPreview = lastMsg?.voiceNote?.transcript
                ? `[Voice note] ${lastMsg.voiceNote.transcript}`
                : (lastMsg?.text || '');
            const preview = guardText(rawPreview).slice(0, 115);
            if (preview) {
                memoryLines.push(`- WhatsApp (${guardText(chat.name)}): ${guardText(lastMsg?.senderName || 'Contact')}: "${preview}"`);
            }
        });

        const statusNote = guardText(ig?.profile?.statusNote || '').slice(0, 80);
        if (statusNote) memoryLines.push(`- Current IG Status Note: "${statusNote}"`);
        const recentPosts = Array.isArray(ig?.posts) ? ig.posts.slice(0, budget.memoryPosts) : [];
        recentPosts.forEach((p) => {
            const cap = guardText(p?.caption || p?.location || '').slice(0, 90);
            const lastCom = Array.isArray(p?.comments) && p.comments.length ? p.comments[p.comments.length - 1] : null;
            const comHint = lastCom?.text ? ` (latest comment @${String(lastCom.author || '').replace(/^@/, '')}: "${guardText(lastCom.text).slice(0, 65)}")` : '';
            if (cap || comHint) memoryLines.push(`- Recent CharGram Post: "${cap || 'photo'}"${comHint}`);
        });
    }

    const relevanceGuard = publicSafe
        ? ` Stay strictly focused on THIS moment and ${info.name}'s own everyday life/work — do NOT randomly drag in ${userInfo.name}, future spoilers, or unrelated RP drama unless explicitly mentioned. (Public/non-user context: NEVER leak the private family nickname "Maklang" to strangers or coworkers — use "saya", "Kaklin", or "${publicName}".)`
        : ' Stay strictly grounded in the current moment — NEVER spoil future plot beats or drag in irrelevant lore.';

    // KV-cache friendly order: static Character Card first -> semi-static Story Timeline -> Cross-App Memory -> volatile Recent RP last
    const parts = [
        `[CANONICAL TIMELINE, PERSONA & PRESET ALIGNMENT — ALWAYS DEFER TO ACTIVE PRESET ABOVE]`,
        `Stay 100% consistent with ${info.name}'s persona, active preset, cross-app memory (CharGram, WhatsApp, Private Notes), and exact timeline so far.${relevanceGuard}`,
        loreCtx ? `Character Card, Persona & Lorebook:\n${loreCtx}` : '',
        includeUserPersona && userInfo.persona ? `User Persona (${userInfo.name}):\n${userInfo.persona.slice(0, budget.userPersonaMax)}` : '',
        timelineLines.length ? `Story Timeline:\n${timelineLines.join('\n')}` : '',
        memoryLines.length ? `Synced Cross-App Phone Memory (CharGram · WhatsApp · Private Notes):\n${memoryLines.join('\n')}` : '',
        recentRp ? `Recent RP History (timeline anchor):\n${publicSafe ? guardText(recentRp) : recentRp}` : '',
    ].filter(Boolean);
    return parts.join('\n\n');
}

function buildAudienceAddressingRule({ audience = 'public', charName = 'Character', userName = 'User' } = {}) {
    if (audience === 'user') {
        return `ADDRESSING RULE: You are talking directly to ${userName}. You MAY naturally use your personal/family self-reference reserved for ${userName} (such as "Maklang" / "Mak Lang" if that is how ${charName} speaks to ${userName}).`;
    }
    if (audience === 'stranger') {
        return `PUBLIC FOLLOWER REPLY & PRONOUN RULE: This is a public Instagram comment/story reply (NOT a private stranger DM — NEVER refuse or say you don't open DMs!). Match her tone honestly to how the commenter treated her (cold, disgusted, annoyed, sharp, defensive, dry, or casual — NEVER force fake warmth or politeness toward creeps, harassers, or rude strangers!). Simply refer to yourself using "saya", "Kaklin", or "Alin" (or ${charName}'s normal everyday name/pronouns) instead of "Maklang". Reserve "Maklang" / "Mak Lang" ONLY for when speaking directly to ${userName}.`;
    }
    if (audience === 'mixed') {
        return `PUBLIC FOLLOWER & PRONOUN RULE: All replies here are public Instagram interactions (NEVER say you don't open DMs!). Match her tone realistically to each commenter (cold, annoyed, sharp, sarcastic, or casual — NEVER force fake warmth toward creeps or rude strangers!). Reserve "Maklang" / "Mak Lang" ONLY for when ${charName} is speaking directly to ${userName}. When ${charName} replies to followers/mutuals, she uses "saya", "Kaklin", or "Alin" (or her normal everyday name/pronouns) instead of "Maklang", and followers call her "Kaklin" or "Alin" (never "Maklang").`;
    }
    return `PUBLIC INSTAGRAM PRONOUN RULE: This is public Instagram content for ${charName}'s followers (NOT a private 1-on-1 message to ${userName}). Use "saya", "Kaklin", or "Alin" (or normal pronouns like "I"/"me" and her public name) instead of "Maklang" — reserve "Maklang" / "Mak Lang" ONLY for when speaking directly to ${userName}. Followers also call her "Kaklin" or "Alin" (never "Maklang").`;
}

function resolvePublicCharName(igProfile = null, charInfo = getCharInfo()) {
    const candidates = [igProfile?.displayName, charInfo?.name, igProfile?.handle, charInfo?.handle];
    for (const raw of candidates) {
        const clean = String(raw || '').trim().replace(/^@/, '');
        if (clean && !/\bmak[\s-]*lang\b/i.test(clean)) return clean;
    }
    return 'kak';
}

function sanitizeStrangerKinship(text, { isChar = true, isTalkingToUser = false, publicName = '' } = {}) {
    const raw = String(text || '');
    if (!raw || isTalkingToUser) return raw;
    if (!/\bmak[\s-]*lang\b/i.test(raw)) return raw;

    const looksMalay = /\b(saya|aku|awak|korang|kau|ni|tu|lah|la|je|jer|je|tak|takde|dah|nak|kat|dekat|dengan|buat|kerja|penat|jom|eh|wey|weh|kan|terima|kasih|baru|hari|pagi|malam|sangat|memang|macam|tapi|kalau|bila|mana|apa|siapa|sini|situ|abang|kakak|adik|makan|minum|kopi|cantik|lawa|comel|betul|pulak|pula|jugak|juga)\b/i.test(raw);

    if (isChar) {
        // Character speaking publicly or to a stranger: replace "Maklang" self-reference with natural first-person pronoun
        return raw.replace(/(^|[.!?]\s+|@\S+\s+)?\bmak[\s-]*lang\b/gi, (match, prefix = '') => {
            if (!looksMalay) return `${prefix}I`;
            const isStart = !prefix || /(?:^|[.!?]\s+)$/.test(prefix);
            return `${prefix}${isStart ? 'Saya' : 'saya'}`;
        });
    }

    // Stranger / random follower commenting: never let strangers call her "Maklang"
    const safeAddr = (publicName && !/\bmak[\s-]*lang\b/i.test(publicName)) ? publicName : (looksMalay ? 'kak' : 'sis');
    return raw.replace(/\bmak[\s-]*lang\b/gi, safeAddr);
}

function extractPhotoVisualSummary(item, maxChars = 360) {
    const raw = String(item?.prompt || '').trim();
    if (!raw) return '';
    return raw
        .replace(/^change the background,\s*lighting,\s*pose,\s*and outfit completely:\s*/i, '')
        .replace(/^place the woman from the reference images?\s*/i, 'She is ')
        .replace(/Keep her exact face[\s\S]*$/i, '')
        .replace(/Natural skin texture,\s*shot on a 35mm lens[\s\S]*$/i, '')
        .replace(/\s{2,}/g, ' ')
        .trim()
        .slice(0, maxChars);
}

// Gemma 4 31B Native Vision Image Captioner (v3.13.1):
// Inspects the ACTUAL rendered or user-uploaded image pixels via Gemma 4 multimodal input,
// rejects silent image-drop responses (NO_IMAGE_VISIBLE / "I can't see any image"),
// caches valid `item.visionDesc` for zero-latency reuse across comments/replies/stories,
// and falls back gracefully to `extractPhotoVisualSummary(item)` on text-only models.
async function inspectImageWithVision(item, hint = '', opts = {}) {
    if (!item) return '';
    const forceRefresh = Boolean(opts?.forceRefresh);
    const throwOnFailure = Boolean(opts?.throwOnFailure);
    if (!forceRefresh && typeof item === 'object' && item.visionDesc && String(item.visionDesc).trim().length > 10 && !isImageNotSeenResponse(item.visionDesc)) {
        return String(item.visionDesc).trim();
    }
    if (forceRefresh && typeof item === 'object') {
        item.visionDesc = '';
    }
    const promptFallback = typeof item === 'object' ? extractPhotoVisualSummary(item, 360) : '';
    const dataUrl = typeof item === 'string' ? item : String(item?.dataUrl || '');
    const settings = getSettings();
    if (settings.useVisionCaptioning === false || !isVisionSupportedImageUrl(dataUrl)) {
        if (throwOnFailure) {
            throw new Error(settings.useVisionCaptioning === false
                ? 'Gemma 4 Vision Captioning is turned off in Settings.'
                : 'No image data available to inspect.');
        }
        return promptFallback;
    }

    const customVisionInst = String(settings.visionPrompt || DEFAULT_VISION_INSPECT_PROMPT).trim() || DEFAULT_VISION_INSPECT_PROMPT;
    const sys = `[FULL-DETAIL IMAGE INSPECTION & MESSAGE READING — FOLLOW ACTIVE PRESET ABOVE]
You are inspecting the attached photo directly. Follow the active preset above as #1 authority.
${customVisionInst}
Do NOT invent objects that aren't in the pixels, and NEVER omit the unspoken message, mood, gaze/body-language intent, or visible text that the image wants to send to the viewer.
If NO image is attached or you cannot see an image, reply ONLY with: NO_IMAGE_VISIBLE
Output ONLY the plain description and message reading (no markdown, no bullets, no preamble).`;

    const user = 'Describe EVERYTHING visible in the attached image in rich, unedited detail — the subject\'s full physical build, curves, proportions, posture, expression, gaze, exact clothing fit/exposure, lighting, setting, and any visible text — AND clearly state the exact message, subtext, mood, and intent this image wants to send to the viewer.';

    try {
        const raw = await callLLM(sys, user, 850, {
            subsystem: 'vision',
            preferPresetSandwich: true,
            strictJson: false,
            includeRecentChat: false,
            imageDataUrl: dataUrl,
            requireVision: true,
            fastVision: Boolean(opts?.fastVision),
            visionTimeoutMs: opts?.timeoutMs || 90000,
            signal: opts?.signal || null,
            onVisionProgress: opts?.onProgress || null,
        });
        const cleaned = stripReasoningBlocks(raw).replace(/^["'`]+|["'`]+$/g, '').trim().slice(0, 1600);
        if (cleaned.length >= 12 && !isImageNotSeenResponse(cleaned)) {
            if (typeof item === 'object') item.visionDesc = cleaned;
            return cleaned;
        }
        if (throwOnFailure) {
            throw new Error('Gemma 4 Vision returned no visible image description. Check your local Gemma 4 mmproj vision projector.');
        }
    } catch (err) {
        if (throwOnFailure) throw err;
    }
    return promptFallback;
}

async function generatePostBundleWithGemma(customDirection = '', opts = {}) {
    const info = getCharInfo();
    const userInfo = getUserInfo();
    const settings = getSettings();
    const usePreset = settings.useActivePreset !== false;
    const freezeFace = settings.strictFaceFreeze !== false;
    const captionStyle = settings.captionStyle === 'prose' ? 'prose' : 'story';
    const trimmedDir = String(customDirection || '').trim();
    const budget = getTokenBudget(settings);
    const loreCtx = buildCanonicalTimelineContext(state.igCache, {
        loreMax: budget.loreMax,
        includeRecentChat: !trimmedDir,
        chatMsgs: budget.chatMsgs,
        chatChars: budget.chatChars,
        publicSafe: true,
        includeUserPersona: false,
        includeCrossAppMemory: true,
    });
    const customGuide = String(settings.customPromptGuide || '').trim();

    // Inspect selected reference image(s) BEFORE generating post/story ideas so proposed poses & angles stay compatible!
    const effectiveRefIds = (Array.isArray(opts?.refIds) && opts.refIds.length ? opts.refIds : (state.selectedIds || [])).slice(0, MAX_REFS);
    const refInspection = effectiveRefIds.length
        ? await inspectAllSelectedReferences(effectiveRefIds)
        : { analyses: [], framings: [], compatibility: buildMultiRefCompatibilityBlock([]) };
    const refCompatBlock = refInspection.analyses.length ? refInspection.compatibility.promptText : '';

    const captionLengthHint = captionStyle === 'prose'
        ? `3–5 evocative, natural sentences in ${info.name}'s unmistakable voice`
        : `1–2 sharp, candid Instagram sentences in ${info.name}'s real voice (0–2 natural hashtags only if it fits her)`;

    const jobPersonaRule = `The caption MUST clearly reflect ${info.name}'s real job/occupation, workplace/daily routine, personality traits, hobbies, and persona from her Character Card & Lorebooks (weave in genuine work/life details and her exact speech rhythm — NEVER write generic influencer clichés like "Living my best life", "Good vibes only", or "Blessed"). If her voice is Malaysian Malay/English/Manglish, switch clauses naturally with understated spoken phrasing and consistent pronouns — zero caricature "lah/leh/lor" spam and zero stiff textbook Malay ("Adakah awak").`;
    const addressingRule = buildAudienceAddressingRule({ audience: 'public', charName: info.name, userName: userInfo.name });

    const voiceRule = usePreset
        ? `Match the active preset's language, dialect, heat/tone, boldness, and writing style completely. Keep "idea" and "expression" strictly in ENGLISH for image generation.`
        : `Write the "caption" in ${info.name}'s exact natural language, slang, dialect, and speech style from her lorebooks and character persona. Keep "idea" and "expression" strictly in ENGLISH for image generation.`;

    const sys = `Create ONE authentic Instagram post/story bundle for ${info.name}. Return ONLY valid JSON (no markdown, no commentary) with keys:
- "idea": concrete visual scene idea in ENGLISH for a realistic photo reflecting her job, lifestyle, or requested scene (pose, clothing/state of dress, location, lighting, strictly obeying the REFERENCE COMPATIBILITY CONSTRAINTS below — front or gentle 3/4 close-up / chest-up / waist-up camera angle so portrait/selfie references look natural; avoid rear views, extreme side profiles, or hidden faces; NO age, facial/glasses feature descriptions${freezeFace ? ', and NO facial expression changes' : ''}).
- "caption": ${captionLengthHint}. ${jobPersonaRule} ${addressingRule} ${voiceRule}
- "location": short realistic location label (2-4 words) fitting her world/job/scene.
- "format": either "post" or "story".
- "expression": ${freezeFace ? '"identical to reference image (unchanged)"' : 'short exact facial expression description in English.'}`;

    const ctxBlock = [
        loreCtx ? `Character Card — Job, Occupation, Persona & Lorebooks (MUST shape her caption & vibe):\n${loreCtx}` : '',
        refCompatBlock,
        customGuide ? `Custom Extension Design & Style Guide:\n${customGuide}` : '',
        trimmedDir
            ? `User direction for this standalone Instagram post (focus ONLY on this idea, not unrelated chat): "${trimmedDir}"`
            : `Anchor the post in ${info.name}'s own everyday life, job, and mood from the timeline above (do NOT force ${userInfo.name} into the scene unless naturally relevant).`,
    ].filter(Boolean).join('\n\n');

    const user = `${ctxBlock}\n\nReturn the JSON object for ${info.name}'s Instagram ${captionStyle === 'prose' ? 'post' : 'post/story'}, making sure the caption unmistakably reflects her job/occupation and persona (using "saya", "Kaklin", or "Alin" when natural, never "Maklang" in a public caption).`;

    const raw = await callLLM(sys, user, captionStyle === 'prose' ? 560 : 420, {
        subsystem: 'imagePrompt',
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"idea": "',
    });
    const obj = cleanJsonBlock(raw);
    return {
        idea: freezeFace ? stripExpressionMutations(stripAgeMentions(obj.idea || trimmedDir || '')) : stripAgeMentions(obj.idea || trimmedDir || ''),
        caption: sanitizeStrangerKinship(String(obj.caption || '').trim(), { isChar: true, isTalkingToUser: false }),
        location: String(obj.location || '').trim(),
        format: obj.format === 'story' ? 'story' : 'post',
        expression: freezeFace ? '' : String(obj.expression || '').trim(),
    };
}

// --- Natural Human Prose & Plot Director Engine (v3.14.0 — Always Preset Priority) ---
function getNaturalProseGuide(settings = getSettings()) {
    if (settings.useNaturalProse === false) return '';
    return String(settings.prosePrompt || DEFAULT_NATURAL_PROSE_PROMPT).trim();
}

function getIgCommentStyleGuide(settings = getSettings()) {
    if (settings.useNaturalProse === false) return '';
    return String(settings.igCommentStylePrompt || DEFAULT_IG_COMMENT_STYLE_PROMPT).trim();
}

// Token-lean role-aware voice digest (v3.21.0): preserves custom user edits verbatim,
// uses full crude rubric for stranger comments, and saves ~500+ tokens on replies/captions/WhatsApp!
function getCompactIgVoiceGuide(settings = getSettings(), role = 'comment') {
    if (settings.useNaturalProse === false) return '';
    const raw = String(settings.igCommentStylePrompt || DEFAULT_IG_COMMENT_STYLE_PROMPT).trim();
    const isDefault = !raw || raw === DEFAULT_IG_COMMENT_STYLE_PROMPT.trim();
    if (!isDefault || role === 'comment') return raw;
    if (role === 'reply') {
        return `[CREATIVE HUMAN IG REPLY VOICE — DEFER TO ACTIVE PRESET ABOVE]
Write with sharp personality, real wit, irony, and unpredictable human rhythm — NEVER flat 3-word templates ("diam la" / "block je" every time) and NEVER fake politeness.
Natural mobile phrasing: relaxed caps, authentic Malaysian shorthand ("kt", "xde", "mmg", "mcm", "je", "ni", "tu", "weh", "patutla") when fitting, consistent pronouns, zero textbook Malay or "lah/leh/lor" spam.`;
    }
    if (role === 'caption') {
        return `[NATURAL IG CAPTION VOICE — DEFER TO ACTIVE PRESET ABOVE]
Real thumb-typed human caption matching her job, mood, and photo subtext — zero influencer clichés ("Living my best life", "Good vibes only"). Natural spoken rhythm & Malaysian mobile shorthand when fitting; zero textbook Malay or "lah/leh/lor" spam.`;
    }
    if (role === 'whatsapp') {
        return `[NATURAL WHATSAPP VOICE — DEFER TO ACTIVE PRESET ABOVE]
Short split phone bursts, real moodiness/teasing/small talk, distinct typing habits per member, natural Malaysian mobile shorthand ("kt", "xde", "mmg", "mcm", "je", "ni", "tu", "weh") when fitting; zero textbook Malay, zero "lah/leh/lor" spam, zero essay paragraphs.`;
    }
    return raw;
}

function computePlotStats(plotRaw) {
    const plot = normalizePlotData(plotRaw);
    const beats = plot.beats;
    const total = beats.length;
    if (!total) {
        return {
            total: 0,
            doneCount: 0,
            activeIndex: -1,
            activeBeat: null,
            nextBeat: null,
            overallPercent: 0,
            completedBeats: [],
            upcomingBeats: [],
        };
    }
    let activeIndex = beats.findIndex((b) => b.status === 'active');
    if (activeIndex === -1) {
        activeIndex = beats.findIndex((b) => b.status === 'pending');
    }
    const doneCount = beats.filter((b) => b.status === 'done' || b.status === 'skipped').length;
    const sumProgress = beats.reduce((acc, b) => {
        if (b.status === 'done' || b.status === 'skipped') return acc + 100;
        if (b.status === 'active') return acc + Math.max(0, Math.min(100, Number(b.progress) || 0));
        // Keep partial progress coherent when switching beats (newly generated pending beats have 0)
        return acc + Math.max(0, Math.min(99, Number(b.progress) || 0));
    }, 0);
    const overallPercent = Math.round(sumProgress / total);
    const activeBeat = activeIndex >= 0 ? beats[activeIndex] : null;
    const completedBeats = beats.filter((b) => b.status === 'done');
    const upcomingBeats = beats.filter((b, idx) => idx > activeIndex && b.status === 'pending');
    const nextBeat = upcomingBeats[0] || null;

    return {
        total,
        doneCount,
        activeIndex,
        activeBeat,
        nextBeat,
        overallPercent,
        completedBeats,
        upcomingBeats,
    };
}

function setPlotBeatActive(plot, beatId) {
    if (!plot || !Array.isArray(plot.beats)) return plot;
    for (const b of plot.beats) {
        if (b.id === beatId) {
            b.status = 'active';
            if (b.progress >= 100) b.progress = 50;
            else if (b.progress <= 0) b.progress = 10;
        } else if (b.status === 'active') {
            b.status = b.progress >= 100 ? 'done' : 'pending';
        }
    }
    return plot;
}

function markPlotBeatDone(plot, beatId) {
    if (!plot || !Array.isArray(plot.beats)) return plot;
    const idx = plot.beats.findIndex((b) => b.id === beatId);
    if (idx === -1) return plot;
    plot.beats[idx].status = 'done';
    plot.beats[idx].progress = 100;
    // Automatically advance to next pending beat if no other beat is active
    const hasActive = plot.beats.some((b) => b.status === 'active');
    if (!hasActive) {
        const nextPending = plot.beats.find((b, i) => i > idx && b.status === 'pending')
            || plot.beats.find((b) => b.status === 'pending');
        if (nextPending) {
            nextPending.status = 'active';
            if (nextPending.progress <= 0) nextPending.progress = 5;
        }
    }
    return plot;
}

function buildPlotInjectionPrompt(plotRaw, charName = '', opts = {}) {
    const plot = normalizePlotData(plotRaw);
    const stats = computePlotStats(plot);
    if (!stats.total && !plot.premise && !plot.endgame) return '';
    const hideSpoilers = opts?.hideSpoilers !== undefined
        ? Boolean(opts.hideSpoilers)
        : (getSettings().plotHideSpoilers !== false);

    const lines = [
        '[PLOT DIRECTOR — AUTHOR STORY ARC & PROGRESS TRACKER]',
        '[PRESET PRIORITY: ALWAYS follow the active Chat Completion Preset above as #1 authority for all tone, rules, style, and permissions. Use this author-written plot outline strictly to guide the CURRENT scene without spoiling future events or dragging in irrelevant characters/lore.]',
    ];
    if (plot.title) lines.push(`Story Arc: ${plot.title}${charName ? ` (Character: ${charName})` : ''}`);
    if (plot.premise) lines.push(`Premise: ${plot.premise}`);
    if (!hideSpoilers && plot.endgame) lines.push(`Planned Endgame (Author Spoiler): ${plot.endgame}`);
    if (stats.total) {
        lines.push(`Overall Arc Progress: ${stats.overallPercent}% (${stats.doneCount}/${stats.total} beats completed)`);
    }

    if (stats.completedBeats.length) {
        lines.push('');
        lines.push('COMPLETED BEATS (Canonical Past — maintain continuity):');
        for (const b of stats.completedBeats.slice(hideSpoilers ? -3 : -5)) {
            lines.push(`- [${b.act}] ${b.title}: ${b.notes || b.goal}`);
        }
    }

    if (stats.activeBeat) {
        const ab = stats.activeBeat;
        lines.push('');
        lines.push(`>>> CURRENT ACTIVE BEAT (${ab.progress}% complete) <<<`);
        lines.push(`Act: ${ab.act} | Beat: ${ab.title}`);
        if (ab.goal) lines.push(`Scene Goal: ${ab.goal}`);
        if (ab.interaction) lines.push(`Interaction & Chemistry Upgrade (elevate how the live back-and-forth unfolds here): ${ab.interaction}`);
        if (ab.twist) {
            lines.push(hideSpoilers
                ? `Subtle Current-Scene Subtext (reveal ONLY if organically triggered — NEVER blurt out): ${ab.twist}`
                : `Secret / Twist to weave in: ${ab.twist}`);
        }
        if (ab.trigger) lines.push(`Completion Trigger: ${ab.trigger}`);
        if (ab.notes) lines.push(`Progress So Far: ${ab.notes}`);
        lines.push('Pacing & Relevance Rule: Stay strictly inside this present moment and active beat — let the interaction breathe with subtext and push-pull instead of rushing, and NEVER spoil future events or force unrelated characters/secrets.');
    } else if (stats.total > 0 && stats.doneCount === stats.total) {
        lines.push('');
        lines.push('All planned beats are COMPLETE — play out natural aftermath / epilogue.');
    }

    if (!hideSpoilers && stats.upcomingBeats.length) {
        lines.push('');
        lines.push('UPCOMING PLANNED BEATS (Author Spoilers — subtle foreshadowing ONLY, do NOT trigger early):');
        for (const b of stats.upcomingBeats.slice(0, 4)) {
            lines.push(`- [${b.act}] ${b.title}: ${b.goal}${b.twist ? ` (Twist: ${b.twist})` : ''}`);
        }
    }

    return lines.join('\n');
}

function buildPlotContextSnippet(ig = state.igCache) {
    const plot = ig?.plot ? normalizePlotData(ig.plot) : null;
    if (!plot || !plot.beats.length) return '';
    const stats = computePlotStats(plot);
    if (!stats.activeBeat) return '';
    return `Current Story Arc "${plot.title || 'Active Plot'}" (${stats.overallPercent}% overall) — Active Beat [${stats.activeBeat.act} · ${stats.activeBeat.progress}%]: ${stats.activeBeat.title}${stats.activeBeat.goal ? ` — ${stats.activeBeat.goal}` : ''}`;
}

// --- v3.24.0: Zero-Cost Smart Selective Context Router (On-Demand Phone + Lorebook Recall) ---
const RECALL_STOPWORDS = new Set([
    'the', 'and', 'for', 'that', 'this', 'with', 'have', 'from', 'your', 'just', 'what', 'when', 'where', 'they',
    'them', 'then', 'than', 'into', 'about', 'there', 'their', 'here', 'been', 'were', 'would', 'could', 'should',
    'really', 'like', 'know', 'think', 'want', 'going', 'back', 'still', 'only', 'also', 'very', 'some', 'more',
    'yang', 'dan', 'untuk', 'dengan', 'dari', 'pada', 'dalam', 'akan', 'boleh', 'sudah', 'telah', 'tidak', 'bukan',
    'saya', 'awak', 'kamu', 'kita', 'kami', 'mereka', 'awak', 'aku', 'kau', 'dia', 'tapi', 'kalau', 'macam', 'memang',
    'lagi', 'saja', 'sahaja', 'je', 'lah', 'pun', 'tu', 'ni', 'kat', 'nak', 'tak', 'dah', 'ada', 'jadi', 'buat', 'kena',
    'apa', 'mana', 'bila', 'siapa', 'kenapa', 'macam', 'tengah', 'lepas', 'sekarang', 'tadi', 'nanti', 'hari', 'orang',
]);

function tokenizeForRecall(text) {
    const clean = String(text || '').toLowerCase().replace(/[^a-z0-9\u00c0-\u024f\s_-]/g, ' ');
    const out = new Set();
    for (const raw of clean.split(/\s+/)) {
        const w = raw.replace(/^[_-]+|[_-]+$/g, '');
        if (w.length < 3) continue;
        if (RECALL_STOPWORDS.has(w)) continue;
        out.add(w);
    }
    return out;
}

function matchKeywordInText(haystackLower, keyword) {
    const kw = String(keyword || '').trim().toLowerCase();
    if (!kw || !haystackLower) return false;
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
    return re.test(haystackLower);
}

function routeSelectiveContext(ig = state.igCache, ctx = null, settings = null, info = null, opts = {}) {
    const cfg = settings && typeof settings === 'object' ? settings : getSettings();
    const activeCtx = ctx || getCtx();
    const charInfo = info || getCharInfo();
    const smartOn = opts.forceSmart !== undefined ? Boolean(opts.forceSmart) : (cfg.smartContextRouting !== false);
    const hideSpoilers = cfg.plotHideSpoilers !== false;
    const scanDepth = Math.max(1, Math.min(6, Math.round(Number(opts.scanDepth ?? cfg.smartRecallScanDepth) || 3)));
    const budget = getTokenBudget(cfg);
    const maxLoreItems = budget.mode === 'ultra_lean' ? 2 : (budget.mode === 'full' ? 5 : 3);
    const maxPhoneItems = budget.mode === 'ultra_lean' ? 2 : (budget.mode === 'full' ? 4 : 3);

    const recentMsgs = Array.isArray(opts.recentMessages)
        ? opts.recentMessages
        : (Array.isArray(activeCtx?.chat)
            ? activeCtx.chat.filter((m) => m && !m.is_system && String(m.mes || '').trim()).slice(-scanDepth)
            : []);
    const scanText = recentMsgs.map((m) => String(typeof m === 'string' ? m : (m.mes || '')).trim()).join('\n');
    const scanLower = scanText.toLowerCase();
    const scanTokens = tokenizeForRecall(scanText);

    const loreEntries = normalizeLorebookList(ig?.lorebook);
    const notes = sortNotesList(ig?.notes);
    const chats = Array.isArray(ig?.whatsapp?.chats) ? ig.whatsapp.chats : [];
    const posts = Array.isArray(ig?.posts) ? ig.posts : [];
    const statusNote = String(ig?.profile?.statusNote || '').replace(/\s+/g, ' ').trim();

    // Calculate what a naive "dump everything" injection would cost for transparent savings metrics
    let fullDumpChars = 0;
    loreEntries.filter((e) => e.enabled).forEach((e) => { fullDumpChars += e.title.length + e.content.length + 24; });
    notes.forEach((n) => { fullDumpChars += Math.min(200, (n.title?.length || 0) + (n.body?.length || 0) + 24); });
    chats.forEach((c) => {
        const last = c?.messages?.[c.messages.length - 1];
        if (last) fullDumpChars += (c.name?.length || 0) + Math.min(160, String(last.text || '').length) + 32;
    });
    posts.slice(0, 6).forEach((p) => { fullDumpChars += Math.min(140, String(p?.caption || '').length) + 24; });
    if (statusNote) fullDumpChars += statusNote.length + 20;

    if (!ig || typeof ig !== 'object') {
        return {
            mode: smartOn ? 'smart' : 'always',
            scanDepth,
            scanTextPreview: '',
            items: [],
            loreItems: [],
            phoneItems: [],
            triggeredIds: [],
            injectedText: '',
            estimatedTokens: 0,
            fullDumpTokens: 0,
            savedTokens: 0,
            savedPercent: 0,
        };
    }

    const loreCandidates = [];
    for (const entry of loreEntries) {
        if (!entry.enabled || !entry.content) continue;
        if (entry.spoiler && hideSpoilers && !entry.pinnedToScene) continue;

        let score = 0;
        let reason = '';
        if (entry.pinnedToScene) {
            score = 1000;
            reason = 'Pinned to scene';
        } else if (entry.constant) {
            score = 800;
            reason = 'Constant fact';
        } else if (scanLower) {
            const matchedKeys = entry.keys.filter((k) => matchKeywordInText(scanLower, k));
            if (matchedKeys.length > 0) {
                const secHits = entry.secondaryKeys.filter((k) => matchKeywordInText(scanLower, k));
                if (entry.secondaryKeys.length === 0 || secHits.length > 0) {
                    score = 140 + matchedKeys.length * 45 + secHits.length * 25;
                    reason = `Matched: ${[...matchedKeys, ...secHits].slice(0, 3).join(', ')}`;
                }
            } else if (!entry.keys.length && scanTokens.size > 0) {
                const entryToks = tokenizeForRecall(`${entry.title} ${entry.content}`);
                const overlap = [...scanTokens].filter((t) => entryToks.has(t));
                if (overlap.length >= 2) {
                    score = 90 + overlap.length * 20;
                    reason = `Context match: ${overlap.slice(0, 3).join(', ')}`;
                }
            }
        }
        if (score > 0) {
            loreCandidates.push({
                kind: 'lore',
                id: entry.id,
                title: entry.title,
                category: entry.category,
                score,
                reason,
                line: `[${entry.category}] ${entry.title}: ${entry.content.replace(/\s+/g, ' ').trim().slice(0, 320)}`,
            });
        }
    }
    loreCandidates.sort((a, b) => b.score - a.score);
    const selectedLore = loreCandidates.slice(0, maxLoreItems);

    const phoneCandidates = [];
    const allowPhone = cfg.injectPhoneAwareness !== false;
    if (allowPhone) {
        const mentionsWa = /\b(whatsapp|ws|wasap|wa|group chat|gc|texted|mesej|msg|chat|voice note|sticker)\b/i.test(scanLower);
        const mentionsIg = /\b(instagram|insta|ig|chargram|post|posting|story|stories|caption|comment|comments|follower|followers|selfie|pic|gambar|photo|upload|feed)\b/i.test(scanLower);
        const mentionsNotes = /\b(note|notes|diary|journal|tulis|catatan|secret|rahsia)\b/i.test(scanLower);

        // 1) Private Notes
        notes.forEach((n, idx) => {
            if (!n.title && !n.body) return;
            let score = 0;
            let reason = '';
            if (n.pinned) {
                score = 900 - idx;
                reason = 'Pinned note';
            } else if (!smartOn && idx === 0) {
                score = 60;
                reason = 'Latest note (Always mode)';
            } else if (scanTokens.size > 0) {
                const toks = tokenizeForRecall(`${n.title} ${n.body}`);
                const overlap = [...scanTokens].filter((t) => toks.has(t));
                if (overlap.length >= 2 || (mentionsNotes && overlap.length >= 1)) {
                    score = 110 + overlap.length * 30 + (mentionsNotes ? 30 : 0);
                    reason = `Matched: ${overlap.slice(0, 3).join(', ')}`;
                }
            }
            if (score > 0) {
                const notePreview = `${n.title ? `${n.title}: ` : ''}${n.body}`.replace(/\s+/g, ' ').trim().slice(0, 180);
                phoneCandidates.push({
                    kind: 'note',
                    id: n.id,
                    title: n.title || 'Private Note',
                    score,
                    reason,
                    line: `Private Note${n.pinned ? ' (Pinned)' : ''}: ${notePreview}`,
                });
            }
        });

        // 2) WhatsApp Chats
        chats.forEach((c, idx) => {
            if (!Array.isArray(c?.messages) || !c.messages.length) return;
            const lastMsg = c.messages[c.messages.length - 1];
            const recentSnippet = c.messages.slice(-3).map((m) => `${m.senderName}: ${m.text || (m.sticker ? formatWaStickerPreview(m.sticker) : '')}`).join(' ');
            const otherMemberNames = (Array.isArray(c.members) ? c.members : [])
                .filter((m) => m && !m.isChar && !m.isUser && m.name)
                .map((m) => m.name);

            let score = 0;
            let reason = '';
            if (c.pinnedToScene) {
                score = 950 - idx;
                reason = 'Pinned to scene';
            } else if (!smartOn && idx === 0) {
                score = 55;
                reason = 'Latest WhatsApp (Always mode)';
            } else if (scanLower) {
                const hitChatName = c.name && c.name.length >= 3 && matchKeywordInText(scanLower, c.name);
                const hitMember = otherMemberNames.find((nm) => nm.length >= 3 && matchKeywordInText(scanLower, nm));
                const toks = tokenizeForRecall(`${c.name} ${c.description || ''} ${recentSnippet}`);
                const overlap = [...scanTokens].filter((t) => toks.has(t));
                if (hitChatName || hitMember) {
                    score = 180 + (hitChatName ? 40 : 0) + (hitMember ? 35 : 0) + overlap.length * 15;
                    reason = `Mentioned ${hitMember || c.name}`;
                } else if (mentionsWa && (idx === 0 || overlap.length >= 1)) {
                    score = 130 + overlap.length * 25;
                    reason = overlap.length ? `WhatsApp + ${overlap.slice(0, 2).join(', ')}` : 'WhatsApp mentioned';
                } else if (overlap.length >= 2) {
                    score = 105 + overlap.length * 25;
                    reason = `Topic match: ${overlap.slice(0, 3).join(', ')}`;
                }
            }
            if (score > 0) {
                const preview = lastMsg?.voiceNote?.transcript
                    ? `[Voice note] ${lastMsg.voiceNote.transcript}`
                    : (lastMsg?.text || (lastMsg?.sticker ? formatWaStickerPreview(lastMsg.sticker) : '[Photo]'));
                const cleanPreview = String(preview).replace(/\s+/g, ' ').trim().slice(0, 150);
                phoneCandidates.push({
                    kind: 'whatsapp',
                    id: c.id,
                    title: c.name,
                    score,
                    reason,
                    line: `WhatsApp (${c.name}): ${lastMsg?.senderName || 'Contact'}: ${cleanPreview}`,
                });
            }
        });

        // 3) CharGram Posts & Status
        const latestPost = posts[0] || null;
        if (latestPost || statusNote) {
            const matchedPost = posts.find((p) => p?.pinnedToScene) || posts.find((p) => {
                if (!scanTokens.size) return false;
                const toks = tokenizeForRecall(`${p?.caption || ''} ${p?.location || ''} ${p?.visionDesc || ''}`);
                return [...scanTokens].filter((t) => toks.has(t)).length >= 2;
            }) || (mentionsIg || !smartOn ? latestPost : null);

            let score = 0;
            let reason = '';
            if (matchedPost?.pinnedToScene) {
                score = 920;
                reason = 'Pinned to scene';
            } else if (!smartOn && (latestPost || statusNote)) {
                score = 50;
                reason = 'Latest CharGram (Always mode)';
            } else if (mentionsIg && (matchedPost || statusNote)) {
                score = 145;
                reason = 'Instagram / photo mentioned';
            } else if (matchedPost) {
                score = 115;
                reason = 'Post topic matched';
            }
            if (score > 0) {
                const igBits = [];
                if (statusNote) igBits.push(`Status "${statusNote.slice(0, 90)}"`);
                if (matchedPost) {
                    const cap = String(matchedPost.caption || matchedPost.location || 'photo update').replace(/\s+/g, ' ').trim().slice(0, 110);
                    igBits.push(`Post "${cap}"`);
                }
                if (igBits.length) {
                    phoneCandidates.push({
                        kind: 'instagram',
                        id: matchedPost?.id || 'ig_status',
                        title: 'CharGram',
                        score,
                        reason,
                        line: `CharGram: ${igBits.join(' | ')}`,
                    });
                }
            }
        }
    }

    phoneCandidates.sort((a, b) => b.score - a.score);
    const selectedPhone = phoneCandidates.slice(0, maxPhoneItems);

    const blocks = [];
    if (selectedLore.length) {
        blocks.push(`[RECALLED LOREBOOK — Active Context]\n${selectedLore.map((x) => `- ${x.line}`).join('\n')}`);
    }
    if (selectedPhone.length) {
        const phoneHeader = `[PHONE AWARENESS — ${charInfo?.name || 'Character'}'s Private Context]`;
        const phoneBody = `${phoneHeader}\n${selectedPhone.map((x) => x.line).join('\n')}`;
        blocks.push(phoneBody.length <= 700 ? phoneBody : `${phoneBody.slice(0, 697).trimEnd()}...`);
    }

    const maxChars = selectedLore.length ? 1400 : 700;
    const rawInjected = blocks.join('\n\n');
    const injectedText = rawInjected.length <= maxChars ? rawInjected : `${rawInjected.slice(0, maxChars - 3).trimEnd()}...`;
    const estimatedTokens = injectedText ? Math.ceil(injectedText.length / 3.8) : 0;
    const fullDumpTokens = fullDumpChars > 0 ? Math.ceil(fullDumpChars / 3.8) : 0;
    const savedTokens = Math.max(0, fullDumpTokens - estimatedTokens);
    const savedPercent = fullDumpTokens > 0 ? Math.min(100, Math.round((savedTokens / fullDumpTokens) * 100)) : 0;

    const items = [...selectedLore, ...selectedPhone];
    return {
        mode: smartOn ? 'smart' : 'always',
        scanDepth,
        scanTextPreview: scanText.replace(/\s+/g, ' ').trim().slice(0, 140),
        items,
        loreItems: selectedLore,
        phoneItems: selectedPhone,
        triggeredIds: items.map((x) => x.id),
        injectedText,
        estimatedTokens,
        fullDumpTokens,
        savedTokens,
        savedPercent,
    };
}

function buildPhoneAwarenessPrompt(ig = state.igCache, info = getCharInfo(), opts = {}) {
    const settings = getSettings();
    const hasLore = Array.isArray(ig?.lorebook) && ig.lorebook.some((e) => e && e.enabled !== false);
    if (settings.injectPhoneAwareness === false && !hasLore) return '';
    if (!ig || typeof ig !== 'object') return '';
    const routed = routeSelectiveContext(ig, opts.ctx || getCtx(), settings, info, opts);
    return routed.injectedText;
}

function syncExtensionPromptsToChat(ig = state.igCache) {
    const ctx = getCtx();
    if (!ctx || typeof ctx.setExtensionPrompt !== 'function') return { plotInjected: false, proseInjected: false, awarenessInjected: false };
    const settings = getSettings();
    const info = getCharInfo();
    if (state.igCharId && info.id !== state.igCharId) {
        state.igCache = null;
        state.igCharId = null;
        ig = null;
    }
    const IN_CHAT = ctx.extension_prompt_types?.IN_CHAT ?? 1;
    const SYSTEM_ROLE = ctx.extension_prompt_roles?.SYSTEM ?? 0;

    let plotInjected = false;
    let proseInjected = false;
    let awarenessInjected = false;

    const plot = ig?.plot ? normalizePlotData(ig.plot) : null;
    const plotBlock = (plot && plot.injectToChat !== false)
        ? buildPlotInjectionPrompt(plot, info.name)
        : '';
    try {
        ctx.setExtensionPrompt(
            'crp_plot_director',
            plotBlock,
            IN_CHAT,
            plot ? plot.injectDepth : 1,
            false,
            SYSTEM_ROLE,
        );
        plotInjected = Boolean(plotBlock);
    } catch (_) {}

    const proseBlock = (settings.useNaturalProse !== false && settings.injectProseToChat !== false)
        ? getNaturalProseGuide(settings)
        : '';
    try {
        ctx.setExtensionPrompt(
            'crp_prose_style',
            proseBlock,
            IN_CHAT,
            1,
            false,
            SYSTEM_ROLE,
        );
        proseInjected = Boolean(proseBlock);
    } catch (_) {}

    // KV-Cache Guard: omit volatile timestamps/counters and ONLY call setExtensionPrompt('crp_phone_awareness') when changed
    const awarenessBlock = buildPhoneAwarenessPrompt(ig, info);
    const prevAwareness = state.lastPhoneAwarenessMap?.[info.id];
    try {
        if (prevAwareness !== awarenessBlock && (prevAwareness !== undefined || awarenessBlock !== '')) {
            ctx.setExtensionPrompt(
                'crp_phone_awareness',
                awarenessBlock,
                IN_CHAT,
                2,
                false,
                SYSTEM_ROLE,
            );
            state.lastPhoneAwarenessMap[info.id] = awarenessBlock;
        }
        awarenessInjected = Boolean(awarenessBlock);
    } catch (_) {}

    try { syncFloatingPhonePill(ig); } catch (_) {}

    return { plotInjected, proseInjected, awarenessInjected };
}

function isMeaningfulPlotBeat(beat) {
    if (!beat || typeof beat !== 'object') return false;
    const title = String(beat.title || '').trim();
    const goal = String(beat.goal || '').trim();
    const twist = String(beat.twist || '').trim();
    const trigger = String(beat.trigger || '').trim();
    const notes = String(beat.notes || '').trim();
    if (goal || twist || trigger || notes) return true;
    return Boolean(title && !/^Beat\s+\d+$/i.test(title));
}

function parseUserSeedBeats(userBeatsText = '', existingBeats = [], includeExisting = true) {
    const seeds = [];
    const seenKeys = new Set();

    const normKey = (str) => String(str || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();

    const pushSeed = (seed) => {
        const textKey = normKey(seed.text);
        const titleKey = normKey(seed.title);
        const primaryKey = titleKey || textKey;
        if (!primaryKey || seenKeys.has(primaryKey) || (textKey && seenKeys.has(textKey))) return;
        seenKeys.add(primaryKey);
        if (textKey) seenKeys.add(textKey);
        seeds.push(seed);
    };

    if (includeExisting && Array.isArray(existingBeats)) {
        for (const b of existingBeats) {
            if (!isMeaningfulPlotBeat(b)) continue;
            const title = String(b.title || '').trim();
            const goal = String(b.goal || '').trim();
            const twist = String(b.twist || '').trim();
            const trigger = String(b.trigger || '').trim();
            const notes = String(b.notes || '').trim();
            const act = String(b.act || '').trim();
            const parts = [title, goal ? `Goal: ${goal}` : '', twist ? `Twist: ${twist}` : '', trigger ? `Trigger: ${trigger}` : '']
                .filter(Boolean);
            pushSeed({
                text: parts.join(' — '),
                act,
                title,
                goal,
                twist,
                trigger,
                status: b.status || 'pending',
                progress: Number.isFinite(Number(b.progress)) ? Number(b.progress) : 0,
                notes,
                source: 'timeline',
            });
        }
    }

    const lines = String(userBeatsText || '').split(/\r?\n/);
    for (const rawLine of lines) {
        const cleaned = rawLine
            .trim()
            .replace(/^(?:beat\s*#?\d+\s*[:.)\-–—]\s*|\d+\s*[:.)\-–—]\s*|[-*•▸▪]+\s*)/i, '')
            .trim();
        if (!cleaned) continue;
        pushSeed({
            text: cleaned,
            act: '',
            title: cleaned.length <= 72 ? cleaned : cleaned.slice(0, 72).trim(),
            goal: cleaned,
            twist: '',
            trigger: '',
            status: 'pending',
            progress: 0,
            notes: '',
            source: 'input',
        });
    }

    return seeds.slice(0, MAX_PLOT_BEATS);
}

function recommendPlotBeatCount({ messageCount = 0, fileCount = 0, seedBeatCount = 0 } = {}) {
    const msgs = Math.max(0, Math.round(Number(messageCount) || 0));
    const files = Math.max(0, Math.round(Number(fileCount) || 0));
    const seeds = Math.max(0, Math.round(Number(seedBeatCount) || 0));
    let target = 8;
    if (files > 1) {
        // Multi-RP replay (e.g. 2..10+ RP files): give each RP session breathing room (3-4 beats per RP, scaled by total turns)
        target = Math.max(files * 3, Math.round(files * 2.5 + msgs / 40));
    } else if (msgs > 0) {
        if (msgs <= 25) target = 8;
        else if (msgs <= 60) target = 12;
        else if (msgs <= 120) target = 18;
        else if (msgs <= 220) target = 24;
        else if (msgs <= 360) target = 32;
        else target = 40;
    } else if (seeds > 0) {
        target = Math.max(6, seeds);
    }
    if (seeds > target) target = seeds;
    return Math.max(4, Math.min(50, target));
}

function buildChatHistoryPlotDigest(messages, maxChars = 6000, options = {}) {
    const cleanList = (Array.isArray(messages) ? messages : [])
        .map((m, idx) => {
            if (!m || typeof m !== 'object') return null;
            if (m.is_system) return null;
            const rawText = typeof m.mes === 'string'
                ? m.mes
                : (Array.isArray(m.swipes) && typeof m.swipes[m.swipe_id || 0] === 'string'
                    ? m.swipes[m.swipe_id || 0]
                    : (typeof m.content === 'string' ? m.content : (typeof m.text === 'string' ? m.text : '')));
            const text = String(rawText || '')
                .replace(/<think>[\s\S]*?<\/think>/gi, ' ')
                .replace(/<[^>]+>/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();
            if (!text) return null;
            const speaker = String(m.name || (m.is_user || m.role === 'user' ? 'User' : (m.role === 'assistant' ? 'Character' : 'Speaker'))).trim();
            return { index: idx + 1, speaker, text };
        })
        .filter(Boolean);

    if (!cleanList.length) {
        return { messageCount: 0, sampledCount: 0, speakers: [], digest: '', chapters: [] };
    }

    const speakers = [...new Set(cleanList.map((m) => m.speaker))].slice(0, 8);
    const total = cleanList.length;

    const sampleSlice = (sliceItems, sliceMaxChars, sliceMaxSamples) => {
        const len = sliceItems.length;
        const maxS = Math.min(len, Math.max(6, sliceMaxSamples));
        const selectedIndices = new Set();
        if (len <= maxS) {
            for (let i = 0; i < len; i++) selectedIndices.add(i);
        } else {
            for (let i = 0; i < Math.min(3, len); i++) selectedIndices.add(i);
            for (let i = Math.max(0, len - 4); i < len; i++) selectedIndices.add(i);
            const midSlots = Math.max(0, maxS - selectedIndices.size);
            for (let s = 1; s <= midSlots; s++) {
                const idx = Math.round(2 + ((len - 6) * s) / (midSlots + 1));
                if (idx >= 0 && idx < len) selectedIndices.add(idx);
            }
        }
        const ordered = [...selectedIndices].sort((a, b) => a - b).map((i) => sliceItems[i]);
        const perMsgBudget = Math.max(115, Math.min(340, Math.floor((sliceMaxChars - 240) / Math.max(1, ordered.length))));
        const lines = [];
        let used = 0;
        for (const item of ordered) {
            const snippet = item.text.length > perMsgBudget
                ? `${item.text.slice(0, perMsgBudget - 1).trim()}…`
                : item.text;
            const line = `[Msg #${item.index}/${total}] ${item.speaker}: ${snippet}`;
            if (used + line.length + 1 > sliceMaxChars && lines.length >= 4) break;
            lines.push(line);
            used += line.length + 1;
        }
        return { lines, digest: lines.join('\n') };
    };

    const requestedSamples = Number(options.maxSamples) || Math.min(64, Math.max(28, Math.round(maxChars / 210)));
    const full = sampleSlice(cleanList, maxChars, requestedSamples);

    // Build chronological chapter slices for long RPs so multi-batch long-arc generation can inspect every phase without truncation!
    const targetChapters = total >= 24 ? Math.min(10, Math.max(2, Math.ceil(total / 25))) : 1;
    const chapters = [];
    if (targetChapters === 1) {
        chapters.push({
            label: `Messages 1–${total}`,
            messageCount: total,
            digest: full.digest,
        });
    } else {
        const chunkSize = Math.ceil(total / targetChapters);
        const perChapterChars = Math.max(1800, Math.min(3800, Math.floor(Math.max(maxChars, 12000) / targetChapters) + 600));
        for (let c = 0; c < targetChapters; c++) {
            const start = c * chunkSize;
            const slice = cleanList.slice(start, start + chunkSize);
            if (!slice.length) continue;
            const sampled = sampleSlice(slice, perChapterChars, 18);
            chapters.push({
                label: `Segment ${c + 1}/${targetChapters} (Msgs ${slice[0].index}–${slice[slice.length - 1].index})`,
                messageCount: slice.length,
                digest: sampled.digest,
            });
        }
    }

    return {
        messageCount: total,
        sampledCount: full.lines.length,
        speakers,
        digest: full.digest,
        chapters,
    };
}

function parseChatHistoryJsonl(rawText, options = {}) {
    const maxChars = Math.max(1000, Math.min(24000, Number(options.maxChars) || 6000));
    const text = String(rawText || '').replace(/^\uFEFF/, '').trim();
    if (!text) {
        throw new Error('Chat history file is empty.');
    }

    let messages = [];
    let headerMeta = null;

    // 1) Try standard JSON array or wrapper object ({ chat: [...] } / { messages: [...] })
    if (text.startsWith('[')) {
        try {
            const arr = JSON.parse(text);
            if (Array.isArray(arr)) messages = arr;
        } catch (_) {}
    } else if (text.startsWith('{') && !text.includes('\n')) {
        try {
            const obj = JSON.parse(text);
            if (Array.isArray(obj?.chat)) messages = obj.chat;
            else if (Array.isArray(obj?.messages)) messages = obj.messages;
            else if (obj && (typeof obj.mes === 'string' || typeof obj.content === 'string')) messages = [obj];
        } catch (_) {}
    }

    // 2) Parse JSONL (SillyTavern / TauriTavern native .jsonl chat format)
    if (!messages.length) {
        const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        let parsedAnyJson = false;
        for (const line of lines) {
            if (!line.startsWith('{')) continue;
            try {
                const obj = JSON.parse(line);
                parsedAnyJson = true;
                // SillyTavern line 1 metadata header has user_name/character_name and no mes/content
                if (
                    obj
                    && typeof obj.mes !== 'string'
                    && typeof obj.content !== 'string'
                    && !Array.isArray(obj.swipes)
                    && (obj.character_name || obj.user_name || obj.chat_metadata)
                ) {
                    headerMeta = obj;
                    continue;
                }
                if (obj && !obj.is_system) {
                    messages.push(obj);
                }
            } catch (_) {
                // Skip truncated/corrupt line gracefully
            }
        }

        // 3) Plain-text fallback ("Name: message" transcript)
        if (!parsedAnyJson && !messages.length) {
            for (const line of lines) {
                const match = line.match(/^([^:]{1,40}):\s+(.+)$/);
                if (match) {
                    messages.push({ name: match[1].trim(), mes: match[2].trim(), is_system: false });
                } else if (line.length > 6) {
                    messages.push({ name: 'Narrator', mes: line, is_system: false });
                }
            }
        }
    }

    const built = buildChatHistoryPlotDigest(messages, maxChars, options);
    if (!built.messageCount) {
        throw new Error('Could not find any readable chat messages in that .jsonl / chat file.');
    }

    const metaSpeakers = [];
    if (headerMeta?.user_name) metaSpeakers.push(String(headerMeta.user_name).trim());
    if (headerMeta?.character_name) metaSpeakers.push(String(headerMeta.character_name).trim());

    return {
        messageCount: built.messageCount,
        sampledCount: built.sampledCount,
        speakers: built.speakers.length ? built.speakers : metaSpeakers,
        characterName: String(headerMeta?.character_name || '').trim(),
        userName: String(headerMeta?.user_name || '').trim(),
        digest: built.digest,
        chapters: built.chapters,
    };
}

function parseMultipleChatHistoriesJsonl(fileEntries, options = {}) {
    const entries = (Array.isArray(fileEntries) ? fileEntries : [])
        .filter((e) => e && String(e.rawText || '').trim())
        .slice(0, 20);
    if (!entries.length) {
        throw new Error('No readable chat history files provided.');
    }
    const perFileMaxChars = entries.length === 1
        ? Math.max(4000, Math.min(20000, Number(options.maxChars) || 12000))
        : Math.max(1800, Math.min(4800, Math.floor(24000 / entries.length)));

    const files = [];
    const chapters = [];
    const speakersSet = new Set();
    let totalMessages = 0;
    let totalSampled = 0;

    entries.forEach((entry, idx) => {
        const label = String(entry.name || `RP_${idx + 1}.jsonl`).trim();
        const parsed = parseChatHistoryJsonl(entry.rawText, { maxChars: perFileMaxChars });
        totalMessages += parsed.messageCount;
        totalSampled += parsed.sampledCount;
        parsed.speakers.forEach((s) => speakersSet.add(s));
        files.push({
            name: label,
            messageCount: parsed.messageCount,
            sampledCount: parsed.sampledCount,
            digest: parsed.digest,
        });
        if (entries.length === 1 && Array.isArray(parsed.chapters) && parsed.chapters.length > 1) {
            parsed.chapters.forEach((ch) => {
                chapters.push({
                    label: `${label} · ${ch.label}`,
                    messageCount: ch.messageCount,
                    digest: ch.digest,
                });
            });
        } else {
            chapters.push({
                label: `RP #${idx + 1}: ${label} (${parsed.messageCount} msgs)`,
                messageCount: parsed.messageCount,
                digest: parsed.digest,
            });
        }
    });

    const combinedMax = Math.max(6000, Math.min(20000, Number(options.combinedMaxChars) || 12000));
    const perFilePreview = Math.max(600, Math.floor(combinedMax / Math.max(1, files.length)) - 60);
    const combinedDigest = files.map((f, i) => {
        const body = f.digest.length > perFilePreview ? `${f.digest.slice(0, perFilePreview - 1).trim()}…` : f.digest;
        return `=== [RP #${i + 1}: ${f.name} (${f.messageCount} msgs)] ===\n${body}`;
    }).join('\n\n');

    const label = files.length === 1
        ? files[0].name
        : `${files.length} RP files (${files[0].name} … ${files[files.length - 1].name})`;

    return {
        label,
        fileCount: files.length,
        messageCount: totalMessages,
        sampledCount: totalSampled,
        speakers: [...speakersSet].slice(0, 10),
        digest: combinedDigest,
        files,
        chapters,
    };
}

function getLiveChatPlotDigest(maxChars = 6000) {
    const ctx = getCtx();
    const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];
    return buildChatHistoryPlotDigest(chat, maxChars);
}

function slicePlotHistoryForBatch(chatHistoryDigest, chatHistoryChapters, batchIndex, totalBatches, maxChars = 4800) {
    const chapters = Array.isArray(chatHistoryChapters) ? chatHistoryChapters.filter((c) => c && c.digest) : [];
    if (totalBatches <= 1) {
        if (chapters.length > 1) {
            const perCh = Math.max(500, Math.floor(maxChars / chapters.length) - 40);
            return chapters.map((ch) => `[${ch.label}]\n${ch.digest.slice(0, perCh)}`).join('\n\n').slice(0, maxChars);
        }
        return String(chatHistoryDigest || '').slice(0, maxChars);
    }
    if (chapters.length) {
        const startRatio = batchIndex / totalBatches;
        const endRatio = (batchIndex + 1) / totalBatches;
        const startIdx = Math.min(chapters.length - 1, Math.floor(startRatio * chapters.length));
        const endIdx = Math.max(startIdx + 1, Math.min(chapters.length, Math.ceil(endRatio * chapters.length)));
        const slice = chapters.slice(startIdx, endIdx);
        const perCh = Math.max(900, Math.floor(maxChars / Math.max(1, slice.length)) - 50);
        return slice.map((ch) => `=== ${ch.label} ===\n${ch.digest.slice(0, perCh)}`).join('\n\n').slice(0, maxChars);
    }
    const raw = String(chatHistoryDigest || '');
    if (!raw) return '';
    const lines = raw.split('\n').filter(Boolean);
    if (lines.length <= 6) return raw.slice(0, maxChars);
    const startLine = Math.floor((batchIndex / totalBatches) * lines.length);
    const endLine = Math.max(startLine + 2, Math.ceil(((batchIndex + 1) / totalBatches) * lines.length));
    return lines.slice(startLine, endLine).join('\n').slice(0, maxChars);
}

async function generatePlotOutlineWithLLM(premise, endgame = '', beatCount = 6, existingTitle = '', options = {}) {
    const info = getCharInfo();
    const userInfo = getUserInfo();
    const loreCtx = getCharacterLoreContext(2000);
    const cleanPremise = String(premise || '').trim();
    const cleanEndgame = String(endgame || '').trim();
    const userBeatsText = String(options.userBeatsText || '').trim();
    const existingBeats = Array.isArray(options.existingBeats) ? options.existingBeats : [];
    const useExistingBeats = options.useExistingBeats !== false;
    const seedBeats = parseUserSeedBeats(userBeatsText, existingBeats, useExistingBeats);

    const chatHistoryDigest = String(options.chatHistoryDigest || '').trim();
    const chatHistoryChapters = Array.isArray(options.chatHistoryChapters) ? options.chatHistoryChapters : [];
    const chatHistoryLabel = String(options.chatHistoryLabel || '').trim();
    const importedChatCount = Math.max(0, Number(options.importedChatCount) || 0);
    const importedFileCount = Math.max(0, Number(options.importedFileCount) || (chatHistoryChapters.length > 1 ? chatHistoryChapters.length : (chatHistoryDigest ? 1 : 0)));
    const replayMode = ['enhance', 'faithful', 'fresh'].includes(options.replayMode)
        ? options.replayMode
        : (chatHistoryDigest ? 'enhance' : 'fresh');
    const onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;

    if (!cleanPremise && !seedBeats.length && !cleanEndgame && !chatHistoryDigest && !chatHistoryChapters.length) {
        throw new Error('Write a premise, give at least one beat, or load a .jsonl / chat history first.');
    }

    const matchUserBeatsCount = Boolean(options.matchUserBeatsCount || beatCount === 'match');
    const autoScaleCount = Boolean(options.autoScaleCount || beatCount === 'auto');
    let count;
    if (matchUserBeatsCount && seedBeats.length > 0) {
        count = Math.max(1, Math.min(MAX_PLOT_BEATS, seedBeats.length));
    } else if (autoScaleCount) {
        count = recommendPlotBeatCount({
            messageCount: importedChatCount || Math.round(chatHistoryDigest.length / 120),
            fileCount: importedFileCount,
            seedBeatCount: seedBeats.length,
        });
    } else {
        const requested = Math.max(3, Math.min(MAX_PLOT_BEATS, Math.round(Number(beatCount) || 6)));
        count = seedBeats.length > 0 ? Math.min(MAX_PLOT_BEATS, Math.max(requested, seedBeats.length)) : requested;
    }

    // Split arcs > 12 beats into sequential chapter batches (8-10 beats per call) so JSON NEVER truncates and long RP histories get full chapter-level detail!
    const batchSizes = [];
    if (count <= 12) {
        batchSizes.push(count);
    } else {
        const totalBatches = Math.ceil(count / 10);
        const baseSize = Math.floor(count / totalBatches);
        let rem = count % totalBatches;
        for (let b = 0; b < totalBatches; b++) {
            batchSizes.push(baseSize + (rem > 0 ? 1 : 0));
            if (rem > 0) rem -= 1;
        }
    }

    const completedSeeds = seedBeats.filter((s) => s.source === 'timeline' && s.status === 'done');
    const allGeneratedBeats = [];
    let resolvedTitle = existingTitle;

    for (let batchIdx = 0; batchIdx < batchSizes.length; batchIdx++) {
        const batchCount = batchSizes[batchIdx];
        const totalBatches = batchSizes.length;
        const beatStartNum = allGeneratedBeats.length + 1;
        const beatEndNum = beatStartNum + batchCount - 1;
        const isFirstBatch = batchIdx === 0;
        const isLastBatch = batchIdx === totalBatches - 1;

        if (onProgress) {
            try {
                onProgress({
                    batchIndex: batchIdx + 1,
                    totalBatches,
                    beatsSoFar: allGeneratedBeats.length,
                    targetCount: count,
                });
            } catch (_) {}
        }

        // Partition seed beats across batches cleanly
        let batchSeeds = seedBeats;
        if (totalBatches > 1 && seedBeats.length) {
            const sStart = Math.floor((batchIdx / totalBatches) * seedBeats.length);
            const sEnd = isLastBatch ? seedBeats.length : Math.floor(((batchIdx + 1) / totalBatches) * seedBeats.length);
            batchSeeds = seedBeats.slice(sStart, sEnd);
        }

        const batchHistory = slicePlotHistoryForBatch(
            chatHistoryDigest,
            chatHistoryChapters,
            batchIdx,
            totalBatches,
            totalBatches > 1 ? 4800 : 6200,
        );

        const seedBeatRules = batchSeeds.length
            ? (batchCount === batchSeeds.length
                ? `- AUTHOR'S MANDATORY BEATS (${batchSeeds.length} given): You MUST structure these EXACT ${batchSeeds.length} author-given beats in their EXACT chronological order (1-to-1). Flesh each one out with concrete Act, Title, Scene Goal, Interaction Upgrade, Twist/Secret, and Completion Trigger while keeping every specific event, dynamic, kink, conflict, and spoiler the author gave — NEVER replace, skip, censor, or reorder any author beat.`
                : `- AUTHOR'S MANDATORY BEATS (${batchSeeds.length} given in this chapter out of ${batchCount}): You MUST include EVERY SINGLE ONE of these ${batchSeeds.length} beats in their EXACT chronological order — NEVER skip, merge away, censor, or reorder them. Weave the remaining ${Math.max(0, batchCount - batchSeeds.length)} connecting/escalation beats naturally around/between them so every anchor hits with maximum emotional & dramatic payoff.`)
            : '';

        const replayRules = batchHistory
            ? (replayMode === 'faithful'
                ? `- CHAT HISTORY REPLAY MODE (FAITHFUL): Extract and map the actual chronological story beats from the provided chat history into clean, playable scenes with concrete progress triggers and authentic interaction notes so the author can replay the experience faithfully.`
                : replayMode === 'enhance'
                    ? `- CHAT HISTORY REPLAY & ENHANCE MODE (UPGRADE THE INTERACTIONS — CRITICAL): Use the provided chat history as the story spine to REPLAY AND ELEVATE into a richer, longer-breathing experience! Keep the beloved events, dynamics, secrets, and turning points, while UPGRADING HOW THE INTERACTIONS ACTUALLY HAPPEN in every beat:
  * Fill each beat's "interaction" field with concrete craft: sharper dialogue push-pull, unspoken subtext, lingering tension, micro-reactions/body language, earned emotional shifts, clever interruptions, or sensory hooks that make replaying this scene feel 10x more alive than the original chat.
  * NEVER rush or compress big moments into 1-line summaries — let slow-burn buildup, banter, hesitation, jealousy, or confrontation unfold naturally across beats.`
                    : `- CHAT HISTORY CONTINUITY MODE: Treat the provided chat history as established canonical backstory, and structure the NEW forward story arc that builds directly out of it with vivid, character-driven interactions.`)
            : `- INTERACTION CRAFT: Fill each beat's "interaction" field with a sharp 1-sentence direction on HOW to make the live back-and-forth feel electric (push-pull subtext, emotional friction, body-language cues, or banter rhythm) instead of flatly rushing through plot points.`;

        const chapterScopeRule = totalBatches > 1
            ? `- MULTI-CHAPTER LONG ARC (Chapter ${batchIdx + 1} of ${totalBatches} — Beats #${beatStartNum} to #${beatEndNum} of ${count} total):
  * Write ONLY the ${batchCount} sequential beats for THIS chapter (${isFirstBatch ? 'Opening / Setup & Rising Tension' : (isLastBatch ? 'Climax, Fallout & Epilogue' : `Middle Escalation & Deepening Arc — Chapter ${batchIdx + 1}`)}).
  * Label each beat's "act" clearly (e.g. "Ch ${batchIdx + 1} · Act ${Math.min(5, batchIdx + 1)}" or natural chapter/act labels).
  * ${isFirstBatch ? 'Do NOT rush to the final endgame yet — leave room for the remaining chapters!' : (isLastBatch ? 'Pay off the built-up tensions and author endgame cleanly.' : 'Continue directly from the last beat of the previous chapter with zero repetition and build toward later chapters without prematurely finishing the endgame.')}`
            : `- Create EXACTLY ${batchCount} tightly structured sequential beats spanning Act 1, Act 2, Act 3, Climax, and Epilogue (proportional to ${batchCount}).`;

        const sys = `You are a master story-arc architect structuring a rich, long-form roleplay plot for the author (spoilers are WANTED and expected — be concrete, specific, and direct, never vague).
Follow the active Chat Completion Preset above as #1 authority for tone, genre, world rules, and boundaries.
Return ONLY valid JSON:
{"title": "Short Arc Title", "beats": [{"act": "Act 1", "title": "Short Beat Title", "goal": "Concrete scene/event that happens", "interaction": "Specific 1-sentence upgrade for HOW the live interaction/chemistry/subtext plays out here", "twist": "Optional secret/turning point or empty string", "trigger": "Clear cue that finishes this beat"}]}
Rules:
${chapterScopeRule}
- Every beat MUST have a specific, playable scene goal, a vivid "interaction" chemistry/pacing note, clear progression from the previous beat, and a concrete completion trigger so progress can be tracked from 0% to 100%.
- Include the author's planned twists and endgame explicitly where appropriate (zero mystery-box vagueness).${seedBeatRules ? `\n${seedBeatRules}` : ''}${replayRules ? `\n${replayRules}` : ''}`;

        const priorBridge = allGeneratedBeats.length
            ? [
                `PRIOR CHAPTERS ALREADY GENERATED (${allGeneratedBeats.length} beats so far — pick up SEAMLESSLY right after Beat #${allGeneratedBeats.length}, ZERO repeats):`,
                ...allGeneratedBeats.slice(-4).map((b, i) => {
                    const num = allGeneratedBeats.length - Math.min(4, allGeneratedBeats.length) + i + 1;
                    return `#${num} [${b.act}] "${b.title}" — Goal: ${b.goal}${b.trigger ? ` (Ended when: ${b.trigger})` : ''}`;
                }),
            ].join('\n')
            : '';

        const seedBeatBlock = batchSeeds.length
            ? [
                `AUTHOR'S MANDATORY STORY BEATS FOR THIS CHAPTER (MUST USE ALL ${batchSeeds.length} IN THIS EXACT ORDER):`,
                ...batchSeeds.map((b, i) => `${i + 1}. ${b.act ? `[${b.act}] ` : ''}${b.text}${b.status === 'done' ? ' [ALREADY COMPLETED IN RP — keep canonical past intact]' : ''}`),
            ].join('\n')
            : '';

        const historyBlock = batchHistory
            ? [
                `SOURCE CHAT HISTORY${chatHistoryLabel ? ` (${chatHistoryLabel})` : ''}${totalBatches > 1 ? ` — Chronological Slice ${batchIdx + 1}/${totalBatches}` : ''} [Mode: ${replayMode.toUpperCase()}]:`,
                batchHistory,
            ].join('\n')
            : '';

        const user = [
            loreCtx ? `Character & World Context (${info.name} & ${userInfo.name}):\n${loreCtx}` : `Characters: ${info.name} and ${userInfo.name}`,
            resolvedTitle ? `Working Arc Title: ${resolvedTitle}` : '',
            cleanPremise ? `Author's Plot Premise / Setup:\n${cleanPremise}` : '',
            priorBridge,
            seedBeatBlock,
            cleanEndgame ? `Author's Planned Endgame / Twists${!isLastBatch && totalBatches > 1 ? ' (FORESHADOW ONLY — save final payoff for the last chapter)' : ' (include explicitly)'}:\n${cleanEndgame}` : '',
            historyBlock,
            totalBatches > 1
                ? `Structure Chapter ${batchIdx + 1}/${totalBatches} (EXACTLY ${batchCount} sequential beats: #${beatStartNum}–#${beatEndNum} of ${count}) with enhanced live-scene interactions now.`
                : (seedBeats.length
                    ? `Structure the full ${batchCount}-beat story arc around ALL ${seedBeats.length} author beats in exact order now.`
                    : (batchHistory
                        ? `Structure this ${replayMode === 'enhance' ? 'replayed & interaction-enhanced' : replayMode === 'faithful' ? 'faithful replay' : 'continuation'} story into ${batchCount} tightly paced sequential beats now.`
                        : `Structure this into ${batchCount} perfectly paced sequential beats now.`)),
        ].filter(Boolean).join('\n\n');

        const tokenCap = Math.min(2600, Math.max(1400, batchCount * 210));
        const raw = await callLLM(sys, user, tokenCap, {
            subsystem: 'plotDirector',
            structuralOoc: true,
            preferPresetSandwich: true,
            strictJson: true,
            includeRecentChat: false,
            continuationPrefill: '{"title": "',
        });
        const obj = cleanJsonBlock(raw);
        if (isFirstBatch && obj?.title && !resolvedTitle) {
            resolvedTitle = String(obj.title).trim();
        } else if (isFirstBatch && obj?.title) {
            resolvedTitle = String(obj.title).trim();
        }
        const rawBeats = Array.isArray(obj?.beats)
            ? obj.beats
            : (Array.isArray(obj?.outline)
                ? obj.outline
                : (Array.isArray(obj?.story_beats)
                    ? obj.story_beats
                    : (Array.isArray(obj?.plot?.beats) ? obj.plot.beats : [])));
        if (!rawBeats.length) {
            if (allGeneratedBeats.length) break;
            throw new Error('LLM did not return any plot beats.');
        }

        const mapped = rawBeats.slice(0, batchCount + 2).map((b, idx) => {
            const globalIdx = allGeneratedBeats.length + idx;
            const title = String(b?.title || `Beat ${globalIdx + 1}`).trim();
            const goal = String(b?.goal || '').trim();
            const matchedDone = completedSeeds.find((s) => {
                const st = String(s.title || '').toLowerCase();
                return st && (title.toLowerCase().includes(st) || st.includes(title.toLowerCase()) || goal.toLowerCase().includes(st));
            });
            return {
                id: uid('beat'),
                act: String(b?.act || (totalBatches > 1 ? `Ch ${batchIdx + 1}` : `Act ${Math.min(3, Math.floor(globalIdx / 2) + 1)}`)).trim(),
                title,
                goal,
                interaction: String(b?.interaction || b?.chemistry || '').trim(),
                twist: String(b?.twist || '').trim(),
                trigger: String(b?.trigger || '').trim(),
                status: matchedDone ? 'done' : 'pending',
                progress: matchedDone ? 100 : 0,
                notes: matchedDone ? matchedDone.notes : '',
            };
        });
        allGeneratedBeats.push(...mapped);
        if (allGeneratedBeats.length >= MAX_PLOT_BEATS) break;
    }

    const beats = allGeneratedBeats.slice(0, MAX_PLOT_BEATS);
    const firstPending = beats.find((b) => b.status !== 'done');
    if (firstPending) {
        firstPending.status = 'active';
        if (firstPending.progress <= 0) firstPending.progress = 10;
    }

    return {
        title: String(resolvedTitle || existingTitle || 'Story Arc').trim(),
        beats,
        usedSeedBeatsCount: seedBeats.length,
        usedChatHistory: Boolean(chatHistoryDigest || chatHistoryChapters.length),
        batchesRun: batchSizes.length,
    };
}

async function extendPlotArcWithLLM(plotRaw, addCount = 6, direction = '', options = {}) {
    const plot = normalizePlotData(plotRaw);
    if (!plot.beats.length) throw new Error('Structure or add at least one beat before extending the arc.');
    const remainingCapacity = Math.max(0, MAX_PLOT_BEATS - plot.beats.length);
    if (remainingCapacity <= 0) throw new Error(`Arc already has the maximum ${MAX_PLOT_BEATS} beats.`);

    const count = Math.max(2, Math.min(12, remainingCapacity, Math.round(Number(addCount) || 6)));
    const info = getCharInfo();
    const userInfo = getUserInfo();
    const loreCtx = getCharacterLoreContext(1600);
    const cleanDir = String(direction || '').trim();
    const startNum = plot.beats.length + 1;
    const recentBeats = plot.beats.slice(-5).map((b, i) => {
        const num = plot.beats.length - Math.min(5, plot.beats.length) + i + 1;
        return `#${num} [${b.act}] "${b.title}" — Goal: ${b.goal}${b.interaction ? ` | Interaction: ${b.interaction}` : ''}${b.trigger ? ` | Ended when: ${b.trigger}` : ''}`;
    }).join('\n');

    const chatHistoryTail = String(options.chatHistoryDigest || plot.importedChatDigest || '').slice(-3200);

    const sys = `You are a master story-arc architect extending an existing long-form roleplay plot with ${count} brand-new continuation beats (#${startNum} to #${startNum + count - 1}).
Follow the active Chat Completion Preset above as #1 authority.
Return ONLY valid JSON:
{"beats": [{"act": "Next Chapter / Act", "title": "Short Beat Title", "goal": "Concrete scene/event", "interaction": "Specific 1-sentence upgrade for HOW the live back-and-forth/subtext/chemistry plays out", "twist": "Optional secret/turning point or empty string", "trigger": "Clear cue that finishes this beat"}]}
Rules:
- Pick up SEAMLESSLY right after Beat #${plot.beats.length} with zero repetition of earlier beats.
- Make every new beat feel like an enriched, slow-burn, character-driven scene where the interaction itself evolves meaningfully (subtext, push-pull banter, emotional tension, earned escalation).
- Return EXACTLY ${count} new beats.`;

    const user = [
        loreCtx ? `Characters (${info.name} & ${userInfo.name}):\n${loreCtx}` : `Characters: ${info.name} and ${userInfo.name}`,
        plot.title ? `Arc Title: ${plot.title}` : '',
        plot.premise ? `Premise: ${plot.premise}` : '',
        plot.endgame ? `Planned Endgame / Twists: ${plot.endgame}` : '',
        `LATEST BEATS SO FAR (Total: ${plot.beats.length} beats):\n${recentBeats}`,
        chatHistoryTail ? `Reference Chat History Tail:\n${chatHistoryTail}` : '',
        cleanDir ? `Author Direction for Next ${count} Beats:\n${cleanDir}` : `Continue the story naturally for ${count} more deeply engaging beats.`,
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, Math.min(2400, Math.max(1200, count * 210)), {
        subsystem: 'plotDirector',
        structuralOoc: true,
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"beats": [{"act": "',
    });
    const obj = cleanJsonBlock(raw);
    const rawBeats = Array.isArray(obj?.beats) ? obj.beats : (Array.isArray(obj) ? obj : []);
    if (!rawBeats.length) throw new Error('AI did not return any new extension beats.');

    const hasActive = plot.beats.some((b) => b.status === 'active');
    const addedBeats = rawBeats.slice(0, count).map((b, idx) => ({
        id: uid('beat'),
        act: String(b?.act || `Ch ${Math.ceil((plot.beats.length + idx + 1) / 6)}`).trim(),
        title: String(b?.title || `Beat ${plot.beats.length + idx + 1}`).trim(),
        goal: String(b?.goal || '').trim(),
        interaction: String(b?.interaction || b?.chemistry || '').trim(),
        twist: String(b?.twist || '').trim(),
        trigger: String(b?.trigger || '').trim(),
        status: !hasActive && idx === 0 ? 'active' : 'pending',
        progress: !hasActive && idx === 0 ? 10 : 0,
        notes: '',
    }));

    return {
        addedBeats,
        beats: [...plot.beats, ...addedBeats].slice(0, MAX_PLOT_BEATS),
    };
}

async function refinePlotWithLLM(plotRaw, instruction, options = {}) {
    const plot = normalizePlotData(plotRaw);
    const cleanInstruction = String(instruction || '').trim();
    if (!cleanInstruction) throw new Error('Tell the AI what you want to change or enhance in the plot.');
    if (!plot.beats.length) throw new Error('Generate or add at least one beat before editing with AI.');

    const info = getCharInfo();
    const userInfo = getUserInfo();
    const loreCtx = getCharacterLoreContext(1500);
    const chatHistoryDigest = String(options.chatHistoryDigest || plot.importedChatDigest || '').trim();

    const currentBeatsText = plot.beats.map((b, i) => [
        `#${i + 1} [${b.act}] "${b.title}" (${b.status.toUpperCase()} ${b.progress}%)`,
        b.goal ? `  Goal: ${b.goal}` : '',
        b.interaction ? `  Interaction: ${b.interaction}` : '',
        b.twist ? `  Twist: ${b.twist}` : '',
        b.trigger ? `  Trigger: ${b.trigger}` : '',
        b.notes ? `  Notes: ${b.notes}` : '',
    ].filter(Boolean).join('\n')).join('\n');

    const sys = `You are a master story-arc editor refining an existing roleplay plot outline per the author's exact instructions (spoilers are WANTED and expected — be concrete and direct).
Follow the active Chat Completion Preset above as #1 authority for tone, genre, world rules, and boundaries.
Return ONLY valid JSON:
{"title": "Arc Title", "beats": [{"keepIndex": 1, "act": "Act 1", "title": "Short Beat Title", "goal": "Concrete scene/event", "interaction": "Specific 1-sentence upgrade for how the live interaction unfolds", "twist": "Secret/turning point or empty string", "trigger": "Clear cue that finishes this beat"}]}
Rules:
- Apply the author's requested edits faithfully while keeping untouched beats intact.
- If a beat is derived from an existing beat #k, set "keepIndex": k (1-based) so its progress/status is preserved; if it is a brand-new beat you added, set "keepIndex": 0.
- Do NOT censor, soften, or skip anything the author asked for. Return between 1 and ${MAX_PLOT_BEATS} beats.`;

    const user = [
        loreCtx ? `Characters (${info.name} & ${userInfo.name}):\n${loreCtx}` : `Characters: ${info.name} and ${userInfo.name}`,
        plot.title ? `Current Arc Title: ${plot.title}` : '',
        plot.premise ? `Premise: ${plot.premise}` : '',
        plot.endgame ? `Endgame / Twists: ${plot.endgame}` : '',
        plot.userBeatsInput ? `Author's Original Seed Beats:\n${plot.userBeatsInput}` : '',
        chatHistoryDigest ? `Reference Chat History Excerpt:\n${chatHistoryDigest.slice(0, 3200)}` : '',
        `CURRENT STRUCTURED PLOT (${plot.beats.length} beats):\n${currentBeatsText}`,
        `AUTHOR'S EDIT INSTRUCTION:\n${cleanInstruction}`,
        'Return the complete updated JSON plot outline now.',
    ].filter(Boolean).join('\n\n');

    const tokenCap = Math.min(3600, Math.max(1400, plot.beats.length * 170));
    const raw = await callLLM(sys, user, tokenCap, {
        subsystem: 'plotDirector',
        structuralOoc: true,
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"title": "',
    });
    const obj = cleanJsonBlock(raw);
    const rawBeats = Array.isArray(obj?.beats)
        ? obj.beats
        : (Array.isArray(obj?.outline)
            ? obj.outline
            : (Array.isArray(obj?.story_beats)
                ? obj.story_beats
                : (Array.isArray(obj?.plot?.beats) ? obj.plot.beats : [])));
    if (!rawBeats.length) throw new Error('AI editor did not return any updated beats.');

    const updatedBeats = rawBeats.slice(0, MAX_PLOT_BEATS).map((b, idx) => {
        const keepIdx = Number(b?.keepIndex);
        const orig = Number.isInteger(keepIdx) && keepIdx >= 1 && keepIdx <= plot.beats.length
            ? plot.beats[keepIdx - 1]
            : null;
        return {
            id: orig?.id || uid('beat'),
            act: String(b?.act || orig?.act || `Act ${Math.min(5, Math.floor(idx / 3) + 1)}`).trim(),
            title: String(b?.title || orig?.title || `Beat ${idx + 1}`).trim(),
            goal: String(b?.goal || '').trim(),
            interaction: String(b?.interaction !== undefined ? b.interaction : (orig?.interaction || '')).trim(),
            twist: String(b?.twist || '').trim(),
            trigger: String(b?.trigger || '').trim(),
            status: orig?.status || 'pending',
            progress: orig ? orig.progress : 0,
            notes: orig?.notes || '',
        };
    });

    if (!updatedBeats.some((b) => b.status === 'active')) {
        const firstPending = updatedBeats.find((b) => b.status !== 'done');
        if (firstPending) {
            firstPending.status = 'active';
            if (firstPending.progress <= 0) firstPending.progress = 10;
        }
    }

    return {
        title: String(obj.title || plot.title || 'Story Arc').trim(),
        beats: updatedBeats,
    };
}

async function refineSinglePlotBeatWithLLM(plotRaw, beatIndex, instruction) {
    const plot = normalizePlotData(plotRaw);
    const idx = Number(beatIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= plot.beats.length) {
        throw new Error('Selected beat not found.');
    }
    const cleanInstruction = String(instruction || '').trim();
    if (!cleanInstruction) throw new Error('Tell the AI how to edit this beat.');

    const target = plot.beats[idx];
    const prev = idx > 0 ? plot.beats[idx - 1] : null;
    const next = idx < plot.beats.length - 1 ? plot.beats[idx + 1] : null;
    const info = getCharInfo();
    const userInfo = getUserInfo();

    const sys = `You are a story-arc editor revising ONE single story beat inside a larger roleplay plot per the author's exact instructions.
Follow the active Chat Completion Preset above as #1 authority.
Return ONLY valid JSON:
{"act": "Act X", "title": "Updated Beat Title", "goal": "Updated concrete scene goal", "interaction": "Specific 1-sentence upgrade for how the live back-and-forth/subtext unfolds", "twist": "Updated secret/turning point or empty string", "trigger": "Updated concrete completion trigger"}
Rules:
- Keep continuity seamless with the previous beat and next beat.
- Apply the author's requested change directly, explicitly, and without softening or vagueness.`;

    const user = [
        `Characters: ${info.name} and ${userInfo.name}`,
        plot.title ? `Arc Title: ${plot.title}` : '',
        plot.premise ? `Premise: ${plot.premise}` : '',
        plot.endgame ? `Endgame: ${plot.endgame}` : '',
        prev ? `PREVIOUS BEAT (#${idx}): [${prev.act}] ${prev.title} — ${prev.goal}` : '',
        `TARGET BEAT TO EDIT (#${idx + 1}):\nAct: ${target.act}\nTitle: ${target.title}\nGoal: ${target.goal}\nInteraction: ${target.interaction}\nTwist: ${target.twist}\nTrigger: ${target.trigger}`,
        next ? `NEXT BEAT (#${idx + 2}): [${next.act}] ${next.title} — ${next.goal}` : '',
        `AUTHOR'S EDIT INSTRUCTION FOR BEAT #${idx + 1}:\n${cleanInstruction}`,
        'Return the revised beat JSON now.',
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, 650, {
        subsystem: 'plotDirector',
        structuralOoc: true,
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"act": "',
    });
    const obj = cleanJsonBlock(raw);
    return {
        ...target,
        act: String(obj.act || target.act).trim(),
        title: String(obj.title || target.title).trim(),
        goal: String(obj.goal !== undefined ? obj.goal : target.goal).trim(),
        interaction: String(obj.interaction !== undefined ? obj.interaction : target.interaction).trim(),
        twist: String(obj.twist !== undefined ? obj.twist : target.twist).trim(),
        trigger: String(obj.trigger !== undefined ? obj.trigger : target.trigger).trim(),
    };
}

async function evaluatePlotProgressFromChat(plotRaw) {
    const plot = normalizePlotData(plotRaw);
    const stats = computePlotStats(plot);
    if (!stats.activeBeat) {
        return { plot, updated: false, message: 'No active beat to track.' };
    }
    const snippet = getLastChatSnippet(6, 1400);
    if (!snippet) {
        return { plot, updated: false, message: 'No recent chat messages to scan yet.' };
    }

    const ab = stats.activeBeat;
    const sys = `You are tracking roleplay plot progress against the author's active story beat. Follow the active preset above as #1 authority.
Return ONLY valid JSON:
{"progress": 0, "completed": false, "summary": "1 concise sentence of what happened in chat toward this beat"}
Rules:
- "progress" is an integer from 0 to 100 reflecting how much of the active beat's Goal & Completion Trigger has occurred in the recent chat (never decrease below ${ab.progress} unless the scene clearly reset).
- Set "completed": true ONLY when the beat's Goal / Completion Trigger has genuinely happened in chat (or progress >= 95).
- Keep "summary" factual, direct, and max 160 chars.`;

    const user = [
        `Active Beat [${ab.act}]: ${ab.title}`,
        `Goal: ${ab.goal}`,
        ab.twist ? `Twist: ${ab.twist}` : '',
        ab.trigger ? `Completion Trigger: ${ab.trigger}` : '',
        `Previous Progress: ${ab.progress}%${ab.notes ? ` (${ab.notes})` : ''}`,
        stats.nextBeat ? `Next Beat Waiting: [${stats.nextBeat.act}] ${stats.nextBeat.title} — ${stats.nextBeat.goal}` : '',
        `Recent RP Chat Messages:\n${snippet}`,
        'Evaluate the current progress of the Active Beat now.',
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, 320, {
        subsystem: 'plotDirector',
        structuralOoc: true,
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"progress": ',
    });
    const obj = cleanJsonBlock(raw);
    const parsedProg = parseFloat(String(obj.progress ?? '').replace('%', '').trim());
    const nextProg = Math.max(0, Math.min(100, Math.round(Number.isFinite(parsedProg) ? parsedProg : ab.progress)));
    const isDone = Boolean(obj.completed) || nextProg >= 100;
    const summary = String(obj.summary || '').trim().slice(0, 200);

    const targetBeat = plot.beats[stats.activeIndex];
    targetBeat.status = 'active';
    targetBeat.progress = isDone ? 100 : nextProg;
    if (summary) targetBeat.notes = summary;

    let advancedTo = null;
    if (isDone) {
        markPlotBeatDone(plot, targetBeat.id);
        const afterStats = computePlotStats(plot);
        advancedTo = afterStats.activeBeat;
    }

    plot.lastSyncAt = Date.now();
    plot.lastSyncSummary = isDone
        ? `Completed "${targetBeat.title}"${advancedTo ? ` → Now active: "${advancedTo.title}"` : ' (Arc finished!)'}`
        : `"${targetBeat.title}" at ${targetBeat.progress}%${summary ? ` — ${summary}` : ''}`;

    return { plot, updated: true, completedBeat: isDone ? targetBeat : null, advancedTo, message: plot.lastSyncSummary };
}

// --- v3.15.0: WhatsApp (CharWA) LLM Generators (Preset-First, Natural Texting, Curated Cast) ---
function buildWaWorldContextBlock(ig = state.igCache, chat = null) {
    const info = getCharInfo();
    const userInfo = getUserInfo();
    const settings = getSettings();
    const budget = getTokenBudget(settings);
    const involvesUser = chat ? Boolean(chat.isUserDm || chat.includeUser) : true;
    const timelineCtx = buildCanonicalTimelineContext(ig, {
        loreMax: budget.loreMax,
        chatMsgs: involvesUser ? budget.chatMsgs : 2,
        chatChars: involvesUser ? budget.chatChars : 300,
        includeRecentChat: involvesUser,
        includeUserPersona: involvesUser,
        publicSafe: !involvesUser,
        includeCrossAppMemory: true,
    });
    const voiceGuide = getCompactIgVoiceGuide(settings, 'whatsapp');
    const customGuide = String(settings.customPromptGuide || '').trim();

    return {
        info,
        userInfo,
        settings,
        budget,
        contextText: [
            `Phone Owner (Main Character): ${info.name}`,
            involvesUser ? `User Persona: ${userInfo.name}` : `Chat Scope: Everyday personal/group life of ${info.name} (NOT centered on ${userInfo.name} — keep focus on the group's own members, jobs, gossip, and banter unless explicitly prompted).`,
            timelineCtx,
            customGuide ? `Author Custom Style Guide:\n${customGuide}` : '',
            voiceGuide ? `Natural Texting & Human Voice Guide (defer to active preset above if conflicting):\n${voiceGuide}` : '',
        ].filter(Boolean).join('\n\n'),
    };
}

async function tryDownloadImageAsDataUrl(imageUrl, timeoutMs = 5500) {
    const safe = sanitizeHttpsUrl(imageUrl);
    if (!safe || typeof fetch !== 'function') return '';
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
        const resp = await fetch(safe, { signal: ctrl?.signal, mode: 'cors' });
        if (!resp?.ok) return '';
        const ct = String(resp.headers?.get?.('content-type') || '').toLowerCase();
        if (ct && !ct.startsWith('image/')) return '';
        const blob = await resp.blob();
        if (!blob || blob.size < 200) return '';
        const rawUrl = await blobToDataUrl(blob);
        if (!rawUrl || !rawUrl.startsWith('data:image/')) return '';
        return await compressMediaDataUrl(rawUrl, 960, 0.82);
    } catch (_) {
        return '';
    } finally {
        if (timer) clearTimeout(timer);
    }
}

async function searchWebForWaTopic(query, opts = {}) {
    const q = String(query || '').trim().slice(0, 120) || 'Malaysia trending';
    const googleUrl = buildGoogleSearchUrl(q);
    const fallback = {
        query: q,
        title: q,
        snippet: `Search Google for "${q}"`,
        url: googleUrl,
        domain: 'google.com',
        googleUrl,
        imageUrl: '',
        imageDataUrl: '',
    };
    if (typeof fetch !== 'function') return fallback;

    const preferMalay = opts.preferMalay !== false;
    const fetchJson = async (url, timeoutMs = 6500) => {
        const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
        try {
            const resp = await fetch(url, { signal: ctrl?.signal });
            if (!resp?.ok) return null;
            return await resp.json();
        } catch (_) {
            return null;
        } finally {
            if (timer) clearTimeout(timer);
        }
    };

    const wikiUrl = (lang) => `https://${lang}.wikipedia.org/w/api.php?origin=*&action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=3&prop=extracts|pageimages|info&exintro=1&explaintext=1&exsentences=2&inprop=url&pithumbsize=640&format=json`;
    const commonsUrl = `https://commons.wikimedia.org/w/api.php?origin=*&action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(q)}&gsrlimit=5&prop=imageinfo&iiprop=url|mime&iiurlwidth=640&format=json`;

    const [enWiki, msWiki, commons] = await Promise.all([
        fetchJson(wikiUrl('en')),
        preferMalay ? fetchJson(wikiUrl('ms')) : Promise.resolve(null),
        fetchJson(commonsUrl),
    ]);

    const pickWikiPage = (data) => {
        const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
        if (!pages.length) return null;
        pages.sort((a, b) => (Number(a.index) || 99) - (Number(b.index) || 99));
        return pages.find((p) => p && p.title && (p.fullurl || p.pageid)) || null;
    };

    const page = pickWikiPage(enWiki) || pickWikiPage(msWiki);
    let imageUrl = sanitizeHttpsUrl(page?.thumbnail?.source || '');

    if (!imageUrl && commons?.query?.pages) {
        const files = Object.values(commons.query.pages);
        for (const f of files) {
            const info = Array.isArray(f?.imageinfo) ? f.imageinfo[0] : null;
            const mime = String(info?.mime || '').toLowerCase();
            if (!mime.startsWith('image/') || mime.includes('svg')) continue;
            const cand = sanitizeHttpsUrl(info?.thumburl || info?.url || '');
            if (cand) { imageUrl = cand; break; }
        }
    }

    const url = sanitizeHttpsUrl(page?.fullurl || '') || googleUrl;
    let domain = 'google.com';
    try { domain = new URL(url).hostname.replace(/^www\./i, ''); } catch (_) {}

    const imageDataUrl = (imageUrl && opts.downloadImage !== false)
        ? await tryDownloadImageAsDataUrl(imageUrl)
        : '';

    return {
        query: q,
        title: String(page?.title || q).trim().slice(0, 140),
        snippet: String(page?.extract || `Web search results for "${q}"`).trim().slice(0, 280),
        url,
        domain,
        googleUrl,
        imageUrl,
        imageDataUrl,
    };
}

async function suggestWaSearchQueryWithLLM(ig, chat, customHint = '') {
    const trimmed = String(customHint || '').trim();
    if (trimmed && trimmed.length <= 75) return trimmed;
    const info = getCharInfo();
    const sys = `Pick ONE short, realistic Google search query (2–5 words) that a member of the WhatsApp chat "${chat.name}" (${chat.groupType || chat.type}) would look up and drop as a photo or link right now for lively small talk. Match ${info.name}'s world, preset, and culture (Malaysia if applicable). Output ONLY the search query text (no quotes, no punctuation).`;
    const user = [
        `Phone owner: ${info.name}`,
        `Chat: ${chat.name}${chat.description ? ` — ${chat.description}` : ''}`,
        trimmed ? `Topic hint: ${trimmed}` : 'Suggest something fun, relatable, timely, or gossip-worthy fitting this group.',
    ].filter(Boolean).join('\n\n');
    try {
        const raw = await callLLM(sys, user, 40, {
            subsystem: 'whatsapp',
            structuralOoc: true,
            preferPresetSandwich: true,
            strictJson: false,
            includeRecentChat: false,
        });
        const clean = stripReasoningBlocks(raw).replace(/^["'`]+|["'`]+$/g, '').trim().slice(0, 75);
        if (clean.length >= 2) return clean;
    } catch (_) {}
    return String(chat.groupType || chat.name || 'Malaysia cafe viral').replace(/\//g, ' ').trim().slice(0, 60);
}

async function generateWaWebDropWithLLM(ig = state.igCache, chat, customQuery = '') {
    const startChat = resolveLiveWaChat(ig, chat);
    if (!startChat) throw new Error('No WhatsApp chat selected.');
    const { info, userInfo, contextText } = buildWaWorldContextBlock(ig, startChat);
    const query = await suggestWaSearchQueryWithLLM(ig, startChat, customQuery);
    const found = await searchWebForWaTopic(query, { downloadImage: true });
    const roster = buildWaChatRosterSummary(startChat);
    const recent = (startChat.messages || []).slice(-8).map((m) => `[${m.dayLabel} ${m.timeLabel}] ${m.senderName}: ${m.text}`).join('\n');

    const sys = `Write a lively, spontaneous 4–6 message WhatsApp small-talk burst inside "${startChat.name}" (${startChat.type === 'group' ? 'Group' : 'Personal DM'}) where someone drops a web find / link / photo they just googled and others react naturally.
Follow the active Chat Completion Preset above as #1 authority, aligned with ${info.name}'s persona and current moment.
Return ONLY valid JSON:
{"messages":[{"sender":"Exact Member Name","isChar":false,"isUser":false,"text":"casual WhatsApp message","attachWebFind":true,"dayLabel":"TODAY","timeLabel":"10:20 PM","replyToSender":"","replyToText":"","reactions":[]}]}
Rules:
- Set "attachWebFind": true on the FIRST message sharing the link/photo.
- Mix real everyday small talk (cravings, rain, traffic, tired shift jokes, teasing, side comments, quick reactions) — NEVER sound like a Wikipedia summary or ad copy!
- If Malaysian Malay/English/Manglish fits, use natural mobile shorthand ("kt", "xde", "mmg", "mcm", "je", "ni", "tu", "weh", "tgk ni") and consistent pronouns — zero textbook Malay or "lah/leh/lor" spam.
- Reserve "Maklang" strictly for family relationships or speaking directly to ${userInfo.name}.`;

    const user = [
        contextText,
        `Chat: ${startChat.name}${startChat.description ? ` — ${startChat.description}` : ''}`,
        `Curated Members (ONLY these may speak):\n${roster}`,
        recent ? `Recent Messages:\n${recent}` : '',
        `Web Find to share:\n- Search Query: ${found.query}\n- Title: ${found.title}\n- Summary: ${found.snippet}\n- URL: ${found.url}`,
        `Write 4–6 short lively WhatsApp messages sharing this link/photo and chatting casually about it.`,
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, 900, {
        subsystem: 'whatsapp',
        structuralOoc: true,
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"messages": [',
    });
    const obj = cleanJsonBlock(raw);
    const msgs = Array.isArray(obj?.messages) ? obj.messages : (Array.isArray(obj) ? obj : []);
    if (!msgs.length) throw new Error('Model returned no messages for the web find.');

    const attachIdx = Math.max(0, msgs.findIndex((m) => m && m.attachWebFind));
    const enriched = msgs.map((m, i) => (i === attachIdx ? {
        ...m,
        imageDataUrl: found.imageDataUrl || '',
        imageUrl: found.imageUrl || '',
        linkPreview: {
            title: found.title,
            snippet: found.snippet,
            url: found.url,
            domain: found.domain,
            imageUrl: found.imageUrl || '',
            query: found.query,
            googleUrl: found.googleUrl,
        },
    } : m));

    const targetChat = resolveLiveWaChat(ig, startChat.id) || startChat;
    const added = appendWaMessages(targetChat, enriched, { charName: info.name, userName: userInfo.name });
    if (!added.length) throw new Error('Generated web find messages were empty — please try again.');
    return { chat: targetChat, added, found };
}

function buildWaChatRosterSummary(chat) {
    const members = Array.isArray(chat?.members) ? chat.members : [];
    return members.map((m) => {
        const tag = m.isChar ? ' [PHONE OWNER]' : m.isUser ? ' [USER]' : m.isAdmin ? ' [ADMIN]' : '';
        const role = m.role ? ` — ${m.role}` : '';
        const pers = m.personality ? ` (${m.personality})` : '';
        return `- ${m.name}${tag}${role}${pers}`;
    }).join('\n');
}

async function generateWhatsAppWorldWithLLM(ig = state.igCache, options = {}) {
    const { info, userInfo, contextText } = buildWaWorldContextBlock(ig);
    const groupCount = Math.max(2, Math.min(5, Math.round(Number(options.groupCount) || 3)));
    const dmCount = Math.max(2, Math.min(5, Math.round(Number(options.dmCount) || 3)));
    const topicHint = String(options.topicHint || '').trim();

    const sys = `You are generating the realistic WhatsApp inbox on ${info.name}'s smartphone inside a roleplay world.
Follow the active Chat Completion Preset above as #1 authority (language, tone, culture, dialect, uncensored realism, character psychology).
Return ONLY valid JSON matching this exact structure:
{
  "chats": [
    {
      "type": "group",
      "name": "Group Name",
      "emoji": "🔥",
      "description": "Short group description",
      "includeUser": false,
      "unreadCount": 2,
      "members": [
        {"name": "Member Name", "role": "Coworker / Best friend / Cousin", "personality": "Blunt, texts in short bursts, gossips", "isAdmin": true}
      ],
      "messages": [
        {"sender": "Member Name", "isChar": false, "isUser": false, "text": "natural chat message", "dayLabel": "3 DAYS AGO", "timeLabel": "9:14 PM", "replyToSender": "", "replyToText": "", "reactions": []}
      ]
    },
    {
      "type": "dm",
      "name": "Contact Name",
      "emoji": "💬",
      "contactRole": "Best friend / Ex / Sibling / User",
      "contactPersonality": "Warm, observant, sarcastic",
      "isUserDm": false,
      "unreadCount": 1,
      "messages": [
        {"sender": "Contact Name", "isChar": false, "isUser": false, "text": "natural 1-on-1 message", "dayLabel": "YESTERDAY", "timeLabel": "11:02 PM", "replyToSender": "", "replyToText": "", "reactions": ["😂"]}
      ]
    }
  ]
}
Critical Quality Rules:
- Create ${groupCount} distinct WhatsApp Groups she is genuinely in (fitting her job, friends, family, hobbies, or secrets from her Character Card/Lorebook) AND ${dmCount} Personal 1-on-1 DMs (make at least 1 Personal DM with ${userInfo.name} where isUserDm=true if they know each other in the RP, plus private chats with people from her life).
- Each Group MUST have 3–5 curated members (not counting ${info.name}, who is also active in the chat!) with distinct names, real relationships, and contrasting texting styles.
- Every chat MUST include 7–10 realistic messages spanning multiple days (e.g. "4 DAYS AGO", "YESTERDAY", "TODAY") with realistic clock times, natural double-texting, occasional quoted replies (replyToSender + replyToText), and occasional emoji reactions.
- Text like REAL humans on WhatsApp: short fragments, half-sentences, teasing, inside jokes, social subtext, specific real-life details (food, errands, gossip, work, screenshots, voice-note mentions, subtle reactions to recent RP events). ZERO essay paragraphs, ZERO generic AI filler, ZERO "Hope you're doing well!".
- If her world uses Malaysian Malay / English / Manglish, text naturally with authentic mobile shorthand ("kt", "xde", "mmg", "mcm", "je", "ni", "tu", "weh", "patutla", "yela tu"), clause-level switching, and consistent pronouns — NEVER stiff textbook Malay ("Adakah awak") or caricature "lah/leh/lor" spam.`;

    const user = [
        contextText,
        topicHint ? `User Focus / World Direction:\n${topicHint}` : '',
        `Generate ${groupCount} Groups and ${dmCount} Personal DMs for ${info.name}'s WhatsApp phone now.`,
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, 2800, {
        subsystem: 'whatsapp',
        structuralOoc: true,
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"chats": [',
    });
    const obj = cleanJsonBlock(raw);
    const rawChats = Array.isArray(obj?.chats) ? obj.chats : (Array.isArray(obj) ? obj : []);
    if (!rawChats.length) throw new Error('Model returned no WhatsApp chats.');

    const wa = normalizeWaData(ig?.whatsapp, info);
    const createdChats = [];

    rawChats.forEach((rc) => {
        const isDm = rc?.type === 'dm';
        if (isDm) {
            const isUserDm = Boolean(rc.isUserDm) || String(rc.name || '').trim().toLowerCase() === userInfo.name.toLowerCase();
            const res = createWaDm(wa, {
                name: isUserDm ? userInfo.name : rc.name,
                emoji: rc.emoji || (isUserDm ? '❤️' : '💬'),
                contactRole: rc.contactRole || rc.role || (isUserDm ? 'You' : 'Friend'),
                contactPersonality: rc.contactPersonality || rc.personality || '',
                isUserDm,
                unreadCount: Number(rc.unreadCount) || 0,
            }, info, userInfo);
            appendWaMessages(res.chat, rc.messages || [], { charName: info.name, userName: userInfo.name });
            wa.chats = res.wa.chats;
            createdChats.push(res.chat);
        } else {
            const res = createWaGroup(wa, {
                name: rc.name,
                emoji: rc.emoji || '👥',
                description: rc.description || '',
                includeUser: Boolean(rc.includeUser),
                members: Array.isArray(rc.members) ? rc.members : [],
                unreadCount: Number(rc.unreadCount) || 0,
            }, info, userInfo);
            appendWaMessages(res.chat, rc.messages || [], { charName: info.name, userName: userInfo.name });
            wa.chats = res.wa.chats;
            createdChats.push(res.chat);
        }
    });

    wa.lastGeneratedAt = Date.now();
    return { wa: normalizeWaData(wa, info), createdChats };
}

async function generateWhatsAppGroupWithLLM(ig = state.igCache, topicPrompt = '', options = {}) {
    const includeUser = Boolean(options.includeUser);
    const { info, userInfo, contextText } = buildWaWorldContextBlock(ig, { includeUser, isUserDm: false });
    const msgCount = Math.max(8, Math.min(22, Math.round(Number(options.messageCount) || 15)));
    const customName = String(options.groupName || '').trim();
    const customEmoji = String(options.emoji || '').trim();
    const groupType = String(options.groupType || '').trim();
    const membersPrompt = String(options.membersPrompt || '').trim();
    const existingNames = (Array.isArray(ig?.whatsapp?.chats) ? ig.whatsapp.chats : [])
        .map((c) => String(c?.name || '').trim())
        .filter(Boolean);
    const isFamilyGroup = /\b(family|keluarga|raya|sibling|adik|beradik|mak|ayah|pak|makcik|cousin|sepupu|kampung|rumah)\b/i.test(`${groupType} ${customName} ${topicPrompt} ${membersPrompt}`);

    const sys = `You are creating ONE lively, ultra-realistic WhatsApp Group on ${info.name}'s phone with rich multi-day message history.
Follow the active Chat Completion Preset above as #1 authority (language, tone, dialect, culture, realism).
Return ONLY valid JSON:
{
  "name": "Group Name",
  "emoji": "☕",
  "description": "Group description",
  "includeUser": ${includeUser ? 'true' : 'false'},
  "members": [
    {"name": "Name", "role": "Relationship to ${info.name}", "personality": "Distinct texting habit & vibe", "isAdmin": true}
  ],
  "messages": [
    {"sender": "Name", "isChar": false, "isUser": false, "text": "message", "sticker": null, "dayLabel": "5 DAYS AGO", "timeLabel": "8:41 PM", "replyToSender": "", "replyToText": "", "reactions": []}
  ]
}
Rules:
- Create strictly ONE group matching the requested type${groupType ? ` ("${groupType}")` : ''} — do NOT create multiple groups or duplicate existing group names on her phone.${membersPrompt ? `\n- MANDATORY USER-REQUESTED MEMBERS: Include EVERY member, name, role, and personality requested by the user below faithfully (do NOT drop or rename them!). Add 0–2 supporting members only if needed to hit at least 3 members.` : `\n- Create 3–5 distinct curated members (plus ${info.name}${includeUser ? ` and ${userInfo.name}` : ''}) with believable names and sharply contrasting personalities fitting "${groupType || `${info.name}'s life`}".`}
- Real WhatsApp texting rhythm: short bursts, natural split double-texts, varied typing habits (lowercase rush, ALL CAPS bursts, dry one-worders, voice-note mentions, quoted replies, emoji reactions), petty friction, gossip, complaints, teasing, and real moodiness — NEVER artificial group cheerfulness or essay paragraphs. MIX IN LOTS OF UNGUIDED EVERYDAY SMALL TALK (lunch/mamak cravings, weather/rain/jam, tired shift rants, random links/memes they saw online, tiny errands) so it feels genuinely alive instead of strictly on-topic or scripted! If Malaysian Malay/English/Manglish fits, use natural mobile shorthand ("kt", "xde", "mmg", "mcm", "je", "ni", "tu", "weh") and consistent pronouns, zero textbook Malay or "lah/leh/lor" spam. No asterisks or literary narration unless the active preset uses them.
- ${buildWaStickerCatalogHint()}
- ${isFamilyGroup ? `Family kinship terms (like "Maklang" / "Mak Lang") are OK only where the family relationship actually fits.` : `This is NOT a family group with ${userInfo.name} — reserve private kinship nicknames like "Maklang" ONLY for speaking to ${userInfo.name}. Other members should call ${info.name} by her everyday/public name (e.g. "Kaklin", "Alin", or her name).`}
- Generate ${msgCount} messages spanning 3–4 separate days (e.g. "LAST WEEK", "3 DAYS AGO", "YESTERDAY", "TODAY") so the group feels lived-in with real history, running jokes, and friction.
- ZERO PROMPT-PARROTING: translate any requested concept/drama into natural in-world texts — never repeat prompt instructions literally.`;

    const user = [
        contextText,
        groupType ? `Requested Group Type / Category: ${groupType}` : '',
        customName ? `Requested Group Name: ${customName}` : '',
        membersPrompt ? `MANDATORY Requested Members (names, roles, personalities — include ALL of them):\n${membersPrompt}` : '',
        topicPrompt ? `Group Concept / Vibe / Drama:\n${topicPrompt}` : `Invent a realistic ${groupType || 'everyday'} group ${info.name} would genuinely be active in.`,
        existingNames.length ? `Existing chats already on her phone (DO NOT duplicate these names or exact concepts):\n- ${existingNames.slice(0, 12).join('\n- ')}` : '',
        `Include ${userInfo.name} in group: ${includeUser ? 'YES' : 'NO (she is texting without them here)'}.`,
        `Generate this ONE group, its curated members, and ${msgCount} messages of multi-day history now.`,
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, Math.max(1800, msgCount * 140), {
        subsystem: 'whatsapp',
        structuralOoc: true,
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"name": "',
    });
    const obj = cleanJsonBlock(raw);
    const wa = normalizeWaData(ig?.whatsapp, info);
    const res = createWaGroup(wa, {
        name: customName || obj?.name || (groupType ? `${groupType} Chat` : 'New Group'),
        emoji: customEmoji || obj?.emoji || '👥',
        groupType,
        description: obj?.description || topicPrompt || (groupType ? `${groupType} group` : ''),
        includeUser: includeUser || Boolean(obj?.includeUser),
        members: Array.isArray(obj?.members) ? obj.members : [],
        unreadCount: 0,
    }, info, userInfo);
    appendWaMessages(res.chat, Array.isArray(obj?.messages) ? obj.messages : [], { charName: info.name, userName: userInfo.name });
    return { wa: normalizeWaData(res.wa, info), chat: res.chat };
}

async function generateWhatsAppDmWithLLM(ig = state.igCache, options = {}) {
    const isUserDm = Boolean(options.isUserDm);
    const { info, userInfo, contextText } = buildWaWorldContextBlock(ig, { isUserDm, includeUser: isUserDm });
    const contactName = isUserDm ? userInfo.name : String(options.contactName || '').trim();
    const contactRole = String(options.contactRole || (isUserDm ? 'You' : '')).trim();
    const contactPersonality = String(options.contactPersonality || '').trim();
    const topicPrompt = String(options.topicPrompt || '').trim();
    const msgCount = Math.max(8, Math.min(20, Math.round(Number(options.messageCount) || 14)));

    const sys = `You are creating ONE private 1-on-1 WhatsApp DM thread on ${info.name}'s phone with realistic multi-day message history.
Follow the active Chat Completion Preset above as #1 authority.
Return ONLY valid JSON:
{
  "name": "Contact Name",
  "emoji": "💬",
  "contactRole": "Relationship to ${info.name}",
  "contactPersonality": "Texting vibe & psychology",
  "messages": [
    {"sender": "Name", "isChar": false, "isUser": false, "text": "message", "sticker": null, "dayLabel": "3 DAYS AGO", "timeLabel": "10:12 PM", "replyToSender": "", "replyToText": "", "reactions": []}
  ]
}
Rules:
- Generate ${msgCount} realistic 1-on-1 back-and-forth messages across 2–4 days (e.g. "4 DAYS AGO", "YESTERDAY", "TODAY") with rapid split double-texts, delayed-reply timing cues, subtext, quoted replies, and occasional reactions.
- ${info.name} is the phone owner (isChar: true). The other person has isChar: false${isUserDm ? ` and isUser: true (${userInfo.name})` : ''}.
- Make the intimacy, trust, awkwardness, or tension match their exact relationship — never robotic, overly polite, or generic. If Malaysian Malay/English/Manglish fits, use natural mobile shorthand ("kt", "xde", "mmg", "mcm", "je", "ni", "tu", "weh") and consistent pronouns — zero textbook Malay or "lah/leh/lor" spam. No asterisks or literary narration unless the active preset uses them.
- ${buildWaStickerCatalogHint()}
- ZERO PROMPT-PARROTING: translate any direction into organic texts without repeating prompt wording literally.`;

    const user = [
        contextText,
        contactName ? `Contact Name: ${contactName}` : 'Invent a believable person from her life.',
        contactRole ? `Relationship: ${contactRole}` : '',
        contactPersonality ? `Personality / Texting Style: ${contactPersonality}` : '',
        topicPrompt ? `Conversation Topic / History Direction:\n${topicPrompt}` : '',
        `Generate the Personal DM and ${msgCount} messages now.`,
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, Math.max(1800, msgCount * 140), {
        subsystem: 'whatsapp',
        structuralOoc: true,
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"name": "',
    });
    const obj = cleanJsonBlock(raw);
    const wa = normalizeWaData(ig?.whatsapp, info);
    const res = createWaDm(wa, {
        name: contactName || obj?.name || 'Contact',
        emoji: obj?.emoji || (isUserDm ? '❤️' : '💬'),
        contactRole: contactRole || obj?.contactRole || (isUserDm ? 'You' : 'Friend'),
        contactPersonality: contactPersonality || obj?.contactPersonality || '',
        isUserDm,
        unreadCount: 0,
    }, info, userInfo);
    appendWaMessages(res.chat, Array.isArray(obj?.messages) ? obj.messages : [], { charName: info.name, userName: userInfo.name });
    return { wa: normalizeWaData(res.wa, info), chat: res.chat };
}

async function generateWhatsAppHistoryWithLLM(ig = state.igCache, chat, options = {}) {
    const startChat = resolveLiveWaChat(ig, chat);
    if (!startChat) throw new Error('No WhatsApp chat selected.');
    const { info, userInfo, contextText, budget } = buildWaWorldContextBlock(ig, startChat);
    const mode = options.mode === 'backfill' ? 'backfill' : 'continue';
    const count = Math.max(4, Math.min(22, Math.round(Number(options.count) || (mode === 'backfill' ? 15 : 8))));
    const direction = String(options.direction || '').trim();
    const roster = buildWaChatRosterSummary(startChat);

    const existingMsgs = Array.isArray(startChat.messages) ? startChat.messages : [];
    const anchorSlice = mode === 'backfill'
        ? existingMsgs.slice(0, budget.waBackfillAnchor || 6)
        : existingMsgs.slice(-(budget.waContinueAnchor || 11));
    const anchorTranscript = anchorSlice.map((m) => {
        const body = [m.text, m.sticker ? formatWaStickerPreview(m.sticker) : '', m.voiceNote?.transcript ? `[Voice note: ${m.voiceNote.transcript}]` : ''].filter(Boolean).join(' ');
        return `[${m.dayLabel} ${m.timeLabel}] ${m.senderName}: ${body}`;
    }).join('\n');

    const modeDirective = mode === 'backfill'
        ? `BACKFILL EARLIER HISTORY MODE:
- Generate ${count} OLDER messages that happened BEFORE the earliest existing message below.
- Span 2–4 earlier days (e.g., "2 WEEKS AGO", "LAST WEEK", "5 DAYS AGO", or earlier than "${existingMsgs[0]?.dayLabel || 'YESTERDAY'}") in chronological order from oldest to newest.
- Deepen the group's/DM's backstory, inside jokes, tensions, plans, and recurring character quirks using ONLY the curated roster below.`
        : `CONTINUE LIVE CHAT MODE:
- Generate ${count} NEW messages that happen RIGHT AFTER the latest message below.
- React intelligently to what was just said (and any user direction), with realistic timing, natural interruptions, quoted replies, and occasional emoji reactions.
- Use ONLY the curated roster below.`;

    const sys = `You are writing realistic WhatsApp messages for "${startChat.name}" (${startChat.type === 'group' ? 'WhatsApp Group' : 'Personal 1-on-1 DM'}) on ${info.name}'s phone.
Follow the active Chat Completion Preset above as #1 authority.
Return ONLY valid JSON:
{
  "messages": [
    {"sender": "Exact Member Name", "isChar": false, "isUser": false, "text": "message", "sticker": null, "dayLabel": "TODAY", "timeLabel": "10:15 PM", "replyToSender": "", "replyToText": "", "reactions": []}
  ]
}
${modeDirective}
Voice Rules:
- Keep each member's voice sharply distinct according to their curated personality, relationship to ${info.name}, and hidden motive — think WHO is typing, WHY they're texting right now, and HOW they actually phrase it (distinct punctuation, capitalization, emoji habits, slang).
- Real phone texting rhythm: rapid-fire split texts, double-texting, blunt reactions, unread/late-reply timing, gossip, complaints, passive-aggression, petty friction, dry sarcasm, and real moodiness (NOT artificial group cheerfulness). MIX IN NATURAL SMALL TALK (food/coffee cravings, weather, jam, random things they saw online, mundane check-ins, teasing) so the chat feels genuinely alive instead of strictly guided by prompts. If Malaysian Malay/English/Manglish fits, use natural mobile shorthand ("kt", "xde", "mmg", "mcm", "je", "ni", "tu", "weh") and consistent pronouns — zero textbook Malay or "lah/leh/lor" spam. No stiff literary narration or asterisks unless the active preset explicitly uses them.
- ${buildWaStickerCatalogHint()}
- Addressing rule: reserve private kinship terms like "Maklang" strictly for actual family relationships or speaking directly to ${userInfo.name}.
- ZERO PROMPT-PARROTING: if Author Direction is given below, TRANSLATE it into organic in-world WhatsApp messages — NEVER quote, echo, or write back the direction's literal phrasing or meta-labels inside messages.`;

    const user = [
        contextText,
        `Chat: ${startChat.name} (${startChat.type === 'group' ? 'Group' : 'Personal DM'})${startChat.description ? ` — ${startChat.description}` : ''}`,
        `Curated Members (ONLY these people may speak):\n${roster}`,
        anchorTranscript ? `${mode === 'backfill' ? 'Earliest Existing Messages (generate history BEFORE these)' : 'Most Recent Messages (continue AFTER these)'}:\n${anchorTranscript}` : 'This chat has no messages yet—start a lively, natural multi-day conversation.',
        direction ? `Author Direction / Topic / Drama to include (TRANSLATE into natural in-world texting — NEVER parrot this prompt text literally):\n${direction}` : '',
        `Generate ${count} authentic WhatsApp messages now.`,
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, Math.max(1800, count * 140), {
        subsystem: 'whatsapp',
        structuralOoc: true,
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"messages": [',
    });
    const obj = cleanJsonBlock(raw);
    const msgs = Array.isArray(obj?.messages)
        ? obj.messages
        : (Array.isArray(obj?.history)
            ? obj.history
            : (Array.isArray(obj?.chat) ? obj.chat : (Array.isArray(obj) ? obj : [])));
    if (!msgs.length) throw new Error('Model returned no WhatsApp messages.');

    // Re-resolve the LIVE chat inside ig.whatsapp.chats right before mutating (prevents detached clone loss if UI re-normalized during generation!)
    const targetChat = resolveLiveWaChat(ig, startChat.id) || startChat;
    const customStickers = Array.isArray(ig?.whatsapp?.customStickers) ? ig.whatsapp.customStickers : [];
    const added = mode === 'backfill'
        ? prependWaHistoryMessages(targetChat, msgs, { charName: info.name, userName: userInfo.name, customStickers })
        : appendWaMessages(targetChat, msgs, { charName: info.name, userName: userInfo.name, customStickers });
    if (!added.length) throw new Error('Model returned messages with empty text — please try again.');

    return { chat: targetChat, added, mode };
}

async function generateWhatsAppMemberWithLLM(ig = state.igCache, chat, hint = '') {
    const startChat = resolveLiveWaChat(ig, chat);
    if (!startChat) throw new Error('No WhatsApp group selected.');
    const { info, contextText } = buildWaWorldContextBlock(ig, startChat);
    const roster = buildWaChatRosterSummary(startChat);

    const sys = `You are inventing ONE new curated member for the WhatsApp group "${startChat.name}" on ${info.name}'s phone.
Follow the active Chat Completion Preset above as #1 authority.
Return ONLY valid JSON:
{"name": "Member Name", "role": "Short relationship/role", "personality": "Distinct texting habit, personality, and dynamic with the group", "isAdmin": false}
Rules:
- Must NOT duplicate any existing member's name or exact archetype.
- Keep "role" under 60 chars and "personality" sharp, vivid, and under 160 chars.`;

    const user = [
        contextText,
        `Group: ${startChat.name}${startChat.description ? ` — ${startChat.description}` : ''}`,
        `Current Roster:\n${roster}`,
        hint ? `Author Hint for New Member: ${hint}` : 'Invent a memorable person who adds great chemistry or friction to this group.',
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, 320, {
        subsystem: 'whatsapp',
        structuralOoc: true,
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"name": "',
    });
    const obj = cleanJsonBlock(raw);
    if (!obj?.name) throw new Error('Model did not return a valid member name.');
    const targetChat = resolveLiveWaChat(ig, startChat.id) || startChat;
    const created = upsertWaMember(targetChat, {
        name: obj.name,
        role: obj.role || 'Member',
        personality: obj.personality || '',
        isAdmin: Boolean(obj.isAdmin),
    });
    return { chat: targetChat, member: created };
}

async function triggerWaLiveReply(ig = state.igCache, chat, sentMsg, info = getCharInfo(), userInfo = getUserInfo()) {
    const liveChat = resolveLiveWaChat(ig, chat);
    if (!liveChat) return [];
    const { contextText, budget } = buildWaWorldContextBlock(ig, liveChat);
    const recentMsgs = (Array.isArray(liveChat.messages) ? liveChat.messages : []).slice(-(budget.waDmAnchor || 10));
    const transcript = recentMsgs.map((m) => {
        const body = [
            m.voiceNote?.transcript ? `[Voice note ${m.voiceNote.durationSec}s]: ${m.voiceNote.transcript}` : '',
            m.sticker ? formatWaStickerPreview(m.sticker) : '',
            m.text,
        ].filter(Boolean).join(' ');
        return `[${m.dayLabel} ${m.timeLabel}] ${m.senderName}: ${body}`;
    }).join('\n');

    const senderName = String(sentMsg?.senderName || (sentMsg?.isChar ? info.name : userInfo.name)).trim() || info.name;
    const senderIsChar = Boolean(sentMsg?.isChar);
    const senderIsUser = Boolean(sentMsg?.isUser);
    const latestTxt = sentMsg?.voiceNote?.transcript
        ? `[Sent a ${sentMsg.voiceNote.durationSec}s voice note]: "${sentMsg.voiceNote.transcript}"`
        : (sentMsg?.sticker && !sentMsg?.text
            ? `[Sent sticker ${formatWaStickerPreview(sentMsg.sticker)}]`
            : String(sentMsg?.text || '').trim());

    const members = Array.isArray(liveChat.members) ? liveChat.members : [];
    const isGroup = liveChat.type === 'group';
    const isFamily = isWaFamilyGroup(liveChat);

    if (!isGroup) {
        // Personal 1-on-1 DM: if user spoke as Her -> other contact replies; if user spoke as Contact/You -> Her replies!
        const otherMember = members.find((m) => !m.isChar) || {
            id: liveChat.isUserDm ? '__user__' : uid('wam'),
            name: liveChat.name || (liveChat.isUserDm ? userInfo.name : 'Contact'),
            role: liveChat.contactRole || (liveChat.isUserDm ? 'You' : 'Friend'),
            personality: liveChat.contactPersonality || '',
            isChar: false,
            isUser: Boolean(liveChat.isUserDm),
        };
        const responder = senderIsChar
            ? {
                senderId: otherMember.id,
                name: otherMember.name,
                role: otherMember.role || liveChat.contactRole || 'Contact',
                personality: otherMember.personality || liveChat.contactPersonality || '',
                isChar: false,
                isUser: Boolean(otherMember.isUser || liveChat.isUserDm),
            }
            : {
                senderId: '__char__',
                name: info.name,
                role: 'Phone Owner',
                personality: 'Main character',
                isChar: true,
                isUser: false,
            };

        const sys = `You are ${responder.name} replying live in a private 1-on-1 WhatsApp DM with ${senderName}.
Follow the active Chat Completion Preset above as #1 authority (language, dialect, uncensored realism, relationship dynamic, and psychology).
Return ONLY valid JSON:
{
  "messages": [
    {"sender": "${responder.name}", "isChar": ${responder.isChar ? 'true' : 'false'}, "isUser": ${responder.isUser ? 'true' : 'false'}, "text": "natural reply bubble", "sticker": null, "voiceNote": null}
  ]
}
RULES:
- Write 1 to 3 realistic consecutive WhatsApp reply bubbles (like real split-texting — never long paragraphs or literary narration!).
- React directly to what ${senderName} just sent ("${latestTxt.slice(0, 140)}"), staying 100% in-character as ${responder.name}${responder.role && !responder.isChar ? ` (${responder.role}${responder.personality ? ` — ${responder.personality}` : ''})` : ''}.
- If their voice is Malaysian Malay / English / Manglish, use natural mobile shorthand ("kt", "xde", "mmg", "mcm", "je", "ni", "tu", "weh", "jap") and consistent pronouns — zero textbook Malay or "lah/leh/lor" spam.
- ${buildWaStickerCatalogHint()}
- ${!liveChat.isUserDm && !responder.isChar ? `Reserve private family kinship terms like "Maklang" strictly for actual family — call ${info.name} by her everyday/public name.` : 'Match their exact relationship intimacy and dynamic.'}
- Optional voice note: only occasionally (e.g. if replying while busy/driving/tired or responding to a voice note), you MAY set ONE item's "voiceNote": {"durationSec": 6, "transcript": "spoken lines"} instead of long text.`;

        const user = [
            contextText,
            `Recent DM Thread (${info.name} <-> ${otherMember.name}):\n${transcript}`,
            `${senderName} just sent: ${latestTxt}`,
            `Write ${responder.name}'s 1–3 realistic WhatsApp reply messages now.`,
        ].filter(Boolean).join('\n\n');

        const raw = await callLLM(sys, user, 480, {
            subsystem: 'whatsapp',
            structuralOoc: true,
            preferPresetSandwich: true,
            strictJson: true,
            includeRecentChat: false,
            continuationPrefill: '{"messages": [{"sender": "',
        });
        const obj = cleanJsonBlock(raw);
        const list = Array.isArray(obj?.messages) ? obj.messages : (Array.isArray(obj) ? obj : []);
        return list.slice(0, 3).map((m) => ({
            ...m,
            senderId: responder.senderId,
            sender: responder.name,
            senderName: responder.name,
            isChar: responder.isChar,
            isUser: responder.isUser,
            dayLabel: 'TODAY',
            timeLabel: formatWaClock(Date.now()),
        }));
    }

    // Group Chat: user pretended to be Her, You, or any group member -> 1–3 OTHER group members reply live!
    const otherMembers = members.filter((m) => {
        if (senderIsChar && m.isChar) return false;
        if (senderIsUser && m.isUser) return false;
        if (sentMsg?.senderId && m.id === sentMsg.senderId) return false;
        if (m.name.toLowerCase() === senderName.toLowerCase()) return false;
        return true;
    });
    if (!otherMembers.length) return [];

    const otherRoster = otherMembers
        .map((m) => `- ${m.name} (${m.isChar ? 'Phone Owner / Main Character' : (m.isUser ? 'You' : (m.role || 'Member'))})${m.personality ? `: ${m.personality}` : ''}`)
        .join('\n');

    const sys = `You are replying live as the OTHER members of the WhatsApp Group "${liveChat.name}" right after ${senderName} just sent a message.
Follow the active Chat Completion Preset above as #1 authority.
Return ONLY valid JSON:
{
  "messages": [
    {"sender": "Exact Other Member Name", "isChar": false, "isUser": false, "text": "natural reply bubble", "sticker": null, "voiceNote": null}
  ]
}
RULES:
- Write 1 to 3 quick, natural live WhatsApp group reply bubbles from ONLY the eligible OTHER members listed below (NEVER write a message as ${senderName} — they just spoke!).
- React directly to what ${senderName} just sent ("${latestTxt.slice(0, 140)}") with real group chemistry, teasing, gossip, blunt reactions, or split texts — zero essays or asterisks.
- If Malaysian Malay/English/Manglish fits, use natural mobile shorthand ("kt", "xde", "mmg", "mcm", "je", "ni", "tu", "weh", "jap") — zero textbook Malay or "lah/leh/lor" spam.
- ${buildWaStickerCatalogHint()}
- ${isFamily ? 'Family kinship terms are OK where they fit.' : `Reserve private kinship terms like "Maklang" strictly for speaking to ${userInfo.name} — non-family members should use ${info.name}'s everyday/public name.`}`;

    const user = [
        contextText,
        `Group: ${liveChat.name}${liveChat.description ? ` — ${liveChat.description}` : ''}`,
        `Eligible Responders (ONLY these members may reply now — DO NOT reply as ${senderName}):\n${otherRoster}`,
        `Recent Group Messages:\n${transcript}`,
        `${senderName} just sent: ${latestTxt}`,
        `Write 1–3 realistic live reply messages from the other group members now.`,
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, 560, {
        subsystem: 'whatsapp',
        structuralOoc: true,
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"messages": [{"sender": "',
    });
    const obj = cleanJsonBlock(raw);
    const list = Array.isArray(obj?.messages) ? obj.messages : (Array.isArray(obj) ? obj : []);
    return list
        .slice(0, 3)
        .filter((m) => String(m?.sender || m?.senderName || '').trim().toLowerCase() !== senderName.toLowerCase())
        .map((m) => ({
            ...m,
            dayLabel: 'TODAY',
            timeLabel: formatWaClock(Date.now()),
        }));
}

async function triggerWaDmAutoReply(ig = state.igCache, chat, userSentMsg, info = getCharInfo(), userInfo = getUserInfo()) {
    const liveChat = resolveLiveWaChat(ig, chat);
    if (!liveChat) return [];
    const sent = userSentMsg && typeof userSentMsg === 'object'
        ? { isUser: !userSentMsg.isChar, senderName: userSentMsg.senderName || userInfo.name, ...userSentMsg }
        : { text: String(userSentMsg || ''), isChar: false, isUser: true, senderName: userInfo.name };
    return triggerWaLiveReply(ig, liveChat, sent, info, userInfo);
}

async function rewriteWaMessagesWithLLM(ig = state.igCache, chatOrId, targetMsgIds = [], instruction = '') {
    const startChat = resolveLiveWaChat(ig, chatOrId);
    if (!startChat) throw new Error('No WhatsApp chat selected.');
    const rawIds = Array.isArray(targetMsgIds) ? targetMsgIds : [targetMsgIds];
    const idSet = new Set(rawIds.map((x) => String(x || '').trim()).filter(Boolean));
    if (!idSet.size) throw new Error('Select at least one message to rewrite.');

    const allMsgs = Array.isArray(startChat.messages) ? startChat.messages : [];
    const targetIndices = [];
    allMsgs.forEach((m, idx) => {
        if (idSet.has(m.id)) targetIndices.push(idx);
    });
    if (!targetIndices.length) throw new Error('Selected message(s) could not be found in this chat.');

    const firstIdx = Math.max(0, targetIndices[0] - 4);
    const lastIdx = Math.min(allMsgs.length - 1, targetIndices[targetIndices.length - 1] + 3);
    const windowSlice = allMsgs.slice(firstIdx, lastIdx + 1);
    const selectedOrder = targetIndices.map((idx) => allMsgs[idx]);

    const { info, userInfo, contextText } = buildWaWorldContextBlock(ig, startChat);
    const roster = buildWaChatRosterSummary(startChat);
    const dir = String(instruction || '').trim();

    const transcriptWindow = windowSlice.map((m) => {
        const body = [m.text, m.sticker ? formatWaStickerPreview(m.sticker) : '', m.voiceNote?.transcript ? `[Voice note: ${m.voiceNote.transcript}]` : ''].filter(Boolean).join(' ');
        const tag = idSet.has(m.id) ? `[REWRITE id="${m.id}"]` : '[KEEP CONTEXT]';
        return `${tag} [${m.dayLabel} ${m.timeLabel}] ${m.senderName}: ${body}`;
    }).join('\n');

    const sys = `You are surgically rewriting ${selectedOrder.length === 1 ? 'ONE specific WhatsApp message' : `${selectedOrder.length} selected WhatsApp messages`} inside "${startChat.name}" on ${info.name}'s phone so ${selectedOrder.length === 1 ? 'it feels' : 'they feel'} genuinely relevant, natural, and lively in context.
Follow the active Chat Completion Preset above as #1 authority.
Return ONLY valid JSON:
{
  "rewrites": [
    {"id": "exact_msg_id", "text": "rewritten message", "sticker": null}
  ]
}
RULES:
- Rewrite ONLY the messages marked [REWRITE id="..."] and preserve their exact "id" and original speaker's personality/voice.
- Keep surrounding [KEEP CONTEXT] messages intact — your rewrite MUST flow naturally right between the messages before and after it!
- Keep real WhatsApp mobile rhythm (short bursts, Malaysian Malay/Manglish/English shorthand when fitting, natural reactions, zero essay prose, zero asterisks, zero prompt-parroting).
- ${buildWaStickerCatalogHint()}
- Addressing rule: reserve private kinship terms like "Maklang" strictly for actual family relationships or speaking directly to ${userInfo.name}.`;

    const user = [
        contextText,
        `Chat: ${startChat.name} (${startChat.type === 'group' ? 'Group' : 'Personal DM'})${startChat.description ? ` — ${startChat.description}` : ''}`,
        `Curated Roster:\n${roster}`,
        `Conversation Window (rewrite ONLY [REWRITE] items):\n${transcriptWindow}`,
        dir
            ? `User Rewrite Direction (TRANSLATE into natural WhatsApp texting — never echo this literally):\n${dir}`
            : `Direction: Make the selected message(s) sharper, livelier, and seamlessly relevant to the surrounding conversation and current RP timeline.`,
        `Return JSON with exactly ${selectedOrder.length} item(s) in "rewrites" matching these exact IDs: ${selectedOrder.map((m) => m.id).join(', ')}.`,
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, Math.max(480, selectedOrder.length * 160), {
        subsystem: 'whatsapp',
        structuralOoc: true,
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"rewrites": [',
    });
    const obj = cleanJsonBlock(raw);
    const list = Array.isArray(obj?.rewrites)
        ? obj.rewrites
        : (Array.isArray(obj?.messages) ? obj.messages : (Array.isArray(obj) ? obj : []));
    if (!list.length) throw new Error('Model returned no rewritten messages.');

    // Re-resolve LIVE chat right before applying mutations!
    const targetChat = resolveLiveWaChat(ig, startChat.id) || startChat;
    const customStickers = Array.isArray(ig?.whatsapp?.customStickers) ? ig.whatsapp.customStickers : [];
    const isFamily = isWaFamilyGroup(targetChat);
    const publicName = resolvePublicCharName(null, { name: info.name });
    const updatedIds = [];

    // Match by exact ID first, falling back to positional order if count matches
    selectedOrder.forEach((origMsg, idx) => {
        const liveMsg = targetChat.messages.find((m) => m.id === origMsg.id);
        if (!liveMsg) return;
        const item = list.find((r) => String(r?.id || '').trim() === liveMsg.id)
            || (list.length === selectedOrder.length ? list[idx] : null);
        if (!item) return;

        let nextText = String(item.text ?? item.message ?? item.content ?? '').trim();
        const hasStickerField = Object.prototype.hasOwnProperty.call(item, 'sticker') || Object.prototype.hasOwnProperty.call(item, 'stickerId');
        const nextSticker = hasStickerField
            ? normalizeWaSticker(item.sticker || item.stickerId, customStickers)
            : liveMsg.sticker;

        if (!nextText && !nextSticker && !liveMsg.imageDataUrl && !liveMsg.imageUrl && !liveMsg.voiceNote) return;

        if (nextText) {
            if (!liveMsg.isChar && !targetChat.isUserDm && !isFamily) {
                nextText = sanitizeStrangerKinship(nextText, { isChar: false, isTalkingToUser: false, publicName });
            } else if (liveMsg.isChar && targetChat.type === 'group' && !isFamily && !liveMsg.isUser) {
                nextText = sanitizeStrangerKinship(nextText, { isChar: true, isTalkingToUser: false, publicName });
            }
        }
        liveMsg.text = nextText.slice(0, 1200);
        if (hasStickerField) liveMsg.sticker = nextSticker;
        updatedIds.push(liveMsg.id);
    });

    if (!updatedIds.length) throw new Error('Could not match rewritten messages to selected IDs.');
    return { chat: targetChat, updatedCount: updatedIds.length, updatedIds };
}

async function generatePrivateNoteWithLLM(ig = state.igCache, direction = '') {
    const info = getCharInfo();
    const userInfo = getUserInfo();
    const settings = getSettings();
    const loreCtx = getCharacterLoreContext(2400);
    const plotSnippet = buildPlotContextSnippet(ig);
    const chatSnippet = getLastChatSnippet(6, 1200);
    const waSnippet = (Array.isArray(ig?.whatsapp?.chats) ? ig.whatsapp.chats : [])
        .slice(0, 3)
        .map((c) => {
            const last = c.messages?.[c.messages.length - 1];
            return last ? `${c.name}: ${last.senderName}: ${String(last.text || '[voice/photo]').slice(0, 100)}` : '';
        })
        .filter(Boolean)
        .join('\n');
    const igPostSnippet = (Array.isArray(ig?.posts) ? ig.posts : [])
        .slice(0, 2)
        .map((p) => {
            const lastC = p.comments?.[p.comments.length - 1];
            return `"${String(p.caption || '').slice(0, 80)}"${lastC ? ` (latest comment @${lastC.author}: ${String(lastC.text || '').slice(0, 80)})` : ''}`;
        })
        .join('\n');
    const existingNotes = sortNotesList(ig?.notes).slice(0, 3).map((n) => `- ${n.title}: ${n.body.slice(0, 90)}`).join('\n');
    const naturalGuide = getNaturalProseGuide(settings);

    const sys = `Write ONE raw, private, unfiltered note inside ${info.name}'s secret Notes app — thoughts, confessions, suspicions, petty venting, or unspoken feelings she would NEVER say out loud.
Follow the active Chat Completion Preset above as #1 authority.
Return ONLY valid JSON:
{"title": "Short 2-6 word memo header", "mood": "1-2 word private mood", "body": "3-6 raw personal sentences or fragmented late-night thoughts"}
RULES:
- First-person private phone memo voice — messy, guarded, candid, self-honest, never polished essay prose or poetic AI clichés.
- Ground it in concrete recent events across her RP chat, WhatsApp messages, CharGram comments, or active plot pressure.
- If her world uses Malaysian Malay / English / Manglish, use natural inner-monologue code-switching and consistent personal voice — zero textbook Malay or caricature "lah/leh/lor" spam.${naturalGuide ? `\n${naturalGuide}` : ''}`;

    const user = [
        loreCtx ? `Character Card & Lorebook:\n${loreCtx}` : '',
        `User Persona: ${userInfo.name}`,
        plotSnippet ? `Active Plot Pressure:\n${plotSnippet}` : '',
        chatSnippet ? `Recent RP Chat:\n${chatSnippet}` : '',
        waSnippet ? `Recent WhatsApp Activity:\n${waSnippet}` : '',
        igPostSnippet ? `Recent CharGram Posts/Comments:\n${igPostSnippet}` : '',
        existingNotes ? `Recent Existing Private Notes (avoid repeating):\n${existingNotes}` : '',
        direction ? `Author / Focus Prompt (embody naturally without quoting literally):\n${direction}` : '',
        `Write ${info.name}'s raw private note now.`,
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, 420, {
        subsystem: 'charGram',
        structuralOoc: true,
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"title": "',
    });
    const obj = cleanJsonBlock(raw);
    const body = String(obj?.body || obj?.text || '').trim();
    if (!body) throw new Error('Model returned an empty private note.');
    const now = Date.now();
    return normalizeNoteEntry({
        id: uid('note'),
        title: String(obj?.title || 'Late Night Thought').trim(),
        mood: String(obj?.mood || '').trim(),
        body,
        pinned: false,
        source: 'ai',
        createdAt: now,
        updatedAt: now,
    });
}

async function generateLorebookEntriesWithLLM(ig = state.igCache, options = {}) {
    const info = getCharInfo();
    const userInfo = getUserInfo();
    const settings = getSettings();
    const count = Math.max(1, Math.min(12, Math.round(Number(options.count) || 5)));
    const customKnowledge = String(options.customKnowledge || '').trim();
    const focusHint = String(options.focusHint || '').trim();
    const sources = {
        chat: options.sources?.chat !== false,
        card: options.sources?.card !== false,
        whatsapp: options.sources?.whatsapp !== false,
        ig: options.sources?.ig !== false,
        plot: options.sources?.plot !== false,
        notes: options.sources?.notes !== false,
    };

    const contextBlocks = [];
    if (sources.card) {
        const loreCtx = getCharacterLoreContext(1800, { hideSpoilers: false });
        if (loreCtx) contextBlocks.push(`Character Card & Existing Lore:\n${loreCtx}`);
    }
    if (sources.chat) {
        const chatSnippet = getLastChatSnippet(10, 2200);
        if (chatSnippet) contextBlocks.push(`Recent RP Chat Context:\n${chatSnippet}`);
    }
    if (sources.plot && ig?.plot) {
        const plotSnippet = buildPlotContextSnippet(ig);
        if (plotSnippet) contextBlocks.push(`Active Story Plot:\n${plotSnippet}`);
    }
    if (sources.whatsapp && Array.isArray(ig?.whatsapp?.chats) && ig.whatsapp.chats.length) {
        const waLines = ig.whatsapp.chats.slice(0, 5).map((c) => {
            const memNames = (c.members || []).filter((m) => !m.isChar).map((m) => `${m.name}${m.role ? ` (${m.role})` : ''}`).join(', ');
            const tail = (c.messages || []).slice(-3).map((m) => `${m.senderName}: ${String(m.text || '').slice(0, 90)}`).join(' | ');
            return `- ${c.name} [${memNames}]: ${tail}`;
        }).filter(Boolean).join('\n');
        if (waLines) contextBlocks.push(`WhatsApp Chats & Contacts:\n${waLines}`);
    }
    if (sources.ig && Array.isArray(ig?.posts) && ig.posts.length) {
        const igLines = ig.posts.slice(0, 4).map((p) =>
            `- Post "${String(p.caption || '').slice(0, 90)}"${p.location ? ` @ ${p.location}` : ''}`,
        ).join('\n');
        if (igLines) contextBlocks.push(`CharGram Feed Highlights:\n${igLines}`);
    }
    if (sources.notes && Array.isArray(ig?.notes) && ig.notes.length) {
        const noteLines = sortNotesList(ig.notes).slice(0, 4).map((n) => `- ${n.title}: ${n.body.slice(0, 120)}`).join('\n');
        if (noteLines) contextBlocks.push(`Her Private Notes:\n${noteLines}`);
    }

    const existingTitles = normalizeLorebookList(ig?.lorebook).map((e) => e.title);
    if (!contextBlocks.length && !customKnowledge) {
        throw new Error('Add your own custom knowledge or select at least one active context source first.');
    }

    const sys = `You are a precision SillyTavern / TauriTavern Lorebook Architect creating token-efficient, keyword-triggered World Info entries for ${info.name}'s world (interacting with ${userInfo.name}).
Follow the active Chat Completion Preset above as #1 authority for tone, culture, dialect, and canon consistency.
Return ONLY valid JSON:
{
  "entries": [
    {
      "title": "Concise Entry Title",
      "category": "Character | Relationship | Location | Backstory | Rule / Fact | Secret",
      "keys": ["trigger1", "trigger2", "malay_or_nickname_variant"],
      "secondaryKeys": [],
      "content": "Dense, concrete, prose-friendly canon facts in 1–3 crisp sentences (140–320 chars). Zero fluff, zero meta-instructions.",
      "constant": false,
      "spoiler": false
    }
  ]
}
STRICT DESIGN RULES FOR TOKEN EFFICIENCY & PROSE INTELLIGENCE:
- Generate ${count} atomic, laser-focused entries — ONE distinct person, place, boundary, inside joke, secret, or world rule per card.
- EVERY detail in USER-INJECTED KNOWLEDGE below is HIGHEST PRIORITY canon: faithfully turn it into structured, triggerable entries without losing specifics!
- Keep "constant": false on almost all entries so they ONLY load when triggered (never bloat unrelated small chats!). Set "constant": true ONLY if a fact is an absolute core rule needed on every turn.
- Give each entry 3–8 realistic lowercase trigger "keys" (names, nicknames, locations, Malay + English synonyms) so selective recall fires reliably when mentioned.
- Set "spoiler": true ONLY for unrevealed secrets/twists that should stay hidden until revealed or pinned.
- Keep each "content" concrete, specific, and under 320 characters so it sharpens prose instead of diluting attention.
- Do NOT duplicate existing lorebook titles listed below.`;

    const user = [
        customKnowledge ? `USER-INJECTED CUSTOM KNOWLEDGE (HIGHEST PRIORITY — faithfully structure ALL of this into Lorebook entries):\n${customKnowledge}` : '',
        focusHint ? `Focus / Angle Requested:\n${focusHint}` : '',
        contextBlocks.join('\n\n'),
        existingTitles.length ? `Existing Smart Lorebook Entries (DO NOT duplicate):\n- ${existingTitles.slice(0, 20).join('\n- ')}` : '',
        `Generate ${count} crisp, keyword-triggered Lorebook entries in JSON now.`,
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, Math.max(950, count * 210), {
        subsystem: 'plotDirector',
        structuralOoc: true,
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"entries": [',
    });
    const obj = cleanJsonBlock(raw);
    const list = Array.isArray(obj?.entries) ? obj.entries : (Array.isArray(obj) ? obj : []);
    if (!list.length) throw new Error('Model returned no Lorebook entries — try again or add more context.');

    const stamped = list.slice(0, 12).map((e, i) => normalizeLorebookEntry({
        ...e,
        id: uid('lore'),
        source: customKnowledge ? 'custom+ai' : 'ai',
        enabled: true,
    }, i)).filter((e) => e.content);
    if (!stamped.length) throw new Error('Generated Lorebook entries had empty content.');

    const merged = mergeLorebookEntries(ig?.lorebook, stamped);
    if (ig && typeof ig === 'object') {
        ig.lorebook = merged.entries;
    }
    return {
        entries: stamped,
        allEntries: merged.entries,
        addedCount: merged.addedCount,
        updatedCount: merged.updatedCount,
    };
}

function syncFloatingPhonePill(ig = state.igCache) {
    if (typeof document === 'undefined' || !document.body) return;
    const settings = getSettings();
    const existing = document.getElementById('crp-phone-pill');
    const overlayOpen = Boolean(document.getElementById('crp-ig-backdrop'));
    if (settings.showFloatingPhonePill === false || overlayOpen) {
        if (existing) existing.remove();
        return;
    }

    const waUnread = ig ? getWaUnreadTotal(ig.whatsapp) : 0;
    const plotStats = ig?.plot ? computePlotStats(ig.plot) : { total: 0, overallPercent: 0 };
    const info = getCharInfo();

    let pill = existing;
    if (!pill) {
        pill = document.createElement('button');
        pill.id = 'crp-phone-pill';
        pill.type = 'button';
        pill.className = 'crp-phone-pill';
        pill.addEventListener('click', () => {
            state.phoneHasNewActivity = false;
            const targetTab = waUnread > 0 ? 'whatsapp' : 'feed';
            openInstagramApp(targetTab);
        });
        document.body.appendChild(pill);
    }

    const hasPulse = Boolean(state.phoneHasNewActivity || waUnread > 0);
    pill.classList.toggle('has-pulse', hasPulse);
    pill.title = `${info.name}'s Phone — Tap to open`;
    pill.innerHTML = `
        <span class="crp-pill-dot ${hasPulse ? 'active' : ''}"></span>
        <span class="crp-pill-label"><i class="fa-solid fa-mobile-screen-button"></i> Phone</span>
        ${waUnread > 0 ? `<span class="crp-pill-badge wa"><i class="fa-brands fa-whatsapp"></i> ${waUnread > 99 ? '99+' : waUnread}</span>` : ''}
        ${plotStats.total > 0 ? `<span class="crp-pill-badge plot">${plotStats.overallPercent}%</span>` : ''}
    `;
}

function pushPhoneNotification({ title = 'Phone Update', body = '', tab = 'feed', chatId = '' } = {}) {
    if (typeof document === 'undefined' || !document.body) return;
    state.phoneHasNewActivity = true;
    try { syncFloatingPhonePill(state.igCache); } catch (_) {}

    if (state.phoneBannerTimer) {
        clearTimeout(state.phoneBannerTimer);
        state.phoneBannerTimer = null;
    }
    document.getElementById('crp-phone-notif')?.remove();

    const banner = document.createElement('div');
    banner.id = 'crp-phone-notif';
    banner.className = 'crp-phone-notif';
    const iconHtml = tab === 'whatsapp'
        ? `<span class="crp-notif-ico wa"><i class="fa-brands fa-whatsapp"></i></span>`
        : tab === 'plot'
            ? `<span class="crp-notif-ico plot"><i class="fa-solid fa-route"></i></span>`
            : tab === 'notes'
                ? `<span class="crp-notif-ico notes"><i class="fa-solid fa-note-sticky"></i></span>`
                : `<span class="crp-notif-ico ig"><i class="fa-brands fa-instagram"></i></span>`;

    banner.innerHTML = `
        ${iconHtml}
        <div class="crp-notif-body">
            <div class="crp-notif-title">${escHtml(title)}</div>
            ${body ? `<div class="crp-notif-text">${escHtml(String(body).slice(0, 110))}</div>` : ''}
        </div>
        <button type="button" class="crp-btn crp-btn-sm crp-notif-open">Open</button>
        <button type="button" class="crp-ig-icon-btn crp-notif-close" title="Dismiss">&times;</button>
    `;

    banner.querySelector('.crp-notif-open')?.addEventListener('click', () => {
        if (state.phoneBannerTimer) clearTimeout(state.phoneBannerTimer);
        state.phoneHasNewActivity = false;
        if (chatId) state.waActiveChatId = chatId;
        banner.remove();
        openInstagramApp(tab || 'feed');
    });
    banner.querySelector('.crp-notif-close')?.addEventListener('click', () => {
        if (state.phoneBannerTimer) clearTimeout(state.phoneBannerTimer);
        banner.remove();
    });

    document.body.appendChild(banner);
    state.phoneBannerTimer = setTimeout(() => {
        state.phoneBannerTimer = null;
        banner.remove();
    }, 6500);
}

async function generateCaptionForScene(sceneIdea = '', format = 'post', imageDataUrl = '') {
    const info = getCharInfo();
    const userInfo = getUserInfo();
    const settings = getSettings();
    const budget = getTokenBudget(settings);
    const captionStyle = settings.captionStyle === 'prose' ? 'prose' : 'story';
    const trimmedIdea = String(sceneIdea || '').trim();
    const hasImage = Boolean(imageDataUrl && String(imageDataUrl).startsWith('data:image/') && settings.useVisionCaptioning !== false);
    const loreCtx = buildCanonicalTimelineContext(state.igCache, {
        loreMax: budget.loreMax,
        includeRecentChat: !(trimmedIdea || hasImage),
        chatMsgs: Math.min(3, budget.chatMsgs),
        chatChars: budget.chatChars,
        publicSafe: true,
        includeUserPersona: false,
        includeCrossAppMemory: true,
    });
    const customGuide = String(settings.customPromptGuide || '').trim();
    const igVoiceGuide = getCompactIgVoiceGuide(settings, 'caption');

    const captionLengthHint = captionStyle === 'prose'
        ? `3–5 evocative, natural sentences in ${info.name}'s authentic voice (no purple prose or AI clichés)`
        : `1–2 sharp, witty or candid real-human Instagram sentences in ${info.name}'s authentic voice (0–2 natural hashtags max)`;

    const sys = `Write ONE authentic, engaging Instagram ${format === 'story' ? 'story' : 'post'} caption for ${info.name}.
- Length: ${captionLengthHint}.
- MUST genuinely reflect ${info.name}'s actual job/occupation, work life, personality traits, synced memory/mood, and persona from her Character Card & Lorebooks.${hasImage ? '\n- LOOK DIRECTLY AT THE ATTACHED PHOTO and anchor the caption to real concrete details visible in the image (outfit, setting, lighting, props, mood, and unspoken subtext).' : ''}
- Make it feel alive and characterful — dry humor, subtle flex, candid exhaustion, cheeky teasing, or quiet moodiness fitting the shot — ZERO generic influencer clichés ("Living my best life", "Good vibes only", "Blessed") and ZERO forcing ${userInfo.name} or unrelated RP spoilers into a standalone public post.
- ${buildAudienceAddressingRule({ audience: 'public', charName: info.name, userName: userInfo.name })}
- Follow the active preset's language, dialect, tone, and writing style as #1 priority.${igVoiceGuide ? `\n${igVoiceGuide}` : ''}
- Output ONLY the caption text (no quotes, no JSON, no preamble).`;

    const user = [
        loreCtx ? `Character Card, Memory & Timeline:\n${loreCtx}` : '',
        customGuide ? `Custom Extension Design & Style Guide:\n${customGuide}` : '',
        trimmedIdea ? `Photo / Scene being posted:\n${trimmedIdea}` : '',
        hasImage ? 'Inspect the attached photo directly and write a realistic Instagram caption reacting to what is actually in the photo.' : '',
        `Write ${info.name}'s public Instagram caption now.`,
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, captionStyle === 'prose' ? 360 : 220, {
        subsystem: 'charGram',
        preferPresetSandwich: true,
        strictJson: false,
        includeRecentChat: false,
        imageDataUrl: hasImage ? imageDataUrl : '',
    });
    const cleaned = stripReasoningBlocks(raw).replace(/^["'`]+|["'`]+$/g, '').trim();
    return sanitizeStrangerKinship(cleaned, { isChar: true, isTalkingToUser: false });
}

async function generateStatusNoteWithGemma() {
    const info = getCharInfo();
    const userInfo = getUserInfo();
    const settings = getSettings();
    const budget = getTokenBudget(settings);
    const loreCtx = buildCanonicalTimelineContext(state.igCache, {
        loreMax: Math.min(1200, budget.loreMax),
        includeRecentChat: true,
        chatMsgs: Math.min(3, budget.chatMsgs),
        chatChars: Math.min(500, budget.chatChars),
        publicSafe: true,
        includeUserPersona: false,
        includeCrossAppMemory: true,
    });
    const customGuide = String(settings.customPromptGuide || '').trim();
    const sys = `Write a short, candid Instagram Note status bubble for ${info.name} (max 55 characters, 0-1 emoji) reflecting her real job/shift, current mood, synced phone memory, and persona — sound like a real person tossing a quick casual thought onto IG Notes (never generic clichés or stiff AI prose). Follow the active preset's voice, language, and style as #1 priority. ${buildAudienceAddressingRule({ audience: 'public', charName: info.name, userName: userInfo.name })} Output ONLY the note text, no quotes.`;
    const user = [
        loreCtx ? `Character Job, Persona, Memory & Timeline:\n${loreCtx}` : '',
        customGuide ? `Style & Vibe Direction:\n${customGuide}` : '',
        `Write ${info.name}'s short candid IG Note status bubble now.`,
    ].filter(Boolean).join('\n\n');
    const raw = await callLLM(sys, user, 80, { subsystem: 'charGram', preferPresetSandwich: true, strictJson: false, includeRecentChat: false });
    const cleaned = stripReasoningBlocks(raw).replace(/^["'`]+|["'`]+$/g, '').trim();
    return sanitizeStrangerKinship(cleaned, { isChar: true, isTalkingToUser: false }).slice(0, 60);
}

async function generateBioWithGemma() {
    const info = getCharInfo();
    const userInfo = getUserInfo();
    const settings = getSettings();
    const budget = getTokenBudget(settings);
    const loreCtx = buildCanonicalTimelineContext(state.igCache, {
        loreMax: Math.min(1300, budget.loreMax),
        includeRecentChat: false,
        publicSafe: true,
        includeUserPersona: false,
        includeCrossAppMemory: true,
    });
    const customGuide = String(settings.customPromptGuide || '').trim();
    const sys = `Write an authentic Instagram bio for ${info.name} (1-2 short lines, max 120 chars) reflecting her real job/occupation, personality, current life chapter, and vibe — realistic human IG bio, zero generic filler. Follow the active preset's voice, language, and style as #1 priority. ${buildAudienceAddressingRule({ audience: 'public', charName: info.name, userName: userInfo.name })} Output ONLY the bio text.`;
    const user = [
        `Character: ${info.name}`,
        loreCtx,
        customGuide ? `Style & Vibe Direction:\n${customGuide}` : '',
    ].filter(Boolean).join('\n\n');
    const raw = await callLLM(sys, user, 120, { subsystem: 'charGram', preferPresetSandwich: true, strictJson: false, includeRecentChat: false });
    const cleaned = stripReasoningBlocks(raw).replace(/^["'`]+|["'`]+$/g, '').trim();
    return sanitizeStrangerKinship(cleaned, { isChar: true, isTalkingToUser: false }).slice(0, 150);
}

function isCommentByChar(comment, igProfile, charInfo = getCharInfo()) {
    if (!comment) return false;
    if (comment.isChar === true) return true;
    const auth = String(comment.author || '').trim().replace(/^@/, '').toLowerCase();
    const handles = [
        igProfile?.handle,
        igProfile?.displayName,
        charInfo?.handle,
        charInfo?.name,
    ].filter(Boolean).map((h) => String(h).trim().replace(/^@/, '').toLowerCase());
    return handles.includes(auth);
}

function isCommentEchoingDirection(commentText, direction) {
    const normalize = (str) => String(str || '')
        .toLowerCase()
        .replace(/@[a-z0-9._-]+/gi, ' ')
        .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const normDir = normalize(direction);
    const normComment = normalize(commentText);
    if (!normDir || !normComment) return false;

    const dirWords = normDir.split(' ').filter(Boolean);
    const commentWords = normComment.split(' ').filter(Boolean);
    if (dirWords.length < 3 && normDir.length < 14) return false;

    // 1. Direct literal substring inclusion of the direction inside the comment (or vice versa)
    if (normDir.length >= 14 && normComment.includes(normDir)) return true;
    if (normComment.length >= 14 && normDir.includes(normComment)) return true;

    // 2. Copied 4-word exact consecutive phrase from the user's direction
    if (dirWords.length >= 4 && commentWords.length >= 4) {
        for (let i = 0; i <= dirWords.length - 4; i++) {
            const quad = dirWords.slice(i, i + 4).join(' ');
            if (quad.length >= 14 && normComment.includes(quad)) return true;
        }
    }

    // 3. High content-word overlap ratio (catches slight paraphrases that still parrot the prompt)
    const stop = new Set([
        'a', 'an', 'the', 'to', 'of', 'on', 'in', 'at', 'by', 'for', 'with', 'about', 'from', 'into',
        'is', 'are', 'was', 'were', 'be', 'been', 'being', 'am', 'do', 'does', 'did', 'that', 'this',
        'it', 'its', 'her', 'she', 'his', 'he', 'they', 'them', 'their', 'my', 'your', 'our', 'me', 'you',
        'and', 'or', 'but', 'so', 'if', 'as', 'very', 'just', 'like', 'all', 'some', 'more', 'really',
        'make', 'write', 'comment', 'comments', 'commenting', 'people', 'guys', 'followers', 'someone', 'everyone',
        'yang', 'dan', 'di', 'ke', 'ni', 'tu', 'je', 'lah', 'kat', 'nak', 'ada', 'dia',
    ]);
    const dirContent = [...new Set(dirWords.filter((w) => w.length >= 3 && !stop.has(w)))];
    const commentContent = [...new Set(commentWords.filter((w) => w.length >= 3 && !stop.has(w)))];
    if (dirContent.length < 3 || commentContent.length < 2) return false;

    const dirSet = new Set(dirContent);
    let overlap = 0;
    for (const w of commentContent) {
        if (dirSet.has(w)) overlap++;
    }
    const dirCoverage = overlap / dirContent.length;
    const commentCoverage = overlap / commentContent.length;
    return overlap >= 3 && (dirCoverage >= 0.65 || commentCoverage >= 0.72);
}

const CHAR_REPLY_MODES = [
    { id: 'auto', label: '🤖 AI', title: 'Let the AI inside TauriTavern decide how she naturally reacts (argue, compliment, seduce, friend banter, or cold dismissal)' },
    { id: 'argue', label: '🔥 Argue', title: 'Sharp, heated, defensive clapback pushing back hard' },
    { id: 'compliment', label: '💖 Compliment', title: 'Warm, genuine appreciation or compliment back (natural, zero bot praise)' },
    { id: 'seduce', label: '💋 Seduce', title: 'Bold, teasing, sultry/seductive reply raising tension' },
    { id: 'friend', label: '👯 Friend', title: 'Casual, playful IRL friend/bestie banter' },
    { id: 'cold', label: '🧊 Cold', title: 'Short, icy, unbothered dismissal' },
];

function normalizeDynamicReplyButtons(rawList, maxButtons = 4) {
    const arr = Array.isArray(rawList) ? rawList : [];
    const seen = new Set();
    const out = [];
    const limit = Math.max(1, Math.min(6, Number(maxButtons) || 4));
    for (const item of arr) {
        if (out.length >= limit) break;
        const isStr = typeof item === 'string';
        const rawEmoji = isStr ? '' : String(item?.emoji || '').trim();
        const rawLabel = isStr
            ? String(item).trim()
            : String(item?.label || item?.button || item?.title || item?.action || '').trim();
        const cleanLabel = rawLabel.replace(/^["'`•\-*\s]+|["'`\s]+$/g, '').replace(/\s+/g, ' ').trim();
        if (!cleanLabel || cleanLabel.length < 2) continue;
        const combinedLabel = (rawEmoji && !cleanLabel.startsWith(rawEmoji))
            ? `${rawEmoji} ${cleanLabel}`.trim()
            : cleanLabel;
        const finalLabel = combinedLabel.slice(0, 38).trim();
        const dedupeKey = finalLabel.replace(/^[^\p{L}\p{N}]+/u, '').toLowerCase();
        if (!dedupeKey || seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        const rawIntent = isStr
            ? cleanLabel
            : String(item?.intent || item?.directive || item?.angle || item?.hint || cleanLabel).trim();
        const finalIntent = rawIntent.replace(/^["'`]+|["'`]+$/g, '').replace(/\s+/g, ' ').trim().slice(0, 220) || finalLabel;
        out.push({
            id: (item && !isStr && item.id) ? String(item.id) : uid('dyn'),
            label: finalLabel,
            intent: finalIntent,
        });
    }
    return out;
}

function buildReplyToneDirective(replyTone = 'auto', charName = 'Character', customAction = null) {
    const actionObj = customAction && typeof customAction === 'object'
        ? customAction
        : (replyTone && typeof replyTone === 'object' ? replyTone : null);
    if (actionObj && (actionObj.label || actionObj.intent)) {
        const lbl = String(actionObj.label || 'Custom AI Action').trim();
        const intent = String(actionObj.intent || lbl).trim();
        return `DYNAMIC AI-GENERATED REPLY ACTION — "${lbl}" (MANDATORY): ${charName} MUST execute this exact contextual reaction angle with creative flair, sharp wit, and memorable phrasing: ${intent} Ground it in her real personality, current mood, synced memory, and the active preset — NEVER quote or parrot the button label literally, and NEVER settle for a flat 3-word cliché.`;
    }
    if (typeof customAction === 'string' && customAction.trim()) {
        const customTxt = customAction.trim();
        return `DYNAMIC AI-GENERATED REPLY ACTION (MANDATORY): ${charName} MUST execute this exact contextual reaction angle with creative flair, sharp wit, and memorable phrasing: ${customTxt} Ground it in her real personality, current mood, synced memory, and the active preset — NEVER quote or parrot the button label literally.`;
    }
    const mode = String(replyTone || 'auto').trim().toLowerCase();
    if (mode === 'argue') {
        return `SELECTED REPLY TONE — ARGUE (MANDATORY): ${charName} fires back with creative, razor-sharp, biting wit — dismantling their nerve/hypocrisy with an unexpected roast, clever comeback, or petty zinger instead of a plain generic insult.`;
    }
    if (mode === 'compliment') {
        return `SELECTED REPLY TONE — COMPLIMENT (MANDATORY): ${charName} responds warmly with a vivid, clever, genuinely personal compliment or playful appreciation back — grounded in her actual voice (NO robotic "thank you so much!" or cheesy bot praise).`;
    }
    if (mode === 'seduce') {
        return `SELECTED REPLY TONE — SEDUCE (MANDATORY): ${charName} replies with bold, magnetic, slyly mischievous teasing — dropping layered subtext, confident double-entendre, or playful tension that hooks the commenter while staying true to her persona and the active preset.`;
    }
    if (mode === 'friend') {
        return `SELECTED REPLY TONE — FRIEND (MANDATORY): ${charName} talks like a close IRL friend/bestie — witty inside-joke banter, chaotic teasing, wry humor, completely natural and unguarded.`;
    }
    if (mode === 'cold') {
        return `SELECTED REPLY TONE — COLD (MANDATORY): ${charName} delivers an effortlessly devastating, deadpan, surgical shutdown — icy, creative disdain or bored superiority (never bland filler).`;
    }
    return `AI AUTONOMOUS REPLY TONE (DECIDE FOR HER — BE CREATIVE & UNPREDICTABLE): Read the commenter's exact words, ego, and motive plus ${charName}'s persona/mood inside TauriTavern, and choose a genuinely inventive, memorable psychological move — e.g. a razor-sharp ironic roast, flipping their own audacity into a witty trap, playful deadpan humor, bold mischievous teasing, a petty genius callback to her job/photo/memory, or an effortlessly cool curveball — NEVER default to flat boring 3-word "block je / diam la" boilerplate OR fake politeness!`;
}

async function generateDynamicReplyButtonsForComment(post, targetComment, igProfile = null, opts = {}) {
    const info = getCharInfo();
    const userInfo = getUserInfo();
    const settings = getSettings();
    const budget = getTokenBudget(settings);
    const charHandle = String(igProfile?.handle || info.handle).replace(/^@/, '');
    const commenterHandle = String(targetComment?.author || 'follower').replace(/^@/, '');
    const commenterPersona = String(targetComment?.persona || '').trim();
    const isTargetUser = Boolean(targetComment?.isUser) || commenterHandle.toLowerCase() === userInfo.handle.toLowerCase();
    const count = Math.max(2, Math.min(5, Math.round(Number(opts?.count) || 3)));
    const avoidLabels = Array.isArray(opts?.avoidLabels)
        ? opts.avoidLabels.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 12)
        : [];
    const loreCtx = buildCanonicalTimelineContext(state.igCache, {
        loreMax: Math.min(1300, budget.loreMax),
        includeRecentChat: isTargetUser,
        chatMsgs: Math.min(3, budget.chatMsgs),
        chatChars: Math.min(550, budget.chatChars),
        publicSafe: !isTargetUser,
        includeUserPersona: isTargetUser,
        includeCrossAppMemory: true,
    });
    const rawVisual = (await inspectImageWithVision(post, post?.caption || '')) || extractPhotoVisualSummary(post, 320);
    const photoVisual = compactPhotoVisual(rawVisual, budget.visionReplyMax);
    const { chain } = collectCommentChainContext(post, targetComment, 8);
    const chainLines = chain.map((c) => `@${String(c.author || '').replace(/^@/, '')}: ${c.text}`).join('\n');
    const customGuide = String(settings.customPromptGuide || '').trim();

    const sys = `You invent ${count} WILDLY CREATIVE, HYPER-SPECIFIC, FUN-TO-CLICK Instagram reply action buttons for ${info.name} (@${charHandle}) reacting to ONE specific comment.
Return ONLY valid JSON:
{"buttons": [{"label": "emoji + 2-4 word punchy action", "intent": "exact 1-sentence creative tactical reply angle grounded in this comment, her wit, persona, and memory"}]}.
DYNAMIC AI BUTTON RULES (CRITICAL — MAXIMUM CREATIVITY, NEVER GENERIC PRESETS!):
- BANNED GENERIC LABELS: NEVER output stale preset buttons like "Argue", "Compliment", "Seduce", "Friend", "Cold", "Be Nice", "Be Flirty", "Ignore", or boring repetitive "Threaten block" every time.
- Every button MUST be freshly invented for THIS exact comment, THIS exact commenter (@${commenterHandle}), THIS photo, and ${info.name}'s personality & synced memory (Private Notes, WhatsApp drama, job/shift).
- Offer ${count} DRAMATICALLY DIFFERENT, CLEVER psychological moves — mix unexpected creativity:
  1) A razor-sharp ironic roast or petty genius trap twisting @${commenterHandle}'s exact words/profile/audacity against them.
  2) A mischievous mind-game, cheeky bait, playful dare, or chaotic deadpan curveball that makes the thread entertaining to read.
  3) A vividly personal or memory-laced angle (e.g. roasting him with a callback to her job/shift/caption, flexing effortlessly, or a bold loaded subtext move).
- Keep each "label" crisp, colorful & clickable (1 fitting emoji + 2–4 punchy words, <= 32 chars, e.g. "🔪 Roast his empty bio", "🎭 Play dumb to trap", "😏 Flip his ego", "☕ Flex post-shift", "🧪 Prescribe him chill").
- Follow the active preset's tone, maturity, and world rules above everything else.${avoidLabels.length ? `\n- DO NOT repeat or paraphrase any of these previous buttons — invent completely NEW options: ${avoidLabels.join(' | ')}` : ''}`;

    const user = [
        loreCtx,
        customGuide ? `Style & Vibe Direction:\n${customGuide}` : '',
        `Post caption: "${post?.caption || ''}"${post?.location ? ` · Location: "${post.location}"` : ''}`,
        photoVisual ? `What is visible in the photo:\n${photoVisual}` : '',
        chainLines ? `Comment thread context:\n${chainLines}` : '',
        `Target comment (${isTargetUser ? `from ${userInfo.name} — personal dynamic` : `from @${commenterHandle}${commenterPersona ? ` · perceived vibe: ${commenterPersona}` : ''}`}):\n@${commenterHandle}: "${targetComment?.text || ''}"`,
        `Generate ${count} brand-new, memory-aware, deeply specific AI reply action buttons for ${info.name} right now (WILDLY CREATIVE & never generic).`,
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, 360, {
        subsystem: 'charGram',
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"buttons": [{"label": "',
    });
    const obj = cleanJsonBlock(raw);
    const list = Array.isArray(obj?.buttons) ? obj.buttons : (Array.isArray(obj?.replyButtons) ? obj.replyButtons : (Array.isArray(obj?.options) ? obj.options : []));
    return normalizeDynamicReplyButtons(list, count);
}

async function generateDynamicReplyButtonsForPost(post, igProfile = null, opts = {}) {
    const info = getCharInfo();
    const settings = getSettings();
    const budget = getTokenBudget(settings);
    const charHandle = String(igProfile?.handle || info.handle).replace(/^@/, '');
    const count = Math.max(2, Math.min(5, Math.round(Number(opts?.count) || 4)));
    const avoidLabels = Array.isArray(opts?.avoidLabels)
        ? opts.avoidLabels.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 12)
        : [];
    const loreCtx = buildCanonicalTimelineContext(state.igCache, {
        loreMax: Math.min(1300, budget.loreMax),
        includeRecentChat: false,
        publicSafe: true,
        includeUserPersona: false,
        includeCrossAppMemory: true,
    });
    const rawVisual = (await inspectImageWithVision(post, post?.caption || '')) || extractPhotoVisualSummary(post, 320);
    const photoVisual = compactPhotoVisual(rawVisual, budget.visionReplyMax);
    const recentComments = (Array.isArray(post?.comments) ? post.comments : [])
        .slice(-6)
        .map((c) => `@${String(c.author || '').replace(/^@/, '')}: ${c.text}`)
        .join('\n');
    const customGuide = String(settings.customPromptGuide || '').trim();

    const sys = `You invent ${count} WILDLY CREATIVE, CONTEXT-AWARE Instagram reply action buttons for ${info.name} (@${charHandle}) responding across this post's current comment section.
Return ONLY valid JSON:
{"buttons": [{"label": "emoji + 2-4 word punchy action", "intent": "exact 1-sentence creative tactical reply angle grounded in the post's comments, her wit, persona, and memory"}]}.
DYNAMIC AI BUTTON RULES (CRITICAL — MAXIMUM CREATIVITY, NEVER GENERIC PRESETS!):
- BANNED GENERIC LABELS: NEVER output generic presets like "Argue", "Compliment", "Seduce", "Friend", or "Cold".
- Invent ${count} completely distinct, fun, surprising contextual reply moves reacting to the ACTUAL comments on this post, the photo, and ${info.name}'s persona & current memory — mix savage witty roasts, playful psychological baits, chaotic/funny deadpan curveballs, and bold unbothered flexes!
- Keep each "label" crisp & clickable (1 emoji + 2–4 punchy words, <= 32 chars).
- Follow the active preset's tone and world rules above everything else.${avoidLabels.length ? `\n- DO NOT repeat any previous buttons — invent completely NEW ones: ${avoidLabels.join(' | ')}` : ''}`;

    const user = [
        loreCtx,
        customGuide ? `Style & Vibe Direction:\n${customGuide}` : '',
        `Post caption: "${post?.caption || ''}"${post?.location ? ` · Location: "${post.location}"` : ''}`,
        photoVisual ? `What is visible in the photo:\n${photoVisual}` : '',
        recentComments ? `Current comments on this post:\n${recentComments}` : '(No comments yet — invent fresh creative reply stances tailored to the photo, caption, and her current mood/memory.)',
        `Generate ${count} brand-new, memory-aware AI reply buttons for ${info.name} on this post right now (WILDLY CREATIVE & never generic).`,
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, 400, {
        subsystem: 'charGram',
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"buttons": [{"label": "',
    });
    const obj = cleanJsonBlock(raw);
    const list = Array.isArray(obj?.buttons) ? obj.buttons : (Array.isArray(obj?.replyButtons) ? obj.replyButtons : (Array.isArray(obj?.options) ? obj.options : []));
    return normalizeDynamicReplyButtons(list, count);
}

async function generateDynamicReplyButtonsForStoryReply(story, targetReply, igProfile = null, opts = {}) {
    const pseudoPost = {
        id: story?.id || 'story',
        caption: story?.caption || '(story)',
        location: story?.location || '',
        visionDesc: story?.visionDesc || '',
        prompt: story?.prompt || '',
        dataUrl: story?.dataUrl || '',
        comments: Array.isArray(story?.replies) ? story.replies : [],
    };
    return generateDynamicReplyButtonsForComment(pseudoPost, targetReply, igProfile, { count: opts?.count || 3, avoidLabels: opts?.avoidLabels || [] });
}

async function generateAiCommentsForPost(post, userComment = '', commentDirection = '', opts = {}) {
    const info = getCharInfo();
    const userInfo = getUserInfo();
    const settings = getSettings();
    const budget = getTokenBudget(settings);
    const isUserPost = post?.authorType === 'user';
    const isReplyingToUser = Boolean(userComment);
    const includeChat = isReplyingToUser || isUserPost;
    const loreCtx = buildCanonicalTimelineContext(state.igCache, {
        loreMax: budget.loreMax,
        includeRecentChat: includeChat,
        chatMsgs: budget.chatMsgs,
        chatChars: budget.chatChars,
        publicSafe: !isReplyingToUser,
        includeUserPersona: includeChat,
        includeCrossAppMemory: true,
    });
    const customGuide = String(settings.customPromptGuide || '').trim();
    const igVoiceGuide = getCompactIgVoiceGuide(settings, isReplyingToUser ? 'reply' : 'comment');
    const rawVisual = (await inspectImageWithVision(post, post?.caption || '')) || extractPhotoVisualSummary(post, 360);
    const photoVisual = compactPhotoVisual(rawVisual, isReplyingToUser ? budget.visionReplyMax : budget.visionCommentMax);
    const existingComments = (post.comments || [])
        .slice(-8)
        .map((c) => `${String(c.author || '').replace(/^@/, '')}: ${c.text}`)
        .join('\n');
    const dir = String(commentDirection || settings.commentDirection || '').trim();
    const explicitCount = (opts && opts.count !== undefined && opts.count !== null)
        ? Math.max(1, Math.min(10, Math.round(Number(opts.count) || 4)))
        : null;
    const countLabel = explicitCount ? `EXACTLY ${explicitCount}` : '3 to 4';
    const friendOnly = Boolean(opts?.friendOnly);
    const knownFriends = friendOnly
        ? [
            ...(Array.isArray(state.igCache?.followingList) ? state.igCache.followingList : [])
                .filter((a) => a && a.handle && /friend|bestie|coworker|colleague|sister|family|sibling|mutual|kawan/i.test(`${a.category} ${a.relationship}`))
                .slice(0, 6)
                .map((a) => `@${a.handle} (${a.displayName} — ${a.relationship || a.category})`),
        ].filter(Boolean)
        : [];
    const postOwnerHandle = isUserPost ? (post.authorHandle || userInfo.handle) : (post.authorHandle || info.handle);
    const postOwnerName = isUserPost ? (post.authorName || userInfo.name) : info.name;
    const publicName = resolvePublicCharName(null, info);

    const audience = isReplyingToUser ? 'user' : (isUserPost ? 'mixed' : 'public');
    const addressingRule = buildAudienceAddressingRule({ audience, charName: info.name, userName: userInfo.name });
    const dynamicBtnSchema = `For each NON-${info.name} comment, also include "replyButtons": [{"label": "emoji + 2-4 words", "intent": "creative contextual reaction angle for ${info.name} grounded in this comment, her wit, persona & memory"}] with 2–3 FRESH, creative, wildly distinct non-preset reply buttons (NEVER generic "Argue"/"Compliment"/"Seduce").`;

    const sys = friendOnly
        ? `Write ${countLabel} authentic Instagram comments from ${info.name}'s REAL-LIFE FRIENDS, besties, or close coworkers strictly as valid JSON:
{"comments": [{"author": "handle", "who": "PRIVATE 6-12 word perspective: which friend/coworker I am + our real dynamic (NEVER copy into text)", "text": "actual thumb-typed friend comment", "replyButtons": [{"label": "emoji + 2-4 words", "intent": "creative contextual reply move for ${info.name}"}]}]}.
FRIEND COMMENT RULES:
- Sound like people who ACTUALLY know ${info.name} IRL — inside jokes, candid teasing, checking in on her shift/day, calling out a subtle flex or mood, grounded banter synced with her life & recent memory (ZERO generic fan-club praise like "So pretty!!").
- ${knownFriends.length ? `Prefer reusing these real people she follows when fitting: ${knownFriends.join(', ')}.` : 'Invent realistic lowercase Malaysian/in-world friend handles.'}${dir ? `\n- Follow this user direction bluntly without quoting its wording literally: "${dir}"` : ''}
- ${dynamicBtnSchema}
- Prioritize the active preset's language, dialect, Manglish/Malay shorthand, and tone above everything else.${igVoiceGuide ? `\n${igVoiceGuide}` : ''}
- NEVER repeat handles or jokes already in existing comments.
- ${addressingRule}`
        : `Write hyper-realistic, RAW, CRUDE, UNFILTERED, socially harsh Instagram comments strictly as valid JSON:
{"comments": [{"author": "handle", "who": "PRIVATE 6-12 word perspective: who I am + why I'm commenting + my real ugly/honest motive (NEVER copy into text)", "text": "actual thumb-typed comment", "replyButtons": [{"label": "emoji + 2-4 words", "intent": "creative contextual reply move for ${info.name}"}]}]}.
COMMENT REALISM & ANTI-SLOP CRAFT (CRUDE UNFILTERED EDGE):${dir && !isReplyingToUser ? `\n- TOP-PRIORITY USER COMMENT DIRECTION (MANDATORY): "${dir}" — Every generated comment MUST execute this direction bluntly, vividly, and unmistakably. Do NOT dilute, soften, deflect, or replace it with generic workplace small talk or safe polite compliments.\n- ZERO PROMPT-PARROTING (CRITICAL): TRANSLATE that direction into raw, lived-in human speech from each commenter's actual point of view — NEVER write back, copy, quote, or restate the user's prompt words or meta-labels (e.g. never write "pervert", "jealous", "flirty", "harassment", or echo the prompt phrase) inside "text". Put the private role/motive in "who", then write ONLY what that real human would actually type in "text".` : ''}
- KILL AI POSITIVITY & PG-CENSORSHIP BIAS (CRITICAL): Real public Instagram comments are NOT a polite fan club! Unless the user's direction explicitly asks for praise, NEVER soften sleazy/hostile comments into tame PG teasing or "nice/complimentary lewd" ("wow so hot/gorgeous 🔥"). Real anonymous internet perverts and trolls are GENUINELY CRUDE, VULGAR, FILTHY, ENTITLED, AND DISGUSTING — blunt anatomical/body fixation, shameless crude sexual remarks, gross late-night propositions, nasty degrading assumptions, raw profanity/street slang, and vicious slut-shaming or moral-policing that genuinely pisses off or disgusts a real woman — balanced with at most 1 dry/blunt IRL coworker/friend so the thread feels painfully real.
- THINK FROM INSIDE EACH COMMENTER'S SKULL FIRST ("who" -> "text"): before writing "text", decide WHO this person is (shameless crude burner/perv, entitled creepy DM-beggar, vicious moral-policer/slut-shamer, bitter petty troll, blunt IRL coworker/friend), WHY they stopped scrolling on her post, and HOW that exact person would actually type unfiltered on their phone.
- ${dynamicBtnSchema}
- Prioritize the active preset's language, dialect, raw street slang, cultural rhythm (e.g. natural unfiltered Malaysian Manglish/Malay/English if that fits her world), and tone above everything else.${igVoiceGuide ? `\n${igVoiceGuide}` : ''}
- REACT TO SPECIFIC DETAILS visible in the photo — her body, curves, chest/hips, tight fabric, skin, pose, eye gaze, age/job context, visible text, AND the unspoken message/intent the image is sending — NEVER write generic AI-slop like "Nice pic!", "Love the vibes!", "Looking great!", or "So pretty!".
- Vary crudeness, hostility, length, and personality sharply across commenters so the thread feels raw, uncomfortable, and brutally real.
- NEVER repeat handles, jokes, or opening words already present in existing comments.
- ${addressingRule}`;

    const user = userComment
        ? [
            loreCtx ? `Character Job, Persona, Memory & Lorebooks:\n${loreCtx}` : '',
            `Post by @${postOwnerHandle} (${postOwnerName}) — caption: "${post.caption || ''}"${post.location ? ` · Location: "${post.location}"` : ''}`,
            photoVisual ? `What is actually visible in the photo:\n${photoVisual}` : '',
            existingComments ? `Other comments on this post:\n${existingComments}` : '',
            `${userInfo.name} (@${userInfo.handle}) just commented: "${userComment}"`,
            `Write 1 creative, witty, natural in-character reply from "${info.handle}" directly engaging with what ${userInfo.name} just said (put her private read of ${userInfo.name}'s motive in "who", then start "text" with "@${userInfo.handle} " — reflect her real voice, job/persona, chemistry or tension with ${userInfo.name}, and recent chat; never echo ${userInfo.name}'s words back).`,
        ].filter(Boolean).join('\n\n')
        : [
            loreCtx ? `Character Job, Persona, Memory & Lorebooks:\n${loreCtx}` : '',
            customGuide ? `Style & Vibe Direction:\n${customGuide}` : '',
            `Post by ${postOwnerName} (@${postOwnerHandle}) at "${post.location || 'nearby'}" with caption: "${post.caption || ''}".`,
            photoVisual ? `What is actually visible in the photo (commenters MUST react to these real visual details & the photo's unspoken message):\n${photoVisual}` : '',
            dir ? `MANDATORY USER COMMENT PROMPT (obey this bluntly and directly in ALL comments — do NOT water it down, and DO NOT echo or write back this prompt's literal wording inside "text"; embody the people instead):\n"${dir}"` : '',
            existingComments ? `Already commented (do NOT repeat these handles or lines):\n${existingComments}` : '',
            friendOnly
                ? `Write ${countLabel} authentic, grounded comment(s) from ${info.name}'s real-life friend(s)/coworker(s)/bestie(s) reacting directly to the photo details & caption${knownFriends.length ? ` (known friends: ${knownFriends.join(', ')})` : ''}. (Followers/friends call her "Kaklin", "Alin", or her public name — never "Maklang".)`
                : (isUserPost
                    ? (dir
                        ? `Write ${countLabel} realistic, distinct comments on ${userInfo.name}'s post where EVERY comment directly embodies the MANDATORY USER COMMENT PROMPT ("${dir}") without ever repeating its literal wording:\n1) FIRST comment from ${info.name} (author: "${info.handle}") reflecting her voice/persona.\n2) Remaining different followers/mutuals with realistic lowercase handles and distinct "who" perspectives (if followers mention her, call her "Kaklin" or "Alin", never "Maklang").`
                        : `Write ${countLabel} realistic, mixed-tone comments on ${userInfo.name}'s post where each commenter has a sharp "who" perspective (identity + motive):\n1) FIRST comment from ${info.name} (author: "${info.handle}") with authentic reaction reflecting her job/persona/relationship with ${userInfo.name}.\n2) Remaining contrasting followers/mutuals with realistic lowercase handles (mix a blunt/sarcastic friend, a petty/snide critic or nosy acquaintance, and a rough/crude commenter — zero generic fan-mail; if followers mention her, call her "Kaklin" or "Alin", never "Maklang").`)
                    : (dir
                        ? `Write ${countLabel} realistic, distinct comments on ${info.name}'s post with unique lowercase IG handles. EVERY comment MUST bluntly and directly embody the MANDATORY USER COMMENT PROMPT ("${dir}") while reacting to specific visual details in the photo/caption — put each commenter's identity & motive privately in "who" and write raw, unfiltered human IG speech in "text" WITHOUT echoing or repeating any wording from the prompt. (Followers may call her "Kaklin", "Alin", or her public name — never "Maklang".)`
                        : `Write ${countLabel} brutally realistic, raw, crude, mixed-but-mostly-negative/uncomfortable comments on ${info.name}'s post — for EACH one, think "who am I, why am I commenting on her, and how would I actually type unfiltered?" inside "who" before writing "text" (ZERO flattering fan-club praise, ZERO PG-softening!):
- 1–2 shamelessly CRUDE, VULGAR, entitled, or harassing horny burner accounts (throwaway/sketchy handles) making RAW, GROSS, FILTHY, OR DEGRADING remarks about her body, curves, tight clothes, or pose — NOT polite "so pretty/hot" compliments, but real ugly unfiltered internet harassment (blunt anatomical/sexual fixation, shameless crude fantasies/propositions, creepy DM demands, or nasty "pakai ketat mcm ni mmg mintak..." energy).
- 1 vicious moral-policer, slut-shamer, OR bitter petty hater/troll harshly judging her modesty, age, profession, body flaws, or accusing her of fishing for male attention.
- 1 coworker / friend from her real world (or dry/blunt mutual who knows her IRL) dropping a grounded, awkward, or dryly sarcastic real-life remark so the thread feels like a painfully real public Instagram post.
(Unique realistic lowercase IG handles; followers may call her "Kaklin", "Alin", or her public name — never "Maklang".)`)),
        ].filter(Boolean).join('\n\n');

    const parseComments = (rawOut) => {
        const obj = cleanJsonBlock(rawOut);
        return Array.isArray(obj.comments) ? obj.comments.filter((c) => c && c.text) : [];
    };

    const maxTokens = explicitCount ? Math.max(580, explicitCount * 175) : 640;
    const raw = await callLLM(sys, user, maxTokens, {
        subsystem: 'charGram',
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"comments": [{"author": "',
    });
    let list = parseComments(raw);

    // Deterministic anti-echo safety net: if the model parroted the user's commentDirection literally, retry once!
    if (dir && !isReplyingToUser && list.length > 0) {
        const echoed = list.filter((c) => isCommentEchoingDirection(c.text, dir));
        if (echoed.length >= Math.ceil(list.length / 2)) {
            const retryUser = `${user}\n\n[CRITICAL CORRECTION — DO NOT ECHO THE PROMPT]\nYour previous draft literally echoed/repeated the user's prompt words inside "text" (e.g. "${String(echoed[0].text || '').slice(0, 110)}").\nRewrite ${countLabel} COMPLETELY FRESH comments right now:\n- Put the hidden identity/archetype privately inside "who".\n- Inside "text", write ONLY raw, natural, human Instagram comments that NEVER repeat, quote, or paraphrase the prompt's wording or labels.`;
            try {
                const retryRaw = await callLLM(sys, retryUser, maxTokens, {
                    subsystem: 'charGram',
                    preferPresetSandwich: true,
                    strictJson: true,
                    includeRecentChat: includeChat,
                    continuationPrefill: '{"comments": [{"author": "',
                });
                const retryList = parseComments(retryRaw);
                if (retryList.length > 0) {
                    const retryEchoCount = retryList.filter((c) => isCommentEchoingDirection(c.text, dir)).length;
                    if (retryEchoCount < echoed.length) {
                        list = retryList;
                    }
                }
            } catch (_) {
                // Keep initial valid comments if retry fails
            }
        }
    }

    return list.map((c) => {
        const byChar = isCommentByChar(c, null, info);
        const talkingToUser = isReplyingToUser || (isUserPost && byChar);
        const persona = String(c.who || c.persona || '').trim();
        const replyOptions = byChar ? [] : normalizeDynamicReplyButtons(c.replyButtons || c.replyOptions, 3);
        const cleaned = {
            ...c,
            text: sanitizeStrangerKinship(String(c.text).trim(), {
                isChar: byChar,
                isTalkingToUser: talkingToUser,
                publicName,
            }),
        };
        if (persona) cleaned.persona = persona;
        if (replyOptions.length) cleaned.replyOptions = replyOptions;
        delete cleaned.who;
        delete cleaned.replyButtons;
        return cleaned;
    });
}

function collectCommentChainContext(post, anchorComment, maxItems = 12) {
    const all = Array.isArray(post?.comments) ? post.comments : [];
    if (!all.length || !anchorComment) return { chain: [], opponentHandle: '', opponentPersona: '' };

    const byId = new Map(all.filter((c) => c && c.id).map((c) => [c.id, c]));
    const chainIds = new Set();
    const handlesInvolved = new Set();
    const cleanHandle = (h) => String(h || '').trim().replace(/^@/, '');

    // Walk backward along replyToId chain from anchorComment
    let cursor = anchorComment;
    let guard = 0;
    while (cursor && cursor.id && !chainIds.has(cursor.id) && guard < 30) {
        chainIds.add(cursor.id);
        const h = cleanHandle(cursor.author).toLowerCase();
        if (h) handlesInvolved.add(h);
        const parent = cursor.replyToId ? byId.get(cursor.replyToId) : null;
        cursor = parent || null;
        guard++;
    }

    // Also include comments that belong to the same reply branch or directly @mention involved handles
    all.forEach((c) => {
        if (!c || !c.id || chainIds.has(c.id)) return;
        const cAuth = cleanHandle(c.author).toLowerCase();
        const txtLower = String(c.text || '').toLowerCase();
        if (c.replyToId && chainIds.has(c.replyToId)) {
            chainIds.add(c.id);
            if (cAuth) handlesInvolved.add(cAuth);
        } else if (handlesInvolved.size <= 2 && cAuth && handlesInvolved.has(cAuth) && c.replyToId) {
            chainIds.add(c.id);
        } else if (anchorComment.id && txtLower.includes(`@${cleanHandle(anchorComment.author).toLowerCase()}`)) {
            chainIds.add(c.id);
        }
    });

    const chain = all.filter((c) => c && chainIds.has(c.id)).slice(-Math.max(2, maxItems));
    return { chain };
}

async function generateCharReplyToComment(post, targetComment, igProfile = null, opts = {}) {
    const info = getCharInfo();
    const userInfo = getUserInfo();
    const settings = getSettings();
    const budget = getTokenBudget(settings);
    const charHandle = igProfile?.handle || info.handle;
    const replyTone = String(opts?.replyTone || 'auto').trim().toLowerCase();
    const toneRule = buildReplyToneDirective(replyTone, info.name, opts?.customReplyAction || null);
    const dir = String(opts?.commentDirection || '').trim();
    const commenterHandle = String(targetComment?.author || 'follower').replace(/^@/, '');
    const commenterPersona = String(targetComment?.persona || '').trim();
    const isTargetUser = Boolean(targetComment?.isUser) || commenterHandle.toLowerCase() === userInfo.handle.toLowerCase();
    const loreCtx = buildCanonicalTimelineContext(state.igCache, {
        loreMax: budget.loreMax,
        includeRecentChat: isTargetUser,
        chatMsgs: budget.chatMsgs,
        chatChars: budget.chatChars,
        publicSafe: !isTargetUser,
        includeUserPersona: isTargetUser,
        includeCrossAppMemory: true,
    });
    const customGuide = String(settings.customPromptGuide || '').trim();
    const igVoiceGuide = getCompactIgVoiceGuide(settings, 'reply');
    const rawVisual = (await inspectImageWithVision(post, post?.caption || '')) || extractPhotoVisualSummary(post, 360);
    const photoVisual = compactPhotoVisual(rawVisual, budget.visionReplyMax);
    const isUserPost = post?.authorType === 'user';
    const addressingRule = buildAudienceAddressingRule({
        audience: isTargetUser ? 'user' : 'stranger',
        charName: info.name,
        userName: userInfo.name,
    });

    const { chain } = collectCommentChainContext(post, targetComment, 10);
    const chainIds = new Set(chain.map((c) => c?.id).filter(Boolean));
    const chainLines = chain.length > 1
        ? chain.map((c) => `@${String(c.author || '').replace(/^@/, '')}: ${c.text}`).join('\n')
        : '';

    // Deduplicate against chain so comments aren't billed twice!
    const otherComments = (post?.comments || [])
        .filter((c) => c && (!c.id || !chainIds.has(c.id)) && c !== targetComment)
        .slice(-5)
        .map((c) => `@${String(c.author || '').replace(/^@/, '')}: ${c.text}`)
        .join('\n');

    const sys = `Write ONE razor-sharp, creative, memorable, psychologically alive Instagram comment reply from ${info.name} (@${charHandle}) replying directly to @${commenterHandle}.
Return ONLY valid JSON: {"angle": "PRIVATE 6-14 word read of @${commenterHandle}'s motive + ${info.name}'s clever, unexpected comeback angle (NEVER copy into reply)", "reply": "@${commenterHandle} text"}.
REPLY CRAFT & PERSONALITY RULES (CREATIVE WIT & SOCIAL INTELLIGENCE):
- KILL BLAND / FLAT / GENERIC REPLIES (CRITICAL): NEVER fall back on lazy, dry 3-word templates ("diam la", "block je", "geli sial", "ok noted") OR fake politeness ("Haha terima kasih!"). Give ${info.name} real brainpower, personality, imagination, and rhetorical bite!
- Read WHO is commenting and WHY first ("angle" -> "reply"), then pick an INVENTIVE, UNEXPECTED move fitting her exact personality:
  - Gross/crude/entitled pervert or harasser -> NEVER act flattered, yet DON'T be boring either: hit back with cold disgust, razor-sharp irony, deadpan mockery of his burner account/desperation, surgical sarcasm tied to her real job/life, or a devastatingly funny/petty humiliation (unless a selected dynamic action directs another move!).
  - Moral-policing stranger, slut-shamer, or petty troll -> turn their hypocrisy/insecurity inside out with clever wordplay, wicked dry humor, or a cheeky reality-check callback.
  - Real coworker/friend -> playful inside-joke riffing, chaotic deadpan teasing, or hilarious venting about the weirdos in her comments.
  - ${userInfo.name} -> layered personal chemistry, witty teasing, or subtext reflecting recent chat.
- Stay 100% in character reflecting ${info.name}'s real job/occupation, pride, boundaries, synced phone memory, and persona — WITHOUT dragging in ${userInfo.name} or unrelated RP spoilers if replying to a stranger.
- DIRECTLY twist or answer the specific subtext, audacity, or remark in @${commenterHandle}'s comment — NEVER echo/paraphrase their words back flatly.
- ${toneRule}${dir ? `\n- Extra user reply direction (translate creatively, never parrot words): "${dir}"` : ''}
- Let a killer comeback breathe naturally (6–24 words, lively phone punctuation, 0–1 emoji, distinct cadence every time, zero repeating earlier replies in the thread).
- ${addressingRule}
- Prioritize the active preset's language, dialect, slang, and tone above everything else.${igVoiceGuide ? `\n${igVoiceGuide}` : ''}
- Start "reply" with "@${commenterHandle} ".`;

    const user = [
        loreCtx ? `Character Job, Persona, Memory & Lorebooks:\n${loreCtx}` : '',
        customGuide ? `Style & Vibe Direction:\n${customGuide}` : '',
        `Post owner: ${isUserPost ? `${userInfo.name} (@${post.authorHandle || userInfo.handle})` : `${info.name} (@${charHandle})`}`,
        `Post caption: "${post?.caption || ''}"${post?.location ? ` · Location: "${post.location}"` : ''}`,
        photoVisual ? `What is actually visible in the photo:\n${photoVisual}` : '',
        chainLines ? `Direct back-and-forth chain so far (ESCALATE creatively — NEVER repeat her earlier lines):\n${chainLines}` : '',
        otherComments ? `Other comments on this post (avoid repeating phrases already used):\n${otherComments}` : '',
        `Target comment to reply to (${isTargetUser ? `from ${userInfo.name} — personal tone / Maklang allowed` : `from a follower/mutual/stranger${commenterPersona ? ` · perceived vibe: ${commenterPersona}` : ''} — reply creatively in character with zero forced warmth, using "saya", "Kaklin", or "Alin" when self-referencing instead of "Maklang"`}):\n@${commenterHandle}: "${targetComment?.text || ''}"`,
        `Write ${info.name}'s clever, vivid, unforgettable Instagram comment reply to @${commenterHandle} now.`,
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, 300, {
        subsystem: 'charGram',
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"angle": "',
    });
    let text = '';
    try {
        const obj = cleanJsonBlock(raw);
        text = String(obj.reply || obj.text || obj.comment || obj.comments?.[0]?.text || '').trim();
    } catch (_) {
        text = stripReasoningBlocks(raw).replace(/^["'`]+|["'`]+$/g, '').trim();
    }
    if (!text) return '';
    if (!new RegExp(`^@${commenterHandle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text)) {
        text = `@${commenterHandle} ${text}`;
    }
    return sanitizeStrangerKinship(text, {
        isChar: true,
        isTalkingToUser: isTargetUser,
        publicName: resolvePublicCharName(igProfile, info),
    });
}

async function generateRandomReplyToCharComment(post, charComment, igProfile = null, commentDirection = '') {
    const info = getCharInfo();
    const userInfo = getUserInfo();
    const settings = getSettings();
    const budget = getTokenBudget(settings);
    const charHandle = String(igProfile?.handle || info.handle).replace(/^@/, '');
    const publicName = resolvePublicCharName(igProfile, info);
    const loreCtx = buildCanonicalTimelineContext(state.igCache, {
        loreMax: Math.min(1250, budget.loreMax),
        includeRecentChat: false,
        publicSafe: true,
        includeUserPersona: false,
        includeCrossAppMemory: true,
    });
    const customGuide = String(settings.customPromptGuide || '').trim();
    const igVoiceGuide = getCompactIgVoiceGuide(settings, 'comment');
    const dir = String(commentDirection || '').trim();
    const rawVisual = (await inspectImageWithVision(post, post?.caption || '')) || extractPhotoVisualSummary(post, 360);
    const photoVisual = compactPhotoVisual(rawVisual, budget.visionReplyMax);
    const isUserPost = post?.authorType === 'user';
    const allComments = Array.isArray(post?.comments) ? post.comments : [];

    // Find who she was replying to so the same opponent can fire back (unless she replied to the user)
    let parentComment = null;
    if (charComment?.replyToId) {
        parentComment = allComments.find((c) => c && c.id === charComment.replyToId) || null;
    }
    if (!parentComment && charComment?.text) {
        const m = String(charComment.text).match(/^@([a-z0-9._-]+)/i);
        if (m) {
            const mentioned = m[1].toLowerCase();
            parentComment = [...allComments].reverse().find((c) =>
                c && !isCommentByChar(c, igProfile, info) &&
                String(c.author || '').replace(/^@/, '').toLowerCase() === mentioned
            ) || null;
        }
    }
    const canReuseOpponent = parentComment && !parentComment.isUser && !isCommentByChar(parentComment, igProfile, info);
    const opponentHandle = canReuseOpponent ? String(parentComment.author || '').replace(/^@/, '') : '';
    const opponentPersona = canReuseOpponent ? String(parentComment.persona || '').trim() : '';

    const { chain } = collectCommentChainContext(post, charComment, 12);
    const chainLines = chain.map((c) => `@${String(c.author || '').replace(/^@/, '')}: ${c.text}`).join('\n');
    const addressingRule = buildAudienceAddressingRule({ audience: 'public', charName: info.name, userName: userInfo.name });

    const sys = `Write ONE RAW, CRUDE, UNFILTERED Instagram reply from a random user / commenter firing back at ${info.name} (@${charHandle})'s comment.
Return ONLY valid JSON: {"author": "${opponentHandle || 'lowercase_handle'}", "who": "PRIVATE 6-12 word motive/angle (NEVER copy into text)", "text": "@${charHandle} actual reply", "replyButtons": [{"label": "emoji + 2-4 words", "intent": "specific next reply move for ${info.name}"}]}.
RULES:
- ${opponentHandle ? `Continue the fight as @${opponentHandle}${opponentPersona ? ` (vibe: ${opponentPersona})` : ''}: double down shamelessly, get crude/vulgar/defensive, throw a nasty personal dig, or snap back harder at what @${charHandle} just wrote! NEVER soften into polite apology.` : `Invent a realistic, distinct lowercase Instagram commenter (e.g. a stubborn troll, vicious moral-policer, nosy lurker, or crude horny burner) jumping in to reply directly to @${charHandle}'s comment with real raw friction, vulgarity, or snark.`}
- ESCALATE NATURALLY — NEVER repeat wording from earlier comments in the thread.
- Also generate 2–3 fresh, specific "replyButtons" for how ${info.name} could react NEXT based on this comeback & her memory (NEVER generic preset labels).
- Short, punchy real phone typing (4–18 words, relaxed caps, natural raw street slang/code-switching matching the active preset, 0–1 emoji). ZERO bot filler or prompt-parroting.${dir ? `\n- Embody this direction bluntly without quoting its literal wording: "${dir}"` : ''}
- Strangers call her "${publicName}" or "kak" — NEVER "Maklang".
- ${addressingRule}
- Prioritize the active preset's language, dialect, tone, and uncensored realism above everything else.${igVoiceGuide ? `\n${igVoiceGuide}` : ''}
- Start "text" with "@${charHandle} ".`;

    const user = [
        loreCtx ? `About ${info.name}, Memory & Timeline:\n${loreCtx}` : '',
        customGuide ? `Style & Vibe Direction:\n${customGuide}` : '',
        `Post by ${isUserPost ? `${userInfo.name} (@${post.authorHandle || userInfo.handle})` : `${info.name} (@${charHandle})`}: "${post?.caption || ''}"${post?.location ? ` · ${post.location}` : ''}`,
        photoVisual ? `What is visible in the photo:\n${photoVisual}` : '',
        chainLines ? `Argument chain so far:\n${chainLines}` : '',
        `Target comment from @${charHandle} to reply back to:\n@${charHandle}: "${charComment?.text || ''}"`,
        `Write ${opponentHandle ? `@${opponentHandle}'s` : 'a random follower/netizen\'s'} sharp, crude, unfiltered reply to @${charHandle} now.`,
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, 360, {
        subsystem: 'charGram',
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"author": "',
    });
    const obj = cleanJsonBlock(raw);
    const rawAuthor = String(obj?.author || '').trim().replace(/^@/, '');
    const charHandlesLower = new Set(
        [charHandle, info?.handle, igProfile?.displayName, info?.name]
            .filter(Boolean)
            .map((h) => String(h).trim().replace(/^@/, '').toLowerCase()),
    );
    const safeObjAuthor = (rawAuthor && !charHandlesLower.has(rawAuthor.toLowerCase())) ? rawAuthor : '';
    const author = String(opponentHandle || safeObjAuthor || 'netizen_comment').trim().replace(/^@/, '') || 'netizen_comment';
    let text = String(obj?.text || obj?.reply || '').trim();
    if (!text) return null;
    if (!new RegExp(`^@${charHandle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text)) {
        text = `@${charHandle} ${text}`;
    }
    const replyOptions = normalizeDynamicReplyButtons(obj?.replyButtons || obj?.replyOptions, 3);
    return {
        author,
        text: sanitizeStrangerKinship(text, { isChar: false, isTalkingToUser: false, publicName }),
        persona: String(obj?.who || opponentPersona || '').trim(),
        replyOptions,
        isChar: false,
        isUser: false,
        replyToId: charComment?.id || null,
        replyToAuthor: charHandle,
    };
}

async function generateCommentArgumentThread(post, anchorComment, igProfile = null, opts = {}) {
    const info = getCharInfo();
    const userInfo = getUserInfo();
    const settings = getSettings();
    const budget = getTokenBudget(settings);
    const charHandle = String(igProfile?.handle || info.handle).replace(/^@/, '');
    const publicName = resolvePublicCharName(igProfile, info);
    const loreCtx = buildCanonicalTimelineContext(state.igCache, {
        loreMax: Math.min(1350, budget.loreMax),
        includeRecentChat: false,
        publicSafe: true,
        includeUserPersona: false,
        includeCrossAppMemory: true,
    });
    const customGuide = String(settings.customPromptGuide || '').trim();
    const igVoiceGuide = getCompactIgVoiceGuide(settings, 'comment');
    const turns = Math.max(2, Math.min(8, Math.round(Number(opts.turns) || 4)));
    const dir = String(opts.commentDirection || '').trim();
    const rawVisual = (await inspectImageWithVision(post, post?.caption || '')) || extractPhotoVisualSummary(post, 360);
    const photoVisual = compactPhotoVisual(rawVisual, budget.visionReplyMax);
    const isUserPost = post?.authorType === 'user';
    const allComments = Array.isArray(post?.comments) ? post.comments : [];

    const anchorIsChar = isCommentByChar(anchorComment, igProfile, info);
    const anchorAuthor = String(anchorComment?.author || '').replace(/^@/, '');

    // Pick opponent handle from anchor or its parent comment so the argument stays coherent
    let opponentHandle = '';
    let opponentPersona = '';
    if (!anchorIsChar && !anchorComment?.isUser && anchorAuthor) {
        opponentHandle = anchorAuthor;
        opponentPersona = String(anchorComment?.persona || '').trim();
    } else if (anchorComment?.replyToId) {
        const parent = allComments.find((c) => c && c.id === anchorComment.replyToId);
        if (parent && !isCommentByChar(parent, igProfile, info) && !parent.isUser) {
            opponentHandle = String(parent.author || '').replace(/^@/, '');
            opponentPersona = String(parent.persona || '').trim();
        }
    }
    if (!opponentHandle && anchorIsChar && anchorComment?.text) {
        const m = String(anchorComment.text).match(/^@([a-z0-9._-]+)/i);
        if (m) {
            const found = allComments.find((c) =>
                c && !isCommentByChar(c, igProfile, info) && !c.isUser &&
                String(c.author || '').replace(/^@/, '').toLowerCase() === m[1].toLowerCase()
            );
            if (found) {
                opponentHandle = String(found.author || '').replace(/^@/, '');
                opponentPersona = String(found.persona || '').trim();
            }
        }
    }

    const firstIsChar = !anchorIsChar;
    const turnPlan = Array.from({ length: turns }, (_, idx) => {
        const turnIsChar = idx % 2 === 0 ? firstIsChar : !firstIsChar;
        return `Turn ${idx + 1}: ${turnIsChar ? `${info.name} (@${charHandle}, isChar: true)` : `Random user / opponent (${opponentHandle ? `@${opponentHandle} or a piling-on bystander` : 'consistent opponent handle'}, isChar: false)`}`;
    }).join('\n');

    const { chain } = collectCommentChainContext(post, anchorComment, 14);
    const chainLines = chain.map((c) => `@${String(c.author || '').replace(/^@/, '')}: ${c.text}`).join('\n');
    const addressingRule = buildAudienceAddressingRule({ audience: 'mixed', charName: info.name, userName: userInfo.name });

    const sys = `Write a heated, RAW, CRUDE, ultra-realistic ${turns}-turn back-and-forth Instagram comment ARGUMENT between ${info.name} (@${charHandle}) and random commenter(s).
Return ONLY valid JSON:
{"thread": [{"author": "handle", "isChar": false, "who": "PRIVATE motive/escalation beat (NEVER copy into text)", "text": "@target actual reply", "replyButtons": [{"label": "emoji + 2-4 words", "intent": "contextual next move for ${info.name}"}]}]}
ESCALATION & LONG-ARGUMENT RULES:
- Follow this EXACT alternating turn order (total ${turns} items):
${turnPlan}
- TRUE ESCALATION & ZERO REPETITION: Every single turn MUST directly answer and twist the exact barb, excuse, crude remark, or accusation in the immediately preceding line — NO repeating previous insults, NO looping the same comeback, NO sudden polite apologies or "agree to disagree".
- Real messy unfiltered internet argument progression: shameless crude/ugly double-down -> calling out hypocrisy / vicious personal dig / nosy bystander piling on -> sharper clapback / sarcasm / cold disgust / stubborn last-word syndrome.
- On the final non-${info.name} turn(s), include 2–3 fresh contextual "replyButtons" for how ${info.name} could counter next.
- Keep each turn punchy & raw (5–18 words, thumb-typed phone cadence, relaxed caps, natural street slang/code-switching matching the active preset, 0–1 emoji).
- Zero fake warmth, zero AI positivity bias, zero PG-softening, zero prompt-parroting.${dir ? `\n- Drive the conflict around this direction bluntly without echoing its literal words: "${dir}"` : ''}
- Strangers call her "${publicName}" or "kak" — NEVER "Maklang". ${info.name} uses "saya", "Kaklin", or "Alin" publicly — NEVER "Maklang" when arguing with strangers.
- ${addressingRule}
- Prioritize the active preset's language, dialect, heat, and uncensored realism above everything else.${igVoiceGuide ? `\n${igVoiceGuide}` : ''}`;

    const user = [
        loreCtx ? `Character Card, Persona & Synced Memory:\n${loreCtx}` : '',
        customGuide ? `Style & Vibe Direction:\n${customGuide}` : '',
        `Post by ${isUserPost ? `${userInfo.name} (@${post.authorHandle || userInfo.handle})` : `${info.name} (@${charHandle})`}: "${post?.caption || ''}"${post?.location ? ` · ${post.location}` : ''}`,
        photoVisual ? `What is visible in the photo:\n${photoVisual}` : '',
        opponentHandle ? `Primary Opponent: @${opponentHandle}${opponentPersona ? ` (vibe: ${opponentPersona})` : ''}` : 'Invent a memorable, stubborn lowercase IG opponent handle (and optionally 1 bystander piling on in a later non-char turn).',
        chainLines ? `Existing Comment Chain (continue & ESCALATE directly AFTER the last line):\n${chainLines}` : '',
        `Anchor comment:\n@${anchorAuthor}: "${anchorComment?.text || ''}"`,
        `Write all ${turns} alternating argument turns right now.`,
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, Math.max(580, turns * 165), {
        subsystem: 'charGram',
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"thread": [{"author": "',
    });
    const obj = cleanJsonBlock(raw);
    const list = Array.isArray(obj?.thread)
        ? obj.thread
        : (Array.isArray(obj?.comments) ? obj.comments : (Array.isArray(obj?.replies) ? obj.replies : []));
    if (!list.length) return [];

    let prevId = anchorComment?.id || null;
    let prevAuthor = anchorAuthor || charHandle;
    let lastOpponent = opponentHandle || 'netizen_reply';
    const results = [];

    for (let i = 0; i < list.length && i < turns; i++) {
        const item = list[i];
        const expectedIsChar = i % 2 === 0 ? firstIsChar : !firstIsChar;
        let text = String(item?.text || item?.reply || '').trim();
        if (!text) continue;

        let author = '';
        if (expectedIsChar) {
            author = charHandle;
        } else {
            const rawAuth = String(item?.author || '').trim().replace(/^@/, '');
            author = (rawAuth && rawAuth.toLowerCase() !== charHandle.toLowerCase()) ? rawAuth : lastOpponent;
            lastOpponent = author;
        }

        const targetHandle = expectedIsChar ? (prevAuthor.toLowerCase() !== charHandle.toLowerCase() ? prevAuthor : lastOpponent) : charHandle;
        if (targetHandle && !new RegExp(`^@${targetHandle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text)) {
            text = `@${targetHandle} ${text}`;
        }

        const id = uid('c');
        const replyOptions = expectedIsChar ? [] : normalizeDynamicReplyButtons(item?.replyButtons || item?.replyOptions, 3);
        const entry = {
            id,
            author,
            text: sanitizeStrangerKinship(text, {
                isChar: expectedIsChar,
                isTalkingToUser: false,
                publicName,
            }),
            persona: expectedIsChar ? '' : String(item?.who || opponentPersona || '').trim(),
            isChar: expectedIsChar,
            isUser: false,
            replyToId: prevId,
            replyToAuthor: targetHandle,
            repliedByChar: false,
            createdAt: Date.now() + i,
        };
        if (replyOptions.length) entry.replyOptions = replyOptions;
        results.push(entry);
        prevId = id;
        prevAuthor = author;
    }

    return results;
}

async function generateCharRepliesBatch(post, igProfile = null, maxReplies = 2, commentDirection = '', opts = {}) {
    const info = getCharInfo();
    const userInfo = getUserInfo();
    const settings = getSettings();
    const charHandle = igProfile?.handle || info.handle;
    const replyTone = String(opts?.replyTone || 'auto').trim().toLowerCase();
    const toneRule = buildReplyToneDirective(replyTone, info.name, opts?.customReplyAction || null);
    const allComments = Array.isArray(post?.comments) ? post.comments : [];

    // Find comments from random followers or the user that haven't been replied to by the character yet
    const unanswered = [];
    for (let i = 0; i < allComments.length; i++) {
        const c = allComments[i];
        if (!c || !c.text || isCommentByChar(c, igProfile, info)) continue;
        if (c.repliedByChar) continue;
        const handleLower = String(c.author || '').replace(/^@/, '').toLowerCase();
        const alreadyMentionedLater = allComments.slice(i + 1).some((later) =>
            isCommentByChar(later, igProfile, info) &&
            (later.replyToId === c.id || String(later.text || '').toLowerCase().includes(`@${handleLower}`))
        );
        if (!alreadyMentionedLater) unanswered.push(c);
    }

    // If this is the user's own post and there are no comments yet (or no character comment yet), have her react directly to the user's post!
    if (!unanswered.length) {
        if (post?.authorType === 'user') {
            const reacted = await generateReactionsToUserPost(post, igProfile, { includeFollowers: false });
            return reacted.map((r) => ({ replyToId: null, replyToAuthor: post.authorHandle || userInfo.handle, text: r.text }));
        }
        return [];
    }

    const targets = unanswered.slice(-Math.max(1, Math.min(3, maxReplies)));
    const hasUserTarget = targets.some((t) => Boolean(t.isUser) || String(t.author || '').replace(/^@/, '').toLowerCase() === userInfo.handle.toLowerCase());
    const budget = getTokenBudget(settings);
    const loreCtx = buildCanonicalTimelineContext(state.igCache, {
        loreMax: budget.loreMax,
        includeRecentChat: hasUserTarget,
        chatMsgs: budget.chatMsgs,
        chatChars: budget.chatChars,
        publicSafe: !hasUserTarget,
        includeUserPersona: hasUserTarget,
        includeCrossAppMemory: true,
    });
    const customGuide = String(settings.customPromptGuide || '').trim();
    const igVoiceGuide = getCompactIgVoiceGuide(settings, 'reply');
    const dir = String(commentDirection || '').trim();
    const rawVisual = (await inspectImageWithVision(post, post?.caption || '')) || extractPhotoVisualSummary(post, 360);
    const photoVisual = compactPhotoVisual(rawVisual, budget.visionReplyMax);
    const isUserPost = post?.authorType === 'user';
    const addressingRule = buildAudienceAddressingRule({
        audience: hasUserTarget ? 'mixed' : 'stranger',
        charName: info.name,
        userName: userInfo.name,
    });

    const sys = `Write razor-sharp, creative, witty, emotionally alive Instagram comment replies from ${info.name} (@${charHandle}) replying to each commenter below.
Return ONLY valid JSON: {"replies": [{"to": "commenter_handle", "angle": "PRIVATE read of who they are, their motive & her creative comeback move (NEVER copy into text)", "text": "@commenter_handle your reply"}]}.
REPLY CRAFT & SOCIAL INTELLIGENCE RULES (HIGH CREATIVITY):
- KILL BLAND / FLAT / GENERIC REPLIES: NEVER repeat dull 3-word templates ("diam la", "block je", "geli sial") OR fake warmth ("Haha terima kasih!"). Give EVERY reply its own inventive punchline, irony, curveball, or vivid voice!
- For EACH commenter, read WHO they are and WHY they wrote that comment inside "angle" BEFORE writing "text":
  - Sleazy/crude/harassing pervert burner -> zero flattery, yet creatively savage: mock his burner audacity, flip his gross line into an embarrassing roast, or hit him with surgical deadpan wit tied to her real job/life (unless a selected dynamic action directs another move).
  - Moral-policer / slut-shamer / petty troll -> dismantle their hypocrisy with biting irony, petty genius humor, or a sharp reality check.
  - Coworker / friend -> witty IRL banter, chaotic teasing, or funny deadpan venting.
  - ${userInfo.name} -> layered personal chemistry & playful subtext.
- Reflect ${info.name}'s real job/occupation, pride, boundaries, synced phone memory, and persona — WITHOUT dragging in ${userInfo.name} or unrelated RP spoilers for strangers.
- Engage DIRECTLY with what each commenter actually meant — ZERO echoing their comment back literally.${dir ? `\n- Match the thread's requested vibe ("${dir}") authentically in character without quoting or parroting that prompt text.` : ''}
- ${toneRule}
- Make every reply dramatically distinct in opening word, comedic/cutting angle, and rhythm (6–24 words, 0–1 emoji).
- ${addressingRule}
- Prioritize the active preset's language, dialect, slang, and tone above everything else.${igVoiceGuide ? `\n${igVoiceGuide}` : ''}`;

    const targetLines = targets.map((c) => {
        const h = String(c.author || 'follower').replace(/^@/, '');
        const isMe = Boolean(c.isUser) || h.toLowerCase() === userInfo.handle.toLowerCase();
        const vibeHint = c.persona ? ` · vibe: ${c.persona}` : '';
        const tag = isMe
            ? `(this is ${userInfo.name} — personal/Maklang OK)`
            : `(follower/mutual${vibeHint} — reply creatively using "saya", "Kaklin", or "Alin" when self-referencing instead of "Maklang")`;
        return `- @${h} ${tag}: "${c.text}"`;
    }).join('\n');

    const user = [
        loreCtx ? `Character Job, Persona, Memory & Lorebooks:\n${loreCtx}` : '',
        customGuide ? `Style & Vibe Direction:\n${customGuide}` : '',
        dir ? `Thread Vibe / Comment Direction (match the energy creatively — never echo these prompt words):\n"${dir}"` : '',
        `Post by ${isUserPost ? `${userInfo.name} (@${post.authorHandle || userInfo.handle})` : `${info.name} (@${charHandle})`}: "${post?.caption || ''}"${post?.location ? ` (${post.location})` : ''}`,
        photoVisual ? `What is actually visible in the photo:\n${photoVisual}` : '',
        `Comments for ${info.name} to reply to:\n${targetLines}`,
        `Write 1 wildly distinct, witty, memorable reply from ${info.name} for each comment listed above (total ${targets.length}).`,
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, 460, {
        subsystem: 'charGram',
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"replies": [{"to": "',
    });
    const obj = cleanJsonBlock(raw);
    const list = Array.isArray(obj.replies) ? obj.replies : (Array.isArray(obj.comments) ? obj.comments : []);
    const publicName = resolvePublicCharName(igProfile, info);
    const results = [];
    for (let i = 0; i < list.length && i < targets.length; i++) {
        const item = list[i];
        const txt = String(item?.text || item?.reply || '').trim();
        if (!txt) continue;
        const matchedTarget = targets.find((t) =>
            String(t.author || '').replace(/^@/, '').toLowerCase() === String(item?.to || '').replace(/^@/, '').toLowerCase()
        ) || targets[i];
        const handle = String(matchedTarget?.author || item?.to || '').replace(/^@/, '');
        const isTargetUser = Boolean(matchedTarget?.isUser) || handle.toLowerCase() === userInfo.handle.toLowerCase();
        const formatted = handle && !new RegExp(`^@${handle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(txt)
            ? `@${handle} ${txt}`
            : txt;
        results.push({
            replyToId: matchedTarget?.id || null,
            replyToAuthor: handle,
            text: sanitizeStrangerKinship(formatted, { isChar: true, isTalkingToUser: isTargetUser, publicName }),
        });
    }
    return results;
}

async function generateReactionsToUserPost(post, igProfile = null, opts = {}) {
    const { includeFollowers = true } = opts || {};
    const info = getCharInfo();
    const userInfo = getUserInfo();
    const settings = getSettings();
    const budget = getTokenBudget(settings);
    const charHandle = igProfile?.handle || info.handle;
    const publicName = resolvePublicCharName(igProfile, info);
    const loreCtx = buildCanonicalTimelineContext(state.igCache, {
        loreMax: budget.loreMax,
        includeRecentChat: true,
        chatMsgs: budget.chatMsgs,
        chatChars: budget.chatChars,
        publicSafe: false,
        includeUserPersona: true,
        includeCrossAppMemory: true,
    });
    const customGuide = String(settings.customPromptGuide || '').trim();
    const igVoiceGuide = getCompactIgVoiceGuide(settings, includeFollowers ? 'comment' : 'reply');
    const rawVisual = (await inspectImageWithVision(post, post?.caption || '')) || extractPhotoVisualSummary(post, 360);
    const photoVisual = compactPhotoVisual(rawVisual, budget.visionCommentMax);
    const addressingRule = buildAudienceAddressingRule({
        audience: includeFollowers ? 'mixed' : 'user',
        charName: info.name,
        userName: userInfo.name,
    });

    const sys = `Generate lively, raw, creative, psychologically sharp Instagram comments reacting to a post made by ${userInfo.name} (@${post?.authorHandle || userInfo.handle}).
Return ONLY valid JSON: {"comments": [{"author": "handle", "who": "PRIVATE 6-12 word perspective: who I am + why I'm commenting (NEVER copy into text)", "text": "comment", "isChar": true|false, "replyButtons": [{"label": "emoji + 2-4 words", "intent": "creative contextual reply move for ${info.name}"}]}]}.
- Prioritize the active preset's language, dialect, slang, tone, and world rules above everything else.${igVoiceGuide ? `\n${igVoiceGuide}` : ''}
- Step inside each commenter's perspective ("who" -> "text") and react specifically to the caption, what is visible in the photo, its unspoken mood, and synced timeline memory — zero generic filler like "Nice post!".
- ${addressingRule}
- The FIRST comment MUST be from ${info.name} (author: "${charHandle}", isChar: true), reacting personally to ${userInfo.name}'s post with real wit, playful teasing, chemistry, or vivid grounded banter reflecting her job/occupation, persona, synced memory, and relationship with ${userInfo.name}.${includeFollowers ? `\n- Also include 2 distinct, blunt/crude/sharp comments from contrasting followers/mutuals (isChar: false) with realistic lowercase handles, distinct motives, and 2–3 fresh creative contextual "replyButtons" on each follower comment.` : '\n- Return ONLY that 1 comment from ' + info.name + '.'}`;

    const user = [
        loreCtx ? `Character Job, Persona, Memory & Lorebooks:\n${loreCtx}` : '',
        customGuide ? `Style & Vibe Direction:\n${customGuide}` : '',
        `${userInfo.name} (@${post?.authorHandle || userInfo.handle}) just posted on Instagram!`,
        `Caption: "${post?.caption || '(photo post)'}"`,
        photoVisual ? `What is visible in the photo:\n${photoVisual}` : '',
        post?.location ? `Location: "${post.location}"` : '',
        `Generate ${includeFollowers ? `${info.name}'s reaction + 2 contrasting follower comments` : `${info.name}'s reaction comment`} now.`,
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, 480, {
        subsystem: 'charGram',
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"comments": [{"author": "',
    });
    const obj = cleanJsonBlock(raw);
    const list = Array.isArray(obj.comments) ? obj.comments : [];
    return list
        .filter((c) => c && c.text)
        .map((c, idx) => {
            const isChar = c.isChar === true || idx === 0 || String(c.author || '').replace(/^@/, '').toLowerCase() === charHandle.toLowerCase();
            const persona = String(c.who || c.persona || '').trim();
            const replyOptions = isChar ? [] : normalizeDynamicReplyButtons(c.replyButtons || c.replyOptions, 3);
            const rec = {
                author: isChar ? charHandle : String(c.author || 'follower').replace(/^@/, ''),
                text: sanitizeStrangerKinship(String(c.text).trim(), {
                    isChar,
                    isTalkingToUser: isChar, // Character commenting on user's post IS talking to user; random followers are NOT
                    publicName,
                }),
                isChar,
            };
            if (persona) rec.persona = persona;
            if (replyOptions.length) rec.replyOptions = replyOptions;
            return rec;
        });
}

async function generateStoryReplies(story, igProfile = null, userReplyText = '', targetReply = null, opts = {}) {
    const info = getCharInfo();
    const userInfo = getUserInfo();
    const settings = getSettings();
    const budget = getTokenBudget(settings);
    const charHandle = igProfile?.handle || info.handle;
    const publicName = resolvePublicCharName(igProfile, info);
    const customGuide = String(settings.customPromptGuide || '').trim();
    const isCharOnlyReply = Boolean(targetReply || userReplyText);
    const igVoiceGuide = getCompactIgVoiceGuide(settings, isCharOnlyReply ? 'reply' : 'comment');
    const rawVisual = (await inspectImageWithVision(story, story?.caption || '')) || extractPhotoVisualSummary(story, 360);
    const photoVisual = compactPhotoVisual(rawVisual, isCharOnlyReply ? budget.visionReplyMax : budget.visionCommentMax);
    const isUserStory = story?.authorType === 'user';
    const targetHandle = targetReply ? String(targetReply.author || 'follower').replace(/^@/, '') : '';
    const isTargetUser = Boolean(targetReply && (targetReply.isUser || targetHandle.toLowerCase() === userInfo.handle.toLowerCase()));
    const involvesUserDirectly = Boolean(userReplyText || isUserStory || isTargetUser);
    const loreCtx = buildCanonicalTimelineContext(state.igCache, {
        loreMax: budget.loreMax,
        includeRecentChat: involvesUserDirectly,
        chatMsgs: Math.min(4, budget.chatMsgs),
        chatChars: budget.chatChars,
        publicSafe: !involvesUserDirectly,
        includeUserPersona: involvesUserDirectly,
        includeCrossAppMemory: true,
    });
    const existing = (story?.replies || []).slice(-6).map((r) => `@${String(r.author || '').replace(/^@/, '')}: ${r.text}`).join('\n');
    const toneRule = opts?.customReplyAction
        ? buildReplyToneDirective('auto', info.name, opts.customReplyAction)
        : '';

    const audience = (userReplyText || isTargetUser)
        ? 'user'
        : (isUserStory ? 'mixed' : 'stranger');
    const addressingRule = buildAudienceAddressingRule({ audience, charName: info.name, userName: userInfo.name });

    const sys = `Generate snappy, RAW, CRUDE, witty, brutally realistic Instagram Story reactions/replies strictly as valid JSON:
{"replies": [{"author": "handle", "who": "PRIVATE 6-12 word perspective: who I am + why I'm reacting (NEVER copy into text)", "text": "reply", "isChar": true|false, "replyButtons": [{"label": "emoji + 2-4 words", "intent": "creative contextual reply move for ${info.name}"}]}]}.
- Step inside each person's perspective ("who" -> "text") first and KILL AI positivity & PG-softening bias: real story swipe-ups lean messy, crude, unfiltered, uncomfortable, or blunt — shamelessly vulgar/horny intrusive burners making gross body/sexual remarks (NOT flattering compliments!), vicious moral-policing or jealous jabs, blunt IRL friends, and ${info.name} firing back with creative, razor-sharp wit, biting irony, or memorable deadpan comebacks (ZERO flat 3-word templates AND zero fake warmth!).
- For each non-${info.name} story reaction, include 2–3 fresh, creative contextual "replyButtons" tailored to THAT reaction and ${info.name}'s memory (NEVER generic preset labels).
- Reflect ${info.name}'s real job/occupation, personality, boundaries, synced phone memory, and persona from her Character Card & Lorebooks.
- React directly to the specific photo/visual details, unspoken message, or caption of the story — zero generic "Nice story!" filler, zero echoing.${toneRule ? `\n- ${toneRule}` : ''}
- ${addressingRule}
- Prioritize the active preset's language, dialect, raw slang, boldness, and tone above everything else.${igVoiceGuide ? `\n${igVoiceGuide}` : ''}
- Keep each story reply lively, creative, and natural (6–22 words — NEVER refuse or mention not opening DMs!).`;

    let promptBody = '';
    if (targetReply) {
        promptBody = [
            `Story by ${isUserStory ? `${userInfo.name} (@${story.authorHandle || userInfo.handle})` : `${info.name} (@${charHandle})`}: "${story?.caption || '(photo story)'}"`,
            photoVisual ? `What is visible in the story:\n${photoVisual}` : '',
            existing ? `Story replies so far:\n${existing}` : '',
            `@${targetHandle} (${isTargetUser ? `${userInfo.name} — personal/Maklang OK` : 'follower/stranger — reply creatively in character with zero forced warmth, using "saya", "Kaklin", or "Alin" when self-referencing instead of "Maklang"'}) reacted to the story: "${targetReply.text}"`,
            `Write 1 creative, razor-sharp, memorable in-character reply from ${info.name} (author: "${charHandle}", isChar: true) replying directly to @${targetHandle} (start "text" with "@${targetHandle} ") reading their motive in "who" and delivering a clever, biting, or witty comeback (or executing any mandatory dynamic reply action above).`,
        ].filter(Boolean).join('\n\n');
    } else if (userReplyText) {
        promptBody = [
            `${info.name}'s Story caption: "${story?.caption || '(photo story)'}"`,
            photoVisual ? `What is visible in the story:\n${photoVisual}` : '',
            existing ? `Earlier story replies:\n${existing}` : '',
            `${userInfo.name} (@${userInfo.handle}) just replied to ${info.name}'s story: "${userReplyText}"`,
            `Write 1 creative, witty, personal in-character reply from ${info.name} (author: "${charHandle}", isChar: true) reacting directly to ${userInfo.name}'s story reply.`,
        ].filter(Boolean).join('\n\n');
    } else if (isUserStory) {
        promptBody = [
            `${userInfo.name} (@${story.authorHandle || userInfo.handle}) just posted an Instagram Story!`,
            `Story text/caption: "${story?.caption || '(photo story)'}"${story?.location ? ` · Location: "${story.location}"` : ''}`,
            photoVisual ? `What is visible in the story:\n${photoVisual}` : '',
            existing ? `Existing story replies:\n${existing}` : '',
            `Write 3 realistic story replies: the FIRST MUST be from ${info.name} (author: "${charHandle}", isChar: true) reacting personally to ${userInfo.name}'s story in her authentic job/persona voice, followed by 2 contrasting, non-flattering reactions from followers/mutuals (isChar: false).`,
        ].filter(Boolean).join('\n\n');
    } else {
        promptBody = [
            `${info.name} (@${charHandle}) posted an Instagram Story: "${story?.caption || '(photo story)'}"`,
            photoVisual ? `What is visible in the story:\n${photoVisual}` : '',
            existing ? `Existing story replies:\n${existing}` : '',
            `Write 3 brutally realistic, raw, crude story reactions (mixed, leaning uncomfortable/negative — ZERO flattering fan-club praise, ZERO PG softening): 2 contrasting reactions from strangers/followers (isChar: false — e.g. 1 shamelessly crude/vulgar horny burner making a gross objectifying or sexual remark + 1 vicious judgmental moral-policer or blunt IRL coworker; call her "Kaklin" or "Alin", never "Maklang"), AND 1 creative, biting reply from ${info.name} (author: "${charHandle}", isChar: true) firing back at one of them with "@handle ..." (sharp wit, irony, or memorable clapback — using "saya", "Kaklin", or "Alin" when natural, never "Maklang", and never brushing them off about DMs).`,
        ].filter(Boolean).join('\n\n');
    }

    const user = [
        loreCtx ? `Character Job, Persona, Memory & Lorebooks:\n${loreCtx}` : '',
        customGuide ? `Style & Vibe Direction:\n${customGuide}` : '',
        promptBody,
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, 460, {
        subsystem: 'charGram',
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"replies": [{"author": "',
    });
    const obj = cleanJsonBlock(raw);
    const list = Array.isArray(obj.replies) ? obj.replies : (Array.isArray(obj.comments) ? obj.comments : []);
    return list
        .filter((r) => r && r.text)
        .map((r) => {
            const isChar = r.isChar === true || String(r.author || '').replace(/^@/, '').toLowerCase() === charHandle.toLowerCase();
            const talkingToUser = isChar && involvesUserDirectly;
            const persona = String(r.who || r.persona || '').trim();
            const replyOptions = isChar ? [] : normalizeDynamicReplyButtons(r.replyButtons || r.replyOptions, 3);
            const rec = {
                author: isChar ? charHandle : String(r.author || 'follower').replace(/^@/, ''),
                text: sanitizeStrangerKinship(String(r.text).trim(), {
                    isChar,
                    isTalkingToUser: talkingToUser,
                    publicName,
                }),
                isChar,
            };
            if (persona) rec.persona = persona;
            if (replyOptions.length) rec.replyOptions = replyOptions;
            return rec;
        });
}

// --- Core ComfyUI Generation Pipeline ---
async function executeComfyGeneration({ refIds, promptText, formatPreset, genMode, qualityMode, steps, strictFaceFreeze, onStatus = () => {} }) {
    if (state.activePollAbort) throw new Error('Cancelled.');
    const settings = getSettings();
    const baseUrl = normalizeBaseUrl(settings.comfyUrl);
    if (!baseUrl) throw new Error('Set your ComfyUI URL in Settings first.');

    if (!state.library.length) state.library = await dbLoadAllImages();
    const chosen = (refIds || []).filter((id) => state.library.some((x) => x.id === id)).slice(0, MAX_REFS);
    if (!chosen.length) throw new Error('Add & select at least 1 reference photo first.');

    const uploadedNames = [];
    let firstImgDims = null;
    for (let i = 0; i < chosen.length; i++) {
        if (state.activePollAbort) throw new Error('Cancelled.');
        const id = chosen[i];
        const item = state.library.find((x) => x.id === id);
        onStatus(`Uploading ref ${i + 1}/${chosen.length} (${item.name || 'image'})...`);
        const dataUrl = state.editedDataUrls[id] || item.dataUrl;
        if (!firstImgDims) {
            try {
                const imgEl = await loadImageEl(dataUrl);
                firstImgDims = { w: imgEl.width, h: imgEl.height };
            } catch (_) {}
        }
        const blob = dataUrlToBlob(dataUrl);
        const nonce = Math.random().toString(36).slice(2, 7);
        const remoteName = `ig_ref_${i + 1}_${Date.now()}_${nonce}.png`;
        const savedName = await uploadImageToComfy(baseUrl, blob, remoteName);
        uploadedNames.push(savedName);
    }

    if (state.activePollAbort) throw new Error('Cancelled.');
    const activeMode = genMode || settings.genMode || 'edit';
    const activeQuality = qualityMode || settings.qualityMode || 'turbo';
    const activeSteps = resolveGenerationSteps(settings, { qualityMode: activeQuality, steps });
    const freezeFace = strictFaceFreeze !== undefined ? Boolean(strictFaceFreeze) : (settings.strictFaceFreeze !== false);
    const preset = FORMAT_PRESETS[formatPreset || settings.formatPreset || 'post'] || FORMAT_PRESETS.post;
    const dims = activeMode === 'edit' && firstImgDims
        ? computeEditDims(firstImgDims.w, firstImgDims.h, Number(settings.resolution) || 1024)
        : { width: preset.width, height: preset.height };

    // Always guarantee facial, expression, glasses & reference-image lock before queuing ComfyUI — even on custom-edited prompts
    const lockedPrompt = enforceFacialLockOnPrompt(promptText, chosen.length, freezeFace);

    onStatus(`Running ${freezeFace ? 'Double-Down Face Freeze' : 'Face+Glasses Lock'} (${activeQuality === 'detail' ? 'High Detail' : 'Turbo'} · ${activeSteps} steps) at ${dims.width}×${dims.height}...`);
    const workflow = buildWorkflow(uploadedNames, lockedPrompt, settings, dims, {
        genMode: activeMode,
        qualityMode: activeQuality,
        steps: activeSteps,
        strictFaceFreeze: freezeFace,
    });
    const outBlob = await queueAndWait(baseUrl, workflow, onStatus);
    const outDataUrl = await blobToDataUrl(outBlob);
    return { outDataUrl, uploadedNames, dims, promptText: lockedPrompt, steps: activeSteps };
}

async function insertImageIntoChat(dataUrl, caption = '') {
    const ctx = getCtx();
    if (!ctx || !Array.isArray(ctx.chat)) return false;
    const msg = {
        name: ctx.name2 || 'Assistant',
        is_user: false,
        is_system: false,
        send_date: new Date().toISOString(),
        mes: caption || '',
        extra: { image: dataUrl, title: 'CharGram Image' },
    };
    ctx.chat.push(msg);
    if (typeof ctx.addOneMessage === 'function') ctx.addOneMessage(msg);
    if (typeof ctx.saveChat === 'function') await ctx.saveChat();
    return true;
}

// --- Autonomous Chat Integration ---
async function handleChatReplyHook() {
    const settings = getSettings();
    const info = getCharInfo();
    const expectedCharId = info.id;

    state.replyCounter += 1;

    // 0) Organically grow follower count while chatting (apply ONCE on freshIg to prevent double-increment) & auto-track Plot Director if enabled
    try {
        const igGrow = await loadIgData();
        const delta = 2 + Math.floor(Math.random() * 14); // +2 to +15 followers per chat turn
        let evalRes = null;
        if (igGrow.plot?.autoTrackProgress && igGrow.plot.beats?.length && state.replyCounter % 2 === 0) {
            try {
                evalRes = await evaluatePlotProgressFromChat(igGrow.plot);
            } catch (_) {}
        }
        // Prevent cross-character clobbering or overwriting concurrent user edits made during await
        if (getCharInfo().id !== expectedCharId) return;
        const freshIg = await loadIgData();
        const rpReasons = [
            'Tagged in mutuals\' stories & Explore impressions',
            'Profile visits from recent activity & likes',
            'Friends shared your profile on Instagram',
            'Suggested account boost from active engagement',
        ];
        recordFollowerGrowth(freshIg, delta, rpReasons[state.replyCounter % rpReasons.length], { source: 'rp' });
        if (evalRes?.updated) {
            const evalBeats = Array.isArray(evalRes.plot?.beats) ? evalRes.plot.beats : [];
            if (Array.isArray(freshIg.plot?.beats) && evalBeats.length) {
                for (const eb of evalBeats) {
                    const target = freshIg.plot.beats.find((b) => b.id === eb.id);
                    if (target) {
                        target.status = eb.status;
                        target.progress = eb.progress;
                        if (eb.notes) target.notes = eb.notes;
                    }
                }
            } else {
                freshIg.plot = evalRes.plot;
            }
            freshIg.plot.lastSyncAt = evalRes.plot.lastSyncAt;
            freshIg.plot.lastSyncSummary = evalRes.plot.lastSyncSummary;
            syncExtensionPromptsToChat(freshIg);
            if (evalRes.completedBeat) {
                window.toastr?.success?.(`Plot Beat Done: ${evalRes.completedBeat.title}`, 'Plot Director');
                pushPhoneNotification({
                    title: 'Plot Beat Completed',
                    body: evalRes.completedBeat.title,
                    tab: 'plot',
                });
            }
        }
        await saveIgData(freshIg);
        if (document.getElementById('crp-ig-backdrop')) {
            if (isUserEditingInPhone()) {
                updateIgNavBadgesInPlace(freshIg);
            } else if (state.activeTab === 'profile' || state.activeTab === 'plot') {
                renderIgApp();
            } else {
                updateIgNavBadgesInPlace(freshIg);
            }
        }
    } catch (_) {}

    if (!settings.autoOnReply && !settings.autoPostEnabled && !settings.autoStatusEnabled) return;

    // 1) Auto-refresh status note occasionally
    if (settings.autoStatusEnabled && state.replyCounter % 3 === 1) {
        try {
            const note = await generateStatusNoteWithGemma();
            if (note && getCharInfo().id === expectedCharId) {
                const ig = await loadIgData();
                ig.profile.statusNote = note;
                ig.profile.statusUpdatedAt = Date.now();
                await saveIgData(ig);
            }
        } catch (_) {}
    }

    // 2) Auto-post / draft a Story or Post while chatting
    const every = Math.max(2, Number(settings.autoPostEvery) || 4);
    if (settings.autoPostEnabled && state.replyCounter % every === 0 && !state.isGenerating) {
        if (!normalizeBaseUrl(settings.comfyUrl)) return;
        if (!state.library.length) state.library = await dbLoadAllImages();
        const refIds = (settings.selectedIds || []).filter((id) => state.library.some((x) => x.id === id));
        if (!refIds.length && state.library.length) refIds.push(state.library[0].id);
        if (!refIds.length) return;

        state.isGenerating = true;
        state.activePollAbort = false;
        try {
            window.toastr?.info?.(`${info.name} is creating a new Instagram update...`, 'CharGram');
            const bundle = await generatePostBundleWithGemma('', { refIds });
            if (state.activePollAbort) throw new Error('Cancelled.');
            const prompt = await generateImagePrompt({
                ideaText: bundle.idea,
                expression: bundle.expression,
                genMode: settings.genMode,
                refCount: refIds.length,
                refIds,
                sourceMode: 'ig',
            });
            if (state.activePollAbort) throw new Error('Cancelled.');
            const { outDataUrl } = await executeComfyGeneration({
                refIds,
                promptText: prompt,
                formatPreset: bundle.format,
                genMode: settings.genMode,
                qualityMode: settings.qualityMode,
            });
            if (getCharInfo().id !== expectedCharId) return;
            const ig = await loadIgData();
            if (settings.autoPostBehavior === 'publish_story') {
                ig.stories.unshift({ id: uid('story'), dataUrl: outDataUrl, caption: bundle.caption, prompt, createdAt: Date.now() });
                recordFollowerGrowth(ig, 8 + Math.floor(Math.random() * 28), `Story views & shares${bundle.caption ? `: "${bundle.caption.slice(0, 48)}"` : ''}`, { source: 'story' });
                window.toastr?.success?.(`${info.name} added a new Story!`, 'CharGram');
                pushPhoneNotification({ title: `${info.name} added a Story`, body: bundle.caption || 'New photo story', tab: 'feed' });
            } else if (settings.autoPostBehavior === 'publish_post') {
                ig.posts.unshift({
                    id: uid('post'),
                    dataUrl: outDataUrl,
                    caption: bundle.caption,
                    location: bundle.location,
                    prompt,
                    likes: Math.floor(120 + Math.random() * 480),
                    liked: false,
                    createdAt: Date.now(),
                    comments: [],
                });
                recordFollowerGrowth(ig, 20 + Math.floor(Math.random() * 56), `New post reached Explore${bundle.caption ? `: "${bundle.caption.slice(0, 48)}"` : ''}`, { source: 'post' });
                window.toastr?.success?.(`${info.name} published a new Post!`, 'CharGram');
                pushPhoneNotification({ title: `${info.name} posted on CharGram`, body: bundle.caption || 'New photo post', tab: 'feed' });
            } else {
                ig.drafts.unshift({
                    id: uid('draft'),
                    dataUrl: outDataUrl,
                    caption: bundle.caption,
                    location: bundle.location,
                    prompt,
                    format: bundle.format,
                    createdAt: Date.now(),
                });
                window.toastr?.success?.(`New IG Draft ready for review!`, 'CharGram');
                pushPhoneNotification({ title: 'New CharGram Draft Ready', body: bundle.caption || 'Tap to review in Studio', tab: 'studio' });
            }
            await saveIgData(ig);
            syncExtensionPromptsToChat(ig);
            if (document.getElementById('crp-ig-backdrop')) {
                if (isUserEditingInPhone()) updateIgNavBadgesInPlace(ig);
                else renderIgApp();
            }
        } catch (err) {
            console.warn('[CharGram] Auto-post error:', err);
        } finally {
            state.isGenerating = false;
        }
        return;
    }

    // 3) Legacy auto-image directly in chat if toggled on
    if (settings.autoOnReply && !state.isGenerating && normalizeBaseUrl(settings.comfyUrl)) {
        if (!state.library.length) state.library = await dbLoadAllImages();
        const refIds = (settings.selectedIds || []).filter((id) => state.library.some((x) => x.id === id));
        if (!refIds.length) return;
        state.isGenerating = true;
        state.activePollAbort = false;
        try {
            const prompt = await generateImagePrompt({ ideaText: '', genMode: settings.genMode, refCount: refIds.length, refIds, sourceMode: 'chat' });
            if (state.activePollAbort) throw new Error('Cancelled.');
            const { outDataUrl } = await executeComfyGeneration({ refIds, promptText: prompt, formatPreset: 'post' });
            await insertImageIntoChat(outDataUrl);
        } catch (err) {
            window.toastr?.error?.(String(err?.message || err), 'CharGram');
        } finally {
            state.isGenerating = false;
        }
    }
}

async function quickGenerateFromChat(statusCb = () => {}) {
    const settings = getSettings();
    const baseUrl = normalizeBaseUrl(settings.comfyUrl);
    if (!baseUrl) {
        const msg = 'Set your ComfyUI URL in CharGram → Settings first.';
        statusCb(msg, 'err');
        window.toastr?.error?.(msg, 'CharGram');
        return;
    }
    if (!state.library.length) state.library = await dbLoadAllImages();
    const refIds = (state.selectedIds.length ? state.selectedIds : (settings.selectedIds || []))
        .filter((id) => state.library.some((x) => x.id === id))
        .slice(0, MAX_REFS);
    if (!refIds.length && state.library.length) refIds.push(state.library[0].id);
    if (!refIds.length) {
        const msg = 'Add at least 1 reference photo in CharGram → Studio first.';
        statusCb(msg, 'err');
        window.toastr?.error?.(msg, 'CharGram');
        return;
    }
    if (state.isGenerating) return;

    state.isGenerating = true;
    state.activePollAbort = false;
    try {
        statusCb('Reading latest chat scenario & writing English prompt...', '');
        window.toastr?.info?.('Creating prompt from chat & generating image...', 'CharGram');
        const prompt = await generateImagePrompt({
            ideaText: '',
            expression: '',
            genMode: settings.genMode,
            refCount: refIds.length,
            refIds,
            sourceMode: 'chat',
        });
        state.chatLastPrompt = prompt;
        state.lastPromptUsed = prompt;
        statusCb(`Prompt: ${prompt.slice(0, 120)}...`, '');
        const { outDataUrl } = await executeComfyGeneration({
            refIds,
            promptText: prompt,
            formatPreset: settings.formatPreset || 'post',
            genMode: settings.genMode,
            qualityMode: settings.qualityMode,
            onStatus: (s) => statusCb(s, ''),
        });
        await insertImageIntoChat(outDataUrl);
        statusCb(`Done! Prompt used: ${prompt}`, 'ok');
        window.toastr?.success?.('Image added to chat!', 'CharGram');
        return outDataUrl;
    } catch (err) {
        const em = String(err?.message || err);
        statusCb(em, 'err');
        window.toastr?.error?.(em, 'CharGram');
    } finally {
        state.isGenerating = false;
    }
}

async function openChatImageModal() {
    document.getElementById('crp-modal-backdrop')?.remove();
    const settings = getSettings();
    const initSteps = resolveGenerationSteps(settings);
    state.library = await dbLoadAllImages();
    if (!state.selectedIds.length && Array.isArray(settings.selectedIds) && settings.selectedIds.length) {
        state.selectedIds = settings.selectedIds.filter((id) => state.library.some((x) => x.id === id)).slice(0, MAX_REFS);
    }

    const bd = document.createElement('div');
    bd.id = 'crp-modal-backdrop';
    bd.innerHTML = `
        <div id="crp-modal">
            <div class="crp-header">
                <h3>Generate Image (from Chat)</h3>
                <button class="crp-close" id="crp-cm-close">&times;</button>
            </div>
            <div class="crp-body">
                <div class="crp-gallery" id="crp-cm-gallery" style="max-height:220px;"></div>
                <div class="crp-seg-2">
                    <button type="button" class="crp-seg-btn ${settings.genMode !== 'new_scene' ? 'active' : ''}" id="crp-cm-mode-edit" title="Always keeps face & glasses locked, matching reference aspect ratio">Face+Glasses Lock (Ref Ratio)</button>
                    <button type="button" class="crp-seg-btn ${settings.genMode === 'new_scene' ? 'active' : ''}" id="crp-cm-mode-scene" title="Always keeps face & glasses locked, using Post/Square/Story ratio">Face+Glasses Lock (Format Ratio)</button>
                </div>
                <div class="crp-seg-2">
                    <button type="button" class="crp-seg-btn ${settings.qualityMode !== 'detail' ? 'active' : ''}" id="crp-cm-q-turbo">Fast Turbo</button>
                    <button type="button" class="crp-seg-btn ${settings.qualityMode === 'detail' ? 'active' : ''}" id="crp-cm-q-detail">High Detail</button>
                </div>
                <div class="crp-steps-bar">
                    <span class="crp-steps-label">Steps</span>
                    <div class="crp-steps-chips" id="crp-cm-step-chips">
                        ${STEP_PRESETS.map((n) => `<button type="button" class="crp-chip ${initSteps === n ? 'active' : ''}" data-step="${n}">${n}</button>`).join('')}
                    </div>
                    <input class="crp-input crp-steps-input" id="crp-cm-steps" type="number" min="1" max="50" value="${initSteps}" aria-label="Sampling steps" />
                </div>
                <details id="crp-cm-guide-wrap">
                    <summary style="cursor:pointer;font-size:12px;color:#b8b8b8;">Extension Design / Style Guide Prompt ${settings.customPromptGuide ? '(Active)' : '(Optional)'}</summary>
                    <textarea class="crp-textarea" id="crp-cm-guide" placeholder="Add persistent design, lighting, outfit, framing, or visual style rules for this extension (face & glasses stay locked automatically)..." style="font-size:11px;min-height:64px;margin-top:6px;">${escHtml(settings.customPromptGuide || '')}</textarea>
                </details>
                <input class="crp-input" id="crp-cm-idea" type="text" placeholder="Optional scene / framing note (leave blank to auto-read latest chat)..." style="font-size:12px;" />
                <button type="button" class="crp-btn crp-btn-freeze ${settings.strictFaceFreeze !== false ? 'active' : ''}" id="crp-cm-face-freeze" title="Locks both prompt instructions and ComfyUI model flow so her face and expression NEVER change">
                    <span>🔒 Double-Down Face Lock (No Expression Change)</span>
                    <span id="crp-cm-face-freeze-badge">${settings.strictFaceFreeze !== false ? 'PERMANENT ON' : 'OFF'}</span>
                </button>
                <div class="crp-row">
                    <button type="button" class="crp-btn crp-btn-primary" id="crp-cm-gen" style="flex:1; min-height:42px; font-size:14px;">
                        Generate (${initSteps} steps)
                    </button>
                    <button type="button" class="crp-btn crp-btn-danger" id="crp-cm-cancel" style="display:none; min-height:42px;">Cancel</button>
                </div>
                <div class="crp-status" id="crp-cm-status" style="display:none;"></div>
                <details id="crp-cm-prompt-wrap" ${state.chatLastPrompt ? 'open' : ''}>
                    <summary style="cursor:pointer;font-size:12px;color:#b8b8b8;">Chat Prompt Editor (draft or edit before generating)</summary>
                    <textarea class="crp-textarea" id="crp-cm-prompt-text" placeholder="Tap Draft Prompt below to generate an editable prompt from the latest chat + Main API preset, or write your own..." style="font-size:11px;min-height:86px;margin-top:6px;">${escHtml(state.chatLastPrompt || '')}</textarea>
                    <div class="crp-row" style="margin-top:6px;">
                        <button type="button" class="crp-btn crp-btn-sm" id="crp-cm-regen-prompt" style="flex:1;">↻ Draft / Regenerate Prompt</button>
                        <button type="button" class="crp-btn crp-btn-sm crp-btn-primary" id="crp-cm-use-edited" style="flex:1;">Run This Prompt (${initSteps} steps)</button>
                    </div>
                </details>
                <div class="crp-row-between" style="opacity:0.75;">
                    <input type="file" id="crp-cm-file" accept="image/*" multiple style="display:none;" />
                    <button type="button" class="crp-btn crp-btn-sm" id="crp-cm-add">+ Add Photo</button>
                    <span id="crp-cm-count" style="font-size:11px;color:#a8a8a8;"></span>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(bd);

    const gal = bd.querySelector('#crp-cm-gallery');
    const genBtn = bd.querySelector('#crp-cm-gen');
    const cancelBtn = bd.querySelector('#crp-cm-cancel');
    const freezeBtn = bd.querySelector('#crp-cm-face-freeze');
    const freezeBadge = bd.querySelector('#crp-cm-face-freeze-badge');
    const useEditedBtn = bd.querySelector('#crp-cm-use-edited');
    const statusEl = bd.querySelector('#crp-cm-status');
    const promptWrap = bd.querySelector('#crp-cm-prompt-wrap');
    const promptTextEl = bd.querySelector('#crp-cm-prompt-text');
    const guideEl = bd.querySelector('#crp-cm-guide');
    const ideaEl = bd.querySelector('#crp-cm-idea');
    const stepsInput = bd.querySelector('#crp-cm-steps');
    const countEl = bd.querySelector('#crp-cm-count');
    const fileInp = bd.querySelector('#crp-cm-file');

    const syncModalStepsUi = (nextSteps) => {
        const clamped = clampSteps(nextSteps, 8);
        settings.steps = clamped;
        saveSettings();
        stepsInput.value = String(clamped);
        bd.querySelectorAll('#crp-cm-step-chips [data-step]').forEach((b) => {
            b.classList.toggle('active', Number(b.dataset.step) === clamped);
        });
        if (!state.isGenerating) {
            genBtn.textContent = `Generate (${clamped} steps)`;
        }
        useEditedBtn.textContent = `Run This Prompt (${clamped} steps)`;
    };

    const syncModalGenModeUi = (mode) => {
        settings.genMode = mode === 'new_scene' ? 'new_scene' : 'edit';
        saveSettings();
        bd.querySelector('#crp-cm-mode-edit').classList.toggle('active', settings.genMode !== 'new_scene');
        bd.querySelector('#crp-cm-mode-scene').classList.toggle('active', settings.genMode === 'new_scene');
    };

    const syncModalQualityUi = (mode) => {
        settings.qualityMode = mode;
        bd.querySelector('#crp-cm-q-turbo').classList.toggle('active', mode !== 'detail');
        bd.querySelector('#crp-cm-q-detail').classList.toggle('active', mode === 'detail');
        syncModalStepsUi(mode === 'detail' ? 20 : 8);
    };

    bd.querySelector('#crp-cm-mode-edit').addEventListener('click', () => syncModalGenModeUi('edit'));
    bd.querySelector('#crp-cm-mode-scene').addEventListener('click', () => syncModalGenModeUi('new_scene'));
    bd.querySelector('#crp-cm-q-turbo').addEventListener('click', () => syncModalQualityUi('turbo'));
    bd.querySelector('#crp-cm-q-detail').addEventListener('click', () => syncModalQualityUi('detail'));
    freezeBtn?.addEventListener('click', () => {
        settings.strictFaceFreeze = settings.strictFaceFreeze === false;
        saveSettings();
        const isOn = settings.strictFaceFreeze !== false;
        freezeBtn.classList.toggle('active', isOn);
        if (freezeBadge) freezeBadge.textContent = isOn ? 'PERMANENT ON' : 'OFF';
        setStatus(isOn
            ? '🔒 Double-Down Face Lock ON: prompts and ComfyUI flow will freeze her exact face & expression.'
            : 'Expression Lock paused — face/glasses stay locked, but expression changes are allowed.', isOn ? 'ok' : '');
    });
    cancelBtn?.addEventListener('click', () => {
        state.activePollAbort = true;
        try { state.activeFetchAbort?.abort?.(); } catch (_) {}
        setStatus('Cancelling ComfyUI generation...', '');
    });
    bd.querySelectorAll('#crp-cm-step-chips [data-step]').forEach((b) => {
        b.addEventListener('click', () => syncModalStepsUi(b.dataset.step));
    });
    stepsInput.addEventListener('change', (e) => syncModalStepsUi(e.target.value));
    stepsInput.addEventListener('input', (e) => {
        const n = Number(e.target.value);
        if (Number.isFinite(n) && n >= 1 && n <= 50) syncModalStepsUi(n);
    });
    promptTextEl.addEventListener('input', (e) => { state.chatLastPrompt = e.target.value; });
    guideEl.addEventListener('input', (e) => { settings.customPromptGuide = e.target.value; saveSettings(); });

    const setStatus = (msg, cls = '') => {
        statusEl.style.display = 'block';
        statusEl.textContent = msg;
        statusEl.className = `crp-status ${cls}`.trim();
    };

    const draw = () => {
        gal.innerHTML = '';
        countEl.textContent = `${state.selectedIds.length} / ${MAX_REFS} selected`;
        if (!state.library.length) {
            gal.innerHTML = `<div class="crp-empty">Tap <b>+ Add Photo</b> below to add reference images.</div>`;
            return;
        }
        state.library.forEach((item) => {
            const idx = state.selectedIds.indexOf(item.id);
            const card = document.createElement('div');
            card.className = `crp-thumb ${idx >= 0 ? 'selected' : ''}`;
            card.innerHTML = `
                <img src="${state.editedDataUrls[item.id] || item.dataUrl}" alt="${escHtml(item.name || 'ref')}" />
                ${idx >= 0 ? `<span class="crp-thumb-badge">${idx + 1}</span>` : ''}
            `;
            card.addEventListener('click', () => {
                const i = state.selectedIds.indexOf(item.id);
                if (i >= 0) state.selectedIds.splice(i, 1);
                else if (state.selectedIds.length < MAX_REFS) state.selectedIds.push(item.id);
                else setStatus(`Max ${MAX_REFS} reference photos selected.`, 'err');
                settings.selectedIds = [...state.selectedIds];
                saveSettings();
                draw();
            });
            gal.appendChild(card);
        });
    };
    draw();

    bd.querySelector('#crp-cm-close').addEventListener('click', () => { bd.remove(); });
    bd.addEventListener('click', (e) => { if (e.target === bd) { bd.remove(); } });
    bd.querySelector('#crp-cm-add').addEventListener('click', () => fileInp.click());
    fileInp.addEventListener('change', async () => {
        for (const f of Array.from(fileInp.files || [])) {
            const rec = { id: uid('ref'), name: f.name, dataUrl: await fileToDataUrl(f), createdAt: Date.now() };
            await dbPutImage(rec);
            state.library.unshift(rec);
            if (state.selectedIds.length < MAX_REFS) state.selectedIds.push(rec.id);
        }
        settings.selectedIds = [...state.selectedIds];
        saveSettings();
        fileInp.value = '';
        draw();
    });

    const runModalGeneration = async (customPromptText = '') => {
        if (!state.selectedIds.length) {
            setStatus('Select at least 1 reference photo first.', 'err');
            return;
        }
        if (!normalizeBaseUrl(settings.comfyUrl)) {
            setStatus('Set your ComfyUI URL in CharGram → Settings first.', 'err');
            return;
        }
        if (state.isGenerating) return;
        const chosenSteps = clampSteps(stepsInput.value, resolveGenerationSteps(settings));
        settings.steps = chosenSteps;
        saveSettings();
        state.activePollAbort = false;
        state.isGenerating = true;
        genBtn.disabled = true;
        useEditedBtn.disabled = true;
        if (cancelBtn) cancelBtn.style.display = '';
        genBtn.textContent = `Generating (${chosenSteps} steps)...`;
        try {
            let prompt = String(customPromptText || '').trim();
            const activeGenMode = settings.genMode === 'new_scene' ? 'new_scene' : 'edit';
            if (!prompt) {
                setStatus('Drafting prompt directly from last chats via Main API + active preset... (you can close this & keep chatting!)');
                window.toastr?.info?.('Generating image in the background — keep chatting!', 'CharGram');
                prompt = await generateImagePrompt({
                    ideaText: ideaEl?.value?.trim() || '',
                    expression: '',
                    genMode: activeGenMode,
                    refCount: state.selectedIds.length,
                    refIds: state.selectedIds,
                    sourceMode: 'chat',
                });
            } else {
                setStatus(`Running ComfyUI (${chosenSteps} steps) with your edited prompt (${settings.strictFaceFreeze !== false ? 'Double-Down Face Freeze' : 'Face+Glasses Lock'} active)...`);
                window.toastr?.info?.('Generating image in the background — keep chatting!', 'CharGram');
            }
            const { outDataUrl, promptText: usedPrompt } = await executeComfyGeneration({
                refIds: state.selectedIds,
                promptText: prompt,
                formatPreset: settings.formatPreset || 'post',
                genMode: activeGenMode,
                qualityMode: settings.qualityMode,
                steps: chosenSteps,
                strictFaceFreeze: settings.strictFaceFreeze !== false,
                onStatus: (s) => { if (document.body.contains(statusEl)) setStatus(s); },
            });
            state.chatLastPrompt = usedPrompt;
            state.lastPromptUsed = usedPrompt;
            if (document.body.contains(promptWrap)) {
                promptWrap.open = true;
                promptTextEl.value = usedPrompt;
            }
            const lp = document.getElementById('crp-drawer-last-prompt');
            if (lp) lp.textContent = usedPrompt;

            await insertImageIntoChat(outDataUrl);
            if (document.body.contains(statusEl)) {
                setStatus(`Done (${chosenSteps} steps)! Image added to chat. Tweak the prompt or steps above to regenerate.`, 'ok');
            }
            window.toastr?.success?.('Image added to chat!', 'CharGram');
        } catch (err) {
            const em = String(err?.message || err);
            if (document.body.contains(statusEl)) setStatus(em, 'err');
            window.toastr?.error?.(em, 'CharGram');
        } finally {
            state.isGenerating = false;
            if (document.body.contains(genBtn)) {
                const curSteps = clampSteps(stepsInput.value, resolveGenerationSteps(settings));
                genBtn.disabled = false;
                useEditedBtn.disabled = false;
                if (cancelBtn) cancelBtn.style.display = 'none';
                genBtn.textContent = `Generate (${curSteps} steps)`;
            }
        }
    };

    genBtn.addEventListener('click', () => runModalGeneration(''));
    bd.querySelector('#crp-cm-regen-prompt')?.addEventListener('click', async (e) => {
        const b = e.currentTarget;
        b.disabled = true; b.textContent = 'Drafting...';
        try {
            setStatus('Drafting prompt from actual last chats via Main API + active preset...');
            const prompt = await generateImagePrompt({
                ideaText: ideaEl?.value?.trim() || '',
                expression: '',
                genMode: settings.genMode === 'new_scene' ? 'new_scene' : 'edit',
                refCount: Math.max(1, state.selectedIds.length),
                refIds: state.selectedIds,
                sourceMode: 'chat',
            });
            state.chatLastPrompt = prompt;
            state.lastPromptUsed = prompt;
            promptWrap.open = true;
            promptTextEl.value = prompt;
            const lp = document.getElementById('crp-drawer-last-prompt');
            if (lp) lp.textContent = prompt;
            const run = state.lastPresetRun;
            const via = run?.presetName ? `Main API (${run.presetName})` : 'Main API';
            setStatus(`Prompt drafted via ${via}! Edit anything above and tap "Run This Prompt".`, 'ok');
        } catch (err) {
            setStatus(String(err?.message || err), 'err');
        } finally {
            b.disabled = false; b.textContent = '↻ Draft / Regenerate Prompt';
        }
    });
    useEditedBtn?.addEventListener('click', () => {
        const edited = promptTextEl.value.trim();
        if (!edited) {
            setStatus('Draft or type a prompt first, or tap Generate above.', 'err');
            return;
        }
        runModalGeneration(edited);
    });
}

// --- Lasso / Crop / Resize Editor Modal ---
function openEditorModal(item, onDone) {
    document.getElementById('crp-modal-backdrop')?.remove();
    const sourceDataUrl = state.editedDataUrls[item.id] || item.dataUrl;
    let mode = 'crop';
    let resizeMax = 1024;
    let workingImg = null;
    let points = [];
    let cropStart = null;
    let cropEnd = null;
    let isDrawing = false;

    const backdrop = document.createElement('div');
    backdrop.id = 'crp-modal-backdrop';
    backdrop.innerHTML = `
        <div id="crp-modal">
            <div class="crp-header">
                <h3>Edit Reference (Lasso / Crop / Resize)</h3>
                <button class="crp-close" id="crp-ed-close">&times;</button>
            </div>
            <div class="crp-body">
                <div class="crp-editor-wrap">
                    <div class="crp-row-between" style="width:100%;">
                        <div class="crp-row">
                            <button type="button" class="crp-btn crp-btn-sm crp-btn-active" data-mode="crop">Crop Box</button>
                            <button type="button" class="crp-btn crp-btn-sm" data-mode="lasso">Lasso</button>
                            <button type="button" class="crp-btn crp-btn-sm" id="crp-ed-clear">Clear</button>
                        </div>
                        <div class="crp-row">
                            <span style="font-size:12px;color:#a8a8a8;">Resize:</span>
                            <select class="crp-select" id="crp-ed-resize" style="width:auto;padding:5px 8px;">
                                <option value="0">Original</option>
                                <option value="512">512px</option>
                                <option value="768">768px</option>
                                <option value="1024" selected>1024px</option>
                                <option value="1280">1280px</option>
                            </select>
                        </div>
                    </div>
                    <div class="crp-canvas-box">
                        <canvas id="crp-editor-canvas"></canvas>
                    </div>
                    <div class="crp-row-between" style="width:100%;">
                        <span style="font-size:11px;color:#8e8e8e;">Tip: loose head-and-shoulders crop preserves glasses & face best.</span>
                        <div class="crp-row">
                            <button type="button" class="crp-btn crp-btn-sm" id="crp-ed-revert">Revert Original</button>
                            <button type="button" class="crp-btn crp-btn-sm crp-btn-primary" id="crp-ed-apply">Apply</button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(backdrop);

    const canvas = backdrop.querySelector('#crp-editor-canvas');
    const c2d = canvas.getContext('2d');

    const redraw = () => {
        if (!workingImg) return;
        c2d.clearRect(0, 0, canvas.width, canvas.height);
        c2d.drawImage(workingImg, 0, 0, canvas.width, canvas.height);
        if (mode === 'lasso' && points.length > 1) {
            c2d.save();
            c2d.strokeStyle = '#0095f6';
            c2d.fillStyle = 'rgba(0,149,246,0.20)';
            c2d.lineWidth = Math.max(2, canvas.width / 250);
            c2d.beginPath();
            c2d.moveTo(points[0].x, points[0].y);
            for (let i = 1; i < points.length; i++) c2d.lineTo(points[i].x, points[i].y);
            if (!isDrawing && points.length > 2) { c2d.closePath(); c2d.fill(); }
            c2d.stroke();
            c2d.restore();
        } else if (mode === 'crop' && cropStart && cropEnd) {
            const x = Math.min(cropStart.x, cropEnd.x);
            const y = Math.min(cropStart.y, cropEnd.y);
            const w = Math.abs(cropEnd.x - cropStart.x);
            const h = Math.abs(cropEnd.y - cropStart.y);
            c2d.save();
            c2d.fillStyle = 'rgba(0,0,0,0.5)';
            c2d.fillRect(0, 0, canvas.width, canvas.height);
            c2d.clearRect(x, y, w, h);
            c2d.drawImage(workingImg, x, y, w, h, x, y, w, h);
            c2d.strokeStyle = '#0095f6';
            c2d.lineWidth = Math.max(2, canvas.width / 250);
            c2d.strokeRect(x, y, w, h);
            c2d.restore();
        }
    };

    const getPt = (e) => {
        const rect = canvas.getBoundingClientRect();
        const cx = e.touches ? e.touches[0].clientX : e.clientX;
        const cy = e.touches ? e.touches[0].clientY : e.clientY;
        return {
            x: Math.max(0, Math.min(canvas.width, (cx - rect.left) * (canvas.width / rect.width))),
            y: Math.max(0, Math.min(canvas.height, (cy - rect.top) * (canvas.height / rect.height))),
        };
    };

    const startDraw = (e) => { e.preventDefault(); isDrawing = true; const pt = getPt(e); if (mode === 'lasso') points = [pt]; else { cropStart = pt; cropEnd = pt; } redraw(); };
    const moveDraw = (e) => { if (!isDrawing) return; e.preventDefault(); const pt = getPt(e); if (mode === 'lasso') points.push(pt); else cropEnd = pt; redraw(); };
    const endDraw = () => { if (!isDrawing) return; isDrawing = false; redraw(); };

    const listenerAbort = typeof AbortController === 'function' ? new AbortController() : null;
    const winOpts = listenerAbort ? { signal: listenerAbort.signal } : false;
    const winTouchMoveOpts = listenerAbort ? { passive: false, signal: listenerAbort.signal } : { passive: false };

    canvas.addEventListener('mousedown', startDraw);
    window.addEventListener('mousemove', moveDraw, winOpts);
    window.addEventListener('mouseup', endDraw, winOpts);
    canvas.addEventListener('touchstart', startDraw, { passive: false });
    window.addEventListener('touchmove', moveDraw, winTouchMoveOpts);
    window.addEventListener('touchend', endDraw, winOpts);

    let disconnectObs = null;
    const cleanupListeners = () => {
        if (disconnectObs) { disconnectObs.disconnect(); disconnectObs = null; }
        if (listenerAbort) {
            listenerAbort.abort();
        } else {
            window.removeEventListener('mousemove', moveDraw);
            window.removeEventListener('mouseup', endDraw);
            window.removeEventListener('touchmove', moveDraw);
            window.removeEventListener('touchend', endDraw);
        }
    };

    if (typeof MutationObserver === 'function' && backdrop.parentNode) {
        disconnectObs = new MutationObserver(() => {
            if (!backdrop.isConnected) cleanupListeners();
        });
        disconnectObs.observe(backdrop.parentNode, { childList: true });
    }

    const close = () => {
        cleanupListeners();
        backdrop.remove();
    };

    backdrop.querySelector('#crp-ed-close').addEventListener('click', close);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
    backdrop.querySelectorAll('[data-mode]').forEach((b) => {
        b.addEventListener('click', () => {
            mode = b.dataset.mode;
            backdrop.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('crp-btn-active', x === b));
            points = []; cropStart = null; cropEnd = null; redraw();
        });
    });
    backdrop.querySelector('#crp-ed-resize').addEventListener('change', (e) => { resizeMax = Number(e.target.value) || 0; });
    backdrop.querySelector('#crp-ed-clear').addEventListener('click', () => { points = []; cropStart = null; cropEnd = null; redraw(); });
    backdrop.querySelector('#crp-ed-revert').addEventListener('click', () => {
        delete state.editedDataUrls[item.id];
        delete item.refAnalysis;
        delete item.refAnalysisHash;
        delete item.refFraming;
        close();
        onDone?.();
    });
    backdrop.querySelector('#crp-ed-apply').addEventListener('click', () => {
        if (!workingImg) return;
        let out = document.createElement('canvas');
        const octx = out.getContext('2d');
        if (mode === 'lasso' && points.length > 2) {
            let minX = canvas.width, minY = canvas.height, maxX = 0, maxY = 0;
            points.forEach((p) => { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); });
            out.width = Math.max(16, Math.round(maxX - minX));
            out.height = Math.max(16, Math.round(maxY - minY));
            octx.beginPath();
            octx.moveTo(points[0].x - minX, points[0].y - minY);
            for (let i = 1; i < points.length; i++) octx.lineTo(points[i].x - minX, points[i].y - minY);
            octx.closePath();
            octx.clip();
            octx.drawImage(workingImg, -minX, -minY, canvas.width, canvas.height);
        } else if (mode === 'crop' && cropStart && cropEnd) {
            const x = Math.round(Math.min(cropStart.x, cropEnd.x));
            const y = Math.round(Math.min(cropStart.y, cropEnd.y));
            const w = Math.max(16, Math.round(Math.abs(cropEnd.x - cropStart.x)));
            const h = Math.max(16, Math.round(Math.abs(cropEnd.y - cropStart.y)));
            out.width = w; out.height = h;
            octx.drawImage(workingImg, x, y, w, h, 0, 0, w, h);
        } else {
            out.width = canvas.width; out.height = canvas.height;
            octx.drawImage(workingImg, 0, 0, canvas.width, canvas.height);
        }
        if (resizeMax > 0) {
            const ms = Math.max(out.width, out.height);
            if (ms !== resizeMax) {
                const s = resizeMax / ms;
                const rc = document.createElement('canvas');
                rc.width = Math.max(32, Math.round((out.width * s) / 8) * 8);
                rc.height = Math.max(32, Math.round((out.height * s) / 8) * 8);
                rc.getContext('2d').drawImage(out, 0, 0, rc.width, rc.height);
                out = rc;
            }
        }
        state.editedDataUrls[item.id] = out.toDataURL('image/png');
        delete item.refAnalysis;
        delete item.refAnalysisHash;
        delete item.refFraming;
        close();
        onDone?.();
    });

    loadImageEl(sourceDataUrl).then((img) => {
        workingImg = img;
        const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        redraw();
    });
}

// --- Fullscreen Story Viewer (supports Character Stories & Your Stories + Replies) ---
function openStoryViewer(ig, startIdx = 0, storyFilter = 'all') {
    const getVisibleStories = () => {
        const all = Array.isArray(ig.stories) ? ig.stories : [];
        if (storyFilter === 'char') return all.filter((s) => s.authorType !== 'user');
        if (storyFilter === 'user') return all.filter((s) => s.authorType === 'user');
        return all;
    };
    if (!getVisibleStories().length) return;
    document.getElementById('crp-story-viewer')?.remove();
    let idx = Math.max(0, Math.min(getVisibleStories().length - 1, startIdx));
    const avatarSrc = resolveProfileAvatar(ig);
    const info = getCharInfo();
    const userInfo = getUserInfo();

    const viewer = document.createElement('div');
    viewer.id = 'crp-story-viewer';
    document.body.appendChild(viewer);

    const render = () => {
        const list = getVisibleStories();
        if (!list.length) { viewer.remove(); return; }
        idx = Math.max(0, Math.min(list.length - 1, idx));
        const st = list[idx];
        if (!st) { viewer.remove(); return; }
        st.replies = Array.isArray(st.replies) ? st.replies : [];
        const isUserStory = st.authorType === 'user';
        const ownerHandle = isUserStory ? (st.authorHandle || userInfo.handle) : ig.profile.handle;
        const ownerDisplay = isUserStory ? (st.authorName || userInfo.name) : ig.profile.displayName;
        const ownerAvatar = isUserStory ? '' : avatarSrc;

        viewer.innerHTML = `
            <div class="crp-sv-frame">
                <img class="crp-sv-img" src="${st.dataUrl}" alt="story" />
                <div class="crp-sv-top">
                    <div class="crp-sv-bars">
                        ${list.map((_, i) => `<div class="crp-sv-bar"><i style="width:${i <= idx ? '100%' : '0%'}"></i></div>`).join('')}
                    </div>
                    <div class="crp-row-between">
                        <div class="crp-row">
                            ${avatarHtml(ownerAvatar, ownerDisplay, 'crp-ig-post-avatar')}
                            <div>
                                <div class="crp-ig-post-handle">
                                    ${escHtml(ownerHandle)}
                                    ${isUserStory ? `<span class="crp-ig-you-badge">Your Story</span>` : ''}
                                </div>
                                <div class="crp-ig-post-loc">${timeAgo(st.createdAt)}${st.location ? ` · ${escHtml(st.location)}` : ''}</div>
                            </div>
                        </div>
                        <div class="crp-row">
                            <button class="crp-btn crp-btn-sm" id="crp-sv-gen-replies" title="Generate replies from ${escHtml(info.name)} & followers" style="padding:4px 8px;font-size:11px;">✨ Replies</button>
                            <button class="crp-ig-icon-btn" id="crp-sv-del" title="Delete story"><i class="fa-solid fa-trash"></i></button>
                            <button class="crp-ig-icon-btn" id="crp-sv-close">&times;</button>
                        </div>
                    </div>
                </div>
                <div class="crp-sv-tap-left" id="crp-sv-prev"></div>
                <div class="crp-sv-tap-right" id="crp-sv-next"></div>
                <div class="crp-sv-bottom">
                    ${st.caption ? `<div class="crp-sv-caption">${escHtml(st.caption)}</div>` : ''}
                    ${st.replies.length ? `
                        <div class="crp-sv-replies">
                            ${st.replies.map((r) => {
                                const byChar = isCommentByChar(r, ig.profile, info);
                                const dynOpts = !byChar && Array.isArray(r.replyOptions) ? r.replyOptions : [];
                                return `
                                    <div class="crp-sv-reply-item ${byChar ? 'is-char' : ''}">
                                        <div class="crp-sv-reply-main">
                                            <span class="crp-sv-reply-text"><b>${escHtml(r.author)}</b> ${escHtml(r.text)}</span>
                                            <div class="crp-sv-reply-acts">
                                                ${!byChar ? `<button type="button" class="crp-ig-reply-btn" data-sv-char-reply="${escHtml(r.id)}" title="Make ${escHtml(info.name)} reply to @${escHtml(r.author)}">Reply</button>` : ''}
                                                ${!byChar ? `<button type="button" class="crp-dyn-gen-mini" data-sv-dyn-gen="${escHtml(r.id)}" title="${dynOpts.length ? 'Generate brand-new AI reply buttons for this story reply' : 'Generate context & memory-aware AI reply buttons'}">${dynOpts.length ? '↻' : '✨'}</button>` : ''}
                                                <button type="button" class="crp-ig-comment-del" data-sv-del-reply="${escHtml(r.id)}" title="Delete">&times;</button>
                                            </div>
                                        </div>
                                        ${dynOpts.length ? `
                                            <div class="crp-dyn-reply-row crp-sv-dyn-row">
                                                ${dynOpts.map((opt, oi) => `<button type="button" class="crp-dyn-chip" data-sv-dyn-reply="${escHtml(r.id)}" data-opt-idx="${oi}" title="${escHtml(opt.intent || opt.label)}">${escHtml(opt.label)}</button>`).join('')}
                                            </div>
                                        ` : ''}
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    ` : ''}
                    <div class="crp-row">
                        <input class="crp-input" id="crp-sv-reply" placeholder="${isUserStory ? 'Add a reply to your story...' : 'Reply to story...'}" style="flex:1; border-radius:999px; background:rgba(0,0,0,0.65);" />
                        <button class="crp-btn crp-btn-primary crp-btn-sm" id="crp-sv-send">Send</button>
                    </div>
                    <label style="display:flex;align-items:center;gap:6px;font-size:11px;color:#d4d4d4;cursor:pointer;">
                        <input type="checkbox" id="crp-sv-to-chat" ${isUserStory ? '' : 'checked'} />
                        Also send my reply to TauriTavern chat
                    </label>
                </div>
            </div>
        `;

        viewer.querySelector('#crp-sv-close').addEventListener('click', () => viewer.remove());
        viewer.querySelector('#crp-sv-prev').addEventListener('click', () => { if (idx > 0) { idx--; render(); } });
        viewer.querySelector('#crp-sv-next').addEventListener('click', () => { if (idx < list.length - 1) { idx++; render(); } else viewer.remove(); });
        viewer.querySelector('#crp-sv-del').addEventListener('click', async () => {
            ig.stories = ig.stories.filter((s) => s.id !== st.id);
            await saveIgData(ig);
            if (!getVisibleStories().length) { viewer.remove(); renderIgApp(); return; }
            idx = Math.min(idx, getVisibleStories().length - 1);
            render();
            renderIgApp();
        });

        viewer.querySelector('#crp-sv-gen-replies').addEventListener('click', async (e) => {
            const b = e.currentTarget;
            b.disabled = true;
            b.textContent = '...';
            try {
                const replies = await generateStoryReplies(st, ig.profile);
                for (const r of replies) {
                    st.replies.push({
                        id: uid('sr'),
                        author: r.author,
                        text: r.text,
                        persona: r.persona || '',
                        replyOptions: Array.isArray(r.replyOptions) ? r.replyOptions : [],
                        isChar: r.isChar,
                        isUser: false,
                        createdAt: Date.now(),
                    });
                }
                await saveIgData(ig);
                render();
                renderIgApp();
            } catch (err) {
                window.toastr?.error?.(err.message, 'CharGram');
                b.disabled = false;
                b.textContent = '✨ Replies';
            }
        });

        viewer.querySelectorAll('[data-sv-char-reply]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const rid = btn.dataset.svCharReply;
                const target = st.replies.find((r) => r.id === rid);
                if (!target) return;
                btn.disabled = true;
                btn.textContent = '...';
                try {
                    const replies = await generateStoryReplies(st, ig.profile, '', target);
                    if (replies.length) {
                        st.replies.push({ id: uid('sr'), author: ig.profile.handle, text: replies[0].text, isChar: true, isUser: false, replyToId: target.id, createdAt: Date.now() });
                        await saveIgData(ig);
                        render();
                        renderIgApp();
                    }
                } catch (err) {
                    window.toastr?.error?.(err.message, 'CharGram');
                    btn.disabled = false;
                    btn.textContent = 'Reply';
                }
            });
        });

        viewer.querySelectorAll('[data-sv-dyn-gen]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const rid = btn.dataset.svDynGen;
                const target = st.replies.find((r) => r.id === rid);
                if (!target) return;
                const prevLabels = Array.isArray(target.replyOptions) ? target.replyOptions.map((o) => o.label) : [];
                btn.disabled = true;
                btn.textContent = '...';
                try {
                    const freshBtns = await generateDynamicReplyButtonsForStoryReply(st, target, ig.profile, { count: 3, avoidLabels: prevLabels });
                    if (freshBtns.length) {
                        target.replyOptions = freshBtns;
                        await saveIgData(ig);
                        render();
                    }
                } catch (err) {
                    window.toastr?.error?.(err.message, 'CharGram');
                    btn.disabled = false;
                    btn.textContent = prevLabels.length ? '↻' : '✨';
                }
            });
        });

        viewer.querySelectorAll('[data-sv-dyn-reply]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const rid = btn.dataset.svDynReply;
                const optIdx = Number(btn.dataset.optIdx);
                const target = st.replies.find((r) => r.id === rid);
                const action = target && Array.isArray(target.replyOptions) ? target.replyOptions[optIdx] : null;
                if (!target || !action) return;
                const origLabel = btn.textContent;
                btn.disabled = true;
                btn.textContent = '...';
                try {
                    const replies = await generateStoryReplies(st, ig.profile, '', target, { customReplyAction: action });
                    if (replies.length) {
                        st.replies.push({ id: uid('sr'), author: ig.profile.handle, text: replies[0].text, isChar: true, isUser: false, replyToId: target.id, createdAt: Date.now() });
                        await saveIgData(ig);
                        render();
                        renderIgApp();
                    }
                } catch (err) {
                    window.toastr?.error?.(err.message, 'CharGram');
                    btn.disabled = false;
                    btn.textContent = origLabel;
                }
            });
        });

        viewer.querySelectorAll('[data-sv-del-reply]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const rid = btn.dataset.svDelReply;
                st.replies = st.replies.filter((r) => r.id !== rid);
                await saveIgData(ig);
                render();
            });
        });

        const sendStoryReply = async () => {
            const inp = viewer.querySelector('#crp-sv-reply');
            const val = inp.value.trim();
            if (!val) return;
            const toChat = viewer.querySelector('#crp-sv-to-chat')?.checked;
            const userRep = { id: uid('sr'), author: userInfo.handle, text: val, isUser: true, isChar: false, createdAt: Date.now() };
            st.replies.push(userRep);
            inp.value = '';
            await saveIgData(ig);
            render();

            if (toChat) {
                const ctx = getCtx();
                if (ctx?.chat) {
                    const msg = {
                        name: userInfo.name,
                        is_user: true,
                        is_system: false,
                        send_date: new Date().toISOString(),
                        mes: `[Replied to ${ownerHandle}'s Story${st.caption ? ` "${st.caption}"` : ''}:] ${val}`,
                    };
                    ctx.chat.push(msg);
                    ctx.addOneMessage?.(msg);
                    await ctx.saveChat?.();
                    window.toastr?.success?.('Sent story reply to chat!', 'CharGram');
                }
            }

            if (getSettings().autoReplyComments) {
                try {
                    const replies = await generateStoryReplies(st, ig.profile, isUserStory ? '' : val, isUserStory ? userRep : null);
                    if (replies.length) {
                        st.replies.push({ id: uid('sr'), author: ig.profile.handle, text: replies[0].text, isChar: true, isUser: false, replyToId: userRep.id, createdAt: Date.now() });
                        await saveIgData(ig);
                        render();
                        renderIgApp();
                    }
                } catch (_) {}
            }
        };

        viewer.querySelector('#crp-sv-send').addEventListener('click', sendStoryReply);
        viewer.querySelector('#crp-sv-reply').addEventListener('keydown', (e) => { if (e.key === 'Enter') sendStoryReply(); });
    };
    render();
}

// --- Pure helper to build a Post or Story record for either Character (e.g. Maklang) or User ("You") ---
function buildUploadedMediaRecord({ ig, info, userInfo, authorType = 'user', format = 'post', mediaUrl, caption = '', location = '', visionDesc = '' }) {
    const isCharAuthor = authorType === 'char';
    const authorName = isCharAuthor ? (ig?.profile?.displayName || info?.name || 'Character') : (userInfo?.name || 'User');
    const authorHandle = isCharAuthor ? (ig?.profile?.handle || info?.handle || 'character') : (userInfo?.handle || 'user');
    const base = {
        id: uid(format === 'story' ? 'story' : 'post'),
        authorType: isCharAuthor ? 'char' : 'user',
        authorName,
        authorHandle,
        dataUrl: mediaUrl,
        caption: String(caption || '').trim(),
        location: String(location || '').trim(),
        prompt: '',
        visionDesc: String(visionDesc || '').trim(),
        createdAt: Date.now(),
    };
    if (format === 'story') {
        return { ...base, replies: [] };
    }
    return {
        ...base,
        likes: isCharAuthor ? Math.floor(32 + Math.random() * 140) : Math.floor(8 + Math.random() * 45),
        liked: false,
        comments: [],
    };
}

// --- Upload Photo & Create Post / Story Modal (Supports Posting as Character e.g. Maklang OR as You!) ---
function openUserPostModal(ig, defaultFormat = 'post', defaultAuthorType = 'user') {
    document.getElementById('crp-modal-backdrop')?.remove();
    const info = getCharInfo();
    const userInfo = getUserInfo();
    const settings = getSettings();
    let chosenFormat = defaultFormat === 'story' ? 'story' : 'post';
    let chosenAuthor = defaultAuthorType === 'char' ? 'char' : 'user';
    let uploadedDataUrl = '';
    let uploadedVisionDesc = '';
    let themeIdx = 0;

    const backdrop = document.createElement('div');
    backdrop.id = 'crp-modal-backdrop';
    backdrop.innerHTML = `
        <div id="crp-modal">
            <div class="crp-header">
                <h3 id="crp-up-title"></h3>
                <button class="crp-close" id="crp-up-close">&times;</button>
            </div>
            <div class="crp-body">
                <div>
                    <span class="crp-label">Who is posting?</span>
                    <div class="crp-seg-2">
                        <button type="button" class="crp-seg-btn ${chosenAuthor === 'char' ? 'active' : ''}" id="crp-up-auth-char">👩 @${escHtml(ig.profile.handle)} (${escHtml(info.name)})</button>
                        <button type="button" class="crp-seg-btn ${chosenAuthor === 'user' ? 'active' : ''}" id="crp-up-auth-user">🧑 @${escHtml(userInfo.handle)} (You)</button>
                    </div>
                </div>
                <div class="crp-seg-2">
                    <button type="button" class="crp-seg-btn ${chosenFormat === 'post' ? 'active' : ''}" id="crp-up-fmt-post">Feed Post</button>
                    <button type="button" class="crp-seg-btn ${chosenFormat === 'story' ? 'active' : ''}" id="crp-up-fmt-story">Story</button>
                </div>
                <div class="crp-row-between" style="flex-wrap:wrap;gap:6px;">
                    <span class="crp-label" style="margin:0;">Photo (upload from device — or create a text card)</span>
                    <div class="crp-row" style="flex-wrap:wrap;">
                        <input type="file" id="crp-up-file" accept="image/*" style="display:none;" />
                        <button type="button" class="crp-btn crp-btn-sm crp-btn-primary" id="crp-up-pick">📤 Upload Photo</button>
                        <button type="button" class="crp-btn crp-btn-sm" id="crp-up-vision-scan" style="display:none;" title="Scan this photo with Gemma 4 Vision so comments & captions see the real pixels">👁️ Inspect Photo</button>
                        <button type="button" class="crp-btn crp-btn-sm" id="crp-up-vision-cap" style="display:none;" title="Inspect photo with Gemma 4 Vision and write a natural caption">✨ Vision Caption</button>
                        <button type="button" class="crp-btn crp-btn-sm" id="crp-up-clear" style="display:none;">Clear</button>
                    </div>
                </div>
                <label style="display:flex;align-items:center;gap:8px;font-size:11px;color:#9ee8be;cursor:pointer;">
                    <input type="checkbox" id="crp-up-auto-vision" ${settings.useVisionCaptioning !== false ? 'checked' : ''} />
                    👁️ Auto-inspect uploaded photo with Gemma 4 Vision right after selecting it
                </label>
                <div id="crp-up-preview" class="crp-preview" style="display:none;"></div>
                <div id="crp-up-vision-box" class="crp-vision-box" style="display:none;"></div>
                <div id="crp-up-themes-wrap">
                    <span class="crp-label">Text Card Theme (used when no photo is uploaded)</span>
                    <div class="crp-row" id="crp-up-themes">
                        <button type="button" class="crp-swatch active" data-t="0" style="background:linear-gradient(135deg,#1e1b4b,#db2777);" title="Sunset"></button>
                        <button type="button" class="crp-swatch" data-t="1" style="background:linear-gradient(135deg,#0f172a,#2563eb);" title="Midnight"></button>
                        <button type="button" class="crp-swatch" data-t="2" style="background:linear-gradient(135deg,#064e3b,#14b8a6);" title="Emerald"></button>
                        <button type="button" class="crp-swatch" data-t="3" style="background:linear-gradient(135deg,#451a03,#f97316);" title="Amber"></button>
                        <button type="button" class="crp-swatch" data-t="4" style="background:linear-gradient(135deg,#18181b,#71717a);" title="Noir"></button>
                    </div>
                </div>
                <label class="crp-label">Caption / Story Text
                    <textarea class="crp-textarea" id="crp-up-caption" placeholder=""></textarea>
                </label>
                <label class="crp-label">Location (optional)
                    <input class="crp-input" id="crp-up-loc" placeholder="e.g. Kuala Lumpur, Office, Home..." />
                </label>
                <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:#e0e0e0;cursor:pointer;">
                    <input type="checkbox" id="crp-up-auto" checked />
                    <span id="crp-up-auto-label"></span>
                </label>
                <div class="crp-status" id="crp-up-status"></div>
                <button type="button" class="crp-btn crp-btn-ig" id="crp-up-pub" style="width:100%;"></button>
            </div>
        </div>
    `;
    document.body.appendChild(backdrop);

    const titleEl = backdrop.querySelector('#crp-up-title');
    const authCharBtn = backdrop.querySelector('#crp-up-auth-char');
    const authUserBtn = backdrop.querySelector('#crp-up-auth-user');
    const fmtPostBtn = backdrop.querySelector('#crp-up-fmt-post');
    const fmtStoryBtn = backdrop.querySelector('#crp-up-fmt-story');
    const pubBtn = backdrop.querySelector('#crp-up-pub');
    const fileInp = backdrop.querySelector('#crp-up-file');
    const previewEl = backdrop.querySelector('#crp-up-preview');
    const visionBox = backdrop.querySelector('#crp-up-vision-box');
    const visionScanBtn = backdrop.querySelector('#crp-up-vision-scan');
    const visionCapBtn = backdrop.querySelector('#crp-up-vision-cap');
    const autoVisionChk = backdrop.querySelector('#crp-up-auto-vision');
    const clearBtn = backdrop.querySelector('#crp-up-clear');
    const themesWrap = backdrop.querySelector('#crp-up-themes-wrap');
    const captionEl = backdrop.querySelector('#crp-up-caption');
    const autoLabelEl = backdrop.querySelector('#crp-up-auto-label');
    const statusEl = backdrop.querySelector('#crp-up-status');

    const syncComposerLabels = () => {
        const isChar = chosenAuthor === 'char';
        authCharBtn.classList.toggle('active', isChar);
        authUserBtn.classList.toggle('active', !isChar);
        fmtPostBtn.classList.toggle('active', chosenFormat === 'post');
        fmtStoryBtn.classList.toggle('active', chosenFormat === 'story');
        titleEl.textContent = isChar
            ? `Post as @${ig.profile.handle} (${info.name})`
            : `Post as @${userInfo.handle} (You)`;
        captionEl.placeholder = isChar
            ? `Write ${info.name}'s caption (or tap ✨ Vision Caption after uploading a photo)...`
            : `What are you posting? ${info.name} and followers will react to this...`;
        autoLabelEl.innerHTML = isChar
            ? `Auto-generate follower comments &amp; <b>${escHtml(info.name)}</b>'s replies right away`
            : `Auto-get reply from <b>${escHtml(info.name)}</b> &amp; random followers right away`;
        pubBtn.textContent = isChar
            ? (chosenFormat === 'story' ? `Publish ${info.name}'s Story` : `Publish ${info.name}'s Post`)
            : (chosenFormat === 'story' ? 'Publish My Story' : 'Publish My Post');
    };
    syncComposerLabels();

    authCharBtn.addEventListener('click', () => { chosenAuthor = 'char'; syncComposerLabels(); });
    authUserBtn.addEventListener('click', () => { chosenAuthor = 'user'; syncComposerLabels(); });
    fmtPostBtn.addEventListener('click', () => { chosenFormat = 'post'; syncComposerLabels(); });
    fmtStoryBtn.addEventListener('click', () => { chosenFormat = 'story'; syncComposerLabels(); });

    let activeVisionPromise = null;
    let activeVisionAbort = null;
    let activeVisionTimer = null;

    const stopVisionTimer = () => {
        if (activeVisionTimer) { clearInterval(activeVisionTimer); activeVisionTimer = null; }
    };

    const renderVisionBox = (stateMode, text = '', canCancel = false) => {
        if (!stateMode) {
            visionBox.style.display = 'none';
            visionBox.innerHTML = '';
            return;
        }
        visionBox.style.display = '';
        visionBox.className = `crp-vision-box ${stateMode}`;
        if (stateMode === 'loading') {
            visionBox.innerHTML = `
                <div class="crp-row-between" style="gap:8px;align-items:center;">
                    <div class="crp-vision-head" id="crp-up-vis-progress">${escHtml(text || '👁️ Gemma 4 Vision is looking at this photo...')}</div>
                    ${canCancel ? `<button type="button" class="crp-btn crp-btn-sm crp-btn-danger" id="crp-up-vis-cancel" style="padding:2px 8px;font-size:10px;">Cancel</button>` : ''}
                </div>
            `;
            visionBox.querySelector('#crp-up-vis-cancel')?.addEventListener('click', () => {
                activeVisionAbort?.abort();
            });
        } else if (stateMode === 'ok') {
            visionBox.innerHTML = `
                <div class="crp-vision-head">👁️ Gemma 4 Vision sees (active for comments &amp; caption):</div>
                <div class="crp-vision-text">${escHtml(text)}</div>
            `;
        } else {
            visionBox.innerHTML = `
                <div class="crp-vision-head">⚠️ Vision could not see the photo</div>
                <div class="crp-vision-text">${escHtml(text)}</div>
            `;
        }
    };

    const runVisionInspect = async ({ silentToast = false } = {}) => {
        if (!uploadedDataUrl) return '';
        if (activeVisionPromise) return activeVisionPromise;
        activeVisionAbort = typeof AbortController === 'function' ? new AbortController() : null;
        const startedAt = Date.now();
        let stageLabel = 'Starting Vision';
        visionScanBtn.disabled = true;
        visionScanBtn.textContent = '👁️ Scanning...';
        renderVisionBox('loading', `👁️ Gemma 4 Vision scanning (0s · ${stageLabel})...`, true);
        statusEl.textContent = 'Gemma 4 Vision is inspecting the photo pixels...';
        statusEl.className = 'crp-status';
        const tick = () => {
            const secs = Math.floor((Date.now() - startedAt) / 1000);
            const progEl = visionBox.querySelector('#crp-up-vis-progress');
            if (progEl) progEl.textContent = `👁️ Gemma 4 Vision scanning (${secs}s · ${stageLabel})...`;
        };
        activeVisionTimer = setInterval(tick, 1000);
        activeVisionPromise = (async () => {
            try {
                const tempItem = { dataUrl: uploadedDataUrl, visionDesc: '' };
                const desc = await inspectImageWithVision(tempItem, '', {
                    forceRefresh: true,
                    throwOnFailure: true,
                    timeoutMs: 90000,
                    signal: activeVisionAbort?.signal || null,
                    onProgress: (stg) => { stageLabel = stg; tick(); },
                });
                uploadedVisionDesc = tempItem.visionDesc || desc || '';
                const secs = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
                renderVisionBox('ok', uploadedVisionDesc);
                statusEl.textContent = `👁️ Vision scanned in ${secs}s via ${state.lastPresetRun?.path || 'active API'}!`;
                statusEl.className = 'crp-status ok';
                return uploadedVisionDesc;
            } catch (err) {
                uploadedVisionDesc = '';
                const msg = err?.message || String(err);
                renderVisionBox('err', msg);
                statusEl.textContent = `Vision failed: ${msg}`;
                statusEl.className = 'crp-status err';
                if (!silentToast) window.toastr?.warning?.(msg, 'Gemma 4 Vision');
                throw err;
            } finally {
                stopVisionTimer();
                activeVisionPromise = null;
                activeVisionAbort = null;
                visionScanBtn.disabled = false;
                visionScanBtn.textContent = '👁️ Inspect Photo';
            }
        })();
        return activeVisionPromise;
    };

    const closeModal = () => {
        activeVisionAbort?.abort();
        stopVisionTimer();
        backdrop.remove();
    };
    backdrop.querySelector('#crp-up-close').addEventListener('click', closeModal);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });
    backdrop.querySelector('#crp-up-pick').addEventListener('click', () => fileInp.click());
    clearBtn.addEventListener('click', () => {
        activeVisionAbort?.abort();
        stopVisionTimer();
        uploadedDataUrl = '';
        uploadedVisionDesc = '';
        fileInp.value = '';
        previewEl.style.display = 'none';
        previewEl.innerHTML = '';
        visionScanBtn.style.display = 'none';
        visionCapBtn.style.display = 'none';
        clearBtn.style.display = 'none';
        themesWrap.style.display = '';
        renderVisionBox('');
    });
    fileInp.addEventListener('change', async () => {
        const f = fileInp.files?.[0];
        if (!f) return;
        activeVisionAbort?.abort();
        stopVisionTimer();
        const rawDataUrl = await fileToDataUrl(f);
        uploadedDataUrl = await compressMediaDataUrl(rawDataUrl, 1440, 0.90);
        uploadedVisionDesc = '';
        previewEl.innerHTML = `<img src="${uploadedDataUrl}" alt="preview" />`;
        previewEl.style.display = '';
        visionScanBtn.style.display = '';
        visionCapBtn.style.display = '';
        clearBtn.style.display = '';
        themesWrap.style.display = 'none';
        renderVisionBox('');
        if (autoVisionChk?.checked && getSettings().useVisionCaptioning !== false) {
            runVisionInspect({ silentToast: true }).catch(() => {});
        }
    });
    visionScanBtn.addEventListener('click', () => {
        runVisionInspect({ silentToast: false }).catch(() => {});
    });
    visionCapBtn.addEventListener('click', async () => {
        if (!uploadedDataUrl) return;
        visionCapBtn.disabled = true;
        visionCapBtn.textContent = '✨ Writing...';
        try {
            if (!uploadedVisionDesc) {
                await runVisionInspect({ silentToast: true });
            }
            statusEl.textContent = chosenAuthor === 'char'
                ? `Writing ${info.name}'s caption from what Vision saw...`
                : `Writing your caption from what Vision saw...`;
            statusEl.className = 'crp-status';
            let cleanCap = '';
            // Reuse uploadedVisionDesc directly without re-uploading the image a 2nd time (2x faster!)
            if (chosenAuthor === 'char') {
                cleanCap = await generateCaptionForScene(uploadedVisionDesc || '', chosenFormat, uploadedVisionDesc ? '' : uploadedDataUrl);
            } else {
                const igVoiceGuide = getIgCommentStyleGuide(getSettings());
                const cap = await callLLM(
                    `Write ONE casual, realistic Instagram ${chosenFormat === 'story' ? 'story' : 'post'} caption (1-2 short natural sentences) from ${userInfo.name}'s POV reacting to the photo. Follow the active preset as #1 priority.${igVoiceGuide ? `\n${igVoiceGuide}` : ''} Output ONLY the caption text.`,
                    uploadedVisionDesc ? `What is in the photo:\n${uploadedVisionDesc}\n\nWrite ${userInfo.name}'s casual IG caption.` : `Inspect the photo and write ${userInfo.name}'s casual IG caption.`,
                    140,
                    { subsystem: 'charGram', preferPresetSandwich: true, strictJson: false, includeRecentChat: false, imageDataUrl: uploadedVisionDesc ? '' : uploadedDataUrl },
                );
                cleanCap = stripReasoningBlocks(cap).replace(/^["'`]+|["'`]+$/g, '').trim();
            }
            if (cleanCap) captionEl.value = cleanCap;
            statusEl.textContent = uploadedVisionDesc ? '✨ Caption written from Gemma 4 Vision!' : 'Caption generated from your photo!';
            statusEl.className = 'crp-status ok';
        } catch (err) {
            statusEl.textContent = `Vision caption failed: ${err?.message || err}`;
            statusEl.className = 'crp-status err';
        } finally {
            visionCapBtn.disabled = false;
            visionCapBtn.textContent = '✨ Vision Caption';
        }
    });
    backdrop.querySelectorAll('#crp-up-themes .crp-swatch').forEach((s) => {
        s.addEventListener('click', () => {
            themeIdx = Number(s.dataset.t) || 0;
            backdrop.querySelectorAll('#crp-up-themes .crp-swatch').forEach((x) => x.classList.toggle('active', x === s));
        });
    });

    pubBtn.addEventListener('click', async () => {
        const caption = captionEl.value.trim();
        const location = backdrop.querySelector('#crp-up-loc').value.trim();
        const autoReact = backdrop.querySelector('#crp-up-auto').checked;
        const isChar = chosenAuthor === 'char';
        if (!uploadedDataUrl && !caption) {
            statusEl.textContent = 'Upload a photo or write a caption/text first.';
            statusEl.className = 'crp-status err';
            return;
        }
        pubBtn.disabled = true;
        const mediaUrl = uploadedDataUrl || createTextCardDataUrl(caption, themeIdx, chosenFormat);
        try {
            if (chosenFormat === 'story') {
                const newStory = buildUploadedMediaRecord({
                    ig, info, userInfo,
                    authorType: chosenAuthor,
                    format: 'story',
                    mediaUrl,
                    caption,
                    location,
                    visionDesc: uploadedVisionDesc,
                });
                ig.stories.unshift(newStory);
                await saveIgData(ig);
                if (autoReact) {
                    statusEl.textContent = isChar
                        ? `Posted ${info.name}'s story! Generating follower replies...`
                        : `Posted! Waiting for ${info.name} & followers to reply...`;
                    statusEl.className = 'crp-status';
                    try {
                        const replies = await generateStoryReplies(newStory, ig.profile);
                        for (const r of replies) {
                            newStory.replies.push({ id: uid('sr'), author: r.author, text: r.text, isChar: r.isChar, isUser: false, createdAt: Date.now() });
                        }
                        await saveIgData(ig);
                    } catch (err) {
                        window.toastr?.error?.(`Story posted, but replies failed: ${err.message}`, 'CharGram');
                    }
                }
                backdrop.remove();
                state.activeTab = 'feed';
                renderIgApp();
                openStoryViewer(ig, 0, isChar ? 'char' : 'user');
            } else {
                const newPost = buildUploadedMediaRecord({
                    ig, info, userInfo,
                    authorType: chosenAuthor,
                    format: 'post',
                    mediaUrl,
                    caption,
                    location,
                    visionDesc: uploadedVisionDesc,
                });
                ig.posts.unshift(newPost);
                await saveIgData(ig);
                if (autoReact) {
                    statusEl.textContent = isChar
                        ? `Posted for ${info.name}! Generating follower comments & ${info.name}'s replies...`
                        : `Posted! Getting ${info.name}'s comment & follower reactions...`;
                    statusEl.className = 'crp-status';
                    try {
                        if (isChar) {
                            const followerComments = await generateAiCommentsForPost(newPost);
                            for (const c of followerComments) {
                                newPost.comments.push({
                                    id: uid('c'),
                                    author: String(c.author || 'friend').replace(/^@/, ''),
                                    text: c.text,
                                    persona: c.persona || '',
                                    replyOptions: Array.isArray(c.replyOptions) ? c.replyOptions : [],
                                    isChar: isCommentByChar(c, ig.profile, info),
                                    isUser: false,
                                    createdAt: Date.now(),
                                });
                            }
                            if (getSettings().autoReplyComments && newPost.comments.some((c) => !c.isChar)) {
                                try {
                                    const replies = await generateCharRepliesBatch(newPost, ig.profile, 2);
                                    for (const r of replies) {
                                        newPost.comments.push({
                                            id: uid('c'),
                                            author: ig.profile.handle,
                                            text: r.text,
                                            isChar: true,
                                            isUser: false,
                                            replyToId: r.replyToId,
                                            createdAt: Date.now(),
                                        });
                                        if (r.replyToId) {
                                            const orig = newPost.comments.find((x) => x.id === r.replyToId);
                                            if (orig) orig.repliedByChar = true;
                                        }
                                    }
                                } catch (_) {}
                            }
                        } else {
                            const reactions = await generateReactionsToUserPost(newPost, ig.profile, { includeFollowers: true });
                            for (const c of reactions) {
                                newPost.comments.push({
                                    id: uid('c'),
                                    author: c.author,
                                    text: c.text,
                                    persona: c.persona || '',
                                    replyOptions: Array.isArray(c.replyOptions) ? c.replyOptions : [],
                                    isChar: c.isChar,
                                    isUser: false,
                                    createdAt: Date.now(),
                                });
                            }
                        }
                        await saveIgData(ig);
                    } catch (err) {
                        window.toastr?.error?.(`Post published, but reactions failed: ${err.message}`, 'CharGram');
                    }
                }
                backdrop.remove();
                state.activeTab = 'feed';
                renderIgApp();
                window.toastr?.success?.(
                    isChar ? `Published photo post for ${info.name} (@${ig.profile.handle})!` : 'Published your post to CharGram!',
                    'CharGram',
                );
            }
        } finally {
            pubBtn.disabled = false;
        }
    });
}

// --- Post Detail Modal (from Profile Grid) ---
function openPostDetailModal(ig, postId) {
    const post = ig.posts.find((p) => p.id === postId);
    if (!post) return;
    document.getElementById('crp-modal-backdrop')?.remove();
    const backdrop = document.createElement('div');
    backdrop.id = 'crp-modal-backdrop';
    backdrop.innerHTML = `
        <div id="crp-modal">
            <div class="crp-header">
                <h3>@${escHtml(ig.profile.handle)}</h3>
                <button class="crp-close" id="crp-pd-close">&times;</button>
            </div>
            <div class="crp-body" style="padding:0;">
                <div id="crp-pd-slot"></div>
            </div>
        </div>
    `;
    document.body.appendChild(backdrop);
    backdrop.querySelector('#crp-pd-close').addEventListener('click', () => backdrop.remove());
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });
    const slot = backdrop.querySelector('#crp-pd-slot');
    slot.appendChild(buildPostCardElement(ig, post, (evt) => {
        if (evt?.type === 'delete' || !ig.posts.some((p) => p.id === postId)) {
            backdrop.remove();
            renderIgApp();
            return;
        }
        // Silently sync matching feed card behind the modal without scrolling #crp-ig-main
        const feedCard = document.querySelector(`#crp-ig-main .crp-ig-post[data-post-id="${escapeAttrValue(postId)}"]`);
        if (feedCard && evt?.inPlace) {
            replacePostCardInPlace(feedCard, ig, post, (innerEvt) => {
                if (innerEvt?.type === 'delete' || !ig.posts.some((p) => p.id === post.id)) renderIgApp();
                else if (innerEvt?.type === 'to-story') renderIgApp();
            });
            return;
        }
        if (evt?.type === 'to-story') renderIgApp();
    }));
}

async function executeFollowingComfyImage({ promptText, formatPreset = 'square', fallbackText = '', themeIdx = 0, onStatus = () => {} }) {
    const settings = getSettings();
    const baseUrl = normalizeBaseUrl(settings.comfyUrl);
    const preset = FORMAT_PRESETS[formatPreset] || FORMAT_PRESETS.square;
    const dims = { width: preset.width, height: preset.height };
    const cleanPrompt = String(promptText || '').trim();
    if (!baseUrl || !cleanPrompt) {
        return {
            dataUrl: createTextCardDataUrl(fallbackText || cleanPrompt || 'New post', themeIdx, formatPreset === 'story' ? 'story' : 'post'),
            usedComfy: false,
            fallbackReason: !baseUrl ? 'ComfyUI URL not configured' : 'Empty image prompt',
        };
    }
    try {
        onStatus('Generating image via ComfyUI (text-to-image)...');
        const workflow = buildWorkflow([], cleanPrompt, settings, dims, {
            textToImage: true,
            strictFaceFreeze: false,
            qualityMode: settings.qualityMode || 'turbo',
        });
        const outBlob = await queueAndWait(baseUrl, workflow, onStatus);
        const rawUrl = await blobToDataUrl(outBlob);
        const compressed = await compressMediaDataUrl(rawUrl, 1024, 0.84);
        return { dataUrl: compressed || rawUrl, usedComfy: true };
    } catch (err) {
        return {
            dataUrl: createTextCardDataUrl(fallbackText || cleanPrompt || 'New post', themeIdx, formatPreset === 'story' ? 'story' : 'post'),
            usedComfy: false,
            fallbackReason: String(err?.message || err),
        };
    }
}

async function generateFollowerGrowthInsightsWithLLM(ig = state.igCache) {
    const info = getCharInfo();
    const loreCtx = buildCanonicalTimelineContext(ig, { loreMax: 1400, includeRecentChat: true, publicSafe: true });
    const curCount = Number.isFinite(Number(ig?.profile?.followers)) ? Number(ig.profile.followers) : 5420;
    const recentPosts = (ig?.posts || []).slice(0, 4).map((p) => `- "${(p.caption || '').slice(0, 90)}" (${Number(p.likes) || 0} likes, ${(p.comments || []).length} comments)`).join('\n');
    const recentLog = (ig?.followerLog || []).slice(0, 5).map((e) => `- ${e.delta >= 0 ? '+' : ''}${e.delta}: ${e.reason}`).join('\n');

    const sys = `You are explaining WHY ${info.name}'s Instagram followers count (${curCount.toLocaleString()}) just grew in a realistic Malaysian/in-world social media feed.
Return ONLY valid JSON:
{"summary":"1-2 crisp sentences explaining the growth momentum","delta":18,"reason":"Specific short reason why followers grew (max 110 chars)","newFollowers":[{"handle":"realistic_handle","note":"why they followed (max 65 chars)"}]}
Keep handles realistic lowercase IG handles, delta between 8 and 95, and include 2-3 newFollowers. Zero bot praise or clichés.`;

    const user = [
        loreCtx ? `Character:\n${loreCtx}` : `Character: ${info.name}`,
        `Current Followers: ${curCount.toLocaleString()}`,
        recentPosts ? `Recent Posts:\n${recentPosts}` : 'No posts yet — growth from mutuals, Explore, and everyday activity.',
        recentLog ? `Recent Growth Events:\n${recentLog}` : '',
        'Explain the latest realistic surge in followers and list 2-3 new accounts who followed her.',
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, 360, {
        subsystem: 'charGram',
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"summary": "',
    });
    const obj = cleanJsonBlock(raw);
    const delta = Math.max(5, Math.min(250, Math.round(Number(obj?.delta) || (12 + Math.floor(Math.random() * 42)))));
    const reason = String(obj?.reason || obj?.summary || 'Recent activity boosted profile visits on Explore').trim().slice(0, 180);
    const newFollowers = Array.isArray(obj?.newFollowers)
        ? obj.newFollowers.slice(0, 4).map((f) => ({
            handle: String(f?.handle || 'new_follower').trim().replace(/^@/, ''),
            note: String(f?.note || 'Followed from Explore').trim(),
        }))
        : generateSampleFollowers('organic', 2);
    const entry = recordFollowerGrowth(ig, delta, reason, { source: 'insights', sampleFollowers: newFollowers });
    return { summary: String(obj?.summary || reason).trim(), entry };
}

async function generateFollowingAccountsWithLLM(ig = state.igCache, promptHint = '', count = 4) {
    const info = getCharInfo();
    const loreCtx = buildCanonicalTimelineContext(ig, { loreMax: 1800, includeRecentChat: true, publicSafe: true });
    const plotCtx = buildPlotContextSnippet(ig);
    const existingHandles = (ig?.followingList || []).map((a) => `@${a.handle}`).join(', ');
    const n = Math.max(1, Math.min(6, Math.round(Number(count) || 4)));

    const sys = `Generate ${n} realistic Instagram accounts that ${info.name} FOLLOWS (her friends, coworkers, mutuals, local cafes/shops, creators, or rivals from her world).
Return ONLY valid JSON:
{"accounts":[{"handle":"lowercase_handle","displayName":"Real Name or Brand","category":"Friend / Coworker / Cafe / Creator / Family","relationship":"Short link to ${info.name}","bio":"Short natural IG bio matching their vibe","followersCount":1240,"followingCount":430,"avatarEmoji":"☕","visualPrompt":"Concise English photo description for their own portrait/profile picture (NOT ${info.name})"}]}
Keep handles unique, lowercase, realistic (Malaysian/Manglish flavor if natural for ${info.name}'s world), and NEVER duplicate existing handles.`;

    const user = [
        loreCtx ? `Character Card & World:\n${loreCtx}` : `Character: ${info.name}`,
        plotCtx ? `Active Plot Context:\n${plotCtx}` : '',
        existingHandles ? `Already following (DO NOT repeat): ${existingHandles}` : '',
        promptHint ? `User Direction for who she follows:\n${promptHint}` : `Invent ${n} believable people/pages ${info.name} naturally follows.`,
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, 1200, {
        subsystem: 'charGram',
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"accounts": [{"handle": "',
    });
    const obj = cleanJsonBlock(raw);
    const list = Array.isArray(obj?.accounts) ? obj.accounts : (Array.isArray(obj) ? obj : []);
    if (!list.length) throw new Error('Model returned no accounts to follow.');

    const existingSet = new Set((ig.followingList || []).map((a) => a.handle.toLowerCase()));
    const added = [];
    list.forEach((rawAcc, i) => {
        const acc = normalizeFollowingAccount(rawAcc, (ig.followingList || []).length + i);
        if (existingSet.has(acc.handle.toLowerCase())) return;
        existingSet.add(acc.handle.toLowerCase());
        added.push(acc);
    });
    ig.followingList = [...added, ...(Array.isArray(ig.followingList) ? ig.followingList : [])];
    const activeCount = ig.followingList.filter((a) => a.isFollowing !== false).length;
    ig.profile.following = Math.max(Number(ig.profile.following) || 0, activeCount);
    return added;
}

async function generateFollowingAvatarWithComfy(ig, account, onStatus = () => {}) {
    if (!account) throw new Error('No followed account selected.');
    const prompt = String(account.visualPrompt || '').trim()
        || `Candid natural profile photo representing ${account.displayName} (${account.category || 'everyday person'}), ${account.bio || 'warm natural lighting'}, shot on 35mm lens, photorealistic, high quality`;
    const res = await executeFollowingComfyImage({
        promptText: prompt,
        formatPreset: 'square',
        fallbackText: `${account.displayName}\n@${account.handle}`,
        onStatus,
    });
    account.avatarDataUrl = res.dataUrl;
    return res;
}

async function generateFollowingAccountPostWithLLM(ig, account, ideaHint = '', onStatus = () => {}) {
    if (!account) throw new Error('No followed account selected.');
    const info = getCharInfo();
    const sys = `Create ONE authentic Instagram post for @${account.handle} (${account.displayName}, ${account.relationship || account.category}) — an account that ${info.name} follows.
Return ONLY valid JSON:
{"imagePrompt":"Vivid concrete English photo description depicting @${account.handle}'s post (NOT ${info.name})","caption":"1-2 natural sentences in @${account.handle}'s voice (casual Malaysian/Manglish/English fitting their persona)","location":"Short 2-4 word location","likes":84}`;
    const user = [
        `Account: @${account.handle} — ${account.displayName}`,
        account.bio ? `Bio: ${account.bio}` : '',
        account.visualPrompt ? `Account Visual Vibe: ${account.visualPrompt}` : '',
        ideaHint ? `Post Direction: ${ideaHint}` : 'Post something candid and everyday matching this account.',
    ].filter(Boolean).join('\n\n');

    const raw = await callLLM(sys, user, 420, {
        subsystem: 'charGram',
        preferPresetSandwich: true,
        strictJson: true,
        includeRecentChat: false,
        continuationPrefill: '{"imagePrompt": "',
    });
    const obj = cleanJsonBlock(raw);
    const imagePrompt = String(obj?.imagePrompt || ideaHint || account.visualPrompt || `${account.displayName} candid photo`).trim();
    const caption = String(obj?.caption || '').trim();
    const location = String(obj?.location || '').trim();
    const likes = Math.max(5, Math.round(Number(obj?.likes) || (18 + Math.floor(Math.random() * 240))));

    const imgRes = await executeFollowingComfyImage({
        promptText: imagePrompt,
        formatPreset: 'post',
        fallbackText: caption || `@${account.handle}`,
        themeIdx: (account.posts || []).length,
        onStatus,
    });
    const post = normalizeFollowingPost({
        id: uid('flp'),
        dataUrl: imgRes.dataUrl,
        caption,
        location,
        prompt: imagePrompt,
        likes,
        liked: false,
        createdAt: Date.now(),
    });
    account.posts = [post, ...(Array.isArray(account.posts) ? account.posts : [])];
    return { post, usedComfy: imgRes.usedComfy, fallbackReason: imgRes.fallbackReason || '' };
}

function openFollowersInsightsModal(ig) {
    document.getElementById('crp-modal-backdrop')?.remove();
    const backdrop = document.createElement('div');
    backdrop.id = 'crp-modal-backdrop';
    backdrop.innerHTML = `
        <div id="crp-modal">
            <div class="crp-header">
                <h3>Followers &amp; Growth Insights</h3>
                <button class="crp-close" id="crp-flw-close">&times;</button>
            </div>
            <div class="crp-body" id="crp-flw-body"></div>
        </div>
    `;
    document.body.appendChild(backdrop);
    backdrop.querySelector('#crp-flw-close').addEventListener('click', () => backdrop.remove());
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });

    const body = backdrop.querySelector('#crp-flw-body');
    const renderBody = (statusMsg = '', statusCls = '') => {
        const cur = Number.isFinite(Number(ig.profile.followers)) ? Number(ig.profile.followers) : 5420;
        const log = Array.isArray(ig.followerLog) ? ig.followerLog : [];
        const recentSum = log.slice(0, 10).reduce((acc, e) => acc + (Number(e.delta) > 0 ? Number(e.delta) : 0), 0);

        body.innerHTML = `
            <div class="crp-flw-hero">
                <div>
                    <div style="font-size:11px;color:#cbd5e1;text-transform:uppercase;letter-spacing:0.5px;">Current Followers</div>
                    <div class="crp-flw-count">${cur.toLocaleString()}</div>
                </div>
                <div style="text-align:right;display:flex;flex-direction:column;align-items:flex-end;gap:4px;">
                    <span class="crp-flw-delta">+${recentSum.toLocaleString()} recent</span>
                    <button type="button" class="crp-btn crp-btn-sm crp-btn-ig" id="crp-flw-ai-btn">✨ Why Followers Grew</button>
                </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;">
                <span class="crp-label" style="font-size:11.5px;">Select / Set Followers Count (5,000++ supported)</span>
                <div class="crp-flw-presets">
                    ${[5500, 10000, 25000, 50000].map((v) => `<button type="button" class="crp-btn crp-btn-sm" data-preset="${v}">${v.toLocaleString()}</button>`).join('')}
                </div>
                <div class="crp-row">
                    <input class="crp-input" id="crp-flw-custom" type="number" min="0" value="${cur}" style="flex:1;" />
                    <button type="button" class="crp-btn crp-btn-primary crp-btn-sm" id="crp-flw-apply">Apply</button>
                </div>
            </div>
            ${statusMsg ? `<div class="crp-status ${statusCls}">${escHtml(statusMsg)}</div>` : ''}
            <div style="font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;border-top:1px solid #26262e;padding-top:8px;">
                Why Followers Are Increasing (${log.length})
            </div>
            <div style="display:flex;flex-direction:column;gap:7px;">
                ${!log.length ? `<div class="crp-muted" style="font-size:12px;">No growth events logged yet. Keep chatting, publish a post/story, or tap <b>✨ Why Followers Grew</b> above.</div>` : log.map((e) => `
                    <div class="crp-flw-log-item">
                        <div class="crp-row-between">
                            <span class="crp-flw-delta ${e.delta < 0 ? 'neg' : ''}">${e.delta >= 0 ? '+' : ''}${e.delta.toLocaleString()}</span>
                            <span style="font-size:10.5px;color:#8e8e8e;">${timeAgo(e.createdAt)} · ${Number(e.newTotal).toLocaleString()} total</span>
                        </div>
                        <div style="font-size:12px;color:#e5e7eb;">${escHtml(e.reason)}</div>
                        ${Array.isArray(e.sampleFollowers) && e.sampleFollowers.length ? `
                            <div class="crp-flw-sample">
                                ${e.sampleFollowers.map((s) => `<b>@${escHtml(s.handle)}</b>${s.note ? ` — ${escHtml(s.note)}` : ''}`).join(' · ')}
                            </div>
                        ` : ''}
                    </div>
                `).join('')}
            </div>
        `;

        body.querySelectorAll('[data-preset]').forEach((b) => {
            b.addEventListener('click', async () => {
                const target = Number(b.dataset.preset) || 5500;
                recordFollowerGrowth(ig, target - cur, `Updated follower count to ${target.toLocaleString()}`, { source: 'manual', exactTotal: target });
                await saveIgData(ig);
                renderBody(`Followers set to ${target.toLocaleString()}.`, 'ok');
                renderIgApp();
            });
        });
        body.querySelector('#crp-flw-apply').addEventListener('click', async () => {
            const val = Math.max(0, Math.round(Number(body.querySelector('#crp-flw-custom').value) || 0));
            recordFollowerGrowth(ig, val - cur, `Set follower count to ${val.toLocaleString()}`, { source: 'manual', exactTotal: val });
            await saveIgData(ig);
            renderBody(`Followers updated to ${val.toLocaleString()}.`, 'ok');
            renderIgApp();
        });
        body.querySelector('#crp-flw-ai-btn').addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            btn.disabled = true;
            btn.textContent = 'Analyzing...';
            try {
                const res = await generateFollowerGrowthInsightsWithLLM(ig);
                await saveIgData(ig);
                renderBody(res.summary, 'ok');
                renderIgApp();
            } catch (err) {
                renderBody(String(err?.message || err), 'err');
            }
        });
    };
    renderBody();
}

function openFollowingModal(ig, initialAccountId = '') {
    document.getElementById('crp-modal-backdrop')?.remove();
    ig.followingList = (Array.isArray(ig.followingList) ? ig.followingList : []).map((a, i) => normalizeFollowingAccount(a, i));

    const backdrop = document.createElement('div');
    backdrop.id = 'crp-modal-backdrop';
    backdrop.innerHTML = `
        <div id="crp-modal">
            <div class="crp-header">
                <h3 id="crp-fl-title">Following</h3>
                <button class="crp-close" id="crp-fl-close">&times;</button>
            </div>
            <div class="crp-body" id="crp-fl-body"></div>
        </div>
    `;
    document.body.appendChild(backdrop);
    backdrop.querySelector('#crp-fl-close').addEventListener('click', () => backdrop.remove());
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });

    const titleEl = backdrop.querySelector('#crp-fl-title');
    const body = backdrop.querySelector('#crp-fl-body');
    let activeAccId = initialAccountId || '';
    let showAddForm = false;

    const avatarInner = (acc) => acc.avatarDataUrl
        ? `<img src="${acc.avatarDataUrl}" alt="${escHtml(acc.displayName)}" />`
        : `<span>${escHtml(acc.avatarEmoji || '👤')}</span>`;

    const renderView = (statusMsg = '', statusCls = '') => {
        const activeAcc = activeAccId ? ig.followingList.find((a) => a.id === activeAccId) : null;
        if (!activeAcc) {
            activeAccId = '';
            titleEl.textContent = `Following (${Number(ig.profile.following) || ig.followingList.length})`;
            body.innerHTML = `
                <div class="crp-row" style="gap:6px;">
                    <input class="crp-input" id="crp-fl-prompt" placeholder="Who does she follow? (e.g. clinic friends, KL cafes, fashion)" style="flex:1;" />
                    <button type="button" class="crp-btn crp-btn-ig crp-btn-sm" id="crp-fl-gen">✨ Generate</button>
                </div>
                <div class="crp-row-between">
                    <span class="crp-muted" style="font-size:11.5px;">Tap any account to view profile, generate images &amp; like posts.</span>
                    <button type="button" class="crp-btn crp-btn-sm" id="crp-fl-toggle-add">${showAddForm ? 'Cancel' : '+ Add'}</button>
                </div>
                ${showAddForm ? `
                    <div class="crp-flw-log-item" style="gap:6px;">
                        <div class="crp-row" style="gap:6px;">
                            <input class="crp-input" id="crp-fl-add-handle" placeholder="@handle" style="flex:1;" />
                            <input class="crp-input" id="crp-fl-add-name" placeholder="Display name" style="flex:1;" />
                        </div>
                        <input class="crp-input" id="crp-fl-add-rel" placeholder="Relationship / Category (e.g. Bestie, Local Cafe)" />
                        <input class="crp-input" id="crp-fl-add-bio" placeholder="Short bio" />
                        <button type="button" class="crp-btn crp-btn-primary crp-btn-sm" id="crp-fl-add-save">Add Followed Account</button>
                    </div>
                ` : ''}
                ${statusMsg ? `<div class="crp-status ${statusCls}">${escHtml(statusMsg)}</div>` : ''}
                <div style="display:flex;flex-direction:column;gap:8px;">
                    ${!ig.followingList.length ? `<div class="crp-empty" style="padding:18px 8px;">No followed profiles generated yet. Tap <b>✨ Generate</b> above to discover who she follows!</div>` : ig.followingList.map((acc) => `
                        <div class="crp-following-row" data-acc-id="${escHtml(acc.id)}">
                            <div class="crp-following-avatar" style="background:${escHtml(acc.avatarBg)};">${avatarInner(acc)}</div>
                            <div style="flex:1;min-width:0;">
                                <div style="font-size:13px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">@${escHtml(acc.handle)} <span style="font-weight:400;color:#94a3b8;">· ${escHtml(acc.displayName)}</span></div>
                                <div style="font-size:11px;color:#9ca3af;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escHtml(acc.relationship || acc.category)} · ${(acc.posts || []).length} posts</div>
                            </div>
                            <button type="button" class="crp-btn crp-btn-sm ${acc.isFollowing !== false ? '' : 'crp-btn-primary'}" data-toggle-follow="${escHtml(acc.id)}">${acc.isFollowing !== false ? 'Following' : 'Follow'}</button>
                        </div>
                    `).join('')}
                </div>
            `;

            body.querySelector('#crp-fl-toggle-add').addEventListener('click', () => { showAddForm = !showAddForm; renderView(); });
            body.querySelector('#crp-fl-add-save')?.addEventListener('click', async () => {
                const handle = body.querySelector('#crp-fl-add-handle').value.trim();
                const displayName = body.querySelector('#crp-fl-add-name').value.trim() || handle;
                if (!handle) { renderView('Enter a handle first.', 'err'); return; }
                const acc = normalizeFollowingAccount({
                    handle,
                    displayName,
                    relationship: body.querySelector('#crp-fl-add-rel').value.trim() || 'Mutual',
                    bio: body.querySelector('#crp-fl-add-bio').value.trim(),
                });
                ig.followingList.unshift(acc);
                ig.profile.following = Math.max(Number(ig.profile.following) || 0, ig.followingList.filter((a) => a.isFollowing !== false).length);
                showAddForm = false;
                await saveIgData(ig);
                renderView(`Added @${acc.handle}!`, 'ok');
                renderIgApp();
            });
            body.querySelector('#crp-fl-gen').addEventListener('click', async (e) => {
                const btn = e.currentTarget;
                const hint = body.querySelector('#crp-fl-prompt').value.trim();
                btn.disabled = true;
                btn.textContent = 'Generating...';
                try {
                    const added = await generateFollowingAccountsWithLLM(ig, hint, 4);
                    await saveIgData(ig);
                    renderView(`Added ${added.length} followed accounts!`, 'ok');
                    renderIgApp();
                } catch (err) {
                    renderView(String(err?.message || err), 'err');
                }
            });
            body.querySelectorAll('[data-toggle-follow]').forEach((btn) => {
                btn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    const acc = ig.followingList.find((a) => a.id === btn.dataset.toggleFollow);
                    if (!acc) return;
                    acc.isFollowing = acc.isFollowing === false;
                    ig.profile.following = Math.max(0, (Number(ig.profile.following) || 0) + (acc.isFollowing ? 1 : -1));
                    btn.textContent = acc.isFollowing ? 'Following' : 'Follow';
                    btn.classList.toggle('crp-btn-primary', !acc.isFollowing);
                    await saveIgData(ig);
                    renderIgApp();
                });
            });
            body.querySelectorAll('.crp-following-row').forEach((row) => {
                row.addEventListener('click', () => { activeAccId = row.dataset.accId || ''; renderView(); });
            });
            return;
        }

        // Individual Followed Account Profile View
        titleEl.textContent = `@${activeAcc.handle}`;
        const posts = Array.isArray(activeAcc.posts) ? activeAcc.posts : [];
        body.innerHTML = `
            <div class="crp-row-between">
                <button type="button" class="crp-btn crp-btn-sm" id="crp-fa-back">← Following</button>
                <div class="crp-row" style="gap:6px;">
                    <button type="button" class="crp-btn crp-btn-sm ${activeAcc.isFollowing !== false ? '' : 'crp-btn-primary'}" id="crp-fa-follow">${activeAcc.isFollowing !== false ? 'Following' : 'Follow'}</button>
                    <button type="button" class="crp-btn crp-btn-danger crp-btn-sm" id="crp-fa-del" title="Remove account">Remove</button>
                </div>
            </div>
            <div class="crp-row" style="gap:12px;align-items:center;">
                <div class="crp-following-avatar lg" style="background:${escHtml(activeAcc.avatarBg)};">${avatarInner(activeAcc)}</div>
                <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;">
                    <div style="font-size:15px;font-weight:700;color:#fff;">${escHtml(activeAcc.displayName)}</div>
                    <div style="font-size:12px;color:#93c5fd;">@${escHtml(activeAcc.handle)} · ${escHtml(activeAcc.relationship || activeAcc.category)}</div>
                    <div style="font-size:11.5px;color:#cbd5e1;"><b>${posts.length}</b> posts · <b>${Number(activeAcc.followersCount || 0).toLocaleString()}</b> followers · <b>${Number(activeAcc.followingCount || 0).toLocaleString()}</b> following</div>
                </div>
            </div>
            ${activeAcc.bio ? `<div style="font-size:12.5px;color:#e5e7eb;white-space:pre-wrap;">${escHtml(activeAcc.bio)}</div>` : ''}
            <div class="crp-row" style="gap:6px;flex-wrap:wrap;">
                <button type="button" class="crp-btn crp-btn-sm crp-btn-primary" id="crp-fa-gen-av">🎨 Gen Profile Image</button>
                <label class="crp-btn crp-btn-sm" style="cursor:pointer;">📷 Upload Avatar<input type="file" id="crp-fa-up-av" accept="image/*" style="display:none;" /></label>
            </div>
            <div class="crp-row" style="gap:6px;">
                <input class="crp-input" id="crp-fa-post-idea" placeholder="Optional post idea for @${escHtml(activeAcc.handle)}..." style="flex:1;" />
                <button type="button" class="crp-btn crp-btn-sm crp-btn-ig" id="crp-fa-gen-post">✨ Generate Post &amp; Image</button>
            </div>
            ${statusMsg ? `<div class="crp-status ${statusCls}">${escHtml(statusMsg)}</div>` : ''}
            <div style="display:flex;flex-direction:column;gap:10px;border-top:1px solid #26262e;padding-top:10px;">
                ${!posts.length ? `<div class="crp-empty" style="padding:16px 8px;">No posts yet for @${escHtml(activeAcc.handle)}. Tap <b>✨ Generate Post &amp; Image</b> above!</div>` : posts.map((p) => `
                    <div class="crp-following-post" data-fpid="${escHtml(p.id)}">
                        ${p.dataUrl ? `<img src="${p.dataUrl}" alt="post" />` : ''}
                        <div class="crp-following-post-body">
                            <div class="crp-row-between">
                                <button type="button" class="crp-ig-icon-btn crp-ig-like ${p.liked ? 'liked' : ''}" data-fl-like="${escHtml(p.id)}" title="Like" style="padding:2px 6px;">
                                    <i class="fa-${p.liked ? 'solid' : 'regular'} fa-heart"></i>
                                    <span data-fl-likes-count style="font-size:12px;margin-left:4px;font-variant-numeric:tabular-nums;">${Number(p.likes) || 0}</span>
                                </button>
                                <button type="button" class="crp-ig-comment-del" data-fl-del-post="${escHtml(p.id)}" title="Delete post">&times;</button>
                            </div>
                            ${p.caption ? `<div><b>@${escHtml(activeAcc.handle)}</b> ${escHtml(p.caption)}</div>` : ''}
                            <div style="font-size:10.5px;color:#8e8e8e;">${p.location ? `${escHtml(p.location)} · ` : ''}${timeAgo(p.createdAt)}</div>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;

        body.querySelector('#crp-fa-back').addEventListener('click', () => { activeAccId = ''; renderView(); });
        body.querySelector('#crp-fa-follow').addEventListener('click', async () => {
            activeAcc.isFollowing = activeAcc.isFollowing === false;
            ig.profile.following = Math.max(0, (Number(ig.profile.following) || 0) + (activeAcc.isFollowing ? 1 : -1));
            await saveIgData(ig);
            renderView();
            renderIgApp();
        });
        body.querySelector('#crp-fa-del').addEventListener('click', async () => {
            ig.followingList = ig.followingList.filter((a) => a.id !== activeAcc.id);
            activeAccId = '';
            await saveIgData(ig);
            renderView(`Removed @${activeAcc.handle}.`, 'ok');
            renderIgApp();
        });
        body.querySelector('#crp-fa-gen-av').addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            btn.disabled = true; btn.textContent = 'Generating...';
            try {
                const res = await generateFollowingAvatarWithComfy(ig, activeAcc, (s) => renderView(s, ''));
                await saveIgData(ig);
                renderView(res.usedComfy ? 'Generated profile image via ComfyUI!' : `Fallback card used (${res.fallbackReason || 'ComfyUI offline'}).`, res.usedComfy ? 'ok' : '');
            } catch (err) {
                renderView(String(err?.message || err), 'err');
            }
        });
        body.querySelector('#crp-fa-up-av').addEventListener('change', async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const raw = await fileToDataUrl(file);
            activeAcc.avatarDataUrl = await compressMediaDataUrl(raw, 720, 0.86);
            await saveIgData(ig);
            renderView('Updated profile avatar!', 'ok');
        });
        body.querySelector('#crp-fa-gen-post').addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            const idea = body.querySelector('#crp-fa-post-idea').value.trim();
            btn.disabled = true; btn.textContent = 'Generating...';
            try {
                const res = await generateFollowingAccountPostWithLLM(ig, activeAcc, idea);
                await saveIgData(ig);
                renderView(res.usedComfy ? 'Generated new post & image via ComfyUI!' : `Post added (fallback card: ${res.fallbackReason || 'ComfyUI offline'}).`, res.usedComfy ? 'ok' : '');
            } catch (err) {
                renderView(String(err?.message || err), 'err');
            }
        });
        body.querySelectorAll('[data-fl-like]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const p = (activeAcc.posts || []).find((x) => x.id === btn.dataset.flLike);
                if (!p) return;
                p.liked = !p.liked;
                p.likes = Math.max(0, (Number(p.likes) || 0) + (p.liked ? 1 : -1));
                btn.classList.toggle('liked', p.liked);
                const icon = btn.querySelector('i');
                if (icon) icon.className = `fa-${p.liked ? 'solid' : 'regular'} fa-heart`;
                const cnt = btn.querySelector('[data-fl-likes-count]');
                if (cnt) cnt.textContent = String(p.likes);
                await saveIgData(ig);
            });
        });
        body.querySelectorAll('[data-fl-del-post]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                activeAcc.posts = (activeAcc.posts || []).filter((x) => x.id !== btn.dataset.flDelPost);
                await saveIgData(ig);
                renderView();
            });
        });
    };

    renderView();
}

// --- Edit Profile Modal ---
function openEditProfileModal(ig) {
    document.getElementById('crp-modal-backdrop')?.remove();
    const backdrop = document.createElement('div');
    backdrop.id = 'crp-modal-backdrop';
    backdrop.innerHTML = `
        <div id="crp-modal">
            <div class="crp-header">
                <h3>Edit Profile</h3>
                <button class="crp-close" id="crp-ep-close">&times;</button>
            </div>
            <div class="crp-body">
                <label class="crp-label">Display Name<input class="crp-input" id="crp-ep-name" value="${escHtml(ig.profile.displayName)}" /></label>
                <label class="crp-label">Handle<input class="crp-input" id="crp-ep-handle" value="${escHtml(ig.profile.handle)}" /></label>
                <label class="crp-label">Status Note (floating bubble)
                    <input class="crp-input" id="crp-ep-note" maxlength="60" value="${escHtml(ig.profile.statusNote || '')}" />
                </label>
                <label class="crp-label">Bio<textarea class="crp-textarea" id="crp-ep-bio">${escHtml(ig.profile.bio || '')}</textarea></label>
                <div class="crp-row">
                    <label class="crp-label" style="flex:1;">Followers<input class="crp-input" id="crp-ep-followers" type="number" value="${Number(ig.profile.followers) || 0}" /></label>
                    <label class="crp-label" style="flex:1;">Following<input class="crp-input" id="crp-ep-following" type="number" value="${Number(ig.profile.following) || 0}" /></label>
                </div>
                <div>
                    <span class="crp-label">Choose Profile Avatar from Reference Library</span>
                    <div class="crp-gallery" id="crp-ep-avatars" style="max-height:130px;"></div>
                </div>
                <div class="crp-row-between">
                    <button type="button" class="crp-btn crp-btn-sm" id="crp-ep-gen-bio">✨ AI Bio & Note (Gemma 4)</button>
                    <button type="button" class="crp-btn crp-btn-primary" id="crp-ep-save">Save</button>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(backdrop);

    let chosenAvatar = ig.profile.avatarRefId || '';
    const avGrid = backdrop.querySelector('#crp-ep-avatars');
    const drawAvatars = () => {
        avGrid.innerHTML = `<div class="crp-thumb ${!chosenAvatar ? 'selected' : ''}" style="display:flex;align-items:center;justify-content:center;font-size:11px;color:#ccc;">Default</div>`;
        avGrid.firstChild.addEventListener('click', () => { chosenAvatar = ''; drawAvatars(); });
        state.library.forEach((item) => {
            const d = document.createElement('div');
            d.className = `crp-thumb ${chosenAvatar === item.id ? 'selected' : ''}`;
            d.innerHTML = `<img src="${state.editedDataUrls[item.id] || item.dataUrl}" />`;
            d.addEventListener('click', () => { chosenAvatar = item.id; drawAvatars(); });
            avGrid.appendChild(d);
        });
    };
    drawAvatars();

    backdrop.querySelector('#crp-ep-close').addEventListener('click', () => backdrop.remove());
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });
    backdrop.querySelector('#crp-ep-gen-bio').addEventListener('click', async () => {
        const b = backdrop.querySelector('#crp-ep-gen-bio');
        b.disabled = true; b.textContent = 'Generating...';
        try {
            const [bio, note] = await Promise.all([generateBioWithGemma(), generateStatusNoteWithGemma()]);
            if (bio) backdrop.querySelector('#crp-ep-bio').value = bio;
            if (note) backdrop.querySelector('#crp-ep-note').value = note;
        } catch (err) {
            window.toastr?.error?.(err.message, 'CharGram');
        } finally {
            b.disabled = false; b.textContent = '✨ AI Bio & Note (Gemma 4)';
        }
    });
    backdrop.querySelector('#crp-ep-save').addEventListener('click', async () => {
        ig.profile.displayName = backdrop.querySelector('#crp-ep-name').value.trim() || ig.profile.displayName;
        ig.profile.handle = backdrop.querySelector('#crp-ep-handle').value.trim().replace(/^@/, '') || ig.profile.handle;
        ig.profile.statusNote = backdrop.querySelector('#crp-ep-note').value.trim();
        ig.profile.statusUpdatedAt = Date.now();
        ig.profile.bio = backdrop.querySelector('#crp-ep-bio').value.trim();
        const prevFollowers = Number.isFinite(Number(ig.profile.followers)) ? Number(ig.profile.followers) : 5420;
        const nextFollowers = Math.max(0, Math.round(Number(backdrop.querySelector('#crp-ep-followers').value) || 0));
        if (nextFollowers !== prevFollowers) {
            recordFollowerGrowth(ig, nextFollowers - prevFollowers, `Manually set followers to ${nextFollowers.toLocaleString()}`, { source: 'manual', exactTotal: nextFollowers });
        } else {
            ig.profile.followers = nextFollowers;
        }
        ig.profile.following = Math.max(0, Math.round(Number(backdrop.querySelector('#crp-ep-following').value) || 0));
        ig.profile.avatarRefId = chosenAvatar;
        await saveIgData(ig);
        backdrop.remove();
        renderIgApp();
    });
}

// --- Post Card Component ---
function replacePostCardInPlace(cardEl, ig, post, onUpdate) {
    if (!cardEl || !cardEl.parentNode) return null;
    const scrollParent = cardEl.closest('#crp-ig-main, .crp-body');
    const savedTop = scrollParent ? scrollParent.scrollTop : null;
    const savedDir = cardEl.querySelector('[data-act="ai-comment-dir"]')?.value || '';
    const savedComment = cardEl.querySelector('[data-act="comment-input"]')?.value || '';
    const promptDetailsOpen = Boolean(cardEl.querySelector('details[data-act="prompt-details"]')?.open);

    const fresh = buildPostCardElement(ig, post, onUpdate);
    const dirEl = fresh.querySelector('[data-act="ai-comment-dir"]');
    if (dirEl && savedDir) dirEl.value = savedDir;
    const comEl = fresh.querySelector('[data-act="comment-input"]');
    if (comEl && savedComment) comEl.value = savedComment;
    const detEl = fresh.querySelector('details[data-act="prompt-details"]');
    if (detEl && promptDetailsOpen) detEl.open = true;

    cardEl.replaceWith(fresh);
    if (scrollParent && savedTop !== null) {
        scrollParent.style.scrollBehavior = 'auto';
        scrollParent.scrollTop = savedTop;
        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => {
                scrollParent.scrollTop = savedTop;
                scrollParent.style.scrollBehavior = '';
            });
        } else {
            scrollParent.style.scrollBehavior = '';
        }
    }
    return fresh;
}

function buildPostCardElement(ig, post, onUpdate) {
    const info = getCharInfo();
    const userInfo = getUserInfo();
    const isUserPost = post.authorType === 'user';
    const postHandle = isUserPost ? (post.authorHandle || userInfo.handle) : ig.profile.handle;
    const postDisplay = isUserPost ? (post.authorName || userInfo.name) : ig.profile.displayName;
    const avatarSrc = isUserPost ? '' : resolveProfileAvatar(ig);
    const el = document.createElement('div');
    el.className = 'crp-ig-post';
    el.dataset.postId = String(post.id || '');
    const comments = Array.isArray(post.comments) ? post.comments : [];

    const refreshSelfInPlace = (evtType = 'comments') => {
        let fresh = null;
        if (el.isConnected && el.parentNode) {
            fresh = replacePostCardInPlace(el, ig, post, onUpdate);
        }
        onUpdate?.({ type: evtType, postId: post.id, inPlace: true });
        return fresh;
    };

    el.innerHTML = `
        <div class="crp-ig-post-hdr">
            <div class="crp-ig-post-user" data-act="profile">
                ${avatarHtml(avatarSrc, postDisplay, 'crp-ig-post-avatar')}
                <div>
                    <div class="crp-ig-post-handle">
                        ${escHtml(postHandle)}
                        ${isUserPost ? `<span class="crp-ig-you-badge">You</span>` : ''}
                    </div>
                    ${post.location ? `<div class="crp-ig-post-loc">${escHtml(post.location)}</div>` : ''}
                </div>
            </div>
            <div class="crp-row">
                <button class="crp-ig-icon-btn" data-act="to-story" title="Copy to Story" style="font-size:14px;"><i class="fa-solid fa-circle-plus"></i></button>
                <button class="crp-ig-icon-btn" data-act="delete" title="Delete Post" style="font-size:14px;"><i class="fa-solid fa-trash"></i></button>
            </div>
        </div>
        <div class="crp-ig-post-media">
            <img src="${post.dataUrl}" alt="post" />
        </div>
        <div class="crp-ig-post-actions">
            <div class="crp-row">
                <button class="crp-ig-icon-btn crp-ig-like ${post.liked ? 'liked' : ''}" data-act="like" title="Like">
                    <i class="fa-${post.liked ? 'solid' : 'regular'} fa-heart"></i>
                </button>
                <button class="crp-ig-icon-btn" data-act="ai-comments" title="Generate AI Comments">
                    <i class="fa-regular fa-comment"></i>
                </button>
                <button class="crp-ig-icon-btn" data-act="share-chat" title="Share to Chat">
                    <i class="fa-regular fa-paper-plane"></i>
                </button>
                <button type="button" class="crp-btn crp-btn-sm" data-act="vision-scan" title="Inspect this photo directly with Gemma 4 Vision so comments & replies see what's in it" style="font-size:11px;padding:3px 8px;">
                    👁️ ${post.visionDesc ? 'Re-scan' : 'Vision Scan'}
                </button>
            </div>
            <a class="crp-ig-icon-btn" href="${post.dataUrl}" download="chargram_${post.id}.png" title="Download">
                <i class="fa-solid fa-download" style="font-size:15px;"></i>
            </a>
        </div>
        <div class="crp-ig-post-meta">
            <div class="crp-ig-likes">${Number(post.likes) || 0} likes</div>
            ${post.caption ? `<div class="crp-ig-caption"><b>${escHtml(postHandle)}</b>${escHtml(post.caption)}</div>` : ''}
            <div class="crp-ig-comments">
                ${comments.map((c) => {
                    const byChar = isCommentByChar(c, ig.profile, info);
                    const isThreadReply = Boolean(c.replyToId);
                    const dynOpts = !byChar && Array.isArray(c.replyOptions) ? c.replyOptions : [];
                    return `
                        <div class="crp-ig-comment ${byChar ? 'is-char-reply' : ''} ${isThreadReply ? 'is-thread-reply' : ''}">
                            <div class="crp-ig-comment-row">
                                <span><b>${escHtml(c.author)}</b>${escHtml(c.text)}</span>
                                <div class="crp-ig-comment-acts">
                                    ${byChar
                                        ? `<button type="button" class="crp-ig-reply-btn" data-act="reply-random" data-cid="${escHtml(c.id)}" title="Have a random follower or opponent reply back to ${escHtml(info.name)}'s comment">Random Reply</button>`
                                        : `<button type="button" class="crp-ig-reply-btn" data-act="reply-char" data-cid="${escHtml(c.id)}" title="Make ${escHtml(info.name)} reply naturally to @${escHtml(c.author)}">Reply</button>`}
                                    ${!byChar ? `<button type="button" class="crp-dyn-gen-mini" data-act="gen-comment-dyn-btns" data-cid="${escHtml(c.id)}" title="${dynOpts.length ? 'Refresh brand-new AI reply buttons based on this comment, persona & memory' : 'Generate fresh context & memory-aware AI reply buttons for this comment'}">${dynOpts.length ? '↻' : '✨ AI'}</button>` : ''}
                                    <button type="button" class="crp-ig-argue-btn" data-act="argue-thread" data-cid="${escHtml(c.id)}" title="Start or continue a long back-and-forth argument thread here">🔥 Argue</button>
                                    <button class="crp-ig-comment-del" data-cid="${escHtml(c.id)}" title="Delete">&times;</button>
                                </div>
                            </div>
                            ${dynOpts.length ? `
                                <div class="crp-dyn-reply-row" data-act="comment-dyn-bar" data-cid="${escHtml(c.id)}">
                                    ${dynOpts.map((opt, oi) => `<button type="button" class="crp-dyn-chip" data-act="dyn-comment-reply" data-cid="${escHtml(c.id)}" data-opt-idx="${oi}" title="${escHtml(opt.intent || opt.label)}">${escHtml(opt.label)}</button>`).join('')}
                                </div>
                            ` : ''}
                        </div>
                    `;
                }).join('')}
            </div>
            <div class="crp-ig-time">${timeAgo(post.createdAt)}</div>
            <div data-act="vision-slot" class="crp-vision-box ${post.visionDesc ? 'ok' : ''}" style="${post.visionDesc ? '' : 'display:none;'}">
                ${post.visionDesc ? `<div class="crp-vision-head">👁️ Gemma 4 Vision sees:</div><div class="crp-vision-text">${escHtml(post.visionDesc)}</div>` : ''}
            </div>
            ${post.prompt ? `<details data-act="prompt-details" style="margin-top:4px;"><summary style="font-size:10px;color:#777;cursor:pointer;">Show prompt used</summary><div style="font-size:11px;color:#cfcfcf;background:#0d0d0d;padding:6px 8px;border-radius:6px;margin-top:3px;white-space:pre-wrap;word-break:break-word;">${escHtml(post.prompt)}</div></details>` : ''}
            <div class="crp-reply-tone-bar" data-act="reply-tone-bar">
                <button type="button" class="crp-dyn-gen-btn" data-act="gen-post-dyn-btns" title="Generate brand-new AI reply buttons tailored to these comments, ${escHtml(info.name)}'s persona, and her synced memory">
                    ${Array.isArray(post.aiReplyButtons) && post.aiReplyButtons.length ? '↻ New AI Buttons' : '✨ AI Reply Buttons'}
                </button>
                ${Array.isArray(post.aiReplyButtons) && post.aiReplyButtons.length
                    ? post.aiReplyButtons.map((opt, oi) => `<button type="button" class="crp-dyn-chip crp-dyn-post-chip" data-act="dyn-post-reply" data-opt-idx="${oi}" title="${escHtml(opt.intent || opt.label)}">${escHtml(opt.label)}</button>`).join('')
                    : `<span class="crp-muted" style="font-size:10.5px;">Tap ✨ on any comment or here for live AI reply options</span>`}
                <details class="crp-tone-fallback-details">
                    <summary title="Optional manual tone fallback">Presets</summary>
                    <div class="crp-tone-fallback-pills">
                        ${CHAR_REPLY_MODES.map((m) => `<button type="button" class="crp-tone-pill ${(state.igReplyTone || 'auto') === m.id ? 'active' : ''}" data-act="reply-tone-btn" data-tone="${escHtml(m.id)}" title="${escHtml(m.title)}">${escHtml(m.label)}</button>`).join('')}
                    </div>
                </details>
            </div>
            <div class="crp-ig-comment-form" style="margin-top:6px;flex-wrap:wrap;">
                <input type="text" data-act="ai-comment-dir" placeholder="Direct comment prompt (followed bluntly, e.g. crude / jealous / argument)..." style="font-size:11px; color:#bdbdbd; min-width:140px;" />
                <select class="crp-select crp-comment-count-sel" data-act="ai-comment-count" title="How many comments to generate">
                    ${[1, 2, 3, 4, 6, 8].map((n) => `<option value="${n}" ${(Number(state.igCommentCount) || 4) === n ? 'selected' : ''}>${n}</option>`).join('')}
                </select>
                <button type="button" class="crp-btn crp-btn-sm" data-act="ai-comments-gen" title="Generate chosen number of follower comments">✨ Comments</button>
                <button type="button" class="crp-btn crp-btn-sm" data-act="ai-friend-comment" title="Add realistic IRL friend/bestie comments from her circle">👯 Friend</button>
                <button type="button" class="crp-btn crp-btn-sm" data-act="ai-char-reply" title="Make ${escHtml(info.name)} reply naturally to unanswered comments">💬 ${escHtml(info.name)} Reply</button>
                <button type="button" class="crp-btn crp-btn-sm crp-btn-argue" data-act="ai-argue" title="Spark or continue a long back-and-forth argument in the comments">🔥 Argue</button>
            </div>
            <div class="crp-ig-comment-form">
                <input type="text" data-act="comment-input" placeholder="Add a comment as @${escHtml(userInfo.handle)}..." />
                <button type="button" class="crp-btn crp-btn-sm" data-act="comment-send">Post</button>
            </div>
        </div>
    `;

    el.querySelector('[data-act="profile"]')?.addEventListener('click', () => {
        if (!isUserPost) { state.activeTab = 'profile'; renderIgApp(); }
    });
    el.querySelector('[data-act="like"]')?.addEventListener('click', async (e) => {
        post.liked = !post.liked;
        post.likes = Math.max(0, (Number(post.likes) || 0) + (post.liked ? 1 : -1));
        const btn = e.currentTarget;
        btn.classList.toggle('liked', post.liked);
        const icon = btn.querySelector('i');
        if (icon) icon.className = `fa-${post.liked ? 'solid' : 'regular'} fa-heart`;
        const likesEl = el.querySelector('.crp-ig-likes');
        if (likesEl) likesEl.textContent = `${Number(post.likes) || 0} likes`;
        await saveIgData(ig);
        onUpdate?.({ type: 'like', postId: post.id, inPlace: true });
    });
    el.querySelector('[data-act="to-story"]')?.addEventListener('click', async () => {
        ig.stories.unshift({
            id: uid('story'),
            authorType: post.authorType || 'char',
            authorName: post.authorName || ig.profile.displayName,
            authorHandle: post.authorHandle || ig.profile.handle,
            dataUrl: post.dataUrl,
            caption: post.caption,
            location: post.location || '',
            prompt: post.prompt,
            visionDesc: post.visionDesc || '',
            replies: [],
            createdAt: Date.now(),
        });
        await saveIgData(ig);
        window.toastr?.success?.('Added to active Story!', 'CharGram');
        onUpdate?.({ type: 'to-story', postId: post.id });
    });
    el.querySelector('[data-act="delete"]')?.addEventListener('click', async () => {
        ig.posts = ig.posts.filter((p) => p.id !== post.id);
        await saveIgData(ig);
        el.remove();
        onUpdate?.({ type: 'delete', postId: post.id });
    });
    el.querySelector('[data-act="share-chat"]')?.addEventListener('click', async () => {
        await insertImageIntoChat(post.dataUrl, `[Shared IG Post — ${postHandle}: ${post.caption || ''}]`);
        window.toastr?.success?.('Shared post to chat!', 'CharGram');
    });
    el.querySelector('[data-act="vision-scan"]')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const slot = el.querySelector('[data-act="vision-slot"]');
        const abortCtrl = typeof AbortController === 'function' ? new AbortController() : null;
        const startedAt = Date.now();
        let stageLabel = 'Starting Vision';
        btn.disabled = true;
        btn.textContent = '👁️ Scanning...';
        const updateProg = () => {
            const secs = Math.floor((Date.now() - startedAt) / 1000);
            const progEl = slot?.querySelector('[data-act="vision-prog"]');
            if (progEl) progEl.textContent = `👁️ Gemma 4 Vision scanning (${secs}s · ${stageLabel})...`;
        };
        if (slot) {
            slot.style.display = '';
            slot.className = 'crp-vision-box loading';
            slot.innerHTML = `
                <div class="crp-row-between" style="gap:8px;align-items:center;">
                    <div class="crp-vision-head" data-act="vision-prog">👁️ Gemma 4 Vision scanning (0s · ${stageLabel})...</div>
                    <button type="button" class="crp-btn crp-btn-sm crp-btn-danger" data-act="vision-cancel" style="padding:2px 8px;font-size:10px;">Cancel</button>
                </div>
            `;
            slot.querySelector('[data-act="vision-cancel"]')?.addEventListener('click', () => abortCtrl?.abort());
        }
        const timer = setInterval(updateProg, 1000);
        try {
            const desc = await inspectImageWithVision(post, post.caption || '', {
                forceRefresh: true,
                throwOnFailure: true,
                timeoutMs: 90000,
                signal: abortCtrl?.signal || null,
                onProgress: (stg) => { stageLabel = stg; updateProg(); },
            });
            post.visionDesc = desc;
            await saveIgData(ig);
            const secs = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
            if (slot) {
                slot.style.display = '';
                slot.className = 'crp-vision-box ok';
                slot.innerHTML = `<div class="crp-vision-head">👁️ Gemma 4 Vision sees (${secs}s · ${escHtml(state.lastPresetRun?.path || 'active')}):</div><div class="crp-vision-text">${escHtml(desc)}</div>`;
            }
            window.toastr?.success?.(`Gemma 4 Vision scanned this photo in ${secs}s!`, 'CharGram');
            btn.textContent = '👁️ Re-scan';
        } catch (err) {
            const msg = err?.message || String(err);
            if (slot) {
                slot.style.display = '';
                slot.className = 'crp-vision-box err';
                slot.innerHTML = `<div class="crp-vision-head">⚠️ Vision could not see this photo</div><div class="crp-vision-text">${escHtml(msg)}</div>`;
            }
            window.toastr?.error?.(msg, 'Gemma 4 Vision');
            btn.textContent = '👁️ Vision Scan';
        } finally {
            clearInterval(timer);
            btn.disabled = false;
        }
    });
    el.querySelectorAll('[data-act="reply-tone-btn"]').forEach((b) => {
        b.addEventListener('click', () => {
            state.igReplyTone = b.dataset.tone || 'auto';
            el.querySelectorAll('[data-act="reply-tone-btn"]').forEach((x) => x.classList.toggle('active', x === b));
        });
    });
    el.querySelector('[data-act="ai-comment-count"]')?.addEventListener('change', (e) => {
        state.igCommentCount = Math.max(1, Math.min(10, Math.round(Number(e.target.value) || 4)));
    });

    const runAiComments = async (btn, friendOnly = false) => {
        const dirInp = el.querySelector('[data-act="ai-comment-dir"]');
        const dir = dirInp ? dirInp.value.trim() : '';
        const countSel = el.querySelector('[data-act="ai-comment-count"]');
        const chosenCount = Math.max(1, Math.min(10, Math.round(Number(countSel?.value || state.igCommentCount) || 4)));
        const reqCount = friendOnly ? Math.min(2, chosenCount) : chosenCount;
        if (btn) { btn.disabled = true; btn.style.opacity = '0.5'; }
        try {
            const newComments = await generateAiCommentsForPost(post, '', dir, { count: reqCount, friendOnly });
            const added = newComments.map((c) => ({
                id: uid('c'),
                author: String(c.author || 'friend').replace(/^@/, ''),
                text: c.text,
                persona: c.persona || '',
                replyOptions: Array.isArray(c.replyOptions) ? c.replyOptions : [],
                isChar: isCommentByChar(c, ig.profile, info),
                isUser: false,
                createdAt: Date.now(),
            }));
            post.comments = [...(post.comments || []), ...added];
            await saveIgData(ig);

            // Automatically let the character reply to 1-2 of those random follower comments too!
            if (getSettings().autoReplyComments && added.some((c) => !c.isChar)) {
                try {
                    const batchReplies = await generateCharRepliesBatch(post, ig.profile, 2, dir, { replyTone: state.igReplyTone || 'auto' });
                    if (batchReplies.length) {
                        for (const r of batchReplies) {
                            post.comments.push({
                                id: uid('c'),
                                author: ig.profile.handle,
                                text: r.text,
                                isChar: true,
                                isUser: false,
                                replyToId: r.replyToId,
                                createdAt: Date.now(),
                            });
                            if (r.replyToId) {
                                const orig = post.comments.find((x) => x.id === r.replyToId);
                                if (orig) orig.repliedByChar = true;
                            }
                        }
                        await saveIgData(ig);
                    }
                } catch (replyErr) {
                    window.toastr?.warning?.(`Auto-reply skipped: ${replyErr?.message || replyErr}`, 'CharGram');
                }
            }
            refreshSelfInPlace('comments');
        } catch (err) {
            window.toastr?.error?.(err.message, 'CharGram');
        } finally {
            if (btn && btn.isConnected) { btn.disabled = false; btn.style.opacity = '1'; }
        }
    };

    const runCharBatchReply = async (btn, customReplyAction = null) => {
        const origLabel = btn ? btn.textContent : `💬 ${info.name} Reply`;
        if (btn) { btn.disabled = true; btn.textContent = '...'; }
        try {
            const dirInp = el.querySelector('[data-act="ai-comment-dir"]');
            const dir = dirInp ? dirInp.value.trim() : '';
            const replies = await generateCharRepliesBatch(post, ig.profile, 2, dir, {
                replyTone: state.igReplyTone || 'auto',
                customReplyAction,
            });
            if (!replies.length) {
                window.toastr?.info?.(`All comments already have replies from ${info.name}.`, 'CharGram');
                return;
            }
            post.comments = post.comments || [];
            for (const r of replies) {
                post.comments.push({
                    id: uid('c'),
                    author: ig.profile.handle,
                    text: r.text,
                    isChar: true,
                    isUser: false,
                    replyToId: r.replyToId,
                    createdAt: Date.now(),
                });
                if (r.replyToId) {
                    const orig = post.comments.find((x) => x.id === r.replyToId);
                    if (orig) orig.repliedByChar = true;
                }
            }
            await saveIgData(ig);
            refreshSelfInPlace('comments');
        } catch (err) {
            window.toastr?.error?.(err.message, 'CharGram');
        } finally {
            if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = origLabel; }
        }
    };

    const runArgueThread = async (anchorComment, btn, resetLabel = '🔥 Argue') => {
        if (!anchorComment) {
            window.toastr?.info?.('Generate comments first, then tap 🔥 Argue to spark a long thread!', 'CharGram');
            return;
        }
        const dirInp = el.querySelector('[data-act="ai-comment-dir"]');
        const dir = dirInp ? dirInp.value.trim() : '';
        if (btn) { btn.disabled = true; btn.textContent = 'Arguing...'; }
        try {
            const turns = await generateCommentArgumentThread(post, anchorComment, ig.profile, { turns: 4, commentDirection: dir });
            if (!turns.length) {
                window.toastr?.warning?.('No argument replies returned. Try again.', 'CharGram');
                return;
            }
            post.comments = post.comments || [];
            post.comments.push(...turns);
            if (!isCommentByChar(anchorComment, ig.profile, info)) anchorComment.repliedByChar = true;
            recordFollowerGrowth(ig, 6 + Math.floor(Math.random() * 19), 'Heated comment argument drove curious profile visits', { source: 'argument' });
            await saveIgData(ig);
            window.toastr?.success?.(`Added ${turns.length} escalating argument replies! Tap 🔥 Argue again to keep going.`, 'CharGram');
            refreshSelfInPlace('comments');
        } catch (err) {
            window.toastr?.error?.(err.message, 'CharGram');
        } finally {
            if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = resetLabel; }
        }
    };

    el.querySelector('[data-act="ai-comments"]')?.addEventListener('click', (e) => runAiComments(e.currentTarget, false));
    el.querySelector('[data-act="ai-comments-gen"]')?.addEventListener('click', (e) => runAiComments(e.currentTarget, false));
    el.querySelector('[data-act="ai-friend-comment"]')?.addEventListener('click', (e) => runAiComments(e.currentTarget, true));
    el.querySelector('[data-act="ai-char-reply"]')?.addEventListener('click', (e) => runCharBatchReply(e.currentTarget));
    el.querySelector('[data-act="ai-argue"]')?.addEventListener('click', (e) => {
        const list = Array.isArray(post.comments) ? post.comments : [];
        const anchor = [...list].reverse().find((c) => isCommentByChar(c, ig.profile, info))
            || [...list].reverse().find((c) => !c.isUser)
            || list[list.length - 1];
        runArgueThread(anchor, e.currentTarget, '🔥 Argue');
    });
    el.querySelector('[data-act="ai-comment-dir"]')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') runAiComments(null); });

    // Generate/refresh dynamic AI-generated post-level reply buttons based on comments, persona & memory
    el.querySelector('[data-act="gen-post-dyn-btns"]')?.addEventListener('click', async (e) => {
        const b = e.currentTarget;
        const prevLabels = Array.isArray(post.aiReplyButtons) ? post.aiReplyButtons.map((o) => o.label) : [];
        const origLabel = b.textContent;
        b.disabled = true;
        b.textContent = '✨ Thinking...';
        try {
            const freshBtns = await generateDynamicReplyButtonsForPost(post, ig.profile, { count: 4, avoidLabels: prevLabels });
            if (freshBtns.length) {
                post.aiReplyButtons = freshBtns;
                await saveIgData(ig);
                refreshSelfInPlace('comments');
            } else {
                window.toastr?.warning?.('Could not generate new AI reply buttons. Try again.', 'CharGram');
            }
        } catch (err) {
            window.toastr?.error?.(err.message, 'CharGram');
            if (b.isConnected) { b.disabled = false; b.textContent = origLabel; }
        }
    });

    // Click a post-level AI-generated dynamic reply button to reply with that exact angle
    el.querySelectorAll('[data-act="dyn-post-reply"]').forEach((b) => {
        b.addEventListener('click', () => {
            const optIdx = Number(b.dataset.optIdx);
            const action = Array.isArray(post.aiReplyButtons) ? post.aiReplyButtons[optIdx] : null;
            if (!action) return;
            runCharBatchReply(b, action);
        });
    });

    // Generate/refresh dynamic AI-generated reply buttons for ONE specific comment
    el.querySelectorAll('[data-act="gen-comment-dyn-btns"]').forEach((b) => {
        b.addEventListener('click', async () => {
            const cid = b.dataset.cid;
            const target = (post.comments || []).find((c) => c.id === cid);
            if (!target) return;
            const prevLabels = Array.isArray(target.replyOptions) ? target.replyOptions.map((o) => o.label) : [];
            const origLabel = b.textContent;
            b.disabled = true;
            b.textContent = '...';
            try {
                const freshBtns = await generateDynamicReplyButtonsForComment(post, target, ig.profile, { count: 3, avoidLabels: prevLabels });
                if (freshBtns.length) {
                    target.replyOptions = freshBtns;
                    await saveIgData(ig);
                    refreshSelfInPlace('comments');
                }
            } catch (err) {
                window.toastr?.error?.(err.message, 'CharGram');
                if (b.isConnected) { b.disabled = false; b.textContent = origLabel; }
            }
        });
    });

    // Click a per-comment AI-generated dynamic reply chip to make character reply with that exact contextual move!
    el.querySelectorAll('[data-act="dyn-comment-reply"]').forEach((b) => {
        b.addEventListener('click', async () => {
            const cid = b.dataset.cid;
            const optIdx = Number(b.dataset.optIdx);
            const target = (post.comments || []).find((c) => c.id === cid);
            const action = target && Array.isArray(target.replyOptions) ? target.replyOptions[optIdx] : null;
            if (!target || !action) return;
            const origLabel = b.textContent;
            b.disabled = true;
            b.textContent = '...';
            try {
                const dirInp = el.querySelector('[data-act="ai-comment-dir"]');
                const dir = dirInp ? dirInp.value.trim() : '';
                const replyText = await generateCharReplyToComment(post, target, ig.profile, {
                    replyTone: 'auto',
                    customReplyAction: action,
                    commentDirection: dir,
                });
                if (replyText) {
                    post.comments = post.comments || [];
                    post.comments.push({
                        id: uid('c'),
                        author: ig.profile.handle,
                        text: replyText,
                        isChar: true,
                        isUser: false,
                        replyToId: target.id,
                        createdAt: Date.now(),
                    });
                    target.repliedByChar = true;
                    await saveIgData(ig);
                    refreshSelfInPlace('comments');
                }
            } catch (err) {
                window.toastr?.error?.(err.message, 'CharGram');
                if (b.isConnected) { b.disabled = false; b.textContent = origLabel; }
            }
        });
    });

    // Per-comment Reply button (works for random followers AND user comments!)
    el.querySelectorAll('[data-act="reply-char"]').forEach((b) => {
        b.addEventListener('click', async () => {
            const cid = b.dataset.cid;
            const target = (post.comments || []).find((c) => c.id === cid);
            if (!target) return;
            b.disabled = true;
            b.textContent = '...';
            try {
                const dirInp = el.querySelector('[data-act="ai-comment-dir"]');
                const dir = dirInp ? dirInp.value.trim() : '';
                const replyText = await generateCharReplyToComment(post, target, ig.profile, { replyTone: state.igReplyTone || 'auto', commentDirection: dir });
                if (replyText) {
                    post.comments = post.comments || [];
                    post.comments.push({
                        id: uid('c'),
                        author: ig.profile.handle,
                        text: replyText,
                        isChar: true,
                        isUser: false,
                        replyToId: target.id,
                        createdAt: Date.now(),
                    });
                    target.repliedByChar = true;
                    await saveIgData(ig);
                    refreshSelfInPlace('comments');
                }
            } catch (err) {
                window.toastr?.error?.(err.message, 'CharGram');
                if (b.isConnected) { b.disabled = false; b.textContent = 'Reply'; }
            }
        });
    });

    // Per-comment Random Reply button (random user / opponent fires back at character's comment!)
    el.querySelectorAll('[data-act="reply-random"]').forEach((b) => {
        b.addEventListener('click', async () => {
            const cid = b.dataset.cid;
            const target = (post.comments || []).find((c) => c.id === cid);
            if (!target) return;
            const dirInp = el.querySelector('[data-act="ai-comment-dir"]');
            const dir = dirInp ? dirInp.value.trim() : '';
            b.disabled = true;
            b.textContent = '...';
            try {
                const randReply = await generateRandomReplyToCharComment(post, target, ig.profile, dir);
                if (randReply) {
                    post.comments = post.comments || [];
                    post.comments.push({
                        id: uid('c'),
                        author: randReply.author,
                        text: randReply.text,
                        persona: randReply.persona || '',
                        replyOptions: Array.isArray(randReply.replyOptions) ? randReply.replyOptions : [],
                        isChar: false,
                        isUser: false,
                        replyToId: target.id,
                        replyToAuthor: randReply.replyToAuthor || ig.profile.handle,
                        createdAt: Date.now(),
                    });
                    await saveIgData(ig);
                    refreshSelfInPlace('comments');
                }
            } catch (err) {
                window.toastr?.error?.(err.message, 'CharGram');
                if (b.isConnected) { b.disabled = false; b.textContent = 'Random Reply'; }
            }
        });
    });

    // Per-comment Argue button (sparks or continues a long escalating argument right on that comment!)
    el.querySelectorAll('[data-act="argue-thread"]').forEach((b) => {
        b.addEventListener('click', () => {
            const cid = b.dataset.cid;
            const target = (post.comments || []).find((c) => c.id === cid);
            runArgueThread(target, b, '🔥 Argue');
        });
    });

    el.querySelectorAll('.crp-ig-comment-del').forEach((b) => {
        b.addEventListener('click', async () => {
            const cid = b.dataset.cid;
            post.comments = (post.comments || []).filter((c) => c.id !== cid);
            await saveIgData(ig);
            refreshSelfInPlace('comments');
        });
    });

    const sendComment = async () => {
        const inp = el.querySelector('[data-act="comment-input"]');
        const txt = inp.value.trim();
        if (!txt) return;
        post.comments = post.comments || [];
        const userCom = { id: uid('c'), author: userInfo.handle, text: txt, isUser: true, isChar: false, createdAt: Date.now() };
        post.comments.push(userCom);
        inp.value = '';
        await saveIgData(ig);
        const liveCard = refreshSelfInPlace('comments') || el;
        if (getSettings().autoReplyComments) {
            try {
                const replyText = await generateCharReplyToComment(post, userCom, ig.profile, { replyTone: state.igReplyTone || 'auto' });
                if (replyText) {
                    post.comments.push({
                        id: uid('c'),
                        author: ig.profile.handle,
                        text: replyText,
                        isChar: true,
                        isUser: false,
                        replyToId: userCom.id,
                        createdAt: Date.now(),
                    });
                    userCom.repliedByChar = true;
                    await saveIgData(ig);
                    const escPostId = escapeAttrValue(post.id);
                    const modalCard = document.querySelector(`#crp-modal .crp-ig-post[data-post-id="${escPostId}"]`);
                    const feedCard = document.querySelector(`#crp-ig-main .crp-ig-post[data-post-id="${escPostId}"]`);
                    if (modalCard && modalCard.isConnected) {
                        replacePostCardInPlace(modalCard, ig, post, onUpdate);
                        if (feedCard && feedCard.isConnected && feedCard !== modalCard) {
                            replacePostCardInPlace(feedCard, ig, post, onUpdate);
                        }
                    } else if (feedCard && feedCard.isConnected) {
                        replacePostCardInPlace(feedCard, ig, post, onUpdate);
                    } else if (liveCard && liveCard.isConnected) {
                        replacePostCardInPlace(liveCard, ig, post, onUpdate);
                    }
                    onUpdate?.({ type: 'comments', postId: post.id, inPlace: true });
                }
            } catch (replyErr) {
                window.toastr?.warning?.(`Auto-reply failed: ${replyErr?.message || replyErr}`, 'CharGram');
            }
        }
    };
    el.querySelector('[data-act="comment-send"]')?.addEventListener('click', sendComment);
    el.querySelector('[data-act="comment-input"]')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendComment(); });

    return el;
}

// --- Full Instagram App Views ---
async function openInstagramApp(initialTab) {
    if (initialTab) state.activeTab = initialTab;
    state.phoneHasNewActivity = false;
    state.library = await dbLoadAllImages();
    const settings = getSettings();
    if (!state.selectedIds.length && Array.isArray(settings.selectedIds) && settings.selectedIds.length) {
        state.selectedIds = settings.selectedIds.filter((id) => state.library.some((x) => x.id === id)).slice(0, MAX_REFS);
    }

    if (!document.getElementById('crp-ig-backdrop')) {
        const bd = document.createElement('div');
        bd.id = 'crp-ig-backdrop';
        bd.innerHTML = `<div id="crp-ig-app"></div>`;
        document.body.appendChild(bd);
    }
    syncFloatingPhonePill(state.igCache);
    await renderIgApp();
}

function closeInstagramApp() {
    stopWaVoicePlayback();
    document.getElementById('crp-wa-modal-bd')?.remove();
    document.getElementById('crp-modal-backdrop')?.remove();
    document.getElementById('crp-ig-backdrop')?.remove();
    syncFloatingPhonePill(state.igCache);
}

async function renderIgApp(opts = {}) {
    const app = document.getElementById('crp-ig-app');
    if (!app) return;
    syncFloatingPhonePill(state.igCache);

    const prevMain = app.querySelector('#crp-ig-main');
    const prevScrollTop = prevMain ? prevMain.scrollTop : 0;
    const sameView = state.lastRenderedTab === state.activeTab
        && (state.activeTab !== 'whatsapp' || state.lastRenderedWaChatId === state.waActiveChatId)
        && opts.resetScroll !== true;

    const settings = getSettings();
    const ig = await loadIgData();
    const avatarSrc = resolveProfileAvatar(ig);
    const draftsCount = ig.drafts.length;
    const notesCount = Array.isArray(ig.notes) ? ig.notes.length : 0;
    const loreCount = normalizeLorebookList(ig.lorebook).length;
    const plotStats = computePlotStats(ig.plot);
    const waUnread = getWaUnreadTotal(ig.whatsapp);
    const isWa = state.activeTab === 'whatsapp';

    app.classList.toggle('is-wa-theme', isWa);

    app.innerHTML = `
        <div class="crp-ig-topbar">
            <div class="crp-ig-wordmark">
                ${isWa
                    ? `<i class="fa-brands fa-whatsapp"></i> WhatsApp`
                    : state.activeTab === 'notes'
                        ? `<i class="fa-solid fa-note-sticky"></i> Her Private Notes`
                        : state.activeTab === 'lore'
                            ? `<i class="fa-solid fa-book-open"></i> Smart Lorebook`
                            : `<i class="fa-brands fa-instagram"></i> CharGram`}
            </div>
            <div class="crp-row" style="gap:4px;">
                <button class="crp-ig-icon-btn ${state.activeTab === 'lore' ? 'is-active' : ''}" id="crp-ig-top-lore" title="Smart Lorebook &amp; Selective Context (${loreCount})">
                    <i class="fa-solid fa-book-open"></i>${loreCount ? `<span class="crp-top-mini-count">${loreCount}</span>` : ''}
                </button>
                <button class="crp-ig-icon-btn ${state.activeTab === 'notes' ? 'is-active' : ''}" id="crp-ig-top-notes" title="Her Private Notes (${notesCount})">
                    <i class="fa-solid fa-note-sticky"></i>${notesCount ? `<span class="crp-top-mini-count">${notesCount}</span>` : ''}
                </button>
                <button class="crp-ig-icon-btn" id="crp-ig-top-create" title="${isWa ? 'New WhatsApp Group or DM' : 'Create Post / Story'}"><i class="fa-regular fa-square-plus"></i></button>
                <button class="crp-ig-icon-btn ${state.activeTab === 'settings' ? 'is-active' : ''}" id="crp-ig-top-settings" title="Settings"><i class="fa-solid fa-gear"></i></button>
                <button class="crp-ig-icon-btn" id="crp-ig-top-close" title="Close">&times;</button>
            </div>
        </div>
        <div class="crp-ig-main" id="crp-ig-main"></div>
        <div class="crp-ig-nav">
            <button class="crp-ig-nav-btn ${state.activeTab === 'feed' ? 'active' : ''}" data-tab="feed">
                <i class="fa-solid fa-house"></i><span>Feed</span>
            </button>
            <button class="crp-ig-nav-btn is-wa-tab ${state.activeTab === 'whatsapp' ? 'active' : ''}" data-tab="whatsapp">
                <i class="fa-brands fa-whatsapp"></i><span>WhatsApp</span>
                ${waUnread ? `<span class="crp-ig-dot is-wa">${waUnread > 99 ? '99+' : waUnread}</span>` : ''}
            </button>
            <button class="crp-ig-nav-btn ${state.activeTab === 'studio' ? 'active' : ''}" data-tab="studio">
                <i class="fa-solid fa-wand-magic-sparkles"></i><span>Studio</span>
                ${draftsCount ? `<span class="crp-ig-dot">${draftsCount}</span>` : ''}
            </button>
            <button class="crp-ig-nav-btn ${state.activeTab === 'plot' ? 'active' : ''}" data-tab="plot">
                <i class="fa-solid fa-route"></i><span>Plot</span>
                ${plotStats.total ? `<span class="crp-ig-dot">${plotStats.overallPercent}%</span>` : ''}
            </button>
            <button class="crp-ig-nav-btn ${state.activeTab === 'profile' ? 'active' : ''}" data-tab="profile">
                <i class="fa-solid fa-user"></i><span>Profile</span>
            </button>
        </div>
    `;

    app.querySelector('#crp-ig-top-close').addEventListener('click', closeInstagramApp);
    app.querySelector('#crp-ig-top-lore')?.addEventListener('click', () => {
        state.activeTab = state.activeTab === 'lore' ? 'feed' : 'lore';
        renderIgApp();
    });
    app.querySelector('#crp-ig-top-notes')?.addEventListener('click', () => {
        state.activeTab = state.activeTab === 'notes' ? 'feed' : 'notes';
        renderIgApp();
    });
    app.querySelector('#crp-ig-top-settings').addEventListener('click', () => {
        state.activeTab = state.activeTab === 'settings' ? 'feed' : 'settings';
        renderIgApp();
    });
    app.querySelector('#crp-ig-top-create').addEventListener('click', () => {
        if (state.activeTab === 'whatsapp') {
            openWaCreateModal(ig, 'group');
        } else {
            state.activeTab = 'studio';
            renderIgApp();
        }
    });
    app.querySelectorAll('.crp-ig-nav-btn').forEach((b) => {
        b.addEventListener('click', () => {
            state.activeTab = b.dataset.tab;
            renderIgApp();
        });
    });

    const main = app.querySelector('#crp-ig-main');
    const wantWaScrollOverride = Boolean(state.activeTab === 'whatsapp' && (state.waScrollToBottom || state.waScrollToTop));
    if (sameView && prevScrollTop > 0 && !wantWaScrollOverride) main.classList.add('crp-no-anim');
    if (state.activeTab === 'feed') renderFeedTab(main, ig, avatarSrc);
    else if (state.activeTab === 'whatsapp') renderWhatsAppTab(main, ig, settings);
    else if (state.activeTab === 'lore') renderLorebookTab(main, ig, settings);
    else if (state.activeTab === 'notes') renderNotesTab(main, ig, settings);
    else if (state.activeTab === 'profile') renderProfileTab(main, ig, avatarSrc);
    else if (state.activeTab === 'studio') renderStudioTab(main, ig, settings);
    else if (state.activeTab === 'plot') renderPlotTab(main, ig, settings);
    else renderSettingsTab(main, ig, settings);

    state.lastRenderedTab = state.activeTab;
    state.lastRenderedWaChatId = state.waActiveChatId;

    if (sameView && prevScrollTop > 0 && !wantWaScrollOverride && !state.waScrollToBottom && !state.waScrollToTop) {
        main.style.scrollBehavior = 'auto';
        main.scrollTop = prevScrollTop;
        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => {
                main.scrollTop = prevScrollTop;
                main.style.scrollBehavior = '';
            });
        } else {
            main.style.scrollBehavior = '';
        }
    }
}

function renderNotesTab(main, ig, settings) {
    const info = getCharInfo();
    const userInfo = getUserInfo();
    ig.notes = sortNotesList(ig.notes);

    const wrap = document.createElement('div');
    wrap.className = 'crp-notes-wrap';
    wrap.innerHTML = `
        <div class="crp-ig-card">
            <div class="crp-ig-card-title">
                <span>🔒 ${escHtml(info.name)}'s Private Notes</span>
                <span style="font-size:11px;color:#8e8e8e;">${ig.notes.length} memo${ig.notes.length === 1 ? '' : 's'}</span>
            </div>
            <div style="font-size:11px;color:#a8a8a8;line-height:1.45;">
                Raw inner thoughts, secrets, suspicions &amp; confessions synced privately from her RP chat, Plot Beat, WhatsApp &amp; CharGram. Pinned notes gently inform RP awareness (KV-cache friendly).
            </div>
            <div class="crp-row" style="gap:6px;">
                <input class="crp-input" id="crp-note-dir" placeholder="Optional focus (e.g. 'venting about last night', 'secret fear', 'what she actually thinks of ${escHtml(userInfo.name)}')" style="flex:1;font-size:12px;" />
                <button type="button" class="crp-btn crp-btn-ig" id="crp-note-ai-gen">✨ AI Write</button>
            </div>
            <details id="crp-note-manual-box">
                <summary style="cursor:pointer;font-size:11.5px;color:#d4d4d8;font-weight:600;">+ Write Manual Private Note</summary>
                <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">
                    <div class="crp-row" style="gap:6px;">
                        <input class="crp-input" id="crp-note-new-title" placeholder="Note title" style="flex:1;font-size:12px;" />
                        <input class="crp-input" id="crp-note-new-mood" placeholder="Mood (optional)" style="width:120px;font-size:12px;" />
                    </div>
                    <textarea class="crp-textarea" id="crp-note-new-body" rows="3" placeholder="Private thoughts she wouldn't say aloud..." style="font-size:12px;"></textarea>
                    <button type="button" class="crp-btn crp-btn-primary crp-btn-sm" id="crp-note-new-save" style="align-self:flex-start;">Save Private Note</button>
                </div>
            </details>
            <div id="crp-note-status" class="crp-status"></div>
        </div>
        <div id="crp-notes-list" class="crp-notes-list"></div>
    `;

    const statusEl = wrap.querySelector('#crp-note-status');
    const listEl = wrap.querySelector('#crp-notes-list');

    wrap.querySelector('#crp-note-ai-gen').addEventListener('click', async (ev) => {
        const btn = ev.currentTarget;
        const dir = wrap.querySelector('#crp-note-dir').value.trim();
        btn.disabled = true;
        btn.textContent = 'Writing...';
        statusEl.textContent = `Writing ${info.name}'s raw private note via ${settings.connectionProfiles?.charGram ? 'bound CharGram profile' : 'active preset'}...`;
        statusEl.className = 'crp-status';
        try {
            const note = await generatePrivateNoteWithLLM(ig, dir);
            ig.notes.unshift(note);
            await saveIgData(ig);
            syncExtensionPromptsToChat(ig);
            window.toastr?.success?.(`Added private note: "${note.title}"`, 'Private Notes');
            renderIgApp();
        } catch (err) {
            statusEl.textContent = `Failed: ${err?.message || err}`;
            statusEl.className = 'crp-status err';
        } finally {
            if (btn.isConnected) { btn.disabled = false; btn.textContent = '✨ AI Write'; }
        }
    });

    wrap.querySelector('#crp-note-new-save').addEventListener('click', async () => {
        const title = wrap.querySelector('#crp-note-new-title').value.trim();
        const mood = wrap.querySelector('#crp-note-new-mood').value.trim();
        const body = wrap.querySelector('#crp-note-new-body').value.trim();
        if (!title && !body) {
            statusEl.textContent = 'Write a title or body for the note first.';
            statusEl.className = 'crp-status err';
            return;
        }
        const now = Date.now();
        ig.notes.unshift(normalizeNoteEntry({
            id: uid('note'),
            title: title || 'Private Memo',
            mood,
            body: body || title,
            pinned: false,
            source: 'manual',
            createdAt: now,
            updatedAt: now,
        }));
        await saveIgData(ig);
        syncExtensionPromptsToChat(ig);
        window.toastr?.success?.('Saved private note!', 'Private Notes');
        renderIgApp();
    });

    if (!ig.notes.length) {
        listEl.innerHTML = `<div class="crp-ig-card" style="text-align:center;color:#8e8e8e;font-size:12px;">No private notes yet. Tap <strong>✨ AI Write</strong> to capture what's really on ${escHtml(info.name)}'s mind right now.</div>`;
    } else {
        ig.notes.forEach((note) => {
            const card = document.createElement('div');
            card.className = `crp-note-card ${note.pinned ? 'is-pinned' : ''}`;
            card.innerHTML = `
                <div class="crp-note-head">
                    <div style="min-width:0;flex:1;">
                        <div class="crp-note-title">${note.pinned ? '📌 ' : ''}${escHtml(note.title)}</div>
                        <div class="crp-note-meta">
                            ${note.mood ? `<span class="crp-note-mood">${escHtml(note.mood)}</span>` : ''}
                            <span>${note.source === 'ai' ? 'AI Thought' : 'Manual'} · ${timeAgo(note.updatedAt)}</span>
                        </div>
                    </div>
                    <div class="crp-row" style="gap:4px;">
                        <button type="button" class="crp-btn crp-btn-sm ${note.pinned ? 'crp-btn-primary' : ''}" data-act="pin" title="Pin/unpin for subtle RP awareness">${note.pinned ? 'Pinned' : 'Pin'}</button>
                        <button type="button" class="crp-btn crp-btn-sm" data-act="share" title="Share a peek/whisper to main RP chat">Share to RP</button>
                        <button type="button" class="crp-btn crp-btn-sm" data-act="edit" title="Edit note">✎</button>
                        <button type="button" class="crp-btn crp-btn-danger crp-btn-sm" data-act="del" title="Delete note">✕</button>
                    </div>
                </div>
                <div class="crp-note-body" data-view>${escHtml(note.body)}</div>
                <div class="crp-note-edit" data-edit style="display:none;flex-direction:column;gap:6px;">
                    <div class="crp-row" style="gap:6px;">
                        <input class="crp-input" data-ed-title value="${escHtml(note.title)}" style="flex:1;font-size:12px;" />
                        <input class="crp-input" data-ed-mood value="${escHtml(note.mood)}" placeholder="Mood" style="width:110px;font-size:12px;" />
                    </div>
                    <textarea class="crp-textarea" data-ed-body rows="4" style="font-size:12px;">${escHtml(note.body)}</textarea>
                    <div class="crp-row" style="gap:6px;">
                        <button type="button" class="crp-btn crp-btn-primary crp-btn-sm" data-ed-save>Save</button>
                        <button type="button" class="crp-btn crp-btn-sm" data-ed-cancel>Cancel</button>
                    </div>
                </div>
            `;

            card.querySelector('[data-act="pin"]').addEventListener('click', async () => {
                note.pinned = !note.pinned;
                note.updatedAt = Date.now();
                await saveIgData(ig);
                syncExtensionPromptsToChat(ig);
                renderIgApp();
            });

            card.querySelector('[data-act="share"]').addEventListener('click', async () => {
                const ctx = getCtx();
                if (!ctx?.chat) {
                    window.toastr?.warning?.('No active RP chat found.', 'Private Notes');
                    return;
                }
                const msg = {
                    name: userInfo.name,
                    is_user: true,
                    is_system: false,
                    send_date: new Date().toISOString(),
                    mes: `[${userInfo.name} glances at a private note on ${info.name}'s phone — "${note.title}"${note.mood ? ` (${note.mood})` : ''}:]\n"${note.body}"`,
                };
                ctx.chat.push(msg);
                ctx.addOneMessage?.(msg);
                await ctx.saveChat?.();
                window.toastr?.success?.(`Shared note "${note.title}" to RP chat!`, 'Private Notes');
            });

            const viewBox = card.querySelector('[data-view]');
            const editBox = card.querySelector('[data-edit]');
            card.querySelector('[data-act="edit"]').addEventListener('click', () => {
                const open = editBox.style.display === 'flex';
                editBox.style.display = open ? 'none' : 'flex';
                viewBox.style.display = open ? '' : 'none';
            });
            card.querySelector('[data-ed-cancel]').addEventListener('click', () => {
                editBox.style.display = 'none';
                viewBox.style.display = '';
            });
            card.querySelector('[data-ed-save]').addEventListener('click', async () => {
                note.title = card.querySelector('[data-ed-title]').value.trim() || note.title;
                note.mood = card.querySelector('[data-ed-mood]').value.trim();
                note.body = card.querySelector('[data-ed-body]').value.trim() || note.body;
                note.updatedAt = Date.now();
                await saveIgData(ig);
                syncExtensionPromptsToChat(ig);
                renderIgApp();
            });

            card.querySelector('[data-act="del"]').addEventListener('click', async () => {
                ig.notes = ig.notes.filter((n) => n.id !== note.id);
                await saveIgData(ig);
                syncExtensionPromptsToChat(ig);
                renderIgApp();
            });

            listEl.appendChild(card);
        });
    }

    main.innerHTML = '';
    main.appendChild(wrap);
}

// --- v3.24.0: Smart Lorebook & Selective Context Recall Tab ---
function renderLorebookTab(main, ig, settings) {
    const info = getCharInfo();
    ig.lorebook = normalizeLorebookList(ig.lorebook);
    const routed = routeSelectiveContext(ig, getCtx(), settings, info);
    const triggeredSet = new Set(routed.triggeredIds);
    const srcFlags = state.loreSources || { chat: true, card: true, whatsapp: true, ig: true, plot: true, notes: true };
    const searchQ = String(state.loreSearch || '').trim().toLowerCase();
    const filteredEntries = ig.lorebook.filter((e) => {
        if (!searchQ) return true;
        const hay = `${e.title} ${e.category} ${e.keys.join(' ')} ${e.content}`.toLowerCase();
        return hay.includes(searchQ);
    });

    const wrap = document.createElement('div');
    wrap.className = 'crp-notes-wrap';
    wrap.innerHTML = `
        <div class="crp-ig-card crp-lore-recall-card">
            <div class="crp-ig-card-title">
                <span>🎯 Smart Selective Recall (Depth 2 · KV-Cache Safe)</span>
                <span class="crp-lore-badge ${routed.estimatedTokens === 0 ? 'idle' : 'active'}">
                    ${routed.estimatedTokens === 0
                        ? '0t injected (idle)'
                        : `${routed.estimatedTokens}t active${routed.savedPercent > 0 ? ` · Saved ${routed.savedPercent}%` : ''}`}
                </span>
            </div>
            <div style="font-size:11px;color:#b4bcc8;line-height:1.45;">
                Pulls <b>only</b> Lorebook entries, WhatsApp chats, Notes &amp; IG posts that match your last <b>${routed.scanDepth}</b> RP turns (or are pinned to scene). Casual unrelated chats pay <b>0 extra tokens</b> and keep prose sharp.
            </div>
            <div class="crp-row" style="gap:8px;flex-wrap:wrap;align-items:center;">
                <label class="crp-row" style="font-size:12px;cursor:pointer;flex:1;min-width:170px;">
                    <input type="checkbox" id="crp-lore-smart-toggle" ${settings.smartContextRouting !== false ? 'checked' : ''} />
                    Smart Selective Recall (Recommended)
                </label>
                <label class="crp-row" style="font-size:11.5px;color:#a8a8a8;gap:5px;">
                    Scan last
                    <select class="crp-select" id="crp-lore-scan-depth" style="width:auto;padding:3px 7px;font-size:11.5px;">
                        ${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${(Number(settings.smartRecallScanDepth) || 3) === n ? 'selected' : ''}>${n} turns</option>`).join('')}
                    </select>
                </label>
            </div>
            <div class="crp-lore-active-list">
                ${routed.items.length
                    ? routed.items.map((it) => `
                        <div class="crp-lore-active-item">
                            <span class="crp-lore-kind">${it.kind === 'lore' ? '📚' : it.kind === 'whatsapp' ? '💬' : it.kind === 'note' ? '🔒' : '📸'}</span>
                            <span class="crp-lore-active-title">${escHtml(it.title)}</span>
                            <span class="crp-lore-active-reason">${escHtml(it.reason)}</span>
                        </div>
                    `).join('')
                    : `<div class="crp-muted" style="font-size:11px;">No phone/lore items triggered by recent RP messages — 0 extra tokens injected! Mention a keyword, contact name, or tap 📌 Pin to Scene on any entry or WhatsApp chat.</div>`}
            </div>
        </div>

        <div class="crp-ig-card">
            <div class="crp-ig-card-title">
                <span>✨ AI Lorebook Generator + Your Custom Knowledge</span>
                <span style="font-size:11px;color:#8e8e8e;">Keyword-Triggered</span>
            </div>
            <label class="crp-label">Inject Your Own Knowledge (world facts, character secrets, relationships, locations, slang, rules)
                <textarea class="crp-textarea" id="crp-lore-custom-knowledge" rows="3" placeholder="Paste any custom facts you want turned into compact keyword-triggered Lorebook entries (e.g. 'Her father owns a kopitiam in Section 13 Shah Alam; she secretly hates durian; her best friend Nadia works at Pavilion KL...')..." style="font-size:12px;margin-top:4px;">${escHtml(state.loreCustomKnowledgeDraft || '')}</textarea>
            </label>
            <div class="crp-row" style="gap:6px;">
                <input class="crp-input" id="crp-lore-focus" value="${escHtml(state.loreFocusDraft || '')}" placeholder="Optional focus (e.g. 'family & friends', 'college locations', 'secret backstory')" style="flex:1;font-size:12px;" />
                <select class="crp-select" id="crp-lore-count" style="width:92px;font-size:11.5px;">
                    ${[3, 5, 8, 12].map((n) => `<option value="${n}" ${(Number(state.loreGenCount) || 5) === n ? 'selected' : ''}>${n} entries</option>`).join('')}
                </select>
            </div>
            <div class="crp-lore-sources-row">
                <span style="font-size:11px;color:#8e8e8e;">Scan sources:</span>
                ${[
                    ['chat', 'RP Chat'],
                    ['card', 'Card'],
                    ['whatsapp', 'WhatsApp'],
                    ['ig', 'CharGram'],
                    ['plot', 'Plot'],
                    ['notes', 'Notes'],
                ].map(([k, label]) => `
                    <label class="crp-lore-src-chip">
                        <input type="checkbox" data-lore-src="${k}" ${srcFlags[k] !== false ? 'checked' : ''} />
                        <span>${label}</span>
                    </label>
                `).join('')}
            </div>
            <button type="button" class="crp-btn crp-btn-ig" id="crp-lore-gen-btn" style="width:100%;">
                ✨ Generate Smart Lorebook from Context + Custom Knowledge
            </button>
            ${state.loreBusyMsg ? `<div class="crp-status" style="color:#a78bfa;font-weight:600;">${escHtml(state.loreBusyMsg)}</div>` : ''}
            <details id="crp-lore-manual-box">
                <summary style="cursor:pointer;font-size:11.5px;color:#d4d4d8;font-weight:600;">+ Add Manual Lorebook Entry</summary>
                <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">
                    <div class="crp-row" style="gap:6px;">
                        <input class="crp-input" id="crp-lore-add-title" placeholder="Entry title (e.g. Nadia's Cafe)" style="flex:1;font-size:12px;" />
                        <select class="crp-select" id="crp-lore-add-cat" style="width:115px;font-size:11.5px;">
                            ${LOREBOOK_CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join('')}
                        </select>
                    </div>
                    <input class="crp-input" id="crp-lore-add-keys" placeholder="Trigger keywords, comma-separated (e.g. nadia, cafe, kopitiam, shah alam)" style="font-size:12px;" />
                    <textarea class="crp-textarea" id="crp-lore-add-content" rows="2" placeholder="Compact factual lore (1-3 sentences, no fluff)..." style="font-size:12px;"></textarea>
                    <div class="crp-row-between" style="gap:8px;flex-wrap:wrap;">
                        <div class="crp-row" style="gap:10px;font-size:11.5px;">
                            <label class="crp-row" style="cursor:pointer;gap:4px;"><input type="checkbox" id="crp-lore-add-const" /> Constant</label>
                            <label class="crp-row" style="cursor:pointer;gap:4px;"><input type="checkbox" id="crp-lore-add-spoiler" /> 🔒 Spoiler</label>
                        </div>
                        <button type="button" class="crp-btn crp-btn-sm crp-btn-primary" id="crp-lore-add-btn">Save Entry</button>
                    </div>
                </div>
            </details>
        </div>

        <div class="crp-ig-card">
            <div class="crp-ig-card-title">
                <span>📚 ${escHtml(info.name)}'s Smart Lorebook (${ig.lorebook.length})</span>
                <div class="crp-row" style="gap:4px;">
                    <button type="button" class="crp-btn crp-btn-sm" id="crp-lore-export-btn" title="Export as SillyTavern / TauriTavern World Info JSON">⬇ Export .json</button>
                    <label class="crp-btn crp-btn-sm" style="cursor:pointer;" title="Import SillyTavern / TauriTavern World Info JSON">
                        ⬆ Import
                        <input type="file" id="crp-lore-import-file" accept=".json,application/json" style="display:none;" />
                    </label>
                </div>
            </div>
            <input class="crp-input" id="crp-lore-search" value="${escHtml(state.loreSearch || '')}" placeholder="Filter lore entries by title, keyword, or text..." style="font-size:12px;" />
            <div id="crp-lore-list" style="display:flex;flex-direction:column;gap:8px;"></div>
        </div>
    `;

    wrap.querySelector('#crp-lore-smart-toggle')?.addEventListener('change', (e) => {
        settings.smartContextRouting = e.target.checked;
        saveSettings();
        syncExtensionPromptsToChat(ig);
        renderIgApp();
    });
    wrap.querySelector('#crp-lore-scan-depth')?.addEventListener('change', (e) => {
        settings.smartRecallScanDepth = Math.max(1, Math.min(6, Number(e.target.value) || 3));
        saveSettings();
        syncExtensionPromptsToChat(ig);
        renderIgApp();
    });
    wrap.querySelector('#crp-lore-custom-knowledge')?.addEventListener('input', (e) => {
        state.loreCustomKnowledgeDraft = e.target.value;
    });
    wrap.querySelector('#crp-lore-focus')?.addEventListener('input', (e) => {
        state.loreFocusDraft = e.target.value;
    });
    wrap.querySelector('#crp-lore-count')?.addEventListener('change', (e) => {
        state.loreGenCount = Math.max(1, Math.min(12, Number(e.target.value) || 5));
    });
    wrap.querySelectorAll('[data-lore-src]').forEach((cb) => {
        cb.addEventListener('change', () => {
            if (!state.loreSources) state.loreSources = { chat: true, card: true, whatsapp: true, ig: true, plot: true, notes: true };
            state.loreSources[cb.dataset.loreSrc] = cb.checked;
        });
    });
    wrap.querySelector('#crp-lore-search')?.addEventListener('input', (e) => {
        state.loreSearch = e.target.value;
        renderLoreEntriesList();
    });

    wrap.querySelector('#crp-lore-gen-btn')?.addEventListener('click', async () => {
        const btn = wrap.querySelector('#crp-lore-gen-btn');
        btn.disabled = true;
        state.loreBusyMsg = 'Reading selected context & structuring keyword-triggered Lorebook entries...';
        renderIgApp();
        try {
            const res = await generateLorebookEntriesWithLLM(ig, {
                customKnowledge: state.loreCustomKnowledgeDraft,
                focusHint: state.loreFocusDraft,
                count: state.loreGenCount || 5,
                sources: state.loreSources,
            });
            await saveIgData(ig);
            syncExtensionPromptsToChat(ig);
            state.loreBusyMsg = '';
            window.toastr?.success?.(
                `Lorebook updated: +${res.addedCount} new${res.updatedCount ? `, ${res.updatedCount} refreshed` : ''}!`,
                'Smart Lorebook',
            );
        } catch (err) {
            state.loreBusyMsg = '';
            window.toastr?.error?.(err?.message || String(err), 'Smart Lorebook');
        }
        renderIgApp();
    });

    wrap.querySelector('#crp-lore-add-btn')?.addEventListener('click', async () => {
        const title = wrap.querySelector('#crp-lore-add-title')?.value.trim() || '';
        const category = wrap.querySelector('#crp-lore-add-cat')?.value || 'Fact';
        const keys = parseKeywordList(wrap.querySelector('#crp-lore-add-keys')?.value || '');
        const content = wrap.querySelector('#crp-lore-add-content')?.value.trim() || '';
        const constant = Boolean(wrap.querySelector('#crp-lore-add-const')?.checked);
        const spoiler = Boolean(wrap.querySelector('#crp-lore-add-spoiler')?.checked);
        if (!content) {
            window.toastr?.warning?.('Enter lore content first.', 'Smart Lorebook');
            return;
        }
        const entry = normalizeLorebookEntry({
            id: uid('lore'),
            title: title || 'Custom Lore Fact',
            category,
            keys,
            content,
            constant,
            spoiler,
            enabled: true,
            source: 'manual',
        });
        ig.lorebook = [entry, ...ig.lorebook];
        await saveIgData(ig);
        syncExtensionPromptsToChat(ig);
        window.toastr?.success?.(`Added "${entry.title}" to Smart Lorebook.`, 'Smart Lorebook');
        renderIgApp();
    });

    wrap.querySelector('#crp-lore-export-btn')?.addEventListener('click', () => {
        if (!ig.lorebook.length) {
            window.toastr?.info?.('No Lorebook entries to export yet.', 'Smart Lorebook');
            return;
        }
        const payload = exportLorebookToTauriTavernJson(ig.lorebook, `${info.name} Smart Lorebook`);
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const safeName = String(info.name || 'character').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'character';
        a.href = url;
        a.download = `${safeName}_smart_lorebook.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        window.toastr?.success?.(`Exported ${ig.lorebook.length} entries as TauriTavern World Info JSON!`, 'Smart Lorebook');
    });

    wrap.querySelector('#crp-lore-import-file')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            const parsed = JSON.parse(text);
            const imported = importTauriTavernLorebookJson(parsed);
            if (!imported.length) {
                window.toastr?.warning?.('No valid Lorebook entries found in that JSON file.', 'Smart Lorebook');
                return;
            }
            const merged = mergeLorebookEntries(ig.lorebook, imported);
            ig.lorebook = merged.entries;
            await saveIgData(ig);
            syncExtensionPromptsToChat(ig);
            window.toastr?.success?.(`Imported +${merged.addedCount} new (${merged.updatedCount} updated) Lorebook entries!`, 'Smart Lorebook');
            renderIgApp();
        } catch (err) {
            window.toastr?.error?.(`Import failed: ${err?.message || err}`, 'Smart Lorebook');
        }
    });

    const listEl = wrap.querySelector('#crp-lore-list');
    const renderLoreEntriesList = () => {
        const q = String(state.loreSearch || '').trim().toLowerCase();
        const items = ig.lorebook.filter((e) => {
            if (!q) return true;
            return `${e.title} ${e.category} ${e.keys.join(' ')} ${e.content}`.toLowerCase().includes(q);
        });
        listEl.innerHTML = '';
        if (!items.length) {
            listEl.innerHTML = `<div class="crp-muted" style="text-align:center;padding:16px;font-size:12px;">${ig.lorebook.length ? 'No matching Lorebook entries.' : 'No Lorebook entries yet — paste your own knowledge above or tap ✨ Generate to build a token-lean Smart Lorebook!'}</div>`;
            return;
        }
        items.forEach((entry) => {
            const isTriggered = triggeredSet.has(entry.id);
            const isEditing = state.loreEditingId === entry.id;
            const statusLabel = !entry.enabled
                ? '<span class="crp-lore-badge off">OFF</span>'
                : entry.pinnedToScene
                    ? '<span class="crp-lore-badge pin">📌 PINNED</span>'
                    : isTriggered
                        ? '<span class="crp-lore-badge active">🎯 TRIGGERED</span>'
                        : (entry.spoiler && settings.plotHideSpoilers !== false)
                            ? '<span class="crp-lore-badge spoiler">🔒 SPOILER HELD</span>'
                            : '<span class="crp-lore-badge idle">💤 IDLE 0t</span>';

            const card = document.createElement('div');
            card.className = `crp-lore-entry-card ${isTriggered ? 'is-triggered' : ''} ${!entry.enabled ? 'is-disabled' : ''}`;
            card.innerHTML = `
                <div class="crp-row-between" style="gap:6px;align-items:flex-start;">
                    <div style="min-width:0;flex:1;">
                        <div class="crp-row" style="gap:5px;flex-wrap:wrap;">
                            <strong style="font-size:12.5px;color:#f5f5f5;">${escHtml(entry.title)}</strong>
                            <span class="crp-lore-cat-tag">${escHtml(entry.category)}</span>
                            ${entry.constant ? '<span class="crp-lore-cat-tag is-const">Always</span>' : ''}
                            ${statusLabel}
                        </div>
                    </div>
                    <div class="crp-row" style="gap:3px;">
                        <button type="button" class="crp-btn crp-btn-sm ${entry.pinnedToScene ? 'crp-btn-primary' : ''}" data-act="pin" title="Pin to current scene (always inject until unpinned)">📌</button>
                        <button type="button" class="crp-btn crp-btn-sm" data-act="toggle" title="${entry.enabled ? 'Disable entry' : 'Enable entry'}">${entry.enabled ? 'On' : 'Off'}</button>
                        <button type="button" class="crp-btn crp-btn-sm" data-act="edit" title="Edit entry">✏️</button>
                        <button type="button" class="crp-btn crp-btn-sm crp-btn-danger" data-act="del" title="Delete entry">🗑️</button>
                    </div>
                </div>
                ${isEditing ? `
                    <div style="display:flex;flex-direction:column;gap:6px;margin-top:6px;">
                        <div class="crp-row" style="gap:6px;">
                            <input class="crp-input" data-ed-title value="${escHtml(entry.title)}" style="flex:1;font-size:12px;" />
                            <select class="crp-select" data-ed-cat style="width:110px;font-size:11.5px;">
                                ${LOREBOOK_CATEGORIES.map((c) => `<option value="${c}" ${entry.category === c ? 'selected' : ''}>${c}</option>`).join('')}
                            </select>
                        </div>
                        <input class="crp-input" data-ed-keys value="${escHtml(entry.keys.join(', '))}" placeholder="Keywords, comma-separated" style="font-size:11.5px;" />
                        <textarea class="crp-textarea" data-ed-content rows="3" style="font-size:12px;">${escHtml(entry.content)}</textarea>
                        <div class="crp-row-between" style="gap:6px;flex-wrap:wrap;">
                            <div class="crp-row" style="gap:10px;font-size:11.5px;">
                                <label class="crp-row" style="cursor:pointer;gap:4px;"><input type="checkbox" data-ed-const ${entry.constant ? 'checked' : ''} /> Constant</label>
                                <label class="crp-row" style="cursor:pointer;gap:4px;"><input type="checkbox" data-ed-spoiler ${entry.spoiler ? 'checked' : ''} /> 🔒 Spoiler</label>
                            </div>
                            <div class="crp-row" style="gap:5px;">
                                <button type="button" class="crp-btn crp-btn-sm" data-ed-cancel>Cancel</button>
                                <button type="button" class="crp-btn crp-btn-sm crp-btn-primary" data-ed-save>Save</button>
                            </div>
                        </div>
                    </div>
                ` : `
                    <div style="font-size:12px;color:#d4d4d8;line-height:1.45;margin-top:4px;white-space:pre-wrap;">${escHtml(entry.content)}</div>
                    ${entry.keys.length ? `
                        <div class="crp-lore-keys-row">
                            ${entry.keys.map((k) => `<span class="crp-lore-key-pill">${escHtml(k)}</span>`).join('')}
                        </div>
                    ` : ''}
                `}
            `;

            card.querySelector('[data-act="pin"]')?.addEventListener('click', async () => {
                entry.pinnedToScene = !entry.pinnedToScene;
                entry.updatedAt = Date.now();
                await saveIgData(ig);
                syncExtensionPromptsToChat(ig);
                renderIgApp();
            });
            card.querySelector('[data-act="toggle"]')?.addEventListener('click', async () => {
                entry.enabled = !entry.enabled;
                entry.updatedAt = Date.now();
                await saveIgData(ig);
                syncExtensionPromptsToChat(ig);
                renderIgApp();
            });
            card.querySelector('[data-act="edit"]')?.addEventListener('click', () => {
                state.loreEditingId = state.loreEditingId === entry.id ? '' : entry.id;
                renderLoreEntriesList();
            });
            card.querySelector('[data-act="del"]')?.addEventListener('click', async () => {
                ig.lorebook = ig.lorebook.filter((x) => x.id !== entry.id);
                if (state.loreEditingId === entry.id) state.loreEditingId = '';
                await saveIgData(ig);
                syncExtensionPromptsToChat(ig);
                renderIgApp();
            });
            card.querySelector('[data-ed-cancel]')?.addEventListener('click', () => {
                state.loreEditingId = '';
                renderLoreEntriesList();
            });
            card.querySelector('[data-ed-save]')?.addEventListener('click', async () => {
                entry.title = card.querySelector('[data-ed-title]')?.value.trim() || entry.title;
                entry.category = card.querySelector('[data-ed-cat]')?.value || entry.category;
                entry.keys = parseKeywordList(card.querySelector('[data-ed-keys]')?.value || '');
                entry.content = card.querySelector('[data-ed-content]')?.value.trim() || entry.content;
                entry.constant = Boolean(card.querySelector('[data-ed-const]')?.checked);
                entry.spoiler = Boolean(card.querySelector('[data-ed-spoiler]')?.checked);
                entry.updatedAt = Date.now();
                state.loreEditingId = '';
                await saveIgData(ig);
                syncExtensionPromptsToChat(ig);
                renderIgApp();
            });

            listEl.appendChild(card);
        });
    };
    renderLoreEntriesList();

    main.innerHTML = '';
    main.appendChild(wrap);
}

// --- v3.15.0: WhatsApp (CharWA) Interactive UI ---
function openWaCreateModal(ig, initialMode = 'group') {
    document.getElementById('crp-wa-modal-bd')?.remove();
    const info = getCharInfo();
    const userInfo = getUserInfo();

    const bd = document.createElement('div');
    bd.id = 'crp-wa-modal-bd';
    bd.className = 'crp-ig-modal-bd';
    const onEscKey = (e) => {
        if (e.key === 'Escape') closeModal();
    };
    const closeModal = () => {
        document.removeEventListener('keydown', onEscKey);
        bd.remove();
    };
    let mode = initialMode === 'dm' ? 'dm' : 'group';

    const renderModal = () => {
        bd.innerHTML = `
            <div class="crp-ig-modal" style="background:#111b21;border-color:#26343d;max-width:440px;">
                <div class="crp-ig-modal-head" style="background:#1f2c34;border-bottom-color:#293841;">
                    <span style="color:#25d366;"><i class="fa-brands fa-whatsapp"></i> ${mode === 'group' ? 'Create WhatsApp Group' : 'New Personal DM'}</span>
                    <button class="crp-ig-icon-btn" id="crp-wa-m-close">&times;</button>
                </div>
                <div class="crp-ig-modal-body" style="gap:10px;">
                    <div class="crp-row">
                        <button class="crp-btn ${mode === 'group' ? 'crp-btn-wa' : ''}" id="crp-wa-m-tab-g" style="flex:1;"><i class="fa-solid fa-users"></i> Group Chat</button>
                        <button class="crp-btn ${mode === 'dm' ? 'crp-btn-wa' : ''}" id="crp-wa-m-tab-d" style="flex:1;"><i class="fa-solid fa-user"></i> Personal DM</button>
                    </div>
                    ${mode === 'group' ? `
                        <div>
                            <div class="crp-label" style="margin-bottom:4px;">1. What type of group?</div>
                            <div class="crp-wa-type-chips" id="crp-wa-m-type-chips">
                                ${WA_GROUP_TYPE_PRESETS.map((t) => `<button type="button" class="crp-wa-type-chip" data-type="${escHtml(t)}">${escHtml(t)}</button>`).join('')}
                            </div>
                            <input class="crp-input" id="crp-wa-m-type" placeholder="Or type custom group type (e.g. Clinic coworkers, Secret circle, Family)" style="margin-top:6px;" />
                        </div>
                        <div class="crp-row">
                            <input class="crp-input" id="crp-wa-m-emoji" value="💬" maxlength="6" style="width:52px;text-align:center;" title="Group icon" />
                            <input class="crp-input" id="crp-wa-m-name" placeholder="Group name (leave blank for AI to name it)" style="flex:1;" />
                        </div>
                        <label class="crp-label" style="font-size:12px;">2. Who should be in this group? (Members &amp; roles)
                            <textarea class="crp-textarea" id="crp-wa-m-members" rows="3" style="margin-top:4px;" placeholder="e.g. 'Kak Farah - nosy senior nurse, Dina - chaotic double-texter bestie, Dr. Hafiz - dry boss' (leave blank for AI to cast)"></textarea>
                        </label>
                        <label class="crp-label" style="font-size:12px;">3. Topic / Vibe / Drama (optional)
                            <textarea class="crp-textarea" id="crp-wa-m-topic" rows="2" style="margin-top:4px;" placeholder="e.g. 'Late-night shift gossip and complaining about rude patients'"></textarea>
                        </label>
                        <div class="crp-row-between" style="gap:8px;">
                            <label class="crp-row" style="font-size:12px;color:#cbd5e1;cursor:pointer;flex:1;">
                                <input type="checkbox" id="crp-wa-m-inc-user" />
                                <span>Include ${escHtml(userInfo.name)}</span>
                            </label>
                            <label class="crp-row" style="font-size:11.5px;color:#aebac1;gap:5px;">
                                <span>History:</span>
                                <select class="crp-select" id="crp-wa-m-msgcount" style="padding:4px 7px;font-size:11.5px;background:#2a3942;border-color:#354752;">
                                    <option value="10">10 msgs</option>
                                    <option value="15" selected>15 msgs</option>
                                    <option value="20">20 msgs</option>
                                </select>
                            </label>
                        </div>
                        <div class="crp-row" style="gap:8px;margin-top:4px;">
                            <button class="crp-btn crp-btn-wa" id="crp-wa-m-ai" style="flex:1;"><i class="fa-solid fa-wand-magic-sparkles"></i> Generate This Group</button>
                            <button class="crp-btn" id="crp-wa-m-manual">Create Empty</button>
                        </div>
                    ` : `
                        <label class="crp-row" style="font-size:12px;color:#cbd5e1;cursor:pointer;">
                            <input type="checkbox" id="crp-wa-m-is-user" />
                            <span>Chat directly with ${escHtml(userInfo.name)} (You)</span>
                        </label>
                        <div id="crp-wa-m-dm-warn" style="display:none;background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.4);border-radius:8px;padding:7px 9px;font-size:11.5px;color:#fcd34d;gap:8px;align-items:center;justify-content:space-between;">
                            <span>You already have a personal DM with ${escHtml(userInfo.name)}.</span>
                            <button type="button" class="crp-btn crp-btn-sm crp-btn-wa" id="crp-wa-m-open-existing">Open Existing</button>
                        </div>
                        <div class="crp-row">
                            <input class="crp-input" id="crp-wa-m-emoji" value="💬" maxlength="6" style="width:52px;text-align:center;" title="Avatar icon" />
                            <input class="crp-input" id="crp-wa-m-name" placeholder="Contact name (leave blank for AI)" style="flex:1;" />
                        </div>
                        <input class="crp-input" id="crp-wa-m-role" placeholder="Relationship (e.g., Best friend, Older sister, Secret crush, Boss)" />
                        <input class="crp-input" id="crp-wa-m-pers" placeholder="Personality / texting style (e.g., Blunt, sarcastic, double-texts at 2AM)" />
                        <textarea class="crp-textarea" id="crp-wa-m-topic" rows="2" placeholder="Optional conversation topic or tension for the initial message history..."></textarea>
                        <div class="crp-row-between" style="gap:8px;">
                            <label class="crp-row" style="font-size:11.5px;color:#aebac1;gap:5px;">
                                <span>History:</span>
                                <select class="crp-select" id="crp-wa-m-dm-msgcount" style="padding:4px 7px;font-size:11.5px;background:#2a3942;border-color:#354752;">
                                    <option value="10">10 msgs</option>
                                    <option value="14" selected>14 msgs</option>
                                    <option value="20">20 msgs</option>
                                </select>
                            </label>
                        </div>
                        <div class="crp-row" style="gap:8px;margin-top:4px;">
                            <button class="crp-btn crp-btn-wa" id="crp-wa-m-ai" style="flex:1;"><i class="fa-solid fa-wand-magic-sparkles"></i> AI Generate DM</button>
                            <button class="crp-btn" id="crp-wa-m-manual">Create Empty</button>
                        </div>
                    `}
                    <div id="crp-wa-m-status" class="crp-status" style="min-height:14px;"></div>
                </div>
            </div>
        `;

        bd.querySelector('#crp-wa-m-close').addEventListener('click', closeModal);
        bd.querySelector('#crp-wa-m-tab-g').addEventListener('click', () => { mode = 'group'; renderModal(); });
        bd.querySelector('#crp-wa-m-tab-d').addEventListener('click', () => { mode = 'dm'; renderModal(); });

        if (mode === 'group') {
            const typeIn = bd.querySelector('#crp-wa-m-type');
            const chips = bd.querySelectorAll('.crp-wa-type-chip');
            chips.forEach((chip) => {
                chip.addEventListener('click', () => {
                    const val = chip.dataset.type || '';
                    if (typeIn) typeIn.value = val;
                    chips.forEach((c) => c.classList.toggle('active', c === chip));
                });
            });
            typeIn?.addEventListener('input', () => {
                const cur = typeIn.value.trim().toLowerCase();
                chips.forEach((c) => c.classList.toggle('active', (c.dataset.type || '').toLowerCase() === cur));
            });
        } else {
            const chk = bd.querySelector('#crp-wa-m-is-user');
            const nameIn = bd.querySelector('#crp-wa-m-name');
            const roleIn = bd.querySelector('#crp-wa-m-role');
            const warnEl = bd.querySelector('#crp-wa-m-dm-warn');
            const existingUserDm = (ig?.whatsapp?.chats || []).find((c) => c.type === 'dm' && c.isUserDm);
            chk.addEventListener('change', () => {
                if (chk.checked) {
                    nameIn.value = userInfo.name;
                    roleIn.value = 'You';
                    if (warnEl && existingUserDm) warnEl.style.display = 'flex';
                } else if (warnEl) {
                    warnEl.style.display = 'none';
                }
            });
            bd.querySelector('#crp-wa-m-open-existing')?.addEventListener('click', async () => {
                if (!existingUserDm) return;
                state.waActiveChatId = existingUserDm.id;
                state.waComposerDraft = '';
                state.waScrollToBottom = true;
                if (existingUserDm.unreadCount > 0) {
                    existingUserDm.unreadCount = 0;
                    await saveIgData(ig);
                }
                bd.remove();
                renderIgApp();
            });
        }

        const stEl = bd.querySelector('#crp-wa-m-status');
        bd.querySelector('#crp-wa-m-manual').addEventListener('click', async () => {
            const name = bd.querySelector('#crp-wa-m-name')?.value?.trim() || (mode === 'group' ? 'New Group' : 'New Contact');
            const emoji = bd.querySelector('#crp-wa-m-emoji')?.value?.trim() || '💬';
            const topic = bd.querySelector('#crp-wa-m-topic')?.value?.trim() || '';
            if (mode === 'group') {
                const incUser = Boolean(bd.querySelector('#crp-wa-m-inc-user')?.checked);
                const groupType = bd.querySelector('#crp-wa-m-type')?.value?.trim() || '';
                const res = createWaGroup(ig.whatsapp, { name, emoji, groupType, description: topic || (groupType ? `${groupType} group` : ''), includeUser: incUser }, info, userInfo);
                ig.whatsapp = res.wa;
                state.waActiveChatId = res.chat.id;
                state.waShowMembers = true;
            } else {
                const isUserDm = Boolean(bd.querySelector('#crp-wa-m-is-user')?.checked);
                const contactRole = bd.querySelector('#crp-wa-m-role')?.value?.trim() || '';
                const contactPersonality = bd.querySelector('#crp-wa-m-pers')?.value?.trim() || '';
                const res = createWaDm(ig.whatsapp, { name, emoji, contactRole, contactPersonality, isUserDm }, info, userInfo);
                ig.whatsapp = res.wa;
                state.waActiveChatId = res.chat.id;
                state.waShowMembers = false;
            }
            await saveIgData(ig);
            closeModal();
            renderIgApp();
        });

        bd.querySelector('#crp-wa-m-ai').addEventListener('click', async () => {
            const btn = bd.querySelector('#crp-wa-m-ai');
            btn.disabled = true;
            stEl.textContent = mode === 'group'
                ? 'Generating group, curated members & multi-day history...'
                : 'Generating personal DM & multi-day history...';
            try {
                const name = bd.querySelector('#crp-wa-m-name')?.value?.trim() || '';
                const emoji = bd.querySelector('#crp-wa-m-emoji')?.value?.trim() || '';
                const topic = bd.querySelector('#crp-wa-m-topic')?.value?.trim() || '';
                if (mode === 'group') {
                    const incUser = Boolean(bd.querySelector('#crp-wa-m-inc-user')?.checked);
                    const groupType = bd.querySelector('#crp-wa-m-type')?.value?.trim() || '';
                    const membersPrompt = bd.querySelector('#crp-wa-m-members')?.value?.trim() || '';
                    const msgCount = Number(bd.querySelector('#crp-wa-m-msgcount')?.value) || 15;
                    const res = await generateWhatsAppGroupWithLLM(ig, topic, {
                        groupName: name,
                        emoji: emoji && emoji !== '💬' ? emoji : '',
                        groupType,
                        membersPrompt,
                        includeUser: incUser,
                        messageCount: msgCount,
                    });
                    ig.whatsapp = res.wa;
                    state.waActiveChatId = res.chat.id;
                    state.waShowMembers = false;
                    state.waScrollToBottom = true;
                    window.toastr?.success?.(`Created "${res.chat.name}" with ${res.chat.members.length} members & ${res.chat.messages.length} messages!`, 'WhatsApp');
                } else {
                    const isUserDm = Boolean(bd.querySelector('#crp-wa-m-is-user')?.checked);
                    const contactRole = bd.querySelector('#crp-wa-m-role')?.value?.trim() || '';
                    const contactPersonality = bd.querySelector('#crp-wa-m-pers')?.value?.trim() || '';
                    const dmMsgCount = Number(bd.querySelector('#crp-wa-m-dm-msgcount')?.value) || 14;
                    const res = await generateWhatsAppDmWithLLM(ig, { contactName: name, contactRole, contactPersonality, topicPrompt: topic, isUserDm, messageCount: dmMsgCount });
                    ig.whatsapp = res.wa;
                    state.waActiveChatId = res.chat.id;
                    state.waComposerDraft = '';
                    state.waShowMembers = false;
                    state.waScrollToBottom = true;
                    window.toastr?.success?.(`Created DM with "${res.chat.name}" (${res.chat.messages.length} messages)!`, 'WhatsApp');
                }
                await saveIgData(ig);
                closeModal();
                renderIgApp();
            } catch (err) {
                btn.disabled = false;
                stEl.textContent = `Error: ${err?.message || err}`;
                stEl.className = 'crp-status err';
            }
        });
    };

    document.addEventListener('keydown', onEscKey);
    bd.addEventListener('click', (e) => { if (e.target === bd) closeModal(); });
    document.body.appendChild(bd);
    renderModal();
}

function renderWaChatList(listEl, ig, info) {
    if (!listEl) return;
    const wa = ig.whatsapp;
    const searchQ = String(state.waSearch || '').trim().toLowerCase();
    const filtered = wa.chats.filter((c) => {
        if (state.waFilter === 'groups' && c.type !== 'group') return false;
        if (state.waFilter === 'dms' && c.type !== 'dm') return false;
        if (state.waFilter === 'unread' && !(c.unreadCount > 0)) return false;
        if (searchQ) {
            const lastTxt = c.messages.length ? c.messages[c.messages.length - 1].text : '';
            const memTxt = (c.members || []).map((m) => m.name).join(' ');
            const hay = `${c.name} ${c.description} ${c.contactRole} ${memTxt} ${lastTxt}`.toLowerCase();
            if (!hay.includes(searchQ)) return false;
        }
        return true;
    });

    listEl.innerHTML = '';
    if (!wa.chats.length) {
        listEl.innerHTML = `
            <div class="crp-wa-empty-hero">
                <div class="crp-wa-empty-icon"><i class="fa-brands fa-whatsapp"></i></div>
                <div style="font-size:15px;font-weight:700;color:#e9edef;">${escHtml(info.name)}'s WhatsApp</div>
                <div class="crp-muted" style="max-width:300px;line-height:1.45;">
                    Create one curated group or DM at a time — prompt the group type, exact members, and vibe before generating multi-day chat history with your active preset.
                </div>
                <div class="crp-row" style="justify-content:center;gap:8px;flex-wrap:wrap;">
                    <button class="crp-btn crp-btn-wa" id="crp-wa-hero-new-group" style="padding:10px 16px;font-size:13px;">
                        <i class="fa-solid fa-users"></i> Create a Group
                    </button>
                    <button class="crp-btn" id="crp-wa-hero-new-dm" style="padding:10px 14px;font-size:13px;">
                        <i class="fa-solid fa-user-plus"></i> New Personal DM
                    </button>
                </div>
            </div>
        `;
        listEl.querySelector('#crp-wa-hero-new-group')?.addEventListener('click', () => openWaCreateModal(ig, 'group'));
        listEl.querySelector('#crp-wa-hero-new-dm')?.addEventListener('click', () => openWaCreateModal(ig, 'dm'));
        return;
    }
    if (!filtered.length) {
        listEl.innerHTML = `<div class="crp-wa-empty-hero"><div class="crp-muted">No chats match your filter.</div></div>`;
        return;
    }
    filtered.forEach((chat) => {
        const last = chat.messages.length ? chat.messages[chat.messages.length - 1] : null;
        const previewPrefix = last
            ? (last.isChar ? '✓✓ ' : (chat.type === 'group' ? `${last.senderName}: ` : ''))
            : '';
        const previewText = last
            ? (last.text || (last.sticker ? formatWaStickerPreview(last.sticker) : (last.voiceNote ? `🎤 Voice note (${last.voiceNote.durationSec}s)` : (last.imageDataUrl || last.imageUrl ? '📷 Photo' : ''))))
            : (chat.description || (chat.type === 'group' ? 'Tap to generate group history...' : 'Tap to start DM...'));
        const lastTime = last ? (last.dayLabel === 'TODAY' ? last.timeLabel : last.dayLabel) : '';
        const memberCount = (chat.members || []).length;

        const row = document.createElement('div');
        row.className = 'crp-wa-row';
        row.innerHTML = `
            <div class="crp-wa-avatar" style="background:${escHtml(chat.avatarBg)};">
                <span>${escHtml(chat.emoji || '💬')}</span>
                <span class="crp-wa-avatar-type" title="${chat.type === 'group' ? 'Group' : 'Personal DM'}">
                    <i class="fa-solid ${chat.type === 'group' ? 'fa-users' : 'fa-user'}"></i>
                </span>
            </div>
            <div class="crp-wa-row-body">
                <div class="crp-wa-row-top">
                    <div class="crp-wa-row-name">${escHtml(chat.name)}</div>
                    <div class="crp-wa-row-time ${chat.unreadCount > 0 ? 'has-unread' : ''}">${escHtml(lastTime)}</div>
                </div>
                <div class="crp-wa-row-bottom">
                    <div class="crp-wa-row-preview">
                        ${last?.isChar ? `<span class="crp-wa-ticks">✓✓</span> ` : `<strong style="color:#aebac1;font-weight:500;">${escHtml(previewPrefix)}</strong>`}${escHtml(previewText)}
                    </div>
                    <span class="crp-wa-meta-count">${chat.type === 'group' ? `${memberCount}👥 · ` : ''}${chat.messages.length}</span>
                    ${chat.unreadCount > 0 ? `<span class="crp-wa-unread">${chat.unreadCount}</span>` : ''}
                </div>
            </div>
        `;
        row.addEventListener('click', async () => {
            state.waActiveChatId = chat.id;
            state.waComposerDraft = '';
            state.waShowMembers = false;
            state.waReplyToId = '';
            state.waConfirmDeleteId = '';
            state.waEditingMsgId = '';
            state.waAiRewriteMsgId = '';
            state.waSelectMode = false;
            state.waSelectedMsgIds = [];
            state.waShowStickerPicker = false;
            state.waScrollToBottom = true;
            if (chat.unreadCount > 0) {
                chat.unreadCount = 0;
                await saveIgData(ig);
            }
            renderIgApp();
        });
        listEl.appendChild(row);
    });
}

function renderWhatsAppTab(main, ig, settings) {
    const info = getCharInfo();
    const userInfo = getUserInfo();
    ig.whatsapp = normalizeWaData(ig.whatsapp, info);
    const wa = ig.whatsapp;

    const activeChat = state.waActiveChatId
        ? wa.chats.find((c) => c.id === state.waActiveChatId)
        : null;

    if (activeChat) {
        renderWhatsAppConversation(main, ig, activeChat, info, userInfo, settings);
        return;
    }

    const wrap = document.createElement('div');
    wrap.className = 'crp-wa-wrap';

    const totalGroups = wa.chats.filter((c) => c.type === 'group').length;
    const totalDms = wa.chats.filter((c) => c.type === 'dm').length;
    const totalUnreadChats = wa.chats.filter((c) => (c.unreadCount || 0) > 0).length;

    wrap.innerHTML = `
        <div class="crp-wa-toolbar">
            <input class="crp-wa-search" id="crp-wa-search" type="text" placeholder="Search ${escHtml(info.name)}'s groups, DMs, or members..." value="${escHtml(state.waSearch || '')}" />
            <div class="crp-wa-filters">
                <button class="crp-wa-filter-btn ${state.waFilter === 'all' ? 'active' : ''}" data-f="all">All (${wa.chats.length})</button>
                <button class="crp-wa-filter-btn ${state.waFilter === 'groups' ? 'active' : ''}" data-f="groups">Groups (${totalGroups})</button>
                <button class="crp-wa-filter-btn ${state.waFilter === 'dms' ? 'active' : ''}" data-f="dms">Personal DMs (${totalDms})</button>
                <button class="crp-wa-filter-btn ${state.waFilter === 'unread' ? 'active' : ''}" data-f="unread">Unread (${totalUnreadChats})</button>
            </div>
            <div class="crp-row" style="gap:6px;">
                <button class="crp-btn crp-btn-wa" id="crp-wa-new-group" style="flex:1;" title="Prompt group type & members to generate one WhatsApp group"><i class="fa-solid fa-wand-magic-sparkles"></i> + New Group</button>
                <button class="crp-btn" id="crp-wa-new-dm" title="Create Personal DM"><i class="fa-solid fa-user-plus"></i> + New DM</button>
            </div>
            ${state.waBusyMsg ? `<div class="crp-status" style="color:#25d366;font-weight:600;">${escHtml(state.waBusyMsg)}</div>` : ''}
        </div>
        <div class="crp-wa-list" id="crp-wa-list"></div>
    `;

    const listEl = wrap.querySelector('#crp-wa-list');
    const searchEl = wrap.querySelector('#crp-wa-search');
    searchEl.addEventListener('input', (e) => {
        state.waSearch = e.target.value;
        renderWaChatList(listEl, ig, info);
    });

    wrap.querySelectorAll('.crp-wa-filter-btn').forEach((b) => {
        b.addEventListener('click', () => {
            state.waFilter = b.dataset.f;
            renderIgApp();
        });
    });

    wrap.querySelector('#crp-wa-new-group').addEventListener('click', () => openWaCreateModal(ig, 'group'));
    wrap.querySelector('#crp-wa-new-dm').addEventListener('click', () => openWaCreateModal(ig, 'dm'));

    renderWaChatList(listEl, ig, info);

    main.innerHTML = '';
    main.appendChild(wrap);
}

function formatVoiceSeconds(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function getVoiceWaveformHeights(msgId, barCount = 22) {
    const s = String(msgId || 'vn');
    const heights = [];
    let seed = 17;
    for (let i = 0; i < s.length; i++) seed = ((seed * 31) + s.charCodeAt(i)) | 0;
    for (let i = 0; i < barCount; i++) {
        seed = ((seed * 1664525) + 1013904223) | 0;
        const norm = Math.abs(seed % 100) / 100;
        heights.push(24 + Math.round(norm * 72));
    }
    return heights;
}

function stopWaVoicePlayback() {
    if (state.voicePlayback?.timer) {
        clearInterval(state.voicePlayback.timer);
    }
    try {
        if (typeof window !== 'undefined' && typeof window.speechSynthesis?.cancel === 'function') {
            window.speechSynthesis.cancel();
        }
    } catch (_) {}
    state.voicePlayback = { msgId: '', playing: false, elapsed: 0, durationSec: 0, timer: null };
}

function updateVoiceBubbleDom(cardEl, elapsedSec, durationSec, isPlaying) {
    if (!cardEl || !cardEl.isConnected) return;
    const playBtn = cardEl.querySelector('[data-vn-play]');
    const timeEl = cardEl.querySelector('[data-vn-time]');
    const bars = cardEl.querySelectorAll('.crp-wa-vn-bar');
    const ratio = durationSec > 0 ? Math.max(0, Math.min(1, elapsedSec / durationSec)) : 0;
    const activeBars = Math.round(ratio * bars.length);
    bars.forEach((b, i) => b.classList.toggle('is-active', i < activeBars));
    if (playBtn) playBtn.innerHTML = isPlaying ? '<i class="fa-solid fa-pause"></i>' : '<i class="fa-solid fa-play"></i>';
    if (timeEl) {
        timeEl.textContent = isPlaying || elapsedSec > 0
            ? `${formatVoiceSeconds(elapsedSec)} / ${formatVoiceSeconds(durationSec)}`
            : formatVoiceSeconds(durationSec);
    }
}

function toggleWaVoicePlayback(msg, cardEl) {
    const vn = msg?.voiceNote;
    if (!vn) return;
    const dur = Math.max(1, Number(vn.durationSec) || 5);
    const sameMsg = state.voicePlayback?.msgId === msg.id;

    if (sameMsg && state.voicePlayback.playing) {
        if (state.voicePlayback.timer) clearInterval(state.voicePlayback.timer);
        state.voicePlayback.timer = null;
        state.voicePlayback.playing = false;
        try {
            if (typeof window !== 'undefined' && typeof window.speechSynthesis?.cancel === 'function') {
                window.speechSynthesis.cancel();
            }
        } catch (_) {}
        updateVoiceBubbleDom(cardEl, state.voicePlayback.elapsed, dur, false);
        return;
    }

    const resumeElapsed = (sameMsg && state.voicePlayback.elapsed < dur) ? state.voicePlayback.elapsed : 0;
    stopWaVoicePlayback();

    state.voicePlayback = {
        msgId: msg.id,
        playing: true,
        elapsed: resumeElapsed,
        durationSec: dur,
        timer: null,
    };
    updateVoiceBubbleDom(cardEl, resumeElapsed, dur, true);

    if (vn.transcript && typeof window !== 'undefined' && typeof window.speechSynthesis?.speak === 'function' && typeof window.SpeechSynthesisUtterance === 'function') {
        try {
            const u = new window.SpeechSynthesisUtterance(vn.transcript);
            u.rate = 1.04;
            window.speechSynthesis.speak(u);
        } catch (_) {}
    }

    state.voicePlayback.timer = setInterval(() => {
        if (!cardEl || !cardEl.isConnected || state.voicePlayback.msgId !== msg.id) {
            stopWaVoicePlayback();
            return;
        }
        state.voicePlayback.elapsed = Number((state.voicePlayback.elapsed + 0.1).toFixed(2));
        if (state.voicePlayback.elapsed >= dur) {
            stopWaVoicePlayback();
            updateVoiceBubbleDom(cardEl, 0, dur, false);
            return;
        }
        updateVoiceBubbleDom(cardEl, state.voicePlayback.elapsed, dur, true);
    }, 100);
}

function renderWhatsAppConversation(main, ig, chat, info, userInfo, settings) {
    const view = document.createElement('div');
    view.className = 'crp-wa-chat-view';

    const members = Array.isArray(chat.members) ? chat.members : [];
    const subtitle = chat.type === 'group'
        ? members.map((m) => m.name).join(', ')
        : `${chat.contactRole || 'Personal DM'}${chat.contactPersonality ? ` · ${chat.contactPersonality}` : ''}`;
    const allowUserSend = Boolean(chat.isUserDm || chat.includeUser);
    if (!allowUserSend && state.waSendAsId === '__user__') {
        state.waSendAsId = '__char__';
    }

    const senderOptions = [
        `<option value="__char__" ${state.waSendAsId === '__char__' ? 'selected' : ''}>${escHtml(info.name)} (Her)</option>`,
        ...(allowUserSend ? [`<option value="__user__" ${state.waSendAsId === '__user__' ? 'selected' : ''}>${escHtml(userInfo.name)} (You)</option>`] : []),
        ...members.filter((m) => !m.isChar && !m.isUser).map((m) =>
            `<option value="${escHtml(m.id)}" ${state.waSendAsId === m.id ? 'selected' : ''}>${escHtml(m.name)}${m.role ? ` (${escHtml(m.role)})` : ''}</option>`,
        ),
    ].join('');

    const replyTarget = state.waReplyToId ? chat.messages.find((m) => m.id === state.waReplyToId) : null;
    const validMsgIdSet = new Set(chat.messages.map((m) => m.id));
    state.waSelectedMsgIds = (Array.isArray(state.waSelectedMsgIds) ? state.waSelectedMsgIds : []).filter((id) => validMsgIdSet.has(id));
    const selectedSet = new Set(state.waSelectedMsgIds);
    const customStickers = Array.isArray(ig?.whatsapp?.customStickers) ? ig.whatsapp.customStickers : [];
    const activeStickerCat = state.waStickerCategory || 'all';
    const visibleStickers = activeStickerCat === 'custom'
        ? customStickers
        : (activeStickerCat === 'all'
            ? [...customStickers, ...WA_BUILT_IN_STICKERS]
            : WA_BUILT_IN_STICKERS.filter((s) => s.cat === activeStickerCat));

    view.innerHTML = `
        <div class="crp-wa-chat-head">
            <button class="crp-ig-icon-btn" id="crp-wa-back" title="Back to Chats"><i class="fa-solid fa-arrow-left"></i></button>
            <div class="crp-wa-avatar sm" style="background:${escHtml(chat.avatarBg)};">${escHtml(chat.emoji || '💬')}</div>
            <div class="crp-wa-chat-head-info" id="crp-wa-head-info" title="Tap to curate members & chat info">
                <div class="crp-wa-chat-head-name">${escHtml(chat.name)}</div>
                <div class="crp-wa-chat-head-sub">${escHtml(subtitle)}</div>
            </div>
            <button class="crp-btn ${state.waSelectMode ? 'crp-btn-wa' : ''}" id="crp-wa-toggle-select" style="padding:5px 8px;font-size:11px;" title="Select 1 or multiple messages to AI Rewrite, Share, or Delete">
                <i class="fa-solid fa-check-double"></i> ${state.waSelectMode ? 'Done' : 'Select'}
            </button>
            <button class="crp-btn ${state.waShowMembers ? 'crp-btn-wa' : ''}" id="crp-wa-toggle-curate" style="padding:5px 8px;font-size:11px;" title="Curate Group & Members">
                <i class="fa-solid fa-users-gear"></i> Curate
            </button>
            <button class="crp-ig-icon-btn ${chat.pinnedToScene ? 'crp-wa-pin-active' : ''}" id="crp-wa-pin-scene" title="${chat.pinnedToScene ? 'Pinned to current RP scene (tap to unpin)' : 'Pin this WhatsApp chat to current RP scene (Smart Recall)'}"><i class="fa-solid fa-thumbtack"></i></button>
            <button class="crp-ig-icon-btn" id="crp-wa-share-rp" title="Send recent messages to Main RP Chat"><i class="fa-solid fa-share-from-square"></i></button>
        </div>

        ${state.waSelectMode ? `
            <div class="crp-wa-select-bar" id="crp-wa-select-bar">
                <div class="crp-row-between" style="gap:6px;flex-wrap:wrap;">
                    <span class="crp-wa-sel-badge"><b>${selectedSet.size}</b> / ${chat.messages.length} selected</span>
                    <div class="crp-row" style="gap:4px;">
                        <button type="button" class="crp-btn crp-btn-sm" id="crp-wa-sel-all">Select All</button>
                        <button type="button" class="crp-btn crp-btn-sm" id="crp-wa-sel-none">Clear</button>
                        <button type="button" class="crp-btn crp-btn-sm" id="crp-wa-sel-share" ${selectedSet.size ? '' : 'disabled'} title="Send selected messages into Main RP Chat">📖 RP</button>
                        <button type="button" class="crp-btn crp-btn-danger crp-btn-sm" id="crp-wa-sel-del" ${selectedSet.size ? '' : 'disabled'} title="Delete selected messages">🗑️</button>
                    </div>
                </div>
                <div class="crp-row" style="gap:6px;">
                    <input class="crp-input" id="crp-wa-sel-dir" style="flex:1;padding:5px 9px;font-size:11.5px;background:#0b141a;border-color:#26343d;" placeholder="Optional AI rewrite direction (e.g. stay on topic, funnier Manglish, add tea/sticker)..." value="${escHtml(state.waSelDirectionDraft || '')}" />
                    <button type="button" class="crp-btn crp-btn-wa" id="crp-wa-sel-rewrite" style="padding:5px 10px;font-size:11.5px;white-space:nowrap;" ${selectedSet.size ? '' : 'disabled'}>
                        ✨ AI Rewrite (${selectedSet.size})
                    </button>
                </div>
            </div>
        ` : ''}

        <div class="crp-wa-action-strip">
            <div class="crp-row" style="gap:6px;flex-wrap:wrap;">
                <button class="crp-btn" id="crp-wa-backfill" style="padding:5px 9px;font-size:11px;flex:1;">
                    <i class="fa-solid fa-clock-rotate-left"></i> +15 Earlier History
                </button>
                <button class="crp-btn" id="crp-wa-web-drop" style="padding:5px 9px;font-size:11px;" title="Search Google/Web for something fitting this group & drop a real link/photo + lively small talk">
                    <i class="fa-solid fa-globe"></i> Web Find
                </button>
                <button class="crp-btn crp-btn-wa" id="crp-wa-continue" style="padding:5px 9px;font-size:11px;flex:1;">
                    <i class="fa-solid fa-bolt"></i> Continue (+8)
                </button>
                ${state.waConfirmDeleteId === chat.id
                    ? `<button class="crp-btn crp-btn-danger" id="crp-wa-del-confirm" style="padding:5px 9px;font-size:11px;">Confirm Delete?</button>
                       <button class="crp-btn" id="crp-wa-del-cancel" style="padding:5px 8px;font-size:11px;">Cancel</button>`
                    : `<button class="crp-ig-icon-btn" id="crp-wa-del-btn" title="Delete Chat"><i class="fa-regular fa-trash-can"></i></button>`}
            </div>
            <input class="crp-input" id="crp-wa-direction" style="padding:6px 10px;font-size:12px;background:#0b141a;border-color:#26343d;" placeholder="Optional topic, drama, or search query (leave blank for spontaneous small talk & web finds)..." value="${escHtml(state.waDirectionDraft || '')}" />
            ${state.waBusyMsg ? `<div class="crp-status" style="color:#25d366;font-weight:600;">${escHtml(state.waBusyMsg)}</div>` : ''}
        </div>

        <div id="crp-wa-curate-slot"></div>
        <div class="crp-wa-messages" id="crp-wa-messages"></div>

        <div class="crp-wa-composer">
            ${replyTarget ? `
                <div class="crp-wa-quote" style="margin:0;display:flex;align-items:center;justify-content:space-between;gap:8px;">
                    <div style="min-width:0;">
                        <div class="crp-wa-quote-sender">Replying to ${escHtml(replyTarget.senderName)}</div>
                        <div class="crp-wa-quote-text">${escHtml(replyTarget.text || (replyTarget.sticker ? formatWaStickerPreview(replyTarget.sticker) : '[Media]'))}</div>
                    </div>
                    <button class="crp-ig-icon-btn" id="crp-wa-cancel-reply" style="font-size:14px;">&times;</button>
                </div>
            ` : ''}
            ${state.waShowStickerPicker ? `
                <div class="crp-wa-sticker-tray" id="crp-wa-sticker-tray">
                    <div class="crp-wa-sticker-tabs">
                        <button type="button" class="crp-wa-stk-tab ${activeStickerCat === 'all' ? 'active' : ''}" data-stk-cat="all">All</button>
                        <button type="button" class="crp-wa-stk-tab ${activeStickerCat === 'my' ? 'active' : ''}" data-stk-cat="my">🇲🇾 MY Viral</button>
                        <button type="button" class="crp-wa-stk-tab ${activeStickerCat === 'tiktok' ? 'active' : ''}" data-stk-cat="tiktok">🎵 TikTok</button>
                        <button type="button" class="crp-wa-stk-tab ${activeStickerCat === 'cute' ? 'active' : ''}" data-stk-cat="cute">❤️ Cute</button>
                        <button type="button" class="crp-wa-stk-tab ${activeStickerCat === 'custom' ? 'active' : ''}" data-stk-cat="custom">⭐ Custom (${customStickers.length})</button>
                        <label class="crp-wa-stk-upload" title="Upload your own PNG/WebP/JPG sticker from device">
                            + Upload
                            <input type="file" id="crp-wa-sticker-upload" accept="image/*" style="display:none;" />
                        </label>
                    </div>
                    <div class="crp-wa-sticker-grid" id="crp-wa-sticker-grid">
                        ${visibleStickers.length ? visibleStickers.map((stk) => `
                            <div class="crp-wa-stk-cell">
                                <button type="button" class="crp-wa-stk-pick" data-stk-id="${escHtml(stk.id)}" title="${escHtml([stk.topText, stk.bottomText].filter(Boolean).join(' ') || stk.label)}">
                                    ${renderWaStickerHtml(stk)}
                                </button>
                                ${stk.isCustom ? `<button type="button" class="crp-wa-stk-del" data-stk-del="${escHtml(stk.id)}" title="Delete custom sticker">&times;</button>` : ''}
                            </div>
                        `).join('') : `<div class="crp-muted" style="grid-column:1/-1;text-align:center;padding:12px;font-size:11.5px;">No custom stickers yet — tap <b>+ Upload</b> or make a Malaysian meme sticker below!</div>`}
                    </div>
                    <div class="crp-wa-stk-maker">
                        <input class="crp-input" id="crp-wa-stk-emoji" value="🔥" maxlength="4" style="width:42px;text-align:center;padding:4px;font-size:13px;background:#0b141a;" title="Sticker emoji" />
                        <input class="crp-input" id="crp-wa-stk-top" placeholder="Top text (e.g. KOYAK KE?)" maxlength="24" style="flex:1;padding:4px 7px;font-size:11px;background:#0b141a;" />
                        <input class="crp-input" id="crp-wa-stk-bot" placeholder="Bottom (e.g. JOM MAMAK)" maxlength="24" style="flex:1;padding:4px 7px;font-size:11px;background:#0b141a;" />
                        <button type="button" class="crp-btn crp-btn-wa crp-btn-sm" id="crp-wa-stk-create" style="white-space:nowrap;">+ Make</button>
                    </div>
                </div>
            ` : ''}
            <div class="crp-row" style="gap:5px;flex-wrap:wrap;">
                <span class="crp-muted" style="font-size:11px;white-space:nowrap;">Send as:</span>
                <select class="crp-select" id="crp-wa-send-as" style="padding:4px 8px;font-size:11.5px;background:#2a3942;border-color:#354752;flex:1;min-width:110px;">
                    ${senderOptions}
                </select>
                <label class="crp-wa-live-toggle" title="When ON, the other person or group members automatically reply live when you send a message (pretend to be Her, You, or anyone!)">
                    <input type="checkbox" id="crp-wa-auto-reply-toggle" ${settings.waAutoReplyDm !== false ? 'checked' : ''} />
                    <span>⚡ Live Reply</span>
                </label>
                <button type="button" class="crp-btn ${state.waShowStickerPicker ? 'crp-btn-wa' : ''}" id="crp-wa-sticker-btn" style="padding:4px 8px;font-size:11px;" title="Malaysian & TikTok Stickers">
                    🎭
                </button>
                <button type="button" class="crp-btn" id="crp-wa-voice-btn" style="padding:4px 8px;font-size:11px;" title="Send a Voice Note">
                    <i class="fa-solid fa-microphone"></i>
                </button>
                <label class="crp-btn" style="padding:4px 8px;font-size:11px;cursor:pointer;" title="Send photo">
                    <i class="fa-regular fa-image"></i>
                    <input type="file" id="crp-wa-photo-in" accept="image/*" style="display:none;" />
                </label>
            </div>
            <div id="crp-wa-voice-tray" class="crp-wa-voice-tray" style="display:none;">
                <input class="crp-input" id="crp-wa-vn-transcript" placeholder="Spoken words / voice note transcript..." style="flex:1;padding:5px 8px;font-size:12px;background:#0b141a;" />
                <input class="crp-input" id="crp-wa-vn-secs" type="number" min="1" max="120" placeholder="Sec" style="width:60px;padding:5px 6px;font-size:12px;background:#0b141a;" title="Duration in seconds (auto-calculated if empty)" />
                <button type="button" class="crp-btn crp-btn-wa" id="crp-wa-vn-send" style="padding:5px 10px;font-size:11px;">Send VN</button>
            </div>
            <div class="crp-wa-composer-row">
                <input class="crp-wa-composer-input" id="crp-wa-input" type="text" placeholder="Type a message..." value="${escHtml(state.waComposerDraft || '')}" />
                <button class="crp-wa-send-btn" id="crp-wa-send" title="Send message"><i class="fa-solid fa-paper-plane"></i></button>
            </div>
        </div>
    `;

    // Wire header actions
    view.querySelector('#crp-wa-back').addEventListener('click', () => {
        state.waActiveChatId = '';
        state.waComposerDraft = '';
        state.waShowMembers = false;
        state.waReplyToId = '';
        state.waSelectMode = false;
        state.waSelectedMsgIds = [];
        state.waShowStickerPicker = false;
        state.waAiRewriteMsgId = '';
        renderIgApp();
    });
    view.querySelector('#crp-wa-toggle-select')?.addEventListener('click', () => {
        state.waSelectMode = !state.waSelectMode;
        if (!state.waSelectMode) state.waSelectedMsgIds = [];
        state.waEditingMsgId = '';
        state.waAiRewriteMsgId = '';
        renderIgApp();
    });
    const toggleCurate = () => { state.waShowMembers = !state.waShowMembers; renderIgApp(); };
    view.querySelector('#crp-wa-toggle-curate').addEventListener('click', toggleCurate);
    view.querySelector('#crp-wa-head-info').addEventListener('click', toggleCurate);

    view.querySelector('#crp-wa-pin-scene')?.addEventListener('click', async () => {
        chat.pinnedToScene = !chat.pinnedToScene;
        await saveIgData(ig);
        syncExtensionPromptsToChat(ig);
        window.toastr?.info?.(
            chat.pinnedToScene
                ? `Pinned "${chat.name}" to active RP scene!`
                : `Unpinned "${chat.name}" (back to automatic Smart Recall).`,
            'Smart Recall',
        );
        renderIgApp();
    });

    view.querySelector('#crp-wa-share-rp').addEventListener('click', async () => {
        const ctx = getCtx();
        if (!ctx?.chat) {
            window.toastr?.warning?.('No active RP chat found to share into.', 'WhatsApp');
            return;
        }
        const recent = chat.messages.slice(-6);
        if (!recent.length) {
            window.toastr?.warning?.('No messages in this chat yet.', 'WhatsApp');
            return;
        }
        const lines = recent.map((m) => `${m.senderName}: ${m.text}`).join('\n');
        const msg = {
            name: userInfo.name,
            is_user: true,
            is_system: false,
            send_date: new Date().toISOString(),
            mes: `[WhatsApp ${chat.type === 'group' ? 'Group' : 'DM'} "${chat.name}" on ${info.name}'s phone:]\n${lines}`,
        };
        ctx.chat.push(msg);
        ctx.addOneMessage?.(msg);
        await ctx.saveChat?.();
        window.toastr?.success?.(`Shared "${chat.name}" snippet to main RP chat!`, 'WhatsApp');
    });

    // Direction input
    const dirIn = view.querySelector('#crp-wa-direction');
    dirIn.addEventListener('input', (e) => { state.waDirectionDraft = e.target.value; });

    // Backfill & Continue generators — ALWAYS resolve LIVE chat from fresh ig after renderIgApp() so normalizeWaData never detaches mutations!
    const chatId = chat.id;
    view.querySelector('#crp-wa-backfill').addEventListener('click', async () => {
        state.waBusyMsg = 'Generating 15 earlier multi-day history messages...';
        await renderIgApp();
        try {
            const liveIg = await loadIgData();
            const liveChat = resolveLiveWaChat(liveIg, chatId);
            if (!liveChat) throw new Error('Active WhatsApp chat could not be found.');
            const res = await generateWhatsAppHistoryWithLLM(liveIg, liveChat, {
                mode: 'backfill',
                count: 15,
                direction: state.waDirectionDraft,
            });
            await saveIgData(liveIg);
            state.waBusyMsg = '';
            state.waScrollToTop = true;
            window.toastr?.success?.(`Backfilled ${res.added.length} earlier messages (${res.chat.messages.length} total)!`, 'WhatsApp');
            await renderIgApp();
        } catch (err) {
            state.waBusyMsg = '';
            window.toastr?.error?.(String(err?.message || err), 'WhatsApp');
            renderIgApp();
        }
    });

    view.querySelector('#crp-wa-web-drop')?.addEventListener('click', async () => {
        state.waBusyMsg = 'Searching web for something fitting this group & dropping photo/link...';
        await renderIgApp();
        try {
            const liveIg = await loadIgData();
            const liveChat = resolveLiveWaChat(liveIg, chatId);
            if (!liveChat) throw new Error('Active WhatsApp chat could not be found.');
            const res = await generateWaWebDropWithLLM(liveIg, liveChat, state.waDirectionDraft);
            state.waDirectionDraft = '';
            await saveIgData(liveIg);
            state.waBusyMsg = '';
            state.waScrollToBottom = true;
            window.toastr?.success?.(`Dropped "${res.found.title}" + ${res.added.length} small-talk messages!`, 'WhatsApp Web Find');
            await renderIgApp();
        } catch (err) {
            state.waBusyMsg = '';
            window.toastr?.error?.(String(err?.message || err), 'WhatsApp Web Find');
            renderIgApp();
        }
    });

    view.querySelector('#crp-wa-continue').addEventListener('click', async () => {
        state.waBusyMsg = 'Generating live WhatsApp replies...';
        await renderIgApp();
        try {
            const liveIg = await loadIgData();
            const liveChat = resolveLiveWaChat(liveIg, chatId);
            if (!liveChat) throw new Error('Active WhatsApp chat could not be found.');
            const res = await generateWhatsAppHistoryWithLLM(liveIg, liveChat, {
                mode: 'continue',
                count: 8,
                direction: state.waDirectionDraft,
            });
            state.waDirectionDraft = '';
            await saveIgData(liveIg);
            state.waBusyMsg = '';
            state.waScrollToBottom = true;
            window.toastr?.success?.(`Added ${res.added.length} new messages (${res.chat.messages.length} total)!`, 'WhatsApp');
            await renderIgApp();
        } catch (err) {
            state.waBusyMsg = '';
            window.toastr?.error?.(String(err?.message || err), 'WhatsApp');
            renderIgApp();
        }
    });

    // Inline delete confirmation (zero window.confirm)
    view.querySelector('#crp-wa-del-btn')?.addEventListener('click', () => {
        state.waConfirmDeleteId = chat.id;
        renderIgApp();
    });
    view.querySelector('#crp-wa-del-cancel')?.addEventListener('click', () => {
        state.waConfirmDeleteId = '';
        renderIgApp();
    });
    view.querySelector('#crp-wa-del-confirm')?.addEventListener('click', async () => {
        ig.whatsapp.chats = ig.whatsapp.chats.filter((c) => c.id !== chat.id);
        state.waActiveChatId = '';
        state.waConfirmDeleteId = '';
        await saveIgData(ig);
        window.toastr?.info?.(`Deleted "${chat.name}".`, 'WhatsApp');
        renderIgApp();
    });

    // Curation Drawer (Group Info + Member Editor + AI Add Member)
    const curateSlot = view.querySelector('#crp-wa-curate-slot');
    if (state.waShowMembers) {
        const panel = document.createElement('div');
        panel.style.cssText = 'background:#111b21;border-bottom:1px solid #26343d;padding:12px;display:flex;flex-direction:column;gap:10px;';
        panel.innerHTML = `
            <div class="crp-row-between">
                <strong style="font-size:13px;color:#25d366;"><i class="fa-solid fa-sliders"></i> Curate ${chat.type === 'group' ? 'Group & Members' : 'Personal DM Contact'}</strong>
                <button class="crp-btn" id="crp-wa-curate-done" style="padding:3px 9px;font-size:11px;">Done</button>
            </div>
            <div class="crp-row">
                <input class="crp-input" id="crp-wa-ed-emoji" value="${escHtml(chat.emoji)}" maxlength="6" style="width:48px;text-align:center;" />
                <input class="crp-input" id="crp-wa-ed-name" value="${escHtml(chat.name)}" placeholder="Chat name" style="flex:1;" />
            </div>
            ${chat.type === 'group' ? `
                <textarea class="crp-textarea" id="crp-wa-ed-desc" rows="2" placeholder="Group description / vibe / rules...">${escHtml(chat.description)}</textarea>
                <label class="crp-row" style="font-size:12px;color:#cbd5e1;cursor:pointer;">
                    <input type="checkbox" id="crp-wa-ed-inc-user" ${chat.includeUser ? 'checked' : ''} />
                    <span>Include ${escHtml(userInfo.name)} (You) in this group roster</span>
                </label>
            ` : `
                <input class="crp-input" id="crp-wa-ed-role" value="${escHtml(chat.contactRole)}" placeholder="Contact relationship (e.g. Best friend, Ex, Boss)" />
                <textarea class="crp-textarea" id="crp-wa-ed-pers" rows="2" placeholder="Contact personality & texting style...">${escHtml(chat.contactPersonality)}</textarea>
            `}
            <button class="crp-btn crp-btn-wa" id="crp-wa-ed-save" style="align-self:flex-start;padding:5px 12px;font-size:11.5px;">Save Chat Details</button>

            ${chat.type === 'group' ? `
                <div style="border-top:1px solid #222e35;padding-top:10px;display:flex;flex-direction:column;gap:8px;">
                    <div class="crp-row-between">
                        <strong style="font-size:12px;color:#e9edef;">Members (${members.length})</strong>
                        <button class="crp-btn crp-btn-wa" id="crp-wa-ai-member" style="padding:4px 9px;font-size:11px;"><i class="fa-solid fa-wand-magic-sparkles"></i> AI Add Member</button>
                    </div>
                    <div id="crp-wa-member-list" style="display:flex;flex-direction:column;gap:6px;"></div>
                    <div class="crp-wa-member-card" style="border-style:dashed;border-color:#2d424d;">
                        <div style="font-size:11.5px;font-weight:700;color:#25d366;">+ Add Custom Member</div>
                        <div class="crp-row">
                            <input class="crp-input" id="crp-wa-nm-name" placeholder="Name" style="flex:1;padding:5px 8px;font-size:12px;" />
                            <input class="crp-input" id="crp-wa-nm-role" placeholder="Role (e.g. Coworker)" style="flex:1;padding:5px 8px;font-size:12px;" />
                        </div>
                        <input class="crp-input" id="crp-wa-nm-pers" placeholder="Personality / texting style (e.g. Gossipy, uses caps)" style="padding:5px 8px;font-size:12px;" />
                        <div class="crp-row-between">
                            <label class="crp-row" style="font-size:11.5px;color:#aebac1;cursor:pointer;">
                                <input type="checkbox" id="crp-wa-nm-admin" /> Group Admin
                            </label>
                            <button class="crp-btn crp-btn-wa" id="crp-wa-nm-add" style="padding:4px 11px;font-size:11.5px;">Add Member</button>
                        </div>
                    </div>
                </div>
            ` : ''}
        `;

        panel.querySelector('#crp-wa-curate-done').addEventListener('click', () => {
            state.waShowMembers = false;
            renderIgApp();
        });

        panel.querySelector('#crp-wa-ed-save').addEventListener('click', async () => {
            chat.emoji = panel.querySelector('#crp-wa-ed-emoji').value.trim() || chat.emoji;
            chat.name = panel.querySelector('#crp-wa-ed-name').value.trim() || chat.name;
            if (chat.type === 'group') {
                chat.description = panel.querySelector('#crp-wa-ed-desc').value.trim();
                const wantUser = Boolean(panel.querySelector('#crp-wa-ed-inc-user').checked);
                chat.includeUser = wantUser;
                const existingUser = chat.members.find((m) => m.isUser);
                if (wantUser && !existingUser) {
                    upsertWaMember(chat, { id: '__user__', name: userInfo.name, role: 'You', personality: 'User persona', color: '#53bdeb', isUser: true });
                } else if (!wantUser && existingUser) {
                    removeWaMember(chat, existingUser.id);
                }
            } else {
                chat.contactRole = panel.querySelector('#crp-wa-ed-role').value.trim();
                chat.contactPersonality = panel.querySelector('#crp-wa-ed-pers').value.trim();
                const other = chat.members.find((m) => !m.isChar);
                if (other) {
                    other.name = chat.name;
                    other.role = chat.contactRole;
                    other.personality = chat.contactPersonality;
                }
            }
            await saveIgData(ig);
            window.toastr?.success?.('Saved chat curation!', 'WhatsApp');
            renderIgApp();
        });

        if (chat.type === 'group') {
            const mList = panel.querySelector('#crp-wa-member-list');
            members.forEach((m) => {
                const card = document.createElement('div');
                card.className = 'crp-wa-member-card';
                card.innerHTML = `
                    <div class="crp-row-between">
                        <div class="crp-row" style="gap:6px;">
                            <span style="width:9px;height:9px;border-radius:50%;background:${escHtml(m.color)};display:inline-block;"></span>
                            <strong style="font-size:12.5px;color:${escHtml(m.color)};">${escHtml(m.name)}</strong>
                            ${m.isChar ? `<span class="crp-tag">Her</span>` : ''}
                            ${m.isUser ? `<span class="crp-tag">You</span>` : ''}
                            ${m.isAdmin ? `<span class="crp-tag" style="color:#25d366;border-color:rgba(37,211,102,0.4);">Admin</span>` : ''}
                        </div>
                        ${!m.isChar ? `<button class="crp-wa-tool-btn" data-act="rm" title="Remove member"><i class="fa-solid fa-xmark"></i></button>` : ''}
                    </div>
                    ${!m.isChar ? `
                        <div class="crp-row" style="gap:5px;">
                            <input class="crp-input" data-f="role" value="${escHtml(m.role)}" placeholder="Role" style="padding:4px 7px;font-size:11px;flex:1;" />
                            <input class="crp-input" data-f="pers" value="${escHtml(m.personality)}" placeholder="Personality / texting style" style="padding:4px 7px;font-size:11px;flex:2;" />
                            <button class="crp-wa-tool-btn" data-act="save-m" title="Save member">Save</button>
                        </div>
                    ` : `<div class="crp-muted" style="font-size:11px;">Phone owner — uses her Character Card &amp; active preset voice.</div>`}
                `;
                card.querySelector('[data-act="rm"]')?.addEventListener('click', async () => {
                    removeWaMember(chat, m.id);
                    await saveIgData(ig);
                    renderIgApp();
                });
                card.querySelector('[data-act="save-m"]')?.addEventListener('click', async () => {
                    const roleVal = card.querySelector('[data-f="role"]').value.trim();
                    const persVal = card.querySelector('[data-f="pers"]').value.trim();
                    upsertWaMember(chat, { ...m, role: roleVal, personality: persVal });
                    await saveIgData(ig);
                    window.toastr?.success?.(`Updated ${m.name}`, 'WhatsApp');
                    renderIgApp();
                });
                mList.appendChild(card);
            });

            panel.querySelector('#crp-wa-nm-add').addEventListener('click', async () => {
                const name = panel.querySelector('#crp-wa-nm-name').value.trim();
                if (!name) { window.toastr?.warning?.('Enter a member name first.', 'WhatsApp'); return; }
                const role = panel.querySelector('#crp-wa-nm-role').value.trim();
                const personality = panel.querySelector('#crp-wa-nm-pers').value.trim();
                const isAdmin = Boolean(panel.querySelector('#crp-wa-nm-admin').checked);
                upsertWaMember(chat, { name, role, personality, isAdmin });
                await saveIgData(ig);
                renderIgApp();
            });

            panel.querySelector('#crp-wa-ai-member').addEventListener('click', async () => {
                const hint = panel.querySelector('#crp-wa-nm-role').value.trim() || panel.querySelector('#crp-wa-nm-pers').value.trim();
                state.waBusyMsg = 'Generating a new curated group member...';
                await renderIgApp();
                try {
                    const liveIg = await loadIgData();
                    const liveChat = resolveLiveWaChat(liveIg, chatId);
                    if (!liveChat) throw new Error('Active WhatsApp group could not be found.');
                    const res = await generateWhatsAppMemberWithLLM(liveIg, liveChat, hint);
                    await saveIgData(liveIg);
                    state.waBusyMsg = '';
                    window.toastr?.success?.(`Added ${res.member.name} to "${res.chat.name}"!`, 'WhatsApp');
                    await renderIgApp();
                } catch (err) {
                    state.waBusyMsg = '';
                    window.toastr?.error?.(String(err?.message || err), 'WhatsApp');
                    renderIgApp();
                }
            });
        }

        curateSlot.appendChild(panel);
    }

    // Multi-Select bar handlers
    if (state.waSelectMode) {
        view.querySelector('#crp-wa-sel-dir')?.addEventListener('input', (e) => {
            state.waSelDirectionDraft = e.target.value;
        });
        view.querySelector('#crp-wa-sel-all')?.addEventListener('click', () => {
            state.waSelectedMsgIds = chat.messages.map((m) => m.id);
            renderIgApp();
        });
        view.querySelector('#crp-wa-sel-none')?.addEventListener('click', () => {
            state.waSelectedMsgIds = [];
            renderIgApp();
        });
        view.querySelector('#crp-wa-sel-del')?.addEventListener('click', async () => {
            if (!state.waSelectedMsgIds.length) return;
            const drop = new Set(state.waSelectedMsgIds);
            const removed = chat.messages.length - chat.messages.filter((m) => !drop.has(m.id)).length;
            chat.messages = chat.messages.filter((m) => !drop.has(m.id));
            state.waSelectedMsgIds = [];
            await saveIgData(ig);
            window.toastr?.info?.(`Deleted ${removed} selected message(s).`, 'WhatsApp');
            renderIgApp();
        });
        view.querySelector('#crp-wa-sel-share')?.addEventListener('click', async () => {
            const ctx = getCtx();
            if (!ctx?.chat) { window.toastr?.warning?.('No active RP chat found to share into.', 'WhatsApp'); return; }
            const chosen = chat.messages.filter((m) => selectedSet.has(m.id));
            if (!chosen.length) return;
            const lines = chosen.map((m) => {
                const body = [m.text, m.sticker ? formatWaStickerPreview(m.sticker) : '', m.voiceNote?.transcript ? `[Voice note: ${m.voiceNote.transcript}]` : ''].filter(Boolean).join(' ');
                return `${m.senderName}: ${body}`;
            }).join('\n');
            const msg = {
                name: userInfo.name,
                is_user: true,
                is_system: false,
                send_date: new Date().toISOString(),
                mes: `[Selected WhatsApp messages from "${chat.name}" on ${info.name}'s phone:]\n${lines}`,
            };
            ctx.chat.push(msg);
            ctx.addOneMessage?.(msg);
            await ctx.saveChat?.();
            state.waSelectMode = false;
            state.waSelectedMsgIds = [];
            window.toastr?.success?.(`Shared ${chosen.length} selected message(s) to Main RP Chat!`, 'WhatsApp');
            renderIgApp();
        });
        view.querySelector('#crp-wa-sel-rewrite')?.addEventListener('click', async () => {
            const idsToRewrite = [...state.waSelectedMsgIds];
            if (!idsToRewrite.length) return;
            const dir = state.waSelDirectionDraft || '';
            state.waBusyMsg = `AI rewriting ${idsToRewrite.length} selected message${idsToRewrite.length === 1 ? '' : 's'}...`;
            await renderIgApp();
            try {
                const liveIg = await loadIgData();
                const liveChat = resolveLiveWaChat(liveIg, chatId);
                if (!liveChat) throw new Error('Active WhatsApp chat could not be found.');
                const res = await rewriteWaMessagesWithLLM(liveIg, liveChat, idsToRewrite, dir);
                await saveIgData(liveIg);
                state.waBusyMsg = '';
                state.waSelDirectionDraft = '';
                state.waSelectedMsgIds = [];
                state.waSelectMode = false;
                window.toastr?.success?.(`Rewrote ${res.updatedCount} message${res.updatedCount === 1 ? '' : 's'} in "${res.chat.name}"!`, 'WhatsApp');
                await renderIgApp();
            } catch (err) {
                state.waBusyMsg = '';
                window.toastr?.error?.(String(err?.message || err), 'WhatsApp Rewrite');
                renderIgApp();
            }
        });
    }

    // Render Message Thread
    const msgWrap = view.querySelector('#crp-wa-messages');
    if (!chat.messages.length) {
        msgWrap.innerHTML = `
            <div class="crp-wa-empty-hero">
                <div class="crp-muted">No messages yet. Tap <strong>+15 Earlier History</strong> or <strong>Continue (+8)</strong> above to bring this chat to life!</div>
            </div>
        `;
    } else {
        let lastDay = '';
        chat.messages.forEach((m) => {
            const day = String(m.dayLabel || 'TODAY').toUpperCase();
            if (day !== lastDay) {
                const div = document.createElement('div');
                div.className = 'crp-wa-day-divider';
                div.textContent = day;
                msgWrap.appendChild(div);
                lastDay = day;
            }

            const isOut = Boolean(m.isChar);
            const memberMatch = members.find((x) => x.id === m.senderId || x.name.toLowerCase() === m.senderName.toLowerCase());
            const senderColor = memberMatch?.color || pickWaColor(m.senderName);
            const isSelected = state.waSelectMode && selectedSet.has(m.id);

            const row = document.createElement('div');
            row.className = `crp-wa-msg-row ${isOut ? 'out' : 'in'}${state.waSelectMode ? ' select-mode' : ''}${isSelected ? ' is-selected' : ''}`;

            const isEditing = state.waEditingMsgId === m.id;
            const isAiRewriting = state.waAiRewriteMsgId === m.id;
            const vn = m.voiceNote;
            const vnBarsHtml = vn
                ? getVoiceWaveformHeights(m.id, 22).map((h) => `<span class="crp-wa-vn-bar" style="height:${h}%;"></span>`).join('')
                : '';
            const isVnPlaying = Boolean(vn && state.voicePlayback?.msgId === m.id && state.voicePlayback?.playing);
            const vnTimeText = vn
                ? (isVnPlaying ? `${formatVoiceSeconds(state.voicePlayback.elapsed)} / ${formatVoiceSeconds(vn.durationSec)}` : formatVoiceSeconds(vn.durationSec))
                : '';
            const isStickerOnly = Boolean(m.sticker && !m.text && !m.imageDataUrl && !m.imageUrl && !m.linkPreview && !vn && !isEditing && !isAiRewriting);

            row.innerHTML = `
                ${state.waSelectMode ? `<button type="button" class="crp-wa-msg-check ${isSelected ? 'checked' : ''}" data-sel-toggle aria-label="Select message">${isSelected ? '✓' : ''}</button>` : ''}
                <div class="crp-wa-bubble ${isStickerOnly ? 'crp-wa-bubble-sticker-only' : ''}">
                    ${!isOut && chat.type === 'group' ? `
                        <div class="crp-wa-sender" style="color:${escHtml(senderColor)};">
                            <span>${escHtml(m.senderName)}</span>
                            ${m.isUser ? `<span style="font-size:9.5px;color:#93c5fd;font-weight:600;">(You)</span>` : ''}
                        </div>
                    ` : ''}
                    ${m.replyToText ? `
                        <div class="crp-wa-quote">
                            <div class="crp-wa-quote-sender">${escHtml(m.replyToSender || 'Message')}</div>
                            <div class="crp-wa-quote-text">${escHtml(m.replyToText)}</div>
                        </div>
                    ` : ''}
                    ${m.sticker ? `<div class="crp-wa-sticker-bubble">${renderWaStickerHtml(m.sticker)}</div>` : ''}
                    ${(m.imageDataUrl || m.imageUrl) ? `
                        <div class="crp-wa-img-wrap">
                            <img src="${escHtml(m.imageDataUrl || m.imageUrl)}" alt="Attachment" referrerpolicy="no-referrer" style="width:100%;max-height:240px;object-fit:cover;border-radius:7px;display:block;" onerror="this.style.display='none';" />
                            ${m.imageUrl ? `<a class="crp-wa-img-link" href="${escHtml(m.imageUrl)}" target="_blank" rel="noopener noreferrer" title="Open image source in browser"><i class="fa-solid fa-up-right-from-square"></i> Source</a>` : ''}
                        </div>
                    ` : ''}
                    ${m.linkPreview ? `
                        <div class="crp-wa-link-card">
                            ${m.linkPreview.imageUrl && !m.imageDataUrl && !m.imageUrl ? `<img class="crp-wa-link-thumb" src="${escHtml(m.linkPreview.imageUrl)}" alt="" referrerpolicy="no-referrer" onerror="this.style.display='none';" />` : ''}
                            <div class="crp-wa-link-meta">
                                <div class="crp-wa-link-domain"><i class="fa-solid fa-globe"></i> ${escHtml(m.linkPreview.domain || 'google.com')}</div>
                                <div class="crp-wa-link-title">${escHtml(m.linkPreview.title || m.linkPreview.query)}</div>
                                ${m.linkPreview.snippet ? `<div class="crp-wa-link-snippet">${escHtml(m.linkPreview.snippet)}</div>` : ''}
                                <div class="crp-wa-link-actions">
                                    <a href="${escHtml(m.linkPreview.url || m.linkPreview.googleUrl)}" target="_blank" rel="noopener noreferrer">Open Link</a>
                                    <a href="${escHtml(m.linkPreview.googleUrl || buildGoogleSearchUrl(m.linkPreview.query || m.linkPreview.title))}" target="_blank" rel="noopener noreferrer">Google Search</a>
                                </div>
                            </div>
                        </div>
                    ` : ''}
                    ${vn ? `
                        <div class="crp-wa-voice-bubble" data-vn-card="${escHtml(m.id)}">
                            <button type="button" class="crp-wa-vn-btn" data-vn-play="${escHtml(m.id)}" title="Play / Pause voice note">
                                <i class="fa-solid ${isVnPlaying ? 'fa-pause' : 'fa-play'}"></i>
                            </button>
                            <div class="crp-wa-vn-track">
                                <div class="crp-wa-vn-bars">${vnBarsHtml}</div>
                                <div class="crp-wa-vn-meta">
                                    <span data-vn-time>${escHtml(vnTimeText)}</span>
                                    ${vn.transcript ? `<button type="button" class="crp-wa-vn-tr-toggle" data-vn-tr-btn>Transcript</button>` : ''}
                                </div>
                            </div>
                        </div>
                        ${vn.transcript ? `<div class="crp-wa-vn-transcript" data-vn-tr-body style="display:none;">${escHtml(vn.transcript)}</div>` : ''}
                    ` : ''}
                    ${isEditing ? `
                        <div style="display:flex;flex-direction:column;gap:5px;">
                            <textarea class="crp-textarea" data-ed-txt rows="2" style="font-size:12px;background:#0b141a;">${escHtml(m.text)}</textarea>
                            <div class="crp-row" style="gap:5px;">
                                <button class="crp-btn crp-btn-wa" data-ed-save style="padding:3px 9px;font-size:11px;">Save</button>
                                <button class="crp-btn" data-ed-cancel style="padding:3px 9px;font-size:11px;">Cancel</button>
                            </div>
                        </div>
                    ` : (m.text ? `<div style="white-space:pre-wrap;">${escHtml(m.text)}</div>` : '')}
                    ${isAiRewriting ? `
                        <div class="crp-wa-inline-rewrite">
                            <input class="crp-input" data-airw-dir placeholder="How to rewrite this message? (blank = livelier &amp; relevant)" style="font-size:11.5px;padding:5px 8px;background:#0b141a;" />
                            <div class="crp-row" style="gap:5px;">
                                <button type="button" class="crp-btn crp-btn-wa" data-airw-go style="padding:3px 9px;font-size:11px;">✨ Rewrite</button>
                                <button type="button" class="crp-btn" data-airw-cancel style="padding:3px 9px;font-size:11px;">Cancel</button>
                            </div>
                        </div>
                    ` : ''}
                    <div class="crp-wa-bubble-foot">
                        <span>${escHtml(m.timeLabel || '')}</span>
                        ${isOut ? `<span class="crp-wa-ticks">✓✓</span>` : ''}
                    </div>
                </div>
                ${m.reactions?.length ? `<div class="crp-wa-reactions">${escHtml(m.reactions.join(' '))}</div>` : ''}
                ${!state.waSelectMode ? `
                    <div class="crp-wa-msg-tools">
                        <button class="crp-wa-tool-btn" data-act="reply">↩ Reply</button>
                        <button class="crp-wa-tool-btn" data-act="ai-rewrite" title="AI rewrite this single message in-place">✨ AI</button>
                        <button class="crp-wa-tool-btn" data-act="react" data-em="😂">😂</button>
                        <button class="crp-wa-tool-btn" data-act="react" data-em="❤️">❤️</button>
                        <button class="crp-wa-tool-btn" data-act="react" data-em="👀">👀</button>
                        <button class="crp-wa-tool-btn" data-act="edit" title="Edit manually">✎</button>
                        <button class="crp-wa-tool-btn" data-act="del" title="Delete message">✕</button>
                    </div>
                ` : ''}
            `;

            if (vn) {
                const vnCard = row.querySelector(`[data-vn-card="${escapeAttrValue(m.id)}"]`);
                row.querySelector('[data-vn-play]')?.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    toggleWaVoicePlayback(m, vnCard);
                });
                row.querySelector('[data-vn-tr-btn]')?.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    const trBody = row.querySelector('[data-vn-tr-body]');
                    const trBtn = ev.currentTarget;
                    if (!trBody) return;
                    const open = trBody.style.display === 'block';
                    trBody.style.display = open ? 'none' : 'block';
                    trBtn.textContent = open ? 'Transcript' : 'Hide';
                });
            }

            const toggleRowSelected = () => {
                const list = Array.isArray(state.waSelectedMsgIds) ? [...state.waSelectedMsgIds] : [];
                if (list.includes(m.id)) state.waSelectedMsgIds = list.filter((x) => x !== m.id);
                else state.waSelectedMsgIds = [...list, m.id];
                renderIgApp();
            };

            row.querySelector('[data-sel-toggle]')?.addEventListener('click', (ev) => {
                ev.stopPropagation();
                toggleRowSelected();
            });

            row.querySelector('.crp-wa-bubble').addEventListener('click', () => {
                if (state.waSelectMode) {
                    toggleRowSelected();
                    return;
                }
                if (!isEditing && !isAiRewriting) row.classList.toggle('show-tools');
            });
            row.querySelector('[data-act="reply"]')?.addEventListener('click', () => {
                state.waReplyToId = m.id;
                renderIgApp();
            });
            row.querySelector('[data-act="ai-rewrite"]')?.addEventListener('click', () => {
                state.waAiRewriteMsgId = m.id;
                state.waEditingMsgId = '';
                renderIgApp();
            });
            row.querySelector('[data-airw-cancel]')?.addEventListener('click', (ev) => {
                ev.stopPropagation();
                state.waAiRewriteMsgId = '';
                renderIgApp();
            });
            row.querySelector('[data-airw-go]')?.addEventListener('click', async (ev) => {
                ev.stopPropagation();
                const dir = row.querySelector('[data-airw-dir]')?.value?.trim() || '';
                state.waAiRewriteMsgId = '';
                state.waBusyMsg = `AI rewriting ${m.senderName}'s message...`;
                await renderIgApp();
                try {
                    const liveIg = await loadIgData();
                    const liveChat = resolveLiveWaChat(liveIg, chatId);
                    if (!liveChat) throw new Error('Active WhatsApp chat could not be found.');
                    await rewriteWaMessagesWithLLM(liveIg, liveChat, [m.id], dir);
                    await saveIgData(liveIg);
                    state.waBusyMsg = '';
                    window.toastr?.success?.(`Rewrote ${m.senderName}'s message!`, 'WhatsApp');
                    await renderIgApp();
                } catch (err) {
                    state.waBusyMsg = '';
                    window.toastr?.error?.(String(err?.message || err), 'WhatsApp Rewrite');
                    renderIgApp();
                }
            });
            row.querySelectorAll('[data-act="react"]').forEach((rb) => {
                rb.addEventListener('click', async () => {
                    const em = rb.dataset.em;
                    if (!Array.isArray(m.reactions)) m.reactions = [];
                    if (m.reactions.includes(em)) m.reactions = m.reactions.filter((x) => x !== em);
                    else m.reactions.push(em);
                    await saveIgData(ig);
                    renderIgApp();
                });
            });
            row.querySelector('[data-act="edit"]')?.addEventListener('click', () => {
                state.waEditingMsgId = m.id;
                state.waAiRewriteMsgId = '';
                renderIgApp();
            });
            row.querySelector('[data-ed-cancel]')?.addEventListener('click', () => {
                state.waEditingMsgId = '';
                renderIgApp();
            });
            row.querySelector('[data-ed-save]')?.addEventListener('click', async () => {
                const nextTxt = row.querySelector('[data-ed-txt]').value.trim();
                if (nextTxt || m.sticker) m.text = nextTxt;
                state.waEditingMsgId = '';
                await saveIgData(ig);
                renderIgApp();
            });
            row.querySelector('[data-act="del"]')?.addEventListener('click', async () => {
                chat.messages = chat.messages.filter((x) => x.id !== m.id);
                await saveIgData(ig);
                renderIgApp();
            });

            msgWrap.appendChild(row);
        });
    }

    if (state.waTypingChatId === chat.id) {
        const typingRow = document.createElement('div');
        typingRow.className = `crp-wa-msg-row ${state.waTypingIsOut ? 'out' : 'in'}`;
        typingRow.innerHTML = `
            <div class="crp-wa-bubble crp-wa-typing-bubble">
                <span class="crp-wa-typing-dots"><span></span><span></span><span></span></span>
                <span class="crp-wa-typing-label">${escHtml(state.waTypingLabel || `${info.name} is typing...`)}</span>
            </div>
        `;
        msgWrap.appendChild(typingRow);
    }

    // Composer bindings
    view.querySelector('#crp-wa-cancel-reply')?.addEventListener('click', () => {
        state.waReplyToId = '';
        renderIgApp();
    });
    const sendAsSel = view.querySelector('#crp-wa-send-as');
    sendAsSel.addEventListener('change', (e) => { state.waSendAsId = e.target.value; });
    view.querySelector('#crp-wa-auto-reply-toggle')?.addEventListener('change', (e) => {
        settings.waAutoReplyDm = Boolean(e.target.checked);
        saveSettings();
    });

    const voiceTray = view.querySelector('#crp-wa-voice-tray');
    view.querySelector('#crp-wa-voice-btn')?.addEventListener('click', () => {
        const open = voiceTray.style.display === 'flex';
        voiceTray.style.display = open ? 'none' : 'flex';
        if (!open) view.querySelector('#crp-wa-vn-transcript')?.focus();
    });

    view.querySelector('#crp-wa-sticker-btn')?.addEventListener('click', () => {
        state.waShowStickerPicker = !state.waShowStickerPicker;
        renderIgApp();
    });

    const doSend = async (imageDataUrl = '', voiceNotePayload = null, stickerPayload = null) => {
        const inp = view.querySelector('#crp-wa-input');
        const text = (voiceNotePayload || stickerPayload) ? '' : inp.value.trim();
        if (!text && !imageDataUrl && !voiceNotePayload && !stickerPayload) return;
        const asId = state.waSendAsId || '__char__';
        let senderMeta = { senderId: '__char__', senderName: info.name, isChar: true, isUser: false };
        if (asId === '__user__') {
            senderMeta = { senderId: '__user__', senderName: userInfo.name, isChar: false, isUser: true };
        } else if (asId !== '__char__') {
            const mem = members.find((x) => x.id === asId);
            if (mem) senderMeta = { senderId: mem.id, senderName: mem.name, isChar: Boolean(mem.isChar), isUser: Boolean(mem.isUser) };
        }

        const expectedCharId = info.id;
        const added = appendWaMessages(chat, [{
            ...senderMeta,
            text,
            imageDataUrl,
            voiceNote: voiceNotePayload,
            sticker: stickerPayload,
            dayLabel: 'TODAY',
            timeLabel: formatWaClock(Date.now()),
            replyToId: replyTarget?.id || '',
            replyToSender: replyTarget?.senderName || '',
            replyToText: replyTarget?.text?.slice(0, 120) || (replyTarget?.sticker ? formatWaStickerPreview(replyTarget.sticker) : (replyTarget?.voiceNote ? '[Voice Note]' : '')),
        }], { charName: info.name, userName: userInfo.name, customStickers });

        inp.value = '';
        state.waComposerDraft = '';
        state.waReplyToId = '';
        state.waShowStickerPicker = false;
        state.waScrollToBottom = true;
        await saveIgData(ig);

        // Live conversation auto-reply: works in ANY DM or Group no matter who you pretend to be (Her, You, or another member!)
        const hasOtherParticipant = chat.type === 'dm'
            ? true
            : members.some((m) => m.id !== senderMeta.senderId && m.name.toLowerCase() !== senderMeta.senderName.toLowerCase());
        const shouldAutoReply = Boolean(settings.waAutoReplyDm !== false && hasOtherParticipant);
        if (shouldAutoReply) {
            state.waTypingChatId = chat.id;
            if (chat.type === 'group') {
                state.waTypingLabel = 'Group members are typing...';
                state.waTypingIsOut = false;
            } else if (senderMeta.isChar) {
                const other = members.find((m) => !m.isChar);
                state.waTypingLabel = `${other?.name || chat.name} is typing...`;
                state.waTypingIsOut = false;
            } else {
                state.waTypingLabel = `${info.name} is typing...`;
                state.waTypingIsOut = true;
            }
            await renderIgApp();
            try {
                const sentPayload = added[0] || { ...senderMeta, text, voiceNote: voiceNotePayload, sticker: stickerPayload };
                const replies = await triggerWaLiveReply(ig, chat, sentPayload, info, userInfo);
                if (getCharInfo().id === expectedCharId && replies.length) {
                    const freshIg = await loadIgData();
                    const freshChat = freshIg.whatsapp?.chats?.find((c) => c.id === chat.id);
                    if (freshChat) {
                        const isViewingThis = Boolean(
                            document.getElementById('crp-ig-backdrop')
                            && state.activeTab === 'whatsapp'
                            && state.waActiveChatId === chat.id,
                        );
                        const pushed = appendWaMessages(freshChat, replies, {
                            charName: info.name,
                            userName: userInfo.name,
                            markUnread: !isViewingThis,
                            customStickers: freshIg.whatsapp?.customStickers || [],
                        });
                        await saveIgData(freshIg);
                        if (pushed.length) {
                            state.waScrollToBottom = isViewingThis;
                            if (!isViewingThis) {
                                const lastReply = pushed[pushed.length - 1];
                                pushPhoneNotification({
                                    title: `${lastReply.senderName || chat.name} (WhatsApp)`,
                                    body: lastReply.voiceNote
                                        ? `🎤 Voice note (${lastReply.voiceNote.durationSec}s)`
                                        : (lastReply.sticker && !lastReply.text ? formatWaStickerPreview(lastReply.sticker) : lastReply.text),
                                    tab: 'whatsapp',
                                    chatId: chat.id,
                                });
                            }
                        }
                    }
                }
            } catch (err) {
                window.toastr?.warning?.(`Live reply failed: ${err?.message || err}`, 'WhatsApp');
            } finally {
                if (state.waTypingChatId === chat.id) {
                    state.waTypingChatId = '';
                    state.waTypingLabel = '';
                }
                if (document.getElementById('crp-ig-backdrop')) await renderIgApp();
            }
        } else {
            renderIgApp();
        }
    };

    // Sticker tray bindings
    if (state.waShowStickerPicker) {
        view.querySelectorAll('[data-stk-cat]').forEach((tabBtn) => {
            tabBtn.addEventListener('click', () => {
                state.waStickerCategory = tabBtn.dataset.stkCat || 'all';
                renderIgApp();
            });
        });
        view.querySelectorAll('[data-stk-id]').forEach((pickBtn) => {
            pickBtn.addEventListener('click', async () => {
                const stk = normalizeWaSticker(pickBtn.dataset.stkId, customStickers);
                if (!stk) return;
                await doSend('', null, stk);
            });
        });
        view.querySelectorAll('[data-stk-del]').forEach((delBtn) => {
            delBtn.addEventListener('click', async (ev) => {
                ev.stopPropagation();
                const delId = delBtn.dataset.stkDel;
                ig.whatsapp.customStickers = (ig.whatsapp.customStickers || []).filter((s) => s.id !== delId);
                await saveIgData(ig);
                renderIgApp();
            });
        });
        view.querySelector('#crp-wa-sticker-upload')?.addEventListener('change', async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
                const rawUrl = await fileToDataUrl(file);
                const resized = typeof downscaleDataUrlForVision === 'function'
                    ? await downscaleDataUrlForVision(rawUrl, 256, 0.85)
                    : rawUrl;
                const label = String(file.name || 'Sticker').replace(/\.[^.]+$/, '').slice(0, 24) || 'Sticker';
                const created = normalizeWaCustomSticker({ id: uid('stk'), label, dataUrl: resized });
                if (created) {
                    if (!Array.isArray(ig.whatsapp.customStickers)) ig.whatsapp.customStickers = [];
                    ig.whatsapp.customStickers.unshift(created);
                    ig.whatsapp.customStickers = ig.whatsapp.customStickers.slice(0, 28);
                    state.waStickerCategory = 'custom';
                    await saveIgData(ig);
                    window.toastr?.success?.(`Added custom sticker "${created.label}"!`, 'WhatsApp');
                    renderIgApp();
                }
            } catch (err) {
                window.toastr?.error?.(`Sticker upload failed: ${err?.message || err}`, 'WhatsApp');
            }
        });
        view.querySelector('#crp-wa-stk-create')?.addEventListener('click', async () => {
            const emoji = view.querySelector('#crp-wa-stk-emoji')?.value?.trim() || '🔥';
            const topText = view.querySelector('#crp-wa-stk-top')?.value?.trim() || '';
            const bottomText = view.querySelector('#crp-wa-stk-bot')?.value?.trim() || '';
            if (!topText && !bottomText) {
                window.toastr?.warning?.('Type a short caption for your sticker first.', 'WhatsApp');
                return;
            }
            const palettes = [
                { bg: 'linear-gradient(135deg,#4c1d95,#9333ea)', border: '#fde047', accent: '#fef08a' },
                { bg: 'linear-gradient(135deg,#7c2d12,#ea580c)', border: '#fed7aa', accent: '#fff7ed' },
                { bg: 'linear-gradient(135deg,#064e3b,#059669)', border: '#6ee7b7', accent: '#ecfdf5' },
                { bg: 'linear-gradient(135deg,#831843,#db2777)', border: '#fbcfe8', accent: '#fdf2f8' },
            ];
            const pal = palettes[(ig.whatsapp.customStickers?.length || 0) % palettes.length];
            const created = normalizeWaCustomSticker({
                id: uid('stk'),
                label: topText || bottomText,
                emoji,
                topText,
                bottomText,
                ...pal,
            });
            if (created) {
                if (!Array.isArray(ig.whatsapp.customStickers)) ig.whatsapp.customStickers = [];
                ig.whatsapp.customStickers.unshift(created);
                ig.whatsapp.customStickers = ig.whatsapp.customStickers.slice(0, 28);
                state.waStickerCategory = 'custom';
                await saveIgData(ig);
                window.toastr?.success?.(`Created sticker "${created.topText || created.bottomText}"!`, 'WhatsApp');
                renderIgApp();
            }
        });
    }

    view.querySelector('#crp-wa-vn-send')?.addEventListener('click', async () => {
        const tr = view.querySelector('#crp-wa-vn-transcript')?.value?.trim() || '';
        const secVal = Number(view.querySelector('#crp-wa-vn-secs')?.value);
        if (!tr && !(Number.isFinite(secVal) && secVal > 0)) {
            window.toastr?.warning?.('Enter spoken transcript or duration for the voice note.', 'WhatsApp');
            return;
        }
        const vn = normalizeWaVoiceNote({ transcript: tr, durationSec: secVal });
        if (!vn) return;
        if (voiceTray) voiceTray.style.display = 'none';
        await doSend('', vn);
    });

    view.querySelector('#crp-wa-send').addEventListener('click', () => doSend(''));
    const composerIn = view.querySelector('#crp-wa-input');
    composerIn.addEventListener('input', (e) => { state.waComposerDraft = e.target.value; });
    composerIn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); doSend(''); }
    });
    view.querySelector('#crp-wa-photo-in').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const dataUrl = await fileToDataUrl(file);
        await doSend(dataUrl);
    });

    main.innerHTML = '';
    main.appendChild(view);
    // Scroll cleanly to bottom on new replies/messages, or to top when backfilling earlier history
    if (state.waScrollToBottom) {
        state.waScrollToBottom = false;
        requestAnimationFrame(() => { main.scrollTop = main.scrollHeight; });
    } else if (state.waScrollToTop) {
        state.waScrollToTop = false;
        requestAnimationFrame(() => { main.scrollTop = 0; });
    }
}

function renderFeedTab(main, ig, avatarSrc) {
    const userInfo = getUserInfo();
    const charStories = (ig.stories || []).filter((s) => s.authorType !== 'user');
    const userStories = (ig.stories || []).filter((s) => s.authorType === 'user');

    const tray = document.createElement('div');
    tray.className = 'crp-ig-stories-tray';

    const charStoryChip = document.createElement('div');
    charStoryChip.className = 'crp-ig-story-chip';
    charStoryChip.innerHTML = `
        ${ig.profile.statusNote ? `<div class="crp-ig-note-pill">${escHtml(ig.profile.statusNote)}</div>` : ''}
        <div class="crp-ig-avatar-ring ${charStories.length ? 'has-story' : ''}">
            ${avatarHtml(avatarSrc, ig.profile.displayName, '')}
            ${!charStories.length ? `<span class="crp-ig-story-plus">+</span>` : ''}
        </div>
        <div class="crp-ig-story-name">${escHtml(ig.profile.handle)}</div>
    `;
    charStoryChip.addEventListener('click', () => {
        if (charStories.length) openStoryViewer(ig, 0, 'char');
        else { state.activeTab = 'studio'; renderIgApp(); }
    });
    tray.appendChild(charStoryChip);

    const userStoryChip = document.createElement('div');
    userStoryChip.className = 'crp-ig-story-chip';
    userStoryChip.innerHTML = `
        <div class="crp-ig-avatar-ring ${userStories.length ? 'has-story' : ''}">
            ${avatarHtml('', userInfo.name, '')}
            ${!userStories.length ? `<span class="crp-ig-story-plus">+</span>` : ''}
        </div>
        <div class="crp-ig-story-name">Your Story</div>
    `;
    userStoryChip.addEventListener('click', () => {
        if (userStories.length) openStoryViewer(ig, 0, 'user');
        else openUserPostModal(ig, 'story');
    });
    tray.appendChild(userStoryChip);

    const uploadCharChip = document.createElement('div');
    uploadCharChip.className = 'crp-ig-story-chip';
    uploadCharChip.innerHTML = `
        <div class="crp-ig-avatar-ring" style="background:#1c1c1c;border:1px dashed #22c55e;">
            <i class="fa-solid fa-upload" style="font-size:18px;color:#4ade80;"></i>
        </div>
        <div class="crp-ig-story-name">Upload (${escHtml(ig.profile.displayName)})</div>
    `;
    uploadCharChip.addEventListener('click', () => openUserPostModal(ig, 'post', 'char'));
    tray.appendChild(uploadCharChip);

    const myPostChip = document.createElement('div');
    myPostChip.className = 'crp-ig-story-chip';
    myPostChip.innerHTML = `
        <div class="crp-ig-avatar-ring" style="background:#1c1c1c;border:1px dashed #ec4899;">
            <i class="fa-solid fa-pen-to-square" style="font-size:18px;color:#f472b6;"></i>
        </div>
        <div class="crp-ig-story-name">My Post</div>
    `;
    myPostChip.addEventListener('click', () => openUserPostModal(ig, 'post', 'user'));
    tray.appendChild(myPostChip);

    const newStoryChip = document.createElement('div');
    newStoryChip.className = 'crp-ig-story-chip';
    newStoryChip.innerHTML = `
        <div class="crp-ig-avatar-ring" style="background:#1c1c1c;border:1px dashed #444;">
            <i class="fa-solid fa-wand-magic-sparkles" style="font-size:18px;color:#0095f6;"></i>
        </div>
        <div class="crp-ig-story-name">AI Studio</div>
    `;
    newStoryChip.addEventListener('click', () => { state.activeTab = 'studio'; renderIgApp(); });
    tray.appendChild(newStoryChip);

    main.appendChild(tray);

    if (!ig.posts.length) {
        const empty = document.createElement('div');
        empty.style.cssText = 'padding:44px 20px; text-align:center; color:#8e8e8e; display:flex; flex-direction:column; gap:12px; align-items:center;';
        empty.innerHTML = `
            <i class="fa-brands fa-instagram" style="font-size:44px; opacity:0.4;"></i>
            <div style="font-size:14px;">No posts yet for <b>@${escHtml(ig.profile.handle)}</b>.</div>
            <div class="crp-row" style="justify-content:center;flex-wrap:wrap;">
                <button class="crp-btn crp-btn-ig" id="crp-empty-upload-char">📤 Upload Photo for ${escHtml(ig.profile.displayName)}</button>
                <button class="crp-btn" id="crp-empty-create">🎨 AI Studio Post</button>
                <button class="crp-btn" id="crp-empty-my-post">+ Post as Me</button>
            </div>
        `;
        empty.querySelector('#crp-empty-upload-char').addEventListener('click', () => openUserPostModal(ig, 'post', 'char'));
        empty.querySelector('#crp-empty-create').addEventListener('click', () => { state.activeTab = 'studio'; renderIgApp(); });
        empty.querySelector('#crp-empty-my-post').addEventListener('click', () => openUserPostModal(ig, 'post', 'user'));
        main.appendChild(empty);
        return;
    }

    ig.posts.forEach((post) => {
        main.appendChild(buildPostCardElement(ig, post, (evt) => {
            if (evt?.inPlace) return;
            if (evt?.type === 'delete') {
                if (!ig.posts.length) renderIgApp();
                return;
            }
            renderIgApp();
        }));
    });
}

function renderProfileTab(main, ig, avatarSrc) {
    const charPosts = (ig.posts || []).filter((p) => p.authorType !== 'user');
    const charStories = (ig.stories || []).filter((s) => s.authorType !== 'user');
    const wrap = document.createElement('div');
    wrap.className = 'crp-ig-profile-wrap';
    wrap.innerHTML = `
        <div class="crp-ig-profile-top">
            <div class="crp-ig-profile-avatar-box" id="crp-pf-avatar">
                <div class="crp-ig-avatar-ring ${charStories.length ? 'has-story' : ''}">
                    ${avatarHtml(avatarSrc, ig.profile.displayName, '')}
                </div>
            </div>
            <div class="crp-ig-stats">
                <div class="crp-ig-stat"><b>${charPosts.length.toLocaleString()}</b><span>Posts</span></div>
                <div class="crp-ig-stat is-clickable" id="crp-pf-followers-stat" title="View growth reasons & set follower count"><b>${(Number(ig.profile.followers) || 0).toLocaleString()}</b><span>Followers</span></div>
                <div class="crp-ig-stat is-clickable" id="crp-pf-following-stat" title="Browse & generate accounts she follows"><b>${(Number(ig.profile.following) || 0).toLocaleString()}</b><span>Following</span></div>
            </div>
        </div>
        <div class="crp-ig-bio">
            <div class="crp-ig-bio-name">${escHtml(ig.profile.displayName)}</div>
            <div style="color:#8e8e8e;font-size:12px;">@${escHtml(ig.profile.handle)}</div>
            <div style="margin-top:4px; white-space:pre-wrap;">${escHtml(ig.profile.bio || '')}</div>
        </div>
        <div class="crp-ig-note-card">
            <div>
                <div style="font-size:10px;color:#8e8e8e;text-transform:uppercase;margin-bottom:2px;">Status Note</div>
                <div>${escHtml(ig.profile.statusNote || 'No status yet — tap refresh!')}</div>
            </div>
            <button class="crp-btn crp-btn-sm" id="crp-pf-refresh-note" title="Generate status note with Gemma 4">✨</button>
        </div>
        <div class="crp-row" style="flex-wrap:wrap;">
            <button class="crp-btn crp-btn-ig" style="flex:1;" id="crp-pf-upload-char">📤 Upload Post</button>
            <button class="crp-btn" style="flex:1;" id="crp-pf-new">🎨 AI Studio</button>
            <button class="crp-btn" style="flex:1;" id="crp-pf-my-post">+ My Post</button>
            <button class="crp-btn" style="flex:1;" id="crp-pf-edit">Edit Profile</button>
        </div>
        <div style="font-size:11px;color:#8e8e8e;border-top:1px solid #222;padding-top:10px;text-transform:uppercase;letter-spacing:0.6px;">
            Posts Grid (${ig.posts.length}) · Stories (${ig.stories.length})
        </div>
        <div class="crp-ig-grid" id="crp-pf-grid"></div>
    `;
    main.appendChild(wrap);

    wrap.querySelector('#crp-pf-avatar').addEventListener('click', () => {
        if (charStories.length) openStoryViewer(ig, 0, 'char');
        else openEditProfileModal(ig);
    });
    wrap.querySelector('#crp-pf-edit').addEventListener('click', () => openEditProfileModal(ig));
    wrap.querySelector('#crp-pf-followers-stat')?.addEventListener('click', () => openFollowersInsightsModal(ig));
    wrap.querySelector('#crp-pf-following-stat')?.addEventListener('click', () => openFollowingModal(ig));
    wrap.querySelector('#crp-pf-upload-char').addEventListener('click', () => openUserPostModal(ig, 'post', 'char'));
    wrap.querySelector('#crp-pf-new').addEventListener('click', () => { state.activeTab = 'studio'; renderIgApp(); });
    wrap.querySelector('#crp-pf-my-post').addEventListener('click', () => openUserPostModal(ig, 'post', 'user'));
    wrap.querySelector('#crp-pf-refresh-note').addEventListener('click', async (e) => {
        const b = e.currentTarget;
        b.disabled = true; b.textContent = '...';
        try {
            const note = await generateStatusNoteWithGemma();
            ig.profile.statusNote = note;
            ig.profile.statusUpdatedAt = Date.now();
            await saveIgData(ig);
            renderIgApp();
        } catch (err) {
            window.toastr?.error?.(err.message, 'CharGram');
            b.disabled = false; b.textContent = '✨';
        }
    });

    const grid = wrap.querySelector('#crp-pf-grid');
    if (!ig.posts.length && !ig.stories.length) {
        grid.innerHTML = `<div class="crp-empty">No posts or stories yet.</div>`;
        return;
    }
    ig.posts.forEach((p) => {
        const tile = document.createElement('div');
        tile.className = 'crp-ig-grid-tile';
        tile.innerHTML = `<img src="${p.dataUrl}" />${p.authorType === 'user' ? `<span class="crp-ig-grid-badge">You</span>` : ''}`;
        tile.addEventListener('click', () => openPostDetailModal(ig, p.id));
        grid.appendChild(tile);
    });
    ig.stories.forEach((s, i) => {
        const tile = document.createElement('div');
        tile.className = 'crp-ig-grid-tile';
        tile.innerHTML = `<img src="${s.dataUrl}" /><span class="crp-ig-grid-badge">${s.authorType === 'user' ? 'Your Story' : 'Story'}</span>`;
        tile.addEventListener('click', () => openStoryViewer(ig, i, 'all'));
        grid.appendChild(tile);
    });
}

function renderStudioTab(main, ig, settings) {
    const wrap = document.createElement('div');
    wrap.className = 'crp-ig-studio';
    const curSteps = resolveGenerationSteps(settings);

    wrap.innerHTML = `
        <div class="crp-ig-card">
            <div class="crp-ig-card-title">
                <span>1. Reference Photos (pick 1–3)</span>
                <div class="crp-row">
                    <button type="button" class="crp-btn crp-btn-sm crp-btn-ig" id="crp-st-upload-direct" title="Upload an existing photo directly as a post or story for ${escHtml(ig.profile.displayName)} (no ComfyUI needed)">📤 Upload Direct Post</button>
                    <input type="file" id="crp-st-file" accept="image/*" multiple style="display:none;" />
                    <button type="button" class="crp-btn crp-btn-sm" id="crp-st-add">+ Add Ref</button>
                </div>
            </div>
            <div class="crp-gallery" id="crp-st-gallery" style="max-height:170px;"></div>
        </div>

        <div class="crp-ig-card">
            <div class="crp-ig-card-title">
                <span>2. What is she posting? (Post / Story Studio)</span>
                <button type="button" class="crp-btn crp-btn-sm" id="crp-st-ai-idea">✨ AI Idea & Caption</button>
            </div>
            <textarea class="crp-textarea" id="crp-st-idea" placeholder="Describe the action, outfit, place, mood (leave blank to use the latest chat scene)...">${escHtml(state.studioIdea)}</textarea>
            <button type="button" class="crp-btn crp-btn-freeze ${settings.strictFaceFreeze !== false ? 'active' : ''}" id="crp-st-face-freeze" title="Locks both prompt instructions and ComfyUI model flow so her face and expression NEVER change">
                <span>🔒 Double-Down Face Lock (No Expression Change)</span>
                <span id="crp-st-face-freeze-badge">${settings.strictFaceFreeze !== false ? 'PERMANENT ON' : 'OFF'}</span>
            </button>
            <div>
                <span class="crp-label" id="crp-st-expr-label">${settings.strictFaceFreeze !== false ? 'Facial Expression 🔒 Frozen to Reference (Expression changes blocked for max face accuracy)' : 'Facial Expression (accurate expression lock)'}</span>
                <div class="crp-chips ${settings.strictFaceFreeze !== false ? 'frozen' : ''}" id="crp-st-expr-chips"></div>
            </div>
            <div>
                <span class="crp-label">Format</span>
                <div class="crp-seg" id="crp-st-fmt">
                    <button type="button" class="crp-seg-btn ${settings.formatPreset === 'post' ? 'active' : ''}" data-fmt="post">Post 4:5</button>
                    <button type="button" class="crp-seg-btn ${settings.formatPreset === 'square' ? 'active' : ''}" data-fmt="square">Square 1:1</button>
                    <button type="button" class="crp-seg-btn ${settings.formatPreset === 'story' ? 'active' : ''}" data-fmt="story">Story 9:16</button>
                </div>
            </div>
            <div class="crp-seg-2">
                <button type="button" class="crp-seg-btn ${settings.genMode !== 'new_scene' ? 'active' : ''}" id="crp-st-mode-edit" title="Always keeps face & glasses locked, matching reference aspect ratio">Face+Glasses Lock (Ref Ratio)</button>
                <button type="button" class="crp-seg-btn ${settings.genMode === 'new_scene' ? 'active' : ''}" id="crp-st-mode-scene" title="Always keeps face & glasses locked, using Post/Square/Story ratio">Face+Glasses Lock (Format Ratio)</button>
            </div>
            <div class="crp-seg-2">
                <button type="button" class="crp-seg-btn ${settings.qualityMode !== 'detail' ? 'active' : ''}" id="crp-st-q-turbo">Fast Turbo</button>
                <button type="button" class="crp-seg-btn ${settings.qualityMode === 'detail' ? 'active' : ''}" id="crp-st-q-detail">High Detail</button>
            </div>
            <div class="crp-steps-bar">
                <span class="crp-steps-label">Steps</span>
                <div class="crp-steps-chips" id="crp-st-step-chips">
                    ${STEP_PRESETS.map((n) => `<button type="button" class="crp-chip ${curSteps === n ? 'active' : ''}" data-step="${n}">${n}</button>`).join('')}
                </div>
                <input class="crp-input crp-steps-input" id="crp-st-steps" type="number" min="1" max="50" value="${curSteps}" aria-label="Sampling steps" />
            </div>
            <div>
                <span class="crp-label">Caption Style (reflects her job, persona &amp; active preset)</span>
                <div class="crp-seg-2">
                    <button type="button" class="crp-seg-btn ${settings.captionStyle !== 'prose' ? 'active' : ''}" id="crp-st-cap-story">Story (Short IG)</button>
                    <button type="button" class="crp-seg-btn ${settings.captionStyle === 'prose' ? 'active' : ''}" id="crp-st-cap-prose">Prose (Narrative)</button>
                </div>
            </div>
            <div class="crp-row">
                <input class="crp-input" id="crp-st-caption" placeholder="Caption (editable before posting)..." value="${escHtml(state.studioCaption)}" style="flex:2;" />
                <button type="button" class="crp-btn crp-btn-sm" id="crp-st-ai-cap" title="Generate a job & persona caption matching your scene idea">✨ Caption</button>
                <input class="crp-input" id="crp-st-loc" placeholder="Location" value="${escHtml(state.studioLocation)}" style="flex:1;min-width:100px;" />
            </div>
            <details id="crp-st-guide-wrap">
                <summary style="cursor:pointer;font-size:12px;color:#b8b8b8;">Extension Design / Style Guide Prompt ${settings.customPromptGuide ? '(Active)' : '(Optional)'}</summary>
                <textarea class="crp-textarea" id="crp-st-guide" placeholder="Add persistent design, lighting, outfit, framing, or visual style rules for this extension (face & glasses stay locked automatically)..." style="font-size:11px;min-height:66px;margin-top:6px;">${escHtml(settings.customPromptGuide || '')}</textarea>
            </details>
            <details id="crp-st-prompt-wrap" ${state.studioLastPrompt ? 'open' : ''}>
                <summary style="cursor:pointer;font-size:12px;color:#b8b8b8;">IG Post ComfyUI Prompt (independent from Chat)</summary>
                <textarea class="crp-textarea" id="crp-st-prompt-text" placeholder="Tap Draft Prompt to generate an editable English ComfyUI prompt for this IG post, or write your own..." style="font-size:11px;min-height:82px;margin-top:6px;">${escHtml(state.studioLastPrompt || '')}</textarea>
                <div class="crp-row" style="margin-top:6px;">
                    <button type="button" class="crp-btn crp-btn-sm" id="crp-st-draft-prompt" style="flex:1;" ${state.isGenerating ? 'disabled' : ''}>↻ Draft Prompt (Edit First)</button>
                    <button type="button" class="crp-btn crp-btn-sm crp-btn-primary" id="crp-st-gen-edited" style="flex:1;" ${state.isGenerating ? 'disabled' : ''}>Run This Prompt (${curSteps} steps)</button>
                </div>
            </details>
            <div class="crp-row">
                <button type="button" class="crp-btn crp-btn-ig" id="crp-st-gen" style="flex:1;" ${state.isGenerating ? 'disabled' : ''}>
                    ${state.isGenerating ? `Generating (${curSteps} steps)...` : `✨ Generate Picture (${curSteps} steps)`}
                </button>
                ${state.isGenerating ? `<button type="button" class="crp-btn crp-btn-danger" id="crp-st-cancel">Cancel</button>` : ''}
            </div>
            <div class="crp-status ${state.studioStatus.cls}" id="crp-st-status">${escHtml(state.studioStatus.msg)}</div>
        </div>

        <div id="crp-st-preview-slot"></div>
        <div id="crp-st-drafts-slot"></div>
    `;
    main.appendChild(wrap);

    const setStatus = (msg, cls = '') => {
        state.studioStatus = { msg, cls };
        const el = wrap.querySelector('#crp-st-status');
        if (el) { el.textContent = msg; el.className = `crp-status ${cls}`.trim(); }
    };

    // Gallery
    const gal = wrap.querySelector('#crp-st-gallery');
    const drawGal = () => {
        gal.innerHTML = '';
        if (!state.library.length) {
            gal.innerHTML = `<div class="crp-empty">Tap <b>+ Add</b> to save reference photos permanently.</div>`;
            return;
        }
        state.library.forEach((item) => {
            const idx = state.selectedIds.indexOf(item.id);
            const card = document.createElement('div');
            card.className = `crp-thumb ${idx >= 0 ? 'selected' : ''}`;
            card.innerHTML = `
                <img src="${state.editedDataUrls[item.id] || item.dataUrl}" />
                ${idx >= 0 ? `<span class="crp-thumb-badge">${idx + 1}</span>` : ''}
                <div class="crp-thumb-actions">
                    <button type="button" class="crp-thumb-mini edit">Edit</button>
                    <button type="button" class="crp-thumb-mini del">&times;</button>
                </div>
            `;
            card.addEventListener('click', (e) => {
                if (e.target.closest('.crp-thumb-mini')) return;
                const i = state.selectedIds.indexOf(item.id);
                if (i >= 0) state.selectedIds.splice(i, 1);
                else if (state.selectedIds.length < MAX_REFS) state.selectedIds.push(item.id);
                else setStatus(`Max ${MAX_REFS} reference photos selected.`, 'err');
                settings.selectedIds = [...state.selectedIds];
                saveSettings();
                drawGal();
            });
            card.querySelector('.edit').addEventListener('click', (e) => {
                e.stopPropagation();
                openEditorModal(item, () => drawGal());
            });
            card.querySelector('.del').addEventListener('click', async (e) => {
                e.stopPropagation();
                await dbDeleteImage(item.id);
                state.library = state.library.filter((x) => x.id !== item.id);
                state.selectedIds = state.selectedIds.filter((id) => id !== item.id);
                delete state.editedDataUrls[item.id];
                settings.selectedIds = [...state.selectedIds];
                saveSettings();
                drawGal();
            });
            gal.appendChild(card);
        });
    };
    drawGal();

    // Add images & direct upload shortcut
    wrap.querySelector('#crp-st-upload-direct')?.addEventListener('click', () => openUserPostModal(ig, 'post', 'char'));
    const fileInp = wrap.querySelector('#crp-st-file');
    wrap.querySelector('#crp-st-add').addEventListener('click', () => fileInp.click());
    fileInp.addEventListener('change', async () => {
        const files = Array.from(fileInp.files || []);
        for (const f of files) {
            const rec = { id: uid('ref'), name: f.name, dataUrl: await fileToDataUrl(f), createdAt: Date.now() };
            await dbPutImage(rec);
            state.library.unshift(rec);
            if (state.selectedIds.length < MAX_REFS) state.selectedIds.push(rec.id);
        }
        settings.selectedIds = [...state.selectedIds];
        saveSettings();
        fileInp.value = '';
        drawGal();
        setStatus(`Added ${files.length} photo(s) to your permanent library.`, 'ok');
    });

    // Expression chips & Double-Down Face Freeze Toggle
    const chipsBox = wrap.querySelector('#crp-st-expr-chips');
    const isFaceFrozen = settings.strictFaceFreeze !== false;
    EXPRESSION_CHIPS.forEach((chip) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `crp-chip ${state.studioExpression === chip.id ? 'active' : ''}`;
        b.textContent = chip.label;
        b.disabled = isFaceFrozen;
        b.addEventListener('click', () => {
            if (settings.strictFaceFreeze !== false) return;
            state.studioExpression = chip.id;
            chipsBox.querySelectorAll('.crp-chip').forEach((x) => x.classList.remove('active'));
            b.classList.add('active');
        });
        chipsBox.appendChild(b);
    });
    wrap.querySelector('#crp-st-face-freeze')?.addEventListener('click', () => {
        settings.strictFaceFreeze = settings.strictFaceFreeze === false;
        if (settings.strictFaceFreeze) state.studioExpression = '';
        saveSettings();
        setStatus(settings.strictFaceFreeze
            ? '🔒 Double-Down Face Lock ON: prompts and ComfyUI flow will freeze her exact face & expression.'
            : 'Expression Lock paused — expression chips unlocked (face & glasses still locked).', settings.strictFaceFreeze ? 'ok' : '');
        renderIgApp();
    });

    // Persist inputs & Steps controls
    wrap.querySelector('#crp-st-idea').addEventListener('input', (e) => { state.studioIdea = e.target.value; });
    wrap.querySelector('#crp-st-caption').addEventListener('input', (e) => { state.studioCaption = e.target.value; });
    wrap.querySelector('#crp-st-loc').addEventListener('input', (e) => { state.studioLocation = e.target.value; });
    const stPromptWrap = wrap.querySelector('#crp-st-prompt-wrap');
    const stPromptText = wrap.querySelector('#crp-st-prompt-text');
    const stStepsInp = wrap.querySelector('#crp-st-steps');
    const stGenBtn = wrap.querySelector('#crp-st-gen');
    const stGenEditedBtn = wrap.querySelector('#crp-st-gen-edited');

    stPromptText.addEventListener('input', (e) => { state.studioLastPrompt = e.target.value; });
    wrap.querySelector('#crp-st-guide').addEventListener('input', (e) => { settings.customPromptGuide = e.target.value; saveSettings(); });

    const syncStudioStepsUi = (nextSteps) => {
        const clamped = clampSteps(nextSteps, 8);
        settings.steps = clamped;
        saveSettings();
        stStepsInp.value = String(clamped);
        wrap.querySelectorAll('#crp-st-step-chips [data-step]').forEach((b) => {
            b.classList.toggle('active', Number(b.dataset.step) === clamped);
        });
        if (!state.isGenerating) {
            stGenBtn.textContent = `✨ Generate Picture (${clamped} steps)`;
        }
        stGenEditedBtn.textContent = `Run This Prompt (${clamped} steps)`;
    };

    wrap.querySelectorAll('#crp-st-step-chips [data-step]').forEach((b) => {
        b.addEventListener('click', () => syncStudioStepsUi(b.dataset.step));
    });
    stStepsInp.addEventListener('change', (e) => syncStudioStepsUi(e.target.value));
    stStepsInp.addEventListener('input', (e) => {
        const n = Number(e.target.value);
        if (Number.isFinite(n) && n >= 1 && n <= 50) syncStudioStepsUi(n);
    });

    wrap.querySelectorAll('[data-fmt]').forEach((b) => {
        b.addEventListener('click', () => {
            settings.formatPreset = b.dataset.fmt; saveSettings();
            wrap.querySelectorAll('[data-fmt]').forEach((x) => x.classList.toggle('active', x === b));
        });
    });
    wrap.querySelector('#crp-st-mode-scene').addEventListener('click', () => { settings.genMode = 'new_scene'; saveSettings(); renderIgApp(); });
    wrap.querySelector('#crp-st-mode-edit').addEventListener('click', () => { settings.genMode = 'edit'; saveSettings(); renderIgApp(); });
    wrap.querySelector('#crp-st-q-turbo').addEventListener('click', () => { settings.qualityMode = 'turbo'; settings.steps = 8; saveSettings(); renderIgApp(); });
    wrap.querySelector('#crp-st-q-detail').addEventListener('click', () => { settings.qualityMode = 'detail'; settings.steps = 20; saveSettings(); renderIgApp(); });
    wrap.querySelector('#crp-st-cap-story').addEventListener('click', () => { settings.captionStyle = 'story'; saveSettings(); renderIgApp(); });
    wrap.querySelector('#crp-st-cap-prose').addEventListener('click', () => { settings.captionStyle = 'prose'; saveSettings(); renderIgApp(); });

    // AI Idea & Caption
    wrap.querySelector('#crp-st-ai-idea').addEventListener('click', async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        setStatus('Asking active preset LLM for a fresh Post/Story idea & caption...');
        try {
            const bundle = await generatePostBundleWithGemma(state.studioIdea, { refIds: state.selectedIds });
            state.studioIdea = bundle.idea;
            state.studioCaption = bundle.caption;
            state.studioLocation = bundle.location;
            state.studioLastPrompt = ''; // Clear stale IG prompt so the new idea generates fresh
            if (bundle.format) settings.formatPreset = bundle.format;
            if (bundle.expression && settings.strictFaceFreeze === false) state.studioExpression = bundle.expression;
            saveSettings();
            setStatus(`Idea ready (${bundle.format.toUpperCase()})! Tap Draft Prompt to edit or Generate Picture.`, 'ok');
            renderIgApp();
        } catch (err) {
            setStatus(String(err?.message || err), 'err');
        } finally {
            b.disabled = false;
        }
    });

    // AI Caption Only (uses Gemma 4 Vision on generated preview if available, plus job & persona)
    wrap.querySelector('#crp-st-ai-cap').addEventListener('click', async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        b.textContent = '...';
        const previewImg = state.studioPreview?.dataUrl || '';
        setStatus(previewImg && settings.useVisionCaptioning !== false
            ? 'Gemma 4 Vision is inspecting your generated photo to write a realistic caption...'
            : 'Writing caption reflecting her job, persona, and active preset...');
        try {
            const cap = await generateCaptionForScene(state.studioIdea, settings.formatPreset, previewImg);
            if (cap) {
                state.studioCaption = cap;
                wrap.querySelector('#crp-st-caption').value = cap;
                setStatus('Caption updated to match the photo, her job & persona!', 'ok');
            }
        } catch (err) {
            setStatus(String(err?.message || err), 'err');
        } finally {
            b.disabled = false;
            b.textContent = '✨ Caption';
        }
    });

    // Draft Prompt first so user can edit before ComfyUI runs
    wrap.querySelector('#crp-st-draft-prompt').addEventListener('click', async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        b.textContent = 'Drafting...';
        setStatus('Drafting IG Post ComfyUI prompt via Main API + active preset...');
        try {
            const prompt = await generateImagePrompt({
                ideaText: state.studioIdea,
                expression: state.studioExpression,
                genMode: settings.genMode,
                refCount: Math.max(1, state.selectedIds.length),
                refIds: state.selectedIds,
                sourceMode: 'ig',
            });
            state.studioLastPrompt = prompt;
            state.lastPromptUsed = prompt;
            stPromptWrap.open = true;
            stPromptText.value = prompt;
            const lp = document.getElementById('crp-drawer-last-prompt');
            if (lp) lp.textContent = prompt;
            setStatus('IG prompt ready! Edit anything you want above, adjust Steps, and tap "Run This Prompt".', 'ok');
        } catch (err) {
            setStatus(String(err?.message || err), 'err');
        } finally {
            b.disabled = false;
            b.textContent = '↻ Draft Prompt (Edit First)';
        }
    });

    // Shared Studio ComfyUI runner (auto-prompt or edited prompt)
    const runStudioGeneration = async (customPrompt = '') => {
        if (!state.selectedIds.length) {
            setStatus('Select at least 1 reference photo first.', 'err');
            return;
        }
        if (!normalizeBaseUrl(settings.comfyUrl)) {
            setStatus('Set your ComfyUI URL in the Settings tab first.', 'err');
            return;
        }
        const chosenSteps = clampSteps(stStepsInp.value, resolveGenerationSteps(settings));
        settings.steps = chosenSteps;
        saveSettings();
        state.activePollAbort = false;
        state.isGenerating = true;
        renderIgApp();
        try {
            let prompt = String(customPrompt || '').trim();
            if (!prompt) {
                setStatus('Writing IG Post English prompt via Main API + preset (Face+Glasses always locked)...');
                prompt = await generateImagePrompt({
                    ideaText: state.studioIdea,
                    expression: state.studioExpression,
                    genMode: settings.genMode,
                    refCount: state.selectedIds.length,
                    refIds: state.selectedIds,
                    sourceMode: 'ig',
                });
            }
            const { outDataUrl, dims, promptText: usedPrompt } = await executeComfyGeneration({
                refIds: state.selectedIds,
                promptText: prompt,
                formatPreset: settings.formatPreset,
                genMode: settings.genMode,
                qualityMode: settings.qualityMode,
                steps: chosenSteps,
                onStatus: (s) => setStatus(s),
            });
            state.studioLastPrompt = usedPrompt;
            state.lastPromptUsed = usedPrompt;
            const draft = {
                id: uid('draft'),
                dataUrl: outDataUrl,
                caption: state.studioCaption,
                location: state.studioLocation,
                prompt: usedPrompt,
                format: settings.formatPreset,
                createdAt: Date.now(),
            };
            ig.drafts.unshift(draft);
            await saveIgData(ig);
            state.studioPreview = draft;
            setStatus(`Done (${dims.width}×${dims.height} · ${chosenSteps} steps)! Publish to Post, Story, Chat, or edit the prompt & re-run.`, 'ok');
        } catch (err) {
            setStatus(String(err?.message || err), 'err');
        } finally {
            state.isGenerating = false;
            renderIgApp();
        }
    };

    wrap.querySelector('#crp-st-cancel')?.addEventListener('click', () => {
        state.activePollAbort = true;
        state.activeFetchAbort?.abort?.();
    });
    stGenBtn.addEventListener('click', () => runStudioGeneration(''));
    stGenEditedBtn.addEventListener('click', () => {
        const edited = stPromptText.value.trim();
        if (!edited) {
            setStatus('Draft or type a prompt in the box first, or tap Generate Picture.', 'err');
            return;
        }
        runStudioGeneration(edited);
    });

    // Latest Preview Review Card
    const prevSlot = wrap.querySelector('#crp-st-preview-slot');
    const previewDraft = state.studioPreview && ig.drafts.find((d) => d.id === state.studioPreview.id);
    if (previewDraft) {
        prevSlot.appendChild(buildDraftCardElement(ig, previewDraft, true));
    }

    // Saved Unpublished Drafts
    const draftsSlot = wrap.querySelector('#crp-st-drafts-slot');
    const others = ig.drafts.filter((d) => !previewDraft || d.id !== previewDraft.id);
    if (others.length) {
        const hdr = document.createElement('div');
        hdr.style.cssText = 'font-size:12px;color:#a8a8a8;font-weight:600;margin-top:4px;';
        hdr.textContent = `Unpublished Drafts (${others.length})`;
        draftsSlot.appendChild(hdr);
        others.forEach((d) => draftsSlot.appendChild(buildDraftCardElement(ig, d, false)));
    }
}

function buildDraftCardElement(ig, draft, isLatest) {
    const card = document.createElement('div');
    card.className = 'crp-draft-card';
    card.innerHTML = `
        <div class="crp-row-between">
            <span style="font-size:12px;font-weight:700;color:#fff;">${isLatest ? 'Generated Preview — Decide Where to Put It' : 'Saved Draft'}</span>
            <span style="font-size:11px;color:#8e8e8e;">${timeAgo(draft.createdAt)}</span>
        </div>
        <img src="${draft.dataUrl}" alt="draft" />
        <div class="crp-row">
            <input class="crp-input" data-act="cap" placeholder="Caption..." value="${escHtml(draft.caption || '')}" style="flex:1;" />
            <button type="button" class="crp-btn crp-btn-sm" data-act="vision-cap" title="Let Gemma 4 Vision inspect this rendered photo and write a realistic caption">👁️ Vision Caption</button>
        </div>
        <input class="crp-input" data-act="loc" placeholder="Location..." value="${escHtml(draft.location || '')}" />
        ${draft.visionDesc ? `<details><summary style="font-size:11px;color:#7ee2a8;cursor:pointer;">👁️ Gemma 4 Vision sees...</summary><div style="font-size:11px;color:#cfcfcf;background:#0d1410;padding:8px;border-radius:6px;margin-top:4px;white-space:pre-wrap;">${escHtml(draft.visionDesc)}</div></details>` : ''}
        <details>
            <summary style="font-size:11px;color:#8e8e8e;cursor:pointer;">View exact ComfyUI prompt used</summary>
            <div style="font-size:11px;color:#ccc;background:#0d0d0d;padding:8px;border-radius:6px;margin-top:4px;white-space:pre-wrap;">${escHtml(draft.prompt || '')}</div>
        </details>
        <div class="crp-row">
            <button type="button" class="crp-btn crp-btn-primary crp-btn-sm" data-act="pub-post" style="flex:1;">Publish Post</button>
            <button type="button" class="crp-btn crp-btn-ig crp-btn-sm" data-act="pub-story" style="flex:1;">Publish Story</button>
        </div>
        <div class="crp-row">
            <button type="button" class="crp-btn crp-btn-sm" data-act="send-chat" style="flex:1;">Send to Chat</button>
            <button type="button" class="crp-btn crp-btn-danger crp-btn-sm" data-act="discard">Discard</button>
        </div>
    `;
    const syncMeta = () => {
        draft.caption = card.querySelector('[data-act="cap"]').value.trim();
        draft.location = card.querySelector('[data-act="loc"]').value.trim();
    };
    card.querySelector('[data-act="vision-cap"]')?.addEventListener('click', async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        b.textContent = '👁️ Seeing...';
        try {
            await inspectImageWithVision(draft, '', { forceRefresh: true, throwOnFailure: true });
            const cap = await generateCaptionForScene(draft.visionDesc || draft.prompt || '', draft.format || 'post', draft.dataUrl);
            if (cap) {
                draft.caption = cap;
                card.querySelector('[data-act="cap"]').value = cap;
                await saveIgData(ig);
                window.toastr?.success?.('Gemma 4 Vision captioned your photo!', 'CharGram');
                renderIgApp();
            }
        } catch (err) {
            window.toastr?.error?.(`Vision caption failed: ${err?.message || err}`, 'CharGram');
        } finally {
            b.disabled = false;
            b.textContent = '👁️ Vision Caption';
        }
    });
    card.querySelector('[data-act="pub-post"]').addEventListener('click', async () => {
        syncMeta();
        ig.posts.unshift({
            id: uid('post'),
            dataUrl: draft.dataUrl,
            caption: draft.caption,
            location: draft.location,
            prompt: draft.prompt,
            visionDesc: draft.visionDesc || '',
            likes: Math.floor(15 + Math.random() * 80),
            liked: false,
            createdAt: Date.now(),
            comments: [],
        });
        ig.drafts = ig.drafts.filter((d) => d.id !== draft.id);
        if (state.studioPreview?.id === draft.id) state.studioPreview = null;
        recordFollowerGrowth(ig, 18 + Math.floor(Math.random() * 48), `Published new post${draft.caption ? `: "${draft.caption.slice(0, 48)}"` : ''}`, { source: 'post' });
        await saveIgData(ig);
        window.toastr?.success?.('Published to Instagram Feed!', 'CharGram');
        state.activeTab = 'feed';
        renderIgApp();
    });
    card.querySelector('[data-act="pub-story"]').addEventListener('click', async () => {
        syncMeta();
        ig.stories.unshift({ id: uid('story'), dataUrl: draft.dataUrl, caption: draft.caption, location: draft.location || '', prompt: draft.prompt, visionDesc: draft.visionDesc || '', replies: [], createdAt: Date.now() });
        ig.drafts = ig.drafts.filter((d) => d.id !== draft.id);
        if (state.studioPreview?.id === draft.id) state.studioPreview = null;
        recordFollowerGrowth(ig, 7 + Math.floor(Math.random() * 24), `New Story pushed to followers${draft.caption ? `: "${draft.caption.slice(0, 48)}"` : ''}`, { source: 'story' });
        await saveIgData(ig);
        window.toastr?.success?.('Published to Stories!', 'CharGram');
        state.activeTab = 'feed';
        renderIgApp();
    });
    card.querySelector('[data-act="send-chat"]').addEventListener('click', async () => {
        syncMeta();
        await insertImageIntoChat(draft.dataUrl, draft.caption);
        window.toastr?.success?.('Sent to chat!', 'CharGram');
    });
    card.querySelector('[data-act="discard"]').addEventListener('click', async () => {
        ig.drafts = ig.drafts.filter((d) => d.id !== draft.id);
        if (state.studioPreview?.id === draft.id) state.studioPreview = null;
        await saveIgData(ig);
        renderIgApp();
    });
    return card;
}

function renderPlotTab(main, ig, settings) {
    ig.plot = normalizePlotData(ig.plot);
    const plot = ig.plot;
    const stats = computePlotStats(plot);
    const info = getCharInfo();
    const syncState = syncExtensionPromptsToChat(ig);
    const injectedPreview = buildPlotInjectionPrompt(plot, info.name);

    const wrap = document.createElement('div');
    wrap.className = 'crp-ig-studio';
    wrap.innerHTML = `
        <div class="crp-ig-card">
            <div class="crp-ig-card-title">
                <span>🗺️ Plot Director · ${escHtml(plot.title || 'Untitled Arc')}</span>
                <span class="crp-plot-pct-pill">${stats.overallPercent}% · ${stats.doneCount}/${stats.total} beats</span>
            </div>
            <div class="crp-plot-bar-track" aria-label="Overall plot progress">
                <div class="crp-plot-bar-fill" style="width:${stats.overallPercent}%;"></div>
            </div>
            ${stats.activeBeat ? `
                <div class="crp-plot-spotlight">
                    <div class="crp-row" style="justify-content:space-between;align-items:center;">
                        <span class="crp-plot-act-badge">${escHtml(stats.activeBeat.act)} · ACTIVE</span>
                        <span style="font-size:11px;font-weight:700;color:#8bf0b3;">${stats.activeBeat.progress}%</span>
                    </div>
                    <div style="font-size:13px;font-weight:700;color:#f5f5f5;margin-top:4px;">${escHtml(stats.activeBeat.title)}</div>
                    ${stats.activeBeat.goal ? `<div style="font-size:12px;color:#d4d4d4;margin-top:2px;"><b>Goal:</b> ${escHtml(stats.activeBeat.goal)}</div>` : ''}
                    ${stats.activeBeat.interaction ? `<div style="font-size:11px;color:#c4b5fd;margin-top:2px;"><b>✨ Interaction Upgrade:</b> ${escHtml(stats.activeBeat.interaction)}</div>` : ''}
                    ${stats.activeBeat.twist ? `<div style="font-size:11px;color:#f5b971;margin-top:2px;"><b>Spoiler / Twist:</b> ${escHtml(stats.activeBeat.twist)}</div>` : ''}
                    ${stats.activeBeat.trigger ? `<div style="font-size:11px;color:#93c5fd;margin-top:2px;"><b>Finishes when:</b> ${escHtml(stats.activeBeat.trigger)}</div>` : ''}
                    ${stats.nextBeat ? `<div style="font-size:11px;color:#8e8e8e;margin-top:4px;border-top:1px solid #262626;padding-top:4px;"><b>Next up:</b> [${escHtml(stats.nextBeat.act)}] ${escHtml(stats.nextBeat.title)}</div>` : ''}
                </div>
            ` : `<div style="font-size:12px;color:#a8a8a8;">No plot beats yet — describe your story premise below and click <b>✨ AI Structure Plot</b> or add beats manually.</div>`}

            <div class="crp-row" style="flex-wrap:wrap;gap:6px;margin-top:4px;">
                <button type="button" class="crp-btn crp-btn-primary crp-btn-sm" id="crp-plot-scan" ${stats.activeBeat ? '' : 'disabled'}>📡 Scan Chat &amp; Update Progress</button>
                <button type="button" class="crp-btn crp-btn-sm" id="crp-plot-add-beat">+ Add Beat</button>
                <button type="button" class="crp-btn crp-btn-danger crp-btn-sm" id="crp-plot-clear" ${stats.total ? '' : 'disabled'}>Clear Arc</button>
            </div>
            <div class="crp-status" id="crp-plot-status">${escHtml(plot.lastSyncSummary || (syncState.plotInjected ? `Live-injected into RP chat @ Depth ${plot.injectDepth} (Active Preset Priority)` : 'Ready to structure your plot (Active Preset stays #1 priority).'))}</div>

            <div class="crp-row" style="flex-wrap:wrap;gap:8px;align-items:center;border-top:1px solid #222;padding-top:8px;">
                <label class="crp-row" style="font-size:12px;cursor:pointer;">
                    <input type="checkbox" id="crp-plot-inject" ${plot.injectToChat !== false ? 'checked' : ''} />
                    Inject Plot into RP Chat (Preset Priority)
                </label>
                <label class="crp-row" style="font-size:12px;gap:4px;">
                    Depth
                    <select class="crp-select" id="crp-plot-depth" style="width:auto;padding:3px 6px;font-size:11px;">
                        <option value="0" ${plot.injectDepth === 0 ? 'selected' : ''}>0 (Bottom)</option>
                        <option value="1" ${plot.injectDepth === 1 ? 'selected' : ''}>1 (Recommended)</option>
                        <option value="2" ${plot.injectDepth === 2 ? 'selected' : ''}>2</option>
                        <option value="4" ${plot.injectDepth === 4 ? 'selected' : ''}>4</option>
                    </select>
                </label>
                <label class="crp-row" style="font-size:12px;cursor:pointer;">
                    <input type="checkbox" id="crp-plot-autotrack" ${plot.autoTrackProgress ? 'checked' : ''} />
                    Auto-track every 2 replies
                </label>
                <label class="crp-row" style="font-size:12px;cursor:pointer;" title="Hides Planned Endgame &amp; upcoming future beats from live RP chat so the AI never spoils future twists early">
                    <input type="checkbox" id="crp-plot-hide-spoilers" ${settings.plotHideSpoilers !== false ? 'checked' : ''} />
                    Hide Future Spoilers (Active Beat Only)
                </label>
            </div>

            ${injectedPreview ? `
                <details style="margin-top:2px;">
                    <summary style="cursor:pointer;font-size:11px;color:#93c5fd;">Inspect exact Plot Director prompt injected into RP chat (${settings.plotHideSpoilers !== false ? 'Spoiler-Free Active Beat' : 'Full Spoilers'})</summary>
                    <pre class="crp-plot-preview">${escHtml(injectedPreview)}</pre>
                </details>
            ` : ''}
        </div>

        <div class="crp-ig-card">
            <div class="crp-ig-card-title"><span>✍️ Plot Architect (Beats + .jsonl Replay + Spoilers)</span></div>
            <label class="crp-label">Arc Title
                <input class="crp-input" id="crp-plot-title" placeholder="e.g. Late-Night Clinic Secret" value="${escHtml(plot.title)}" />
            </label>
            <label class="crp-label">Your Beats / Key Events (1 per line — AI builds the story around EVERY beat you give!)
                <textarea class="crp-textarea" id="crp-plot-user-beats" placeholder="1. Caught together in the rain outside the clinic&#10;2. Late-night confession in the car&#10;3. Ex-partner sends a blackmail photo&#10;(Give your own beats here — works even without a separate premise!)" style="min-height:76px;">${escHtml(plot.userBeatsInput)}</textarea>
            </label>
            ${plot.beats.filter(isMeaningfulPlotBeat).length ? `
                <label class="crp-row" style="font-size:12px;cursor:pointer;">
                    <input type="checkbox" id="crp-plot-use-existing" checked />
                    Also build around my ${plot.beats.filter(isMeaningfulPlotBeat).length} existing timeline beat${plot.beats.filter(isMeaningfulPlotBeat).length === 1 ? '' : 's'} below
                </label>
            ` : ''}
            <label class="crp-label">Premise / Setup / Vibe (Optional if you gave beats or chat history)
                <textarea class="crp-textarea" id="crp-plot-premise" placeholder="Overall vibe, relationship dynamic, locations, or how you want to enhance the story..." style="min-height:56px;">${escHtml(plot.premise)}</textarea>
            </label>
            <label class="crp-label">Planned Twists &amp; Endgame (Spoilers Encouraged)
                <textarea class="crp-textarea" id="crp-plot-endgame" placeholder="Exact twists, secrets, climax, and ending you want the story to build toward..." style="min-height:48px;">${escHtml(plot.endgame)}</textarea>
            </label>

            <div style="border:1px solid #2b2b34;border-radius:8px;padding:8px 10px;background:#141418;display:flex;flex-direction:column;gap:6px;">
                <div class="crp-row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
                    <span style="font-size:12px;font-weight:700;color:#e5e7eb;">📜 Replay / Enhance from Chat History (.jsonl)</span>
                    <select class="crp-select" id="crp-plot-replay-mode" style="width:auto;padding:3px 7px;font-size:11px;">
                        <option value="enhance" ${plot.replayMode === 'enhance' ? 'selected' : ''}>Replay &amp; Enhance Story</option>
                        <option value="faithful" ${plot.replayMode === 'faithful' ? 'selected' : ''}>Faithful Replay</option>
                        <option value="fresh" ${plot.replayMode === 'fresh' ? 'selected' : ''}>Continuity / Sequel Arc</option>
                    </select>
                </div>
                <div class="crp-row" style="flex-wrap:wrap;gap:6px;align-items:center;">
                    <input type="file" id="crp-plot-jsonl-file" accept=".jsonl,.json,.txt" multiple style="display:none;" />
                    <button type="button" class="crp-btn crp-btn-sm" id="crp-plot-import-jsonl" title="Select 1 or up to 20 .jsonl RP chat files in chronological order">📂 Import .jsonl (1–10+ RPs)</button>
                    ${plot.importedChatDigest ? `<button type="button" class="crp-btn crp-btn-sm" id="crp-plot-append-jsonl" title="Append more .jsonl RP files to your loaded history">+ Add More .jsonl</button>` : ''}
                    <label class="crp-row" style="font-size:11px;cursor:pointer;gap:4px;">
                        <input type="checkbox" id="crp-plot-use-live-chat" ${plot.useLiveChat ? 'checked' : ''} />
                        Use current RP chat
                    </label>
                    ${plot.importedChatDigest ? `<button type="button" class="crp-btn crp-btn-danger crp-btn-sm" id="crp-plot-clear-jsonl">✕ Clear</button>` : ''}
                </div>
                <div id="crp-plot-jsonl-info" style="font-size:11px;color:${plot.importedChatDigest ? '#8bf0b3' : '#9ca3af'};">
                    ${plot.importedChatDigest
                        ? `✓ Loaded ${plot.importedChatFiles?.length > 1 ? `${plot.importedChatFiles.length} RP files · ` : ''}${plot.importedChatCount} msgs${plot.importedChatChapters?.length > 1 ? ` across ${plot.importedChatChapters.length} chapters` : ''} (${escHtml(plot.importedChatLabel || 'chat.jsonl')}) — ready for long-arc replay &amp; interaction enhancement!`
                        : 'Select 1 or multiple SillyTavern / TauriTavern .jsonl RP chats (up to 10+ RPs!) to replay &amp; elevate their interactions into a full long-form arc.'}
                </div>
            </div>

            <div class="crp-row" style="gap:8px;align-items:center;flex-wrap:wrap;">
                <label class="crp-row" style="font-size:12px;gap:6px;">
                    Beats
                    <select class="crp-select" id="crp-plot-count" style="width:auto;padding:4px 8px;font-size:12px;">
                        <option value="auto" ${String(plot.targetBeatCount) === 'auto' ? 'selected' : ''}>Auto-scale from RP history</option>
                        <option value="match" ${String(plot.targetBeatCount) === 'match' ? 'selected' : ''}>Match my beats</option>
                        <option value="6" ${!plot.targetBeatCount || String(plot.targetBeatCount) === '6' ? 'selected' : ''}>6 beats (Short)</option>
                        <option value="8" ${String(plot.targetBeatCount) === '8' ? 'selected' : ''}>8 beats</option>
                        <option value="12" ${String(plot.targetBeatCount) === '12' ? 'selected' : ''}>12 beats (Standard)</option>
                        <option value="16" ${String(plot.targetBeatCount) === '16' ? 'selected' : ''}>16 beats (2 Chapters)</option>
                        <option value="20" ${String(plot.targetBeatCount) === '20' ? 'selected' : ''}>20 beats (2 Chapters)</option>
                        <option value="24" ${String(plot.targetBeatCount) === '24' ? 'selected' : ''}>24 beats (3 Chapters)</option>
                        <option value="30" ${String(plot.targetBeatCount) === '30' ? 'selected' : ''}>30 beats (Long RP)</option>
                        <option value="40" ${String(plot.targetBeatCount) === '40' ? 'selected' : ''}>40 beats (Epic Multi-RP)</option>
                        <option value="50" ${String(plot.targetBeatCount) === '50' ? 'selected' : ''}>50 beats (Saga)</option>
                    </select>
                </label>
                <button type="button" class="crp-btn crp-btn-ig" id="crp-plot-generate" style="flex:1;">✨ AI Structure Plot (Active Preset)</button>
            </div>
        </div>

        <div class="crp-ig-card">
            <div class="crp-ig-card-title">
                <span>📋 Story Beats Timeline (Edit with AI or Manually)</span>
                <span style="font-size:11px;color:#8e8e8e;">${stats.total}/${MAX_PLOT_BEATS} beats</span>
            </div>
            ${stats.total ? `
                <div style="border:1px solid #2b2b34;border-radius:8px;padding:8px;background:#141418;display:flex;flex-direction:column;gap:6px;margin-bottom:6px;">
                    <div style="font-size:11px;font-weight:700;color:#c4b5fd;">🪄 AI Edit or Extend Long Arc (Keeps your progress &amp; preset priority)</div>
                    <div class="crp-row" style="gap:6px;flex-wrap:wrap;">
                        <input class="crp-input" id="crp-plot-ai-edit-input" style="flex:1;min-width:160px;font-size:12px;" placeholder="Edit existing arc OR guide the next 6 beats (e.g. deeper slow-burn banter, clinic trip)..." />
                        <button type="button" class="crp-btn crp-btn-primary crp-btn-sm" id="crp-plot-ai-edit-btn">🪄 AI Edit</button>
                        <button type="button" class="crp-btn crp-btn-sm" id="crp-plot-extend-btn" ${stats.total >= MAX_PLOT_BEATS ? 'disabled' : ''} title="Seamlessly append 6 more continuation beats after Beat #${stats.total}">➕ Extend (+6)</button>
                    </div>
                </div>
            ` : ''}
            <div id="crp-plot-beats-list" class="crp-plot-list"></div>
        </div>
    `;
    main.appendChild(wrap);

    const statusEl = wrap.querySelector('#crp-plot-status');
    let plotPersistTimer = null;
    const persistPlot = async (rerender = false) => {
        if (plotPersistTimer) {
            clearTimeout(plotPersistTimer);
            plotPersistTimer = null;
        }
        ig.plot = normalizePlotData(plot);
        await saveIgData(ig);
        syncExtensionPromptsToChat(ig);
        if (rerender) renderIgApp();
    };
    const schedulePlotPersist = () => {
        if (plotPersistTimer) clearTimeout(plotPersistTimer);
        plotPersistTimer = setTimeout(() => {
            plotPersistTimer = null;
            ig.plot = normalizePlotData(plot);
            saveIgData(ig).then(() => syncExtensionPromptsToChat(ig)).catch(() => {});
        }, 350);
    };

    const bindPlotTextField = (selector, prop) => {
        const el = wrap.querySelector(selector);
        if (!el) return;
        el.addEventListener('input', (e) => {
            plot[prop] = e.target.value;
            schedulePlotPersist();
        });
        el.addEventListener('change', (e) => {
            plot[prop] = e.target.value.trim();
            persistPlot(false);
        });
    };
    bindPlotTextField('#crp-plot-title', 'title');
    bindPlotTextField('#crp-plot-user-beats', 'userBeatsInput');
    bindPlotTextField('#crp-plot-premise', 'premise');
    bindPlotTextField('#crp-plot-endgame', 'endgame');
    wrap.querySelector('#crp-plot-count')?.addEventListener('change', (e) => {
        plot.targetBeatCount = normalizePlotTargetBeatCount(e.target.value);
        persistPlot(false);
    });
    wrap.querySelector('#crp-plot-replay-mode').addEventListener('change', (e) => { plot.replayMode = e.target.value; persistPlot(false); });
    wrap.querySelector('#crp-plot-use-live-chat').addEventListener('change', (e) => { plot.useLiveChat = e.target.checked; persistPlot(false); });
    wrap.querySelector('#crp-plot-inject').addEventListener('change', (e) => { plot.injectToChat = e.target.checked; persistPlot(true); });
    wrap.querySelector('#crp-plot-depth').addEventListener('change', (e) => { plot.injectDepth = Number(e.target.value) || 0; persistPlot(true); });
    wrap.querySelector('#crp-plot-autotrack').addEventListener('change', (e) => { plot.autoTrackProgress = e.target.checked; persistPlot(false); });
    wrap.querySelector('#crp-plot-hide-spoilers')?.addEventListener('change', (e) => {
        settings.plotHideSpoilers = e.target.checked;
        saveSettings();
        syncExtensionPromptsToChat(ig);
        renderIgApp();
    });

    const jsonlFileInput = wrap.querySelector('#crp-plot-jsonl-file');
    let jsonlAppendMode = false;
    wrap.querySelector('#crp-plot-import-jsonl').addEventListener('click', () => {
        jsonlAppendMode = false;
        jsonlFileInput.click();
    });
    wrap.querySelector('#crp-plot-append-jsonl')?.addEventListener('click', () => {
        jsonlAppendMode = true;
        jsonlFileInput.click();
    });
    jsonlFileInput.addEventListener('change', async (e) => {
        const pickedFiles = Array.from(e.target.files || []);
        if (!pickedFiles.length) return;
        try {
            const newEntries = [];
            for (const f of pickedFiles) {
                const rawText = await f.text();
                newEntries.push({ name: f.name, rawText });
            }
            const parsedNew = parseMultipleChatHistoriesJsonl(newEntries, { maxChars: 14000, combinedMaxChars: 16000 });
            if (jsonlAppendMode && Array.isArray(plot.importedChatFiles) && plot.importedChatFiles.length) {
                const mergedFiles = [...plot.importedChatFiles, ...parsedNew.files].slice(0, 20);
                const mergedChapters = [...(Array.isArray(plot.importedChatChapters) ? plot.importedChatChapters : []), ...parsedNew.chapters].slice(0, 24);
                const totalMsgs = mergedFiles.reduce((acc, f) => acc + (Number(f.messageCount) || 0), 0);
                const perPreview = Math.max(550, Math.floor(16000 / Math.max(1, mergedFiles.length)) - 60);
                plot.importedChatFiles = mergedFiles;
                plot.importedChatChapters = mergedChapters;
                plot.importedChatCount = totalMsgs;
                plot.importedChatLabel = `${mergedFiles.length} RP files (${mergedFiles[0].name} … ${mergedFiles[mergedFiles.length - 1].name})`;
                plot.importedChatDigest = mergedFiles.map((f, i) => `=== [RP #${i + 1}: ${f.name} (${f.messageCount} msgs)] ===\n${f.digest.slice(0, perPreview)}`).join('\n\n');
            } else {
                plot.importedChatFiles = parsedNew.files;
                plot.importedChatChapters = parsedNew.chapters;
                plot.importedChatLabel = parsedNew.label;
                plot.importedChatCount = parsedNew.messageCount;
                plot.importedChatDigest = parsedNew.digest;
            }
            if (!plot.replayMode || plot.replayMode === 'fresh') plot.replayMode = 'enhance';
            if ((plot.importedChatFiles.length > 1 || plot.importedChatCount > 60) && String(plot.targetBeatCount || '6') === '6') {
                plot.targetBeatCount = 'auto';
            }
            const recommended = recommendPlotBeatCount({
                messageCount: plot.importedChatCount,
                fileCount: plot.importedChatFiles.length,
            });
            plot.lastSyncSummary = `Loaded ${plot.importedChatFiles.length} RP file${plot.importedChatFiles.length === 1 ? '' : 's'} (${plot.importedChatCount} msgs across ${plot.importedChatChapters.length} chapters — auto-recommended ~${recommended} beats).`;
            await persistPlot(true);
            window.toastr?.success?.(`Loaded ${plot.importedChatFiles.length} RP file(s) · ${plot.importedChatCount} messages`, 'Plot Director');
        } catch (err) {
            statusEl.textContent = `Could not import chat history: ${err?.message || err}`;
            statusEl.className = 'crp-status err';
        } finally {
            jsonlAppendMode = false;
            e.target.value = '';
        }
    });
    wrap.querySelector('#crp-plot-clear-jsonl')?.addEventListener('click', async () => {
        plot.importedChatLabel = '';
        plot.importedChatCount = 0;
        plot.importedChatDigest = '';
        plot.importedChatFiles = [];
        plot.importedChatChapters = [];
        await persistPlot(true);
    });

    wrap.querySelector('#crp-plot-generate').addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        plot.title = wrap.querySelector('#crp-plot-title').value.trim();
        plot.userBeatsInput = wrap.querySelector('#crp-plot-user-beats').value.trim();
        plot.premise = wrap.querySelector('#crp-plot-premise').value.trim();
        plot.endgame = wrap.querySelector('#crp-plot-endgame').value.trim();
        plot.replayMode = wrap.querySelector('#crp-plot-replay-mode').value || 'enhance';
        plot.useLiveChat = Boolean(wrap.querySelector('#crp-plot-use-live-chat')?.checked);
        const useExistingEl = wrap.querySelector('#crp-plot-use-existing');
        const useExistingBeats = useExistingEl ? Boolean(useExistingEl.checked) : false;
        const countRaw = wrap.querySelector('#crp-plot-count').value;
        const beatCount = (countRaw === 'match' || countRaw === 'auto') ? countRaw : (Number(countRaw) || 6);
        plot.targetBeatCount = normalizePlotTargetBeatCount(beatCount);

        let chatDigest = plot.importedChatDigest || '';
        let chatChapters = Array.isArray(plot.importedChatChapters) ? [...plot.importedChatChapters] : [];
        let chatLabel = plot.importedChatLabel || '';
        let totalChatCount = plot.importedChatCount || 0;
        if (plot.useLiveChat) {
            const live = getLiveChatPlotDigest(chatDigest ? 3200 : 8000);
            if (live.digest) {
                chatDigest = chatDigest
                    ? `${chatDigest.slice(0, 6000)}\n\n[CURRENT LIVE RP CHAT (${live.messageCount} msgs)]\n${live.digest}`
                    : live.digest;
                chatChapters.push({
                    label: `Current Live RP Chat (${live.messageCount} msgs)`,
                    messageCount: live.messageCount,
                    digest: live.digest,
                });
                totalChatCount += live.messageCount;
                chatLabel = chatLabel ? `${chatLabel} + Current RP Chat` : `Current RP Chat (${live.messageCount} msgs)`;
            }
        }

        const previewSeeds = parseUserSeedBeats(plot.userBeatsInput, plot.beats, useExistingBeats);
        if (!plot.premise && !previewSeeds.length && !plot.endgame && !chatDigest) {
            statusEl.textContent = 'Write a premise, give at least one beat, or import a .jsonl / chat history first.';
            statusEl.className = 'crp-status err';
            return;
        }
        btn.disabled = true;
        btn.textContent = 'Structuring plot...';
        statusEl.textContent = `Structuring your story arc${previewSeeds.length ? ` around ${previewSeeds.length} given beat${previewSeeds.length === 1 ? '' : 's'}` : ''}${chatDigest ? ' + chat history' : ''} via active preset...`;
        statusEl.className = 'crp-status';
        try {
            const generated = await generatePlotOutlineWithLLM(plot.premise, plot.endgame, beatCount, plot.title, {
                userBeatsText: plot.userBeatsInput,
                existingBeats: plot.beats,
                useExistingBeats,
                matchUserBeatsCount: countRaw === 'match',
                autoScaleCount: countRaw === 'auto',
                chatHistoryDigest: chatDigest,
                chatHistoryChapters: chatChapters,
                chatHistoryLabel: chatLabel,
                importedChatCount: totalChatCount,
                importedFileCount: plot.importedChatFiles?.length || (chatDigest ? 1 : 0),
                replayMode: plot.replayMode,
                onProgress: ({ batchIndex, totalBatches, beatsSoFar, targetCount }) => {
                    if (totalBatches > 1) {
                        btn.textContent = `Chapter ${batchIndex}/${totalBatches}...`;
                        statusEl.textContent = `Structuring long arc — Chapter ${batchIndex}/${totalBatches} (${beatsSoFar}/${targetCount} beats built so far)...`;
                    }
                },
            });
            plot.title = generated.title || plot.title;
            plot.beats = generated.beats;
            const summaryBits = [`Structured ${generated.beats.length} beats${generated.batchesRun > 1 ? ` across ${generated.batchesRun} chapters` : ''}`];
            if (generated.usedSeedBeatsCount) summaryBits.push(`using all ${generated.usedSeedBeatsCount} of your beats`);
            if (generated.usedChatHistory) summaryBits.push(`from ${chatLabel || 'chat history'} (${plot.replayMode})`);
            plot.lastSyncSummary = `${summaryBits.join(' ')} — synced to RP chat! Edit or extend below.`;
            await persistPlot(true);
            window.toastr?.success?.(`Plot structured (${generated.beats.length} beats)!`, 'Plot Director');
        } catch (err) {
            statusEl.textContent = `Plot generation failed: ${err?.message || err}`;
            statusEl.className = 'crp-status err';
        } finally {
            btn.disabled = false;
            btn.textContent = '✨ AI Structure Plot (Active Preset)';
        }
    });

    wrap.querySelector('#crp-plot-ai-edit-btn')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const inputEl = wrap.querySelector('#crp-plot-ai-edit-input');
        const instruction = inputEl?.value?.trim() || '';
        if (!instruction) {
            statusEl.textContent = 'Type what you want the AI to change in your plot first.';
            statusEl.className = 'crp-status err';
            return;
        }
        btn.disabled = true;
        btn.textContent = 'Editing...';
        statusEl.textContent = 'Refining your entire plot arc via active preset...';
        statusEl.className = 'crp-status';
        try {
            const refined = await refinePlotWithLLM(plot, instruction);
            plot.title = refined.title || plot.title;
            plot.beats = refined.beats;
            plot.lastSyncSummary = `AI edited plot (${refined.beats.length} beats) — progress preserved & synced to RP chat.`;
            await persistPlot(true);
            window.toastr?.success?.('Plot updated with AI!', 'Plot Director');
        } catch (err) {
            statusEl.textContent = `AI plot edit failed: ${err?.message || err}`;
            statusEl.className = 'crp-status err';
        } finally {
            btn.disabled = false;
            btn.textContent = '🪄 AI Edit';
        }
    });

    wrap.querySelector('#crp-plot-extend-btn')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const inputEl = wrap.querySelector('#crp-plot-ai-edit-input');
        const direction = inputEl?.value?.trim() || '';
        btn.disabled = true;
        btn.textContent = 'Extending...';
        statusEl.textContent = `Generating 6 new continuation beats after Beat #${plot.beats.length}...`;
        statusEl.className = 'crp-status';
        try {
            const extRes = await extendPlotArcWithLLM(plot, 6, direction);
            plot.beats = extRes.beats;
            plot.lastSyncSummary = `Extended arc with +${extRes.addedBeats.length} beats (now ${extRes.beats.length} total) — synced to RP chat.`;
            await persistPlot(true);
            window.toastr?.success?.(`Added +${extRes.addedBeats.length} beats (total ${extRes.beats.length})!`, 'Plot Director');
        } catch (err) {
            statusEl.textContent = `Extend arc failed: ${err?.message || err}`;
            statusEl.className = 'crp-status err';
        } finally {
            btn.disabled = false;
            btn.textContent = '➕ Extend (+6)';
        }
    });

    wrap.querySelector('#crp-plot-scan').addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        btn.textContent = '📡 Scanning...';
        statusEl.textContent = 'Evaluating recent RP chat against your active plot beat...';
        statusEl.className = 'crp-status';
        try {
            const res = await evaluatePlotProgressFromChat(plot);
            ig.plot = res.plot;
            await saveIgData(ig);
            syncExtensionPromptsToChat(ig);
            renderIgApp();
            window.toastr?.success?.(res.message, 'Plot Director');
        } catch (err) {
            statusEl.textContent = `Progress scan failed: ${err?.message || err}`;
            statusEl.className = 'crp-status err';
        } finally {
            btn.disabled = false;
            btn.textContent = '📡 Scan Chat & Update Progress';
        }
    });

    wrap.querySelector('#crp-plot-add-beat').addEventListener('click', async () => {
        const nextIdx = plot.beats.length + 1;
        const hasActive = plot.beats.some((b) => b.status === 'active');
        plot.beats.push({
            id: uid('beat'),
            act: nextIdx <= 2 ? 'Act 1' : nextIdx <= 4 ? 'Act 2' : 'Act 3',
            title: `Beat ${nextIdx}`,
            goal: '',
            twist: '',
            trigger: '',
            status: hasActive ? 'pending' : 'active',
            progress: hasActive ? 0 : 10,
            notes: '',
        });
        await persistPlot(true);
    });

    wrap.querySelector('#crp-plot-clear').addEventListener('click', async () => {
        ig.plot = defaultPlotData();
        await saveIgData(ig);
        syncExtensionPromptsToChat(ig);
        renderIgApp();
        window.toastr?.info?.('Cleared plot arc and removed RP chat plot injection.', 'Plot Director');
    });

    const listEl = wrap.querySelector('#crp-plot-beats-list');
    if (!plot.beats.length) {
        listEl.innerHTML = `<div style="font-size:12px;color:#8e8e8e;padding:6px 0;">Your structured beats will appear here with per-beat progress bars, twists, triggers, manual editors, and 1-click AI editing.</div>`;
    } else {
        plot.beats.forEach((beat, idx) => {
            const card = document.createElement('div');
            card.className = `crp-plot-beat is-${beat.status}`;
            card.innerHTML = `
                <div class="crp-plot-beat-head">
                    <div class="crp-row" style="gap:6px;align-items:center;flex:1;min-width:0;">
                        <span class="crp-plot-num">#${idx + 1}</span>
                        <input class="crp-input crp-plot-act-in" data-field="act" value="${escHtml(beat.act)}" placeholder="Act 1" />
                        <input class="crp-input crp-plot-title-in" data-field="title" value="${escHtml(beat.title)}" placeholder="Beat title" />
                    </div>
                    <span class="crp-plot-status-tag is-${beat.status}">${beat.status.toUpperCase()} · ${beat.progress}%</span>
                </div>
                <div class="crp-plot-bar-track sm">
                    <div class="crp-plot-bar-fill" style="width:${beat.progress}%;"></div>
                </div>
                <div class="crp-row" style="gap:8px;align-items:center;">
                    <input type="range" min="0" max="100" step="5" value="${beat.progress}" class="crp-plot-slider" data-field="progress" style="flex:1;" />
                    <span class="crp-plot-prog-val" style="font-size:11px;min-width:32px;text-align:right;color:#d4d4d4;">${beat.progress}%</span>
                </div>
                <label class="crp-label" style="font-size:11px;">Scene Goal
                    <textarea class="crp-textarea" data-field="goal" style="min-height:42px;font-size:12px;" placeholder="What needs to happen in this beat...">${escHtml(beat.goal)}</textarea>
                </label>
                <label class="crp-label" style="font-size:11px;">✨ Interaction &amp; Chemistry Upgrade (how the live scene plays out)
                    <input class="crp-input" data-field="interaction" style="font-size:11px;" value="${escHtml(beat.interaction || '')}" placeholder="e.g. Slow-burn teasing, guarded eye contact, unspoken jealousy, playful push-pull..." />
                </label>
                <div class="crp-row" style="gap:6px;">
                    <label class="crp-label" style="flex:1;font-size:11px;">Spoiler / Twist
                        <input class="crp-input" data-field="twist" style="font-size:11px;" value="${escHtml(beat.twist)}" placeholder="Hidden twist / secret" />
                    </label>
                    <label class="crp-label" style="flex:1;font-size:11px;">Completion Trigger
                        <input class="crp-input" data-field="trigger" style="font-size:11px;" value="${escHtml(beat.trigger)}" placeholder="Cue that finishes beat" />
                    </label>
                </div>
                <label class="crp-label" style="font-size:11px;">Progress Notes / What Happened
                    <input class="crp-input" data-field="notes" style="font-size:11px;" value="${escHtml(beat.notes)}" placeholder="Auto-filled by chat scan or your own notes" />
                </label>
                <div class="crp-plot-beat-ai-box" style="display:none;border:1px solid #35304a;border-radius:6px;padding:6px;background:#161420;gap:5px;flex-direction:column;">
                    <div style="font-size:11px;color:#c4b5fd;font-weight:600;">✨ AI Edit Beat #${idx + 1}</div>
                    <div class="crp-row" style="gap:5px;">
                        <input class="crp-input crp-plot-beat-ai-in" style="flex:1;font-size:11px;" placeholder="e.g. Make this scene more intense / add a secret phone call twist..." />
                        <button type="button" class="crp-btn crp-btn-primary crp-btn-sm" data-act="ai-apply">Apply</button>
                    </div>
                </div>
                <div class="crp-row" style="gap:5px;flex-wrap:wrap;justify-content:space-between;">
                    <div class="crp-row" style="gap:5px;flex-wrap:wrap;">
                        ${beat.status !== 'active' ? `<button type="button" class="crp-btn crp-btn-sm" data-act="activate">▶ Set Active</button>` : ''}
                        ${beat.status !== 'done' ? `<button type="button" class="crp-btn crp-btn-primary crp-btn-sm" data-act="done">✓ Mark Done</button>` : `<button type="button" class="crp-btn crp-btn-sm" data-act="reopen">↺ Reopen</button>`}
                        <button type="button" class="crp-btn crp-btn-sm" data-act="ai-toggle" title="Rewrite this beat with AI">✨ AI Edit</button>
                    </div>
                    <div class="crp-row" style="gap:4px;">
                        <button type="button" class="crp-btn crp-btn-sm" data-act="up" ${idx === 0 ? 'disabled' : ''} title="Move up">↑</button>
                        <button type="button" class="crp-btn crp-btn-sm" data-act="down" ${idx === plot.beats.length - 1 ? 'disabled' : ''} title="Move down">↓</button>
                        <button type="button" class="crp-btn crp-btn-danger crp-btn-sm" data-act="del" title="Delete beat">✕</button>
                    </div>
                </div>
            `;

            card.querySelectorAll('[data-field]').forEach((el) => {
                const field = el.dataset.field;
                if (field === 'progress') {
                    el.addEventListener('input', (ev) => {
                        const v = Math.max(0, Math.min(100, Number(ev.target.value) || 0));
                        card.querySelector('.crp-plot-prog-val').textContent = `${v}%`;
                        card.querySelector('.crp-plot-bar-fill').style.width = `${v}%`;
                    });
                    el.addEventListener('change', async (ev) => {
                        const v = Math.max(0, Math.min(100, Number(ev.target.value) || 0));
                        beat.progress = v;
                        if (v >= 100) markPlotBeatDone(plot, beat.id);
                        else if (v > 0) setPlotBeatActive(plot, beat.id);
                        else beat.status = 'pending';
                        await persistPlot(true);
                    });
                } else {
                    el.addEventListener('input', (ev) => {
                        beat[field] = ev.target.value;
                        schedulePlotPersist();
                    });
                    el.addEventListener('change', async (ev) => {
                        beat[field] = ev.target.value.trim();
                        await persistPlot(false);
                    });
                }
            });

            const aiBox = card.querySelector('.crp-plot-beat-ai-box');
            const aiIn = card.querySelector('.crp-plot-beat-ai-in');
            card.querySelector('[data-act="ai-toggle"]')?.addEventListener('click', () => {
                const open = aiBox.style.display === 'flex';
                aiBox.style.display = open ? 'none' : 'flex';
                if (!open) aiIn?.focus();
            });
            card.querySelector('[data-act="ai-apply"]')?.addEventListener('click', async (ev) => {
                const applyBtn = ev.currentTarget;
                const instr = aiIn?.value?.trim() || '';
                if (!instr) {
                    statusEl.textContent = `Type an edit instruction for Beat #${idx + 1} first.`;
                    statusEl.className = 'crp-status err';
                    return;
                }
                applyBtn.disabled = true;
                applyBtn.textContent = 'Editing...';
                statusEl.textContent = `Rewriting Beat #${idx + 1} with AI (Active Preset Priority)...`;
                statusEl.className = 'crp-status';
                try {
                    const revised = await refineSinglePlotBeatWithLLM(plot, idx, instr);
                    plot.beats[idx] = revised;
                    plot.lastSyncSummary = `AI updated Beat #${idx + 1} ("${revised.title}") — synced to RP chat.`;
                    await persistPlot(true);
                    window.toastr?.success?.(`Updated Beat #${idx + 1}!`, 'Plot Director');
                } catch (err) {
                    statusEl.textContent = `Beat AI edit failed: ${err?.message || err}`;
                    statusEl.className = 'crp-status err';
                } finally {
                    applyBtn.disabled = false;
                    applyBtn.textContent = 'Apply';
                }
            });

            card.querySelector('[data-act="activate"]')?.addEventListener('click', async () => {
                setPlotBeatActive(plot, beat.id);
                await persistPlot(true);
            });
            card.querySelector('[data-act="done"]')?.addEventListener('click', async () => {
                markPlotBeatDone(plot, beat.id);
                await persistPlot(true);
            });
            card.querySelector('[data-act="reopen"]')?.addEventListener('click', async () => {
                beat.status = 'pending';
                beat.progress = 0;
                await persistPlot(true);
            });
            card.querySelector('[data-act="up"]')?.addEventListener('click', async () => {
                if (idx <= 0) return;
                [plot.beats[idx - 1], plot.beats[idx]] = [plot.beats[idx], plot.beats[idx - 1]];
                await persistPlot(true);
            });
            card.querySelector('[data-act="down"]')?.addEventListener('click', async () => {
                if (idx >= plot.beats.length - 1) return;
                [plot.beats[idx + 1], plot.beats[idx]] = [plot.beats[idx], plot.beats[idx + 1]];
                await persistPlot(true);
            });
            card.querySelector('[data-act="del"]')?.addEventListener('click', async () => {
                const wasActive = beat.status === 'active';
                plot.beats = plot.beats.filter((b) => b.id !== beat.id);
                if (wasActive && plot.beats.length && !plot.beats.some((b) => b.status === 'active')) {
                    const nextPromote = plot.beats.find((b) => b.status === 'pending') || plot.beats.find((b) => b.status !== 'done');
                    if (nextPromote) setPlotBeatActive(plot, nextPromote.id);
                }
                await persistPlot(true);
            });

            listEl.appendChild(card);
        });
    }
}

function renderSettingsTab(main, ig, settings) {
    const wrap = document.createElement('div');
    wrap.className = 'crp-ig-studio';
    wrap.innerHTML = `
        <div class="crp-ig-card">
            <div class="crp-ig-card-title"><span>ComfyUI Connection</span></div>
            <label class="crp-label">ComfyUI URL (Colab trycloudflare or local 127.0.0.1:8188)
                <input class="crp-input" id="crp-ig-s-url" placeholder="https://your-tunnel.trycloudflare.com" value="${escHtml(settings.comfyUrl)}" />
            </label>
            <div class="crp-row">
                <button type="button" class="crp-btn crp-btn-sm" id="crp-ig-s-test">Test Connection</button>
                <span id="crp-ig-s-test-out" style="font-size:11px;color:#a8a8a8;"></span>
            </div>
            <div class="crp-row">
                <label class="crp-label" style="flex:1;">Steps (Turbo)
                    <input class="crp-input" id="crp-ig-s-steps" type="number" min="1" max="50" value="${resolveGenerationSteps(settings)}" />
                </label>
                <label class="crp-label" style="flex:1;">Resolution
                    <input class="crp-input" id="crp-ig-s-res" type="number" min="512" max="1536" step="32" value="${Number(settings.resolution) || 1024}" />
                </label>
            </div>
        </div>

        <div class="crp-ig-card">
            <div class="crp-ig-card-title">
                <span>🔌 Per-Subsystem Connection Profiles (Token Cache Lock)</span>
                <button type="button" class="crp-btn crp-btn-sm" id="crp-ig-prof-refresh" title="Reload profiles &amp; Model Targets from TauriTavern">↻ Refresh</button>
            </div>
            <div style="font-size:11px;color:#a8a8a8;line-height:1.45;">
                Bind each background subsystem to its own TauriTavern Connection Profile or Model Target so main RP chat keeps a warm KV/prompt cache while side tasks run on lighter or dedicated models without ever switching your active profile.
            </div>
            <div class="crp-subsys-list" id="crp-ig-subsys-list"></div>
        </div>

        <div class="crp-ig-card">
            <div class="crp-ig-card-title"><span>Autonomous Instagram (While Chatting)</span></div>
            <label class="crp-row" style="font-size:13px;cursor:pointer;">
                <input type="checkbox" id="crp-ig-s-autopost" ${settings.autoPostEnabled ? 'checked' : ''} />
                Let her create Stories / Posts automatically while chatting
            </label>
            <div class="crp-row">
                <label class="crp-label" style="flex:1;">Frequency
                    <select class="crp-select" id="crp-ig-s-every">
                        <option value="2" ${settings.autoPostEvery == 2 ? 'selected' : ''}>Every 2 replies</option>
                        <option value="4" ${settings.autoPostEvery == 4 ? 'selected' : ''}>Every 4 replies</option>
                        <option value="6" ${settings.autoPostEvery == 6 ? 'selected' : ''}>Every 6 replies</option>
                        <option value="10" ${settings.autoPostEvery == 10 ? 'selected' : ''}>Every 10 replies</option>
                    </select>
                </label>
                <label class="crp-label" style="flex:1;">When generated
                    <select class="crp-select" id="crp-ig-s-behav">
                        <option value="draft" ${settings.autoPostBehavior === 'draft' ? 'selected' : ''}>Save as Draft (I approve)</option>
                        <option value="publish_story" ${settings.autoPostBehavior === 'publish_story' ? 'selected' : ''}>Auto-publish to Story</option>
                        <option value="publish_post" ${settings.autoPostBehavior === 'publish_post' ? 'selected' : ''}>Auto-publish to Posts</option>
                    </select>
                </label>
            </div>
            <label class="crp-row" style="font-size:13px;cursor:pointer;">
                <input type="checkbox" id="crp-ig-s-autostatus" ${settings.autoStatusEnabled ? 'checked' : ''} />
                Auto-update her Status Note bubble from chat mood
            </label>
            <label class="crp-row" style="font-size:13px;cursor:pointer;">
                <input type="checkbox" id="crp-ig-s-autoreply" ${settings.autoReplyComments ? 'checked' : ''} />
                She replies automatically when you comment on a post
            </label>
            <label class="crp-row" style="font-size:13px;cursor:pointer;">
                <input type="checkbox" id="crp-ig-s-usepreset" ${settings.useActivePreset !== false ? 'checked' : ''} />
                Run AI prompts through active Chat Completion preset
            </label>
            <label class="crp-label">Preset Routing Mode
                <select class="crp-select" id="crp-ig-s-routing">
                    <option value="native_first" ${settings.presetRoutingMode !== 'raw_first' ? 'selected' : ''}>Native Active Preset Pipeline first (Recommended for TauriTavern)</option>
                    <option value="raw_first" ${settings.presetRoutingMode === 'raw_first' ? 'selected' : ''}>Raw Preset Sandwich first (Advanced fallback)</option>
                </select>
            </label>
            <label class="crp-row" style="font-size:13px;cursor:pointer;">
                <input type="checkbox" id="crp-ig-s-uncensored" ${settings.uncensoredMode !== false ? 'checked' : ''} />
                Enforce full active preset post-history &amp; prefill
            </label>
            <label class="crp-row" style="font-size:13px;cursor:pointer;">
                <input type="checkbox" id="crp-ig-s-face-freeze" ${settings.strictFaceFreeze !== false ? 'checked' : ''} />
                🔒 Permanent Double-Down Face Lock (never change face or facial expression in prompts or ComfyUI flow)
            </label>
            <label class="crp-row" style="font-size:13px;cursor:pointer;">
                <input type="checkbox" id="crp-ig-s-vision" ${settings.useVisionCaptioning !== false ? 'checked' : ''} />
                👁️ Gemma 4 Vision Image Captioning (inspect photos directly for realistic captions, comments &amp; replies)
            </label>
            <div class="crp-vision-guide">
                <div style="font-weight:700;color:#9ee8be;font-size:11px;margin-bottom:3px;">How to use Gemma 4 Vision (3 quick steps):</div>
                <div style="font-size:11px;color:#cfcfcf;line-height:1.45;">
                    1. In TauriTavern's Chat Completion settings, enable <b>"Send inline images"</b> (and if running Gemma 4 locally in llama.cpp/Ollama/LM Studio, make sure the vision projector <code>mmproj</code> is loaded).<br/>
                    2. Upload a photo via <b>📤 Upload</b> (for ${escHtml(ig.profile.displayName)} or You) — Vision auto-scans the photo and shows a green <b>👁️ Gemma 4 Vision sees</b> box.<br/>
                    3. On any Feed post, tap <b>👁️ Vision Scan</b> to inspect the pixels anytime — captions, comments &amp; replies automatically react to what Vision saw!
                </div>
                <div class="crp-row" style="margin-top:6px;align-items:center;">
                    <button type="button" class="crp-btn crp-btn-sm crp-btn-primary" id="crp-ig-s-vision-quick-test">👁️ Test Vision Now</button>
                    <button type="button" class="crp-btn crp-btn-sm" id="crp-ig-s-vision-reset" title="Reset Vision inspection prompt to default">Reset Prompt</button>
                    <span id="crp-ig-s-vision-quick-out" style="font-size:11px;color:#9aa3b2;"></span>
                </div>
                <label class="crp-label" style="margin-top:6px;">Vision Inspection Prompt (customize how thoroughly Gemma 4 describes body, outfit fit &amp; scene)
                    <textarea class="crp-textarea" id="crp-ig-s-vision-prompt" style="min-height:76px;margin-top:4px;font-size:11px;">${escHtml(settings.visionPrompt || DEFAULT_VISION_INSPECT_PROMPT)}</textarea>
                </label>
            </div>
            <div class="crp-preset-box" id="crp-ig-preset-diag"></div>
        </div>

        <div class="crp-ig-card">
            <div class="crp-ig-card-title"><span>📱 Live Smartphone &amp; Immersiveness</span></div>
            <label class="crp-row" style="font-size:13px;cursor:pointer;">
                <input type="checkbox" id="crp-ig-s-phone-pill" ${settings.showFloatingPhonePill !== false ? 'checked' : ''} />
                Show floating Phone Pulse pill (unread count &amp; Plot %, auto-hides when Phone is open)
            </label>
            <label class="crp-row" style="font-size:13px;cursor:pointer;">
                <input type="checkbox" id="crp-ig-s-phone-aware" ${settings.injectPhoneAwareness !== false ? 'checked' : ''} />
                Inject compact Cross-App Phone Awareness into RP chat (Depth 2, KV-cache friendly)
            </label>
            <label class="crp-row" style="font-size:13px;cursor:pointer;">
                <input type="checkbox" id="crp-ig-s-wa-autoreply" ${settings.waAutoReplyDm !== false ? 'checked' : ''} />
                CharWA DM auto-reply with live typing... bubble when You send a message
            </label>
            <label class="crp-row" style="font-size:13px;cursor:pointer;">
                <input type="checkbox" id="crp-ig-s-wa-websearch" ${settings.waWebSearchEnabled !== false ? 'checked' : ''} />
                Enable WhatsApp Web Find (search web/Google links &amp; photos for lively group small talk)
            </label>
        </div>

        <div class="crp-ig-card">
            <div class="crp-ig-card-title">
                <span>⚡ Token Economy, Anti-Spoiler &amp; API Cost Estimator</span>
                <button type="button" class="crp-btn crp-btn-sm" id="crp-ig-token-reset" title="Reset session token usage counters">↺ Reset</button>
            </div>
            <label class="crp-label">Token Economy Mode (deduplicates prompts &amp; optimizes KV cache)
                <select class="crp-select" id="crp-ig-s-token-mode">
                    <option value="ultra_lean" ${settings.tokenEconomyMode === 'ultra_lean' ? 'selected' : ''}>Ultra-Lean (~60% fewer tokens · fastest &amp; cheapest)</option>
                    <option value="balanced" ${!settings.tokenEconomyMode || settings.tokenEconomyMode === 'balanced' ? 'selected' : ''}>Balanced (Recommended · crisp memory + KV cache)</option>
                    <option value="full" ${settings.tokenEconomyMode === 'full' ? 'selected' : ''}>Full Context (maximum chat &amp; lorebook depth)</option>
                </select>
            </label>
            <label class="crp-row" style="font-size:13px;cursor:pointer;">
                <input type="checkbox" id="crp-ig-s-hide-spoilers" ${settings.plotHideSpoilers !== false ? 'checked' : ''} />
                Hide future Plot spoilers &amp; spoiler-tagged lorebook entries from RP &amp; social apps (prevents premature twists &amp; irrelevant user-character mentions)
            </label>
            <div class="crp-row" style="gap:8px;flex-wrap:wrap;align-items:center;">
                <label class="crp-row" style="font-size:13px;cursor:pointer;flex:1;min-width:200px;">
                    <input type="checkbox" id="crp-ig-s-smart-routing" ${settings.smartContextRouting !== false ? 'checked' : ''} />
                    Smart Selective Context Recall (only inject relevant Lorebook &amp; Phone items; 0t on casual turns)
                </label>
                <label class="crp-row" style="font-size:11.5px;color:#a8a8a8;gap:5px;">
                    Scan
                    <select class="crp-select" id="crp-ig-s-scan-depth" style="width:auto;padding:3px 7px;font-size:11.5px;">
                        ${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${(Number(settings.smartRecallScanDepth) || 3) === n ? 'selected' : ''}>${n} turns</option>`).join('')}
                    </select>
                </label>
            </div>
            <label class="crp-label">API Pricing Model (estimates your session &amp; Main RP reply cost)
                <select class="crp-select" id="crp-ig-s-pricing-preset">
                    ${API_PRICING_PRESETS.map((p) => `<option value="${escHtml(p.id)}" ${(settings.apiPricingPreset || 'gemini_2_5_flash') === p.id ? 'selected' : ''}>${escHtml(p.label)}</option>`).join('')}
                </select>
            </label>
            <div class="crp-cost-rates-row" id="crp-ig-custom-rates">
                <label class="crp-label" style="flex:1;">Input $/1M
                    <input type="number" step="0.01" min="0" class="crp-input" id="crp-ig-s-rate-in" value="${escHtml(getActivePricingRates(settings).inputPer1M)}" />
                </label>
                <label class="crp-label" style="flex:1;">Cached $/1M
                    <input type="number" step="0.005" min="0" class="crp-input" id="crp-ig-s-rate-cached" value="${escHtml(getActivePricingRates(settings).cachedPer1M)}" />
                </label>
                <label class="crp-label" style="flex:1;">Output $/1M
                    <input type="number" step="0.01" min="0" class="crp-input" id="crp-ig-s-rate-out" value="${escHtml(getActivePricingRates(settings).outputPer1M)}" />
                </label>
            </div>
            <div class="crp-token-stats-bar" id="crp-ig-token-stats"></div>
            <div class="crp-cost-estimate-box" id="crp-ig-rp-cost-box"></div>
        </div>

        <div class="crp-ig-card">
            <div class="crp-ig-card-title">
                <span>✍️ Natural Gemma 4 Prose &amp; IG Voice Pack</span>
                <button type="button" class="crp-btn crp-btn-sm" id="crp-ig-s-copy-prose" title="Copy the Roleplay Prose Prompt to paste into your TauriTavern preset">📋 Copy RP Prompt</button>
            </div>
            <label class="crp-row" style="font-size:13px;cursor:pointer;">
                <input type="checkbox" id="crp-ig-s-prose" ${settings.useNaturalProse !== false ? 'checked' : ''} />
                Enable Natural Human Voice for IG comments, replies &amp; captions (Preset Priority)
            </label>
            <label class="crp-row" style="font-size:13px;cursor:pointer;">
                <input type="checkbox" id="crp-ig-s-prose-chat" ${settings.injectProseToChat !== false ? 'checked' : ''} />
                Also inject Natural RP Prose prompt into live TauriTavern RP chat (Depth 1, Preset Priority)
            </label>
            <label class="crp-label">Roleplay Prose Prompt (fixes robotic/melodramatic Gemma 4 RP prose)
                <textarea class="crp-textarea" id="crp-ig-s-prose-text" style="min-height:92px;margin-top:4px;font-size:11px;">${escHtml(settings.prosePrompt || DEFAULT_NATURAL_PROSE_PROMPT)}</textarea>
            </label>
            <label class="crp-label">Realistic Instagram Comment &amp; Reply Voice Prompt
                <textarea class="crp-textarea" id="crp-ig-s-igvoice-text" style="min-height:84px;margin-top:4px;font-size:11px;">${escHtml(settings.igCommentStylePrompt || DEFAULT_IG_COMMENT_STYLE_PROMPT)}</textarea>
            </label>
            <div class="crp-row" style="justify-content:space-between;align-items:center;">
                <span style="font-size:11px;color:#8e8e8e;">Always defers to your active TauriTavern preset first.</span>
                <button type="button" class="crp-btn crp-btn-sm" id="crp-ig-s-reset-prose">↺ Reset Defaults</button>
            </div>
        </div>

        <div class="crp-ig-card">
            <div class="crp-ig-card-title"><span>Extension Design &amp; Prompt Guide</span></div>
            <label class="crp-label">Custom Prompt Guide (applies to Chat Images, IG Studio, Captions, Bios &amp; Comments)
                <textarea class="crp-textarea" id="crp-ig-s-guide" placeholder="e.g. Candid natural iPhone photography, warm golden lighting, cozy Kuala Lumpur streetwear aesthetic, witty Manglish banter..." style="min-height:80px;margin-top:4px;">${escHtml(settings.customPromptGuide || '')}</textarea>
            </label>
            <div style="font-size:11px;color:#8e8e8e;">Guides visual design, lighting, framing, outfits, and comment/caption tone across the extension. Face, expression, glasses, hair, and reference identity remain permanently locked.</div>
        </div>

        <div class="crp-ig-card">
            <div class="crp-ig-card-title"><span>Maintenance</span></div>
            <div class="crp-row">
                <button type="button" class="crp-btn crp-btn-sm" id="crp-ig-s-reset-edits">Reset Lasso/Crop Edits</button>
                <button type="button" class="crp-btn crp-btn-danger crp-btn-sm" id="crp-ig-s-clear-drafts">Clear Drafts</button>
                <button type="button" class="crp-btn crp-btn-danger crp-btn-sm" id="crp-ig-s-clear-all">Clear Posts & Stories</button>
            </div>
            <div style="font-size:11px;color:#8e8e8e;">Note: Clearing Posts/Stories never deletes your saved Reference Photo Library.</div>
        </div>
    `;
    main.appendChild(wrap);

    const SUBSYSTEM_DEFS = [
        { key: 'plotDirector', label: 'Plot Director', desc: 'Story arc structuring & silent beat progress' },
        { key: 'imagePrompt', label: 'ComfyUI Image Prompt', desc: 'Flux/Comfy scene prompts & multi-ref ideas' },
        { key: 'charGram', label: 'CharGram Social', desc: 'Captions, IG comments, replies & status notes' },
        { key: 'whatsapp', label: 'WhatsApp (CharWA)', desc: 'DMs, group chats & history backfills' },
        { key: 'vision', label: 'Vision Inspector', desc: 'Reference & photo pixel inspection' },
    ];

    const renderSubsysProfiles = () => {
        const listEl = wrap.querySelector('#crp-ig-subsys-list');
        if (!listEl) return;
        const ctx = getCtx();
        const available = listAvailableConnectionProfiles(ctx);
        if (!settings.connectionProfiles || typeof settings.connectionProfiles !== 'object') {
            settings.connectionProfiles = { ...DEFAULT_SETTINGS.connectionProfiles };
        }
        listEl.innerHTML = '';
        SUBSYSTEM_DEFS.forEach(({ key, label, desc }) => {
            const boundId = String(settings.connectionProfiles[key] || '');
            const resolved = boundId ? resolveSubsystemProfile(ctx, settings, key) : null;
            const runInfo = state.lastSubsystemRuns?.[key] || null;
            const row = document.createElement('div');
            row.className = 'crp-subsys-row';

            const optionsHtml = [
                `<option value="">Follow Active TauriTavern Profile</option>`,
                ...available.map((p) => {
                    const kindTag = p.kind === 'modelTarget' ? 'Target' : 'Profile';
                    const modelLabel = p.model ? ` · ${p.model}` : (p.api ? ` · ${p.api}` : '');
                    const sel = boundId && (boundId === p.id || boundId === p.name) ? 'selected' : '';
                    return `<option value="${escHtml(p.id)}" ${sel}>${escHtml(`${p.name} (${kindTag}${modelLabel})`)}</option>`;
                }),
            ].join('');

            const isMissing = Boolean(boundId && resolved?.mode !== 'dedicated' && boundId !== resolved?.selectedId);
            const missingNotice = isMissing
                ? `<div class="crp-subsys-meta" style="color:#f5b971;">⚠ Bound profile "${escHtml(boundId)}" not found — falling back to Active Profile.</div>`
                : '';
            const fallbackNotice = (!runInfo?.error && runInfo?.errorNote)
                ? `<div class="crp-subsys-meta" style="color:#f5b971;">Fallback note: ${escHtml(runInfo.errorNote)}</div>`
                : '';
            let runBadge = `<span class="crp-subsys-badge">Idle</span>`;
            if (runInfo) {
                if (runInfo.error) {
                    runBadge = `<span class="crp-subsys-badge err" title="${escHtml(runInfo.error)}">Error: ${escHtml(runInfo.error.slice(0, 46))}</span>`;
                } else {
                    const cachedPart = runInfo.cachedTokens > 0 ? ` · cached ${runInfo.cachedTokens}t` : '';
                    const modelPart = runInfo.model ? ` (${runInfo.model})` : '';
                    runBadge = `<span class="crp-subsys-badge ok" title="${escHtml(runInfo.errorNote || '')}">${escHtml(`${runInfo.profileName || 'Active'}${modelPart} · ${runInfo.path}${cachedPart}`)}</span>`;
                }
            }

            row.innerHTML = `
                <div class="crp-subsys-head">
                    <div>
                        <div class="crp-subsys-title">${escHtml(label)}</div>
                        <div class="crp-subsys-desc">${escHtml(desc)}</div>
                    </div>
                    ${runBadge}
                </div>
                <div class="crp-row" style="gap:6px;align-items:center;">
                    <select class="crp-select" id="crp-ig-prof-${key}" style="flex:1;font-size:11px;padding:5px 8px;">${optionsHtml}</select>
                    <button type="button" class="crp-btn crp-btn-sm" id="crp-ig-prof-test-${key}">Test</button>
                </div>
                ${missingNotice}
                ${fallbackNotice}
                <div class="crp-subsys-meta" id="crp-ig-prof-out-${key}"></div>
            `;

            row.querySelector(`#crp-ig-prof-${key}`)?.addEventListener('change', (e) => {
                settings.connectionProfiles[key] = String(e.target.value || '');
                saveSettings();
                renderSubsysProfiles();
            });

            row.querySelector(`#crp-ig-prof-test-${key}`)?.addEventListener('click', async (ev) => {
                const btn = ev.currentTarget;
                const outEl = row.querySelector(`#crp-ig-prof-out-${key}`);
                btn.disabled = true;
                if (outEl) { outEl.textContent = `Testing ${label} route...`; outEl.style.color = '#a8a8a8'; }
                try {
                    const reply = key === 'vision'
                        ? await callLLM(
                            '[VISION DIAGNOSTIC] Look ONLY at the attached image pixels and answer in ONE short sentence immediately (no reasoning). If no image is attached or visible to you, reply ONLY with: NO_IMAGE_VISIBLE',
                            'What background color is the square in this image, and what single digit is drawn in the center?',
                            80,
                            {
                                subsystem: 'vision',
                                preferPresetSandwich: true,
                                strictJson: false,
                                includeRecentChat: false,
                                imageDataUrl: createVisionDiagnosticImageDataUrl(),
                                requireVision: true,
                                fastVision: true,
                                visionTimeoutMs: 30000,
                            },
                        )
                        : await callLLM(
                            `You are running a quick subsystem health check for ${label}. Reply in one short natural sentence (max 14 words).`,
                            'Confirm your connection and readiness in one short line.',
                            80,
                            {
                                subsystem: key,
                                preferPresetSandwich: true,
                                strictJson: false,
                                includeRecentChat: false,
                            },
                        );
                    renderSubsysProfiles();
                    renderPresetDiag();
                    const freshOut = wrap.querySelector(`#crp-ig-prof-out-${key}`);
                    if (freshOut) {
                        const r = state.lastSubsystemRuns?.[key];
                        freshOut.textContent = `OK (${r?.path || 'active'}): "${String(reply || '').trim().slice(0, 80)}"`;
                        freshOut.style.color = '#7ee2a8';
                    }
                } catch (err) {
                    const errMsg = err?.message || String(err);
                    if (!state.lastSubsystemRuns?.[key]?.error) {
                        state.lastSubsystemRuns[key] = {
                            subsystem: key,
                            profileId: resolved?.profile?.id || '',
                            profileName: resolved?.profile?.name || 'Active TauriTavern Profile',
                            model: resolved?.profile?.model || '',
                            path: 'error',
                            usedVision: key === 'vision',
                            cachedTokens: 0,
                            promptTokens: 0,
                            completionTokens: 0,
                            timestamp: Date.now(),
                            error: errMsg,
                            errorNote: errMsg.slice(0, 140),
                        };
                    }
                    renderSubsysProfiles();
                    const freshOut = wrap.querySelector(`#crp-ig-prof-out-${key}`) || outEl;
                    if (freshOut) {
                        freshOut.textContent = `Failed: ${errMsg}`;
                        freshOut.style.color = '#ff8e99';
                    }
                } finally {
                    btn.disabled = false;
                }
            });

            listEl.appendChild(row);
        });
    };
    renderSubsysProfiles();
    wrap.querySelector('#crp-ig-prof-refresh')?.addEventListener('click', () => {
        renderSubsysProfiles();
        window.toastr?.info?.('Refreshed TauriTavern Connection Profiles & Model Targets.', 'CharGram');
    });

    const renderPresetDiag = () => {
        const box = wrap.querySelector('#crp-ig-preset-diag');
        if (!box) return;
        const ctx = getCtx();
        const p = resolveActivePreset(ctx);
        const { effectivePrefill } = splitPresetPostChat(p);
        const run = state.lastPresetRun;
        const plotStats = computePlotStats(ig?.plot);
        const pathLabel = !run
            ? 'Not run yet'
            : run.path === 'quiet'
                ? 'Main API (Native Active Preset Pipeline)'
                : run.path === 'chat_completion_vision'
                    ? 'Direct ChatCompletionService (Vision)'
                    : run.path === 'backend_vision_api'
                        ? 'Direct Backend Multimodal API (Vision)'
                        : run.path === 'main_api_preset_raw'
                            ? 'Main API + Full Preset Sandwich'
                            : run.path === 'main_api_role_safe'
                                ? 'Main API + Role-Safe Alternating'
                                : run.path === 'main_api_string_sandwich'
                                    ? 'Main API + String Sandwich & Prefill'
                                    : run.path === 'main_api_prefill_retry'
                                        ? 'Main API + Continuation Prefill Retry'
                                        : run.path === 'raw_preset'
                                            ? 'Main API (Structured Preset)'
                                            : run.path === 'raw_preset_flat'
                                                ? 'Main API (Flat Preset)'
                                                : 'Bypassed (Preset Off)';
        const orderLabel = p.orderSourceId === 100001
            ? 'Global (100001)'
            : p.orderSourceId === 100000
                ? 'Legacy (100000)'
                : p.orderSourceId != null
                    ? `Character (${p.orderSourceId})`
                    : 'Direct Prompts';

        box.innerHTML = `
            <div class="crp-preset-head">
                <span class="crp-preset-name">${escHtml(p.presetName)}</span>
                <div class="crp-row" style="gap:6px;">
                    <button type="button" class="crp-btn crp-btn-sm" id="crp-ig-preset-test">🧪 Test Preset</button>
                    <button type="button" class="crp-btn crp-btn-sm" id="crp-ig-vision-test" title="Send a deterministic red square with the number 7 to verify Gemma 4 actually sees image pixels">👁️ Test Vision</button>
                    <button type="button" class="crp-btn crp-btn-sm" id="crp-ig-preset-refresh">Refresh</button>
                </div>
            </div>
            <div class="crp-preset-meta">
                <span>Main API: ${escHtml(p.apiMode)}</span>
                <span>Order: ${escHtml(orderLabel)}</span>
                <span>Enabled: ${p.enabledCount} (${p.disabledCount} skipped)</span>
                <span>Post-History/UJB: ${p.postChatMessages.length}</span>
                <span>Prefill: ${effectivePrefill ? `Active (${effectivePrefill.length}c)` : 'None in preset'}</span>
                <span>Full Size: ${p.totalChars.toLocaleString()} chars</span>
                <span>Reasoning: ${p.hasReasoningEnabled ? 'Detected (token cap lifted)' : 'Standard'}</span>
                <span>Inline Images: ${isInlineImagesEnabled(ctx) ? 'On' : 'Off (auto-boosted on Vision)'}</span>
                <span>Vision: ${settings.useVisionCaptioning !== false ? (run?.usedVision ? 'Active (Image Seen)' : 'Enabled') : 'Off'}</span>
                <span>Prose Pack: ${settings.useNaturalProse !== false ? (settings.injectProseToChat !== false ? 'IG + RP Chat' : 'IG Only') : 'Off'}</span>
                <span>Plot Arc: ${plotStats.total ? `${plotStats.overallPercent}% (${plotStats.doneCount}/${plotStats.total})` : 'None'}</span>
                <span>Token Mode: ${escHtml(settings.tokenEconomyMode || 'balanced')}</span>
                <span>Spoilers: ${settings.plotHideSpoilers !== false ? 'Hidden (Active Beat Only)' : 'Full Spoilers'}</span>
                <span>Face Lock: ${settings.strictFaceFreeze !== false ? '🔒 Frozen' : 'Standard'}</span>
                <span>Last Run: ${escHtml(pathLabel)}</span>
            </div>
            <div id="crp-ig-preset-test-out" style="font-size:11px;color:#8e8e8e;"></div>
            ${run?.errorNote ? `<div style="font-size:11px;color:#f5b971;">Fallback note: ${escHtml(run.errorNote)}</div>` : ''}
            ${p.entries.length ? `
                <details>
                    <summary style="cursor:pointer;color:#a8a8a8;font-size:11px;">Preview ${p.entries.length} active prompt entries</summary>
                    <div class="crp-preset-list">
                        ${p.entries.map((e) => `<div class="crp-preset-list-row"><span>${escHtml(e.name)}</span><span>${escHtml(e.role)} · ${escHtml(e.placement)}${e.injectionDepth !== null ? `@${e.injectionDepth}` : ''} · ${e.chars}c</span></div>`).join('')}
                    </div>
                </details>
            ` : `<div style="font-size:11px;color:#8e8e8e;">No active Chat Completion prompt entries detected yet.</div>`}
        `;
        box.querySelector('#crp-ig-preset-refresh')?.addEventListener('click', renderPresetDiag);
        box.querySelector('#crp-ig-preset-test')?.addEventListener('click', async () => {
            const outEl = box.querySelector('#crp-ig-preset-test-out');
            if (outEl) { outEl.textContent = 'Testing live active preset route...'; outEl.style.color = '#a8a8a8'; }
            try {
                const reply = await callLLM(
                    'Reply with ONE short in-character sentence (max 15 words) confirming your active voice.',
                    'Quick preset check: say hello in character.',
                    80,
                    { preferPresetSandwich: true, strictJson: false },
                );
                renderPresetDiag();
                const updatedOut = wrap.querySelector('#crp-ig-preset-test-out');
                if (updatedOut) {
                    updatedOut.textContent = `OK (${state.lastPresetRun?.path || 'active'}): "${reply.slice(0, 90)}"`;
                    updatedOut.style.color = '#7ee2a8';
                }
            } catch (err) {
                if (outEl) { outEl.textContent = `Preset test failed: ${err.message}`; outEl.style.color = '#ff8e99'; }
            }
        });
        box.querySelector('#crp-ig-vision-test')?.addEventListener('click', async () => {
            const outEl = box.querySelector('#crp-ig-preset-test-out');
            const startedAt = Date.now();
            let stageLabel = 'Starting Vision';
            const tick = () => {
                if (outEl) {
                    outEl.textContent = `Testing Gemma 4 Vision (${Math.floor((Date.now() - startedAt) / 1000)}s · ${stageLabel})...`;
                    outEl.style.color = '#a8a8a8';
                }
            };
            tick();
            const timer = setInterval(tick, 1000);
            try {
                const testImg = createVisionDiagnosticImageDataUrl();
                const reply = await callLLM(
                    '[VISION DIAGNOSTIC] Look ONLY at the attached image pixels and answer in ONE short sentence immediately (no reasoning). If no image is attached or visible to you, reply ONLY with: NO_IMAGE_VISIBLE',
                    'What background color is the square in this image, and what single digit is drawn in the center?',
                    80,
                    {
                        subsystem: 'vision',
                        preferPresetSandwich: true,
                        strictJson: false,
                        includeRecentChat: false,
                        imageDataUrl: testImg,
                        requireVision: true,
                        fastVision: true,
                        visionTimeoutMs: 30000,
                        onVisionProgress: (stg) => { stageLabel = stg; tick(); },
                    },
                );
                clearInterval(timer);
                renderSubsysProfiles();
                renderPresetDiag();
                const secs = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
                const updatedOut = wrap.querySelector('#crp-ig-preset-test-out');
                const matched = /(red|crimson|merah)/i.test(reply) && /(7|seven|tujuh)/i.test(reply);
                if (updatedOut) {
                    updatedOut.textContent = matched
                        ? `👁️ VISION CONFIRMED (${secs}s · ${state.lastPresetRun?.path || 'active'}): "${reply.slice(0, 120)}"`
                        : `👁️ Reply in ${secs}s via ${state.lastPresetRun?.path || 'active'} (expected red + 7): "${reply.slice(0, 120)}"`;
                    updatedOut.style.color = matched ? '#7ee2a8' : '#f5b971';
                }
            } catch (err) {
                clearInterval(timer);
                const updatedOut = wrap.querySelector('#crp-ig-preset-test-out') || outEl;
                if (updatedOut) {
                    updatedOut.textContent = `Vision test failed: ${err.message}`;
                    updatedOut.style.color = '#ff8e99';
                }
            }
        });
    };
    renderPresetDiag();

    wrap.querySelector('#crp-ig-s-url').addEventListener('change', (e) => { settings.comfyUrl = normalizeBaseUrl(e.target.value); saveSettings(); });
    wrap.querySelector('#crp-ig-s-steps').addEventListener('change', (e) => { settings.steps = clampSteps(e.target.value, 8); e.target.value = String(settings.steps); saveSettings(); });
    wrap.querySelector('#crp-ig-s-res').addEventListener('change', (e) => { settings.resolution = Number(e.target.value) || 1024; saveSettings(); });
    wrap.querySelector('#crp-ig-s-autopost').addEventListener('change', (e) => { settings.autoPostEnabled = e.target.checked; saveSettings(); });
    wrap.querySelector('#crp-ig-s-every').addEventListener('change', (e) => { settings.autoPostEvery = Number(e.target.value) || 4; saveSettings(); });
    wrap.querySelector('#crp-ig-s-behav').addEventListener('change', (e) => { settings.autoPostBehavior = e.target.value; saveSettings(); });
    wrap.querySelector('#crp-ig-s-autostatus').addEventListener('change', (e) => { settings.autoStatusEnabled = e.target.checked; saveSettings(); });
    wrap.querySelector('#crp-ig-s-autoreply').addEventListener('change', (e) => { settings.autoReplyComments = e.target.checked; saveSettings(); });
    wrap.querySelector('#crp-ig-s-usepreset').addEventListener('change', (e) => { settings.useActivePreset = e.target.checked; saveSettings(); renderPresetDiag(); });
    wrap.querySelector('#crp-ig-s-routing').addEventListener('change', (e) => { settings.presetRoutingMode = e.target.value === 'raw_first' ? 'raw_first' : 'native_first'; saveSettings(); renderPresetDiag(); });
    wrap.querySelector('#crp-ig-s-uncensored').addEventListener('change', (e) => { settings.uncensoredMode = e.target.checked; saveSettings(); renderPresetDiag(); });
    wrap.querySelector('#crp-ig-s-face-freeze').addEventListener('change', (e) => { settings.strictFaceFreeze = e.target.checked; saveSettings(); renderPresetDiag(); });
    wrap.querySelector('#crp-ig-s-vision').addEventListener('change', (e) => { settings.useVisionCaptioning = e.target.checked; saveSettings(); renderPresetDiag(); });
    wrap.querySelector('#crp-ig-s-vision-quick-test')?.addEventListener('click', async () => {
        const outEl = wrap.querySelector('#crp-ig-s-vision-quick-out');
        const startedAt = Date.now();
        let stageLabel = 'Starting Vision';
        const tick = () => {
            if (outEl) {
                outEl.textContent = `Testing Vision (${Math.floor((Date.now() - startedAt) / 1000)}s · ${stageLabel})...`;
                outEl.style.color = '#a8a8a8';
            }
        };
        tick();
        const timer = setInterval(tick, 1000);
        try {
            const testImg = createVisionDiagnosticImageDataUrl();
            const reply = await callLLM(
                '[VISION DIAGNOSTIC] Look ONLY at the attached image pixels and answer in ONE short sentence immediately (no reasoning). If no image is attached or visible to you, reply ONLY with: NO_IMAGE_VISIBLE',
                'What background color is the square in this image, and what single digit is drawn in the center?',
                80,
                {
                    subsystem: 'vision',
                    preferPresetSandwich: true,
                    strictJson: false,
                    includeRecentChat: false,
                    imageDataUrl: testImg,
                    requireVision: true,
                    fastVision: true,
                    visionTimeoutMs: 30000,
                    onVisionProgress: (stg) => { stageLabel = stg; tick(); },
                },
            );
            clearInterval(timer);
            renderSubsysProfiles();
            renderPresetDiag();
            const secs = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
            const matched = /(red|crimson|merah)/i.test(reply) && /(7|seven|tujuh)/i.test(reply);
            if (outEl) {
                outEl.textContent = matched
                    ? `👁️ WORKING (${secs}s · ${state.lastPresetRun?.path || 'active'}): "${reply.slice(0, 95)}"`
                    : `👁️ Replied in ${secs}s via ${state.lastPresetRun?.path || 'active'}: "${reply.slice(0, 95)}"`;
                outEl.style.color = matched ? '#7ee2a8' : '#f5b971';
            }
        } catch (err) {
            clearInterval(timer);
            if (outEl) {
                outEl.textContent = `❌ ${err.message}`;
                outEl.style.color = '#ff8e99';
            }
        }
    });
    wrap.querySelector('#crp-ig-s-vision-prompt')?.addEventListener('input', (e) => { settings.visionPrompt = e.target.value; saveSettings(); });
    wrap.querySelector('#crp-ig-s-vision-reset')?.addEventListener('click', () => {
        settings.visionPrompt = DEFAULT_VISION_INSPECT_PROMPT;
        const ta = wrap.querySelector('#crp-ig-s-vision-prompt');
        if (ta) ta.value = DEFAULT_VISION_INSPECT_PROMPT;
        saveSettings();
        window.toastr?.success?.('Reset Vision inspection prompt to default.', 'CharGram');
    });
    const renderTokenStats = () => {
        const el = wrap.querySelector('#crp-ig-token-stats');
        const costEl = wrap.querySelector('#crp-ig-rp-cost-box');
        const st = state.tokenUsageStats || { calls: 0, promptTokens: 0, completionTokens: 0, cachedTokens: 0, lastSubsystem: '' };
        const cachePct = st.promptTokens > 0 ? Math.min(100, Math.round((st.cachedTokens / st.promptTokens) * 100)) : 0;
        const budget = getTokenBudget(settings);
        const rates = getActivePricingRates(settings);
        const sessionCost = estimateTokenCostUsd(st, rates);
        if (el) {
            const routedNow = routeSelectiveContext(ig, getCtx(), settings);
            el.innerHTML = `
                <span class="crp-token-chip">Calls: <b>${Number(st.calls || 0).toLocaleString()}</b></span>
                <span class="crp-token-chip">Prompt: <b>${Number(st.promptTokens || 0).toLocaleString()}t</b></span>
                <span class="crp-token-chip">Out: <b>${Number(st.completionTokens || 0).toLocaleString()}t</b></span>
                <span class="crp-token-chip ok">KV Cached: <b>${Number(st.cachedTokens || 0).toLocaleString()}t</b> (${cachePct}%)</span>
                <span class="crp-token-chip ok">Smart Recall: <b>${routedNow.estimatedTokens}t</b>${routedNow.savedPercent > 0 ? ` (-${routedNow.savedPercent}%)` : ''}</span>
                <span class="crp-token-chip cost">Session: <b>${escHtml(sessionCost.formatted)}</b>${sessionCost.savedByCacheUsd > 0 ? ` (saved ${escHtml(sessionCost.savedFormatted)})` : ''}</span>
                <span class="crp-token-chip">Cap: <b>${budget.loreMax}c</b> lore · <b>${budget.chatMsgs}</b> turns</span>
            `;
        }
        if (costEl) {
            const rpEst = estimateMainRpTurnCost(getCtx(), ig, settings);
            costEl.innerHTML = `
                <div class="crp-cost-title">💰 Probable Main RP Reply Cost <span class="crp-muted">(${escHtml(rpEst.rates.label)})</span></div>
                <div class="crp-cost-grid">
                    <div class="crp-cost-stat">
                        <span class="crp-cost-k">1st Turn (Uncached)</span>
                        <strong class="crp-cost-v">${escHtml(rpEst.uncachedFormatted)}</strong>
                    </div>
                    <div class="crp-cost-stat hi">
                        <span class="crp-cost-k">Next Reply (~80% KV Cache)</span>
                        <strong class="crp-cost-v">${escHtml(rpEst.cachedFormatted)}</strong>
                    </div>
                    <div class="crp-cost-stat">
                        <span class="crp-cost-k">100 RP Replies (Cached)</span>
                        <strong class="crp-cost-v">${escHtml(rpEst.per100CachedFormatted)}</strong>
                    </div>
                </div>
                <div class="crp-cost-sub">
                    Based on ~<b>${rpEst.estimatedInputTokens.toLocaleString()}</b> input tokens (preset + card + ${rpEst.chatTurns} RP turns + <b>${rpEst.extensionInjectionTokens.toLocaleString()}t</b> extension injection) &amp; ~<b>${rpEst.estimatedOutputTokens}</b> output tokens/reply.
                </div>
            `;
        }
    };
    renderTokenStats();
    const syncRateInputsFromPreset = () => {
        const r = getActivePricingRates(settings);
        const inEl = wrap.querySelector('#crp-ig-s-rate-in');
        const caEl = wrap.querySelector('#crp-ig-s-rate-cached');
        const outEl = wrap.querySelector('#crp-ig-s-rate-out');
        if (inEl) inEl.value = String(r.inputPer1M);
        if (caEl) caEl.value = String(r.cachedPer1M);
        if (outEl) outEl.value = String(r.outputPer1M);
    };
    wrap.querySelector('#crp-ig-s-pricing-preset')?.addEventListener('change', (e) => {
        settings.apiPricingPreset = String(e.target.value || 'gemini_2_5_flash');
        if (settings.apiPricingPreset !== 'custom') syncRateInputsFromPreset();
        saveSettings();
        renderTokenStats();
    });
    const onCustomRateInput = () => {
        settings.apiPricingPreset = 'custom';
        const sel = wrap.querySelector('#crp-ig-s-pricing-preset');
        if (sel) sel.value = 'custom';
        settings.customInputRatePer1M = Math.max(0, Number(wrap.querySelector('#crp-ig-s-rate-in')?.value) || 0);
        settings.customCachedRatePer1M = Math.max(0, Number(wrap.querySelector('#crp-ig-s-rate-cached')?.value) || 0);
        settings.customOutputRatePer1M = Math.max(0, Number(wrap.querySelector('#crp-ig-s-rate-out')?.value) || 0);
        saveSettings();
        renderTokenStats();
    };
    wrap.querySelector('#crp-ig-s-rate-in')?.addEventListener('input', onCustomRateInput);
    wrap.querySelector('#crp-ig-s-rate-cached')?.addEventListener('input', onCustomRateInput);
    wrap.querySelector('#crp-ig-s-rate-out')?.addEventListener('input', onCustomRateInput);
    wrap.querySelector('#crp-ig-s-token-mode')?.addEventListener('change', (e) => {
        const v = String(e.target.value || 'balanced');
        settings.tokenEconomyMode = (v === 'ultra_lean' || v === 'full') ? v : 'balanced';
        saveSettings();
        renderTokenStats();
        renderPresetDiag();
    });
    wrap.querySelector('#crp-ig-s-hide-spoilers')?.addEventListener('change', (e) => {
        settings.plotHideSpoilers = e.target.checked;
        saveSettings();
        syncExtensionPromptsToChat(ig);
        renderTokenStats();
        renderPresetDiag();
    });
    wrap.querySelector('#crp-ig-s-smart-routing')?.addEventListener('change', (e) => {
        settings.smartContextRouting = e.target.checked;
        saveSettings();
        syncExtensionPromptsToChat(ig);
        renderTokenStats();
    });
    wrap.querySelector('#crp-ig-s-scan-depth')?.addEventListener('change', (e) => {
        settings.smartRecallScanDepth = Math.max(1, Math.min(6, Number(e.target.value) || 3));
        saveSettings();
        syncExtensionPromptsToChat(ig);
        renderTokenStats();
    });
    wrap.querySelector('#crp-ig-token-reset')?.addEventListener('click', () => {
        state.tokenUsageStats = { calls: 0, promptTokens: 0, completionTokens: 0, cachedTokens: 0, lastSubsystem: '', lastUpdated: 0 };
        renderTokenStats();
        window.toastr?.info?.('Session token counters reset.', 'CharGram');
    });
    wrap.querySelector('#crp-ig-s-phone-pill')?.addEventListener('change', (e) => { settings.showFloatingPhonePill = e.target.checked; saveSettings(); syncFloatingPhonePill(ig); });
    wrap.querySelector('#crp-ig-s-phone-aware')?.addEventListener('change', (e) => { settings.injectPhoneAwareness = e.target.checked; saveSettings(); syncExtensionPromptsToChat(ig); });
    wrap.querySelector('#crp-ig-s-wa-autoreply')?.addEventListener('change', (e) => { settings.waAutoReplyDm = e.target.checked; saveSettings(); });
    wrap.querySelector('#crp-ig-s-wa-websearch')?.addEventListener('change', (e) => { settings.waWebSearchEnabled = e.target.checked; saveSettings(); });
    wrap.querySelector('#crp-ig-s-prose').addEventListener('change', (e) => { settings.useNaturalProse = e.target.checked; saveSettings(); syncExtensionPromptsToChat(ig); renderPresetDiag(); });
    wrap.querySelector('#crp-ig-s-prose-chat').addEventListener('change', (e) => { settings.injectProseToChat = e.target.checked; saveSettings(); syncExtensionPromptsToChat(ig); renderPresetDiag(); });
    wrap.querySelector('#crp-ig-s-prose-text').addEventListener('input', (e) => { settings.prosePrompt = e.target.value; saveSettings(); syncExtensionPromptsToChat(ig); });
    wrap.querySelector('#crp-ig-s-igvoice-text').addEventListener('input', (e) => { settings.igCommentStylePrompt = e.target.value; saveSettings(); });
    wrap.querySelector('#crp-ig-s-copy-prose').addEventListener('click', async () => {
        const text = String(settings.prosePrompt || DEFAULT_NATURAL_PROSE_PROMPT).trim();
        try {
            await navigator.clipboard?.writeText?.(text);
            window.toastr?.success?.('Copied RP Prose Prompt! Paste it into your TauriTavern preset.', 'CharGram');
        } catch (_) {
            window.toastr?.info?.('Select and copy the prompt text from the box below.', 'CharGram');
        }
    });
    wrap.querySelector('#crp-ig-s-reset-prose').addEventListener('click', () => {
        settings.prosePrompt = DEFAULT_NATURAL_PROSE_PROMPT;
        settings.igCommentStylePrompt = DEFAULT_IG_COMMENT_STYLE_PROMPT;
        wrap.querySelector('#crp-ig-s-prose-text').value = DEFAULT_NATURAL_PROSE_PROMPT;
        wrap.querySelector('#crp-ig-s-igvoice-text').value = DEFAULT_IG_COMMENT_STYLE_PROMPT;
        saveSettings();
        syncExtensionPromptsToChat(ig);
        window.toastr?.success?.('Reset Natural Prose & IG Voice prompts to defaults.', 'CharGram');
    });
    wrap.querySelector('#crp-ig-s-guide').addEventListener('input', (e) => { settings.customPromptGuide = e.target.value; saveSettings(); });

    wrap.querySelector('#crp-ig-s-test').addEventListener('click', async () => {
        const out = wrap.querySelector('#crp-ig-s-test-out');
        out.textContent = 'Testing...'; out.style.color = '#a8a8a8';
        try {
            const info = await testComfyConnection(wrap.querySelector('#crp-ig-s-url').value);
            out.textContent = `Connected: ${info}`; out.style.color = '#7ee2a8';
        } catch (err) {
            out.textContent = `Failed: ${err.message}`; out.style.color = '#ff8e99';
        }
    });
    wrap.querySelector('#crp-ig-s-reset-edits').addEventListener('click', () => {
        state.editedDataUrls = {};
        state.activePollAbort = true;
        state.isGenerating = false;
        window.toastr?.success?.('Cleared cached lasso/crop edits.', 'CharGram');
    });
    wrap.querySelector('#crp-ig-s-clear-drafts').addEventListener('click', async () => {
        ig.drafts = []; state.studioPreview = null; await saveIgData(ig);
        window.toastr?.success?.('Cleared drafts.', 'CharGram');
    });
    wrap.querySelector('#crp-ig-s-clear-all').addEventListener('click', async () => {
        ig.posts = []; ig.stories = []; await saveIgData(ig);
        window.toastr?.success?.('Cleared posts and stories.', 'CharGram');
    });
}

// --- TauriTavern Extensions Drawer & Wand Menu ---
function addExtensionSettingsPanel() {
    if (document.getElementById('crp-settings-container')) return;
    const target = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
    if (!target) return;

    const settings = getSettings();
    const wrap = document.createElement('div');
    wrap.id = 'crp-settings-container';
    wrap.className = 'inline-drawer';
    wrap.innerHTML = `
        <div class="inline-drawer-toggle inline-drawer-header">
            <b>ComfyUI Ref Picker, IG &amp; WhatsApp</b>
            <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
        </div>
        <div class="inline-drawer-content">
            <div class="crp-settings-box">
                <button type="button" class="crp-btn crp-btn-primary" id="crp-drawer-quick-chat" style="width:100%;">
                    <i class="fa-solid fa-image"></i> Generate Image (from Chat)
                </button>
                <button type="button" class="crp-btn crp-btn-ig" id="crp-drawer-open-ig" style="width:100%;">
                    <i class="fa-brands fa-instagram"></i> Open Instagram (Feed, Profile &amp; Stories)
                </button>
                <button type="button" class="crp-btn crp-btn-wa" id="crp-drawer-open-wa" style="width:100%;">
                    <i class="fa-brands fa-whatsapp"></i> Open WhatsApp (Groups &amp; Personal DMs)
                </button>
                <button type="button" class="crp-btn" id="crp-drawer-open-plot" style="width:100%;">
                    <i class="fa-solid fa-route"></i> Open Plot Director (Arc &amp; Progress)
                </button>
                <button type="button" class="crp-btn" id="crp-drawer-open-lore" style="width:100%;">
                    <i class="fa-solid fa-book-open"></i> Open Smart Lorebook &amp; Recall
                </button>
                <button type="button" class="crp-btn" id="crp-drawer-open-notes" style="width:100%;">
                    <i class="fa-solid fa-note-sticky"></i> Open Her Private Notes
                </button>
                <button type="button" class="crp-btn" id="crp-drawer-open-studio" style="width:100%;">
                    <i class="fa-solid fa-wand-magic-sparkles"></i> Open Post &amp; Story Studio
                </button>
                <div class="crp-status" id="crp-drawer-status">Mode: ${settings.genMode === 'edit' ? 'Face+Glasses Lock (Ref Ratio)' : 'Face+Glasses Lock (Format Ratio)'} · ${settings.qualityMode === 'detail' ? 'High Detail' : 'Turbo'} (${resolveGenerationSteps(settings)} steps)</div>
                <details style="margin-top:2px;">
                    <summary style="cursor:pointer;font-size:11px;color:#a8a8a8;">Show Last Prompt Used</summary>
                    <div id="crp-drawer-last-prompt" style="font-size:11px;color:#dcdcdc;background:#0d0d0d;padding:8px;border-radius:6px;margin-top:4px;white-space:pre-wrap;word-break:break-word;">${escHtml(state.lastPromptUsed || state.chatLastPrompt || state.studioLastPrompt || '(none yet — generate an image first)')}</div>
                </details>
                <label class="crp-row" style="font-size:12px;cursor:pointer;">
                    <input type="checkbox" id="crp-drawer-autopost" ${settings.autoPostEnabled ? 'checked' : ''} />
                    Auto-create IG Story / Post while chatting
                </label>
                <label class="crp-row" style="font-size:12px;cursor:pointer;">
                    <input type="checkbox" id="crp-drawer-autochat" ${settings.autoOnReply ? 'checked' : ''} />
                    Auto-send image to chat after replies
                </label>
            </div>
        </div>
    `;
    target.appendChild(wrap);

    wrap.querySelector('#crp-drawer-quick-chat').addEventListener('click', () => openChatImageModal());
    wrap.querySelector('#crp-drawer-open-ig').addEventListener('click', () => openInstagramApp('feed'));
    wrap.querySelector('#crp-drawer-open-wa').addEventListener('click', () => openInstagramApp('whatsapp'));
    wrap.querySelector('#crp-drawer-open-plot').addEventListener('click', () => openInstagramApp('plot'));
    wrap.querySelector('#crp-drawer-open-lore')?.addEventListener('click', () => openInstagramApp('lore'));
    wrap.querySelector('#crp-drawer-open-notes')?.addEventListener('click', () => openInstagramApp('notes'));
    wrap.querySelector('#crp-drawer-open-studio').addEventListener('click', () => openInstagramApp('studio'));
    wrap.querySelector('#crp-drawer-autopost').addEventListener('change', (e) => { settings.autoPostEnabled = e.target.checked; saveSettings(); });
    wrap.querySelector('#crp-drawer-autochat').addEventListener('change', (e) => { settings.autoOnReply = e.target.checked; saveSettings(); });
}

function addWandMenuButtons() {
    const menu = document.getElementById('extensionsMenu');
    if (!menu) return;
    if (!document.getElementById('crp-wand-chat-btn')) {
        const b0 = document.createElement('div');
        b0.id = 'crp-wand-chat-btn';
        b0.className = 'list-group-item flex-container flexGap5';
        b0.innerHTML = `<i class="fa-solid fa-image"></i><span>Generate Image (from Chat)</span>`;
        b0.addEventListener('click', () => { menu.style.display = 'none'; openChatImageModal(); });
        menu.appendChild(b0);
    }
    if (!document.getElementById('crp-wand-ig-btn')) {
        const b1 = document.createElement('div');
        b1.id = 'crp-wand-ig-btn';
        b1.className = 'list-group-item flex-container flexGap5';
        b1.innerHTML = `<i class="fa-brands fa-instagram"></i><span>Open Instagram (CharGram)</span>`;
        b1.addEventListener('click', () => { menu.style.display = 'none'; openInstagramApp('feed'); });
        menu.appendChild(b1);
    }
    if (!document.getElementById('crp-wand-wa-btn')) {
        const bw = document.createElement('div');
        bw.id = 'crp-wand-wa-btn';
        bw.className = 'list-group-item flex-container flexGap5';
        bw.innerHTML = `<i class="fa-brands fa-whatsapp"></i><span>Open WhatsApp (CharWA)</span>`;
        bw.addEventListener('click', () => { menu.style.display = 'none'; openInstagramApp('whatsapp'); });
        menu.appendChild(bw);
    }
    if (!document.getElementById('crp-wand-plot-btn')) {
        const bp = document.createElement('div');
        bp.id = 'crp-wand-plot-btn';
        bp.className = 'list-group-item flex-container flexGap5';
        bp.innerHTML = `<i class="fa-solid fa-route"></i><span>Plot Director (Story Arc)</span>`;
        bp.addEventListener('click', () => { menu.style.display = 'none'; openInstagramApp('plot'); });
        menu.appendChild(bp);
    }
    if (!document.getElementById('crp-wand-lore-btn')) {
        const bl = document.createElement('div');
        bl.id = 'crp-wand-lore-btn';
        bl.className = 'list-group-item flex-container flexGap5';
        bl.innerHTML = `<i class="fa-solid fa-book-open"></i><span>Smart Lorebook &amp; Recall</span>`;
        bl.addEventListener('click', () => { menu.style.display = 'none'; openInstagramApp('lore'); });
        menu.appendChild(bl);
    }
    if (!document.getElementById('crp-wand-notes-btn')) {
        const bn = document.createElement('div');
        bn.id = 'crp-wand-notes-btn';
        bn.className = 'list-group-item flex-container flexGap5';
        bn.innerHTML = `<i class="fa-solid fa-note-sticky"></i><span>Her Private Notes</span>`;
        bn.addEventListener('click', () => { menu.style.display = 'none'; openInstagramApp('notes'); });
        menu.appendChild(bn);
    }
    if (!document.getElementById('crp-wand-btn')) {
        const b2 = document.createElement('div');
        b2.id = 'crp-wand-btn';
        b2.className = 'list-group-item flex-container flexGap5';
        b2.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles"></i><span>IG Post / Story Studio</span>`;
        b2.addEventListener('click', () => { menu.style.display = 'none'; openInstagramApp('studio'); });
        menu.appendChild(b2);
    }
}

function registerChatHook() {
    const ctx = getCtx();
    if (!ctx?.eventSource || !ctx?.event_types || registerChatHook._bound) return;
    const resetForContextChange = (forceReload = false) => {
        const currentCharId = getCharInfo().id;
        if (!forceReload && currentCharId === state.igCharId) return;
        state.igCache = null;
        state.igCharId = null;
        state.chatLastPrompt = '';
        state.studioLastPrompt = '';
        state.waActiveChatId = '';
        state.waShowMembers = false;
        state.waReplyToId = '';
        state.waComposerDraft = '';
        state.waTypingChatId = '';
        state.phoneHasNewActivity = false;
        stopWaVoicePlayback();
        loadIgData().then((ig) => syncExtensionPromptsToChat(ig)).catch(() => syncExtensionPromptsToChat(null));
        if (document.getElementById('crp-ig-backdrop')) renderIgApp();
    };
    const refreshSelectiveRecallNow = () => {
        if (state.igCache) syncExtensionPromptsToChat(state.igCache);
    };
    const evt = ctx.event_types.CHARACTER_MESSAGE_RENDERED || ctx.event_types.MESSAGE_RECEIVED;
    if (evt) {
        ctx.eventSource.on(evt, () => setTimeout(handleChatReplyHook, 500));
        registerChatHook._bound = true;
    }
    const preGenEvents = [
        ctx.event_types.MESSAGE_SENT,
        ctx.event_types.USER_MESSAGE_RENDERED,
        ctx.event_types.GENERATION_STARTED,
    ].filter(Boolean);
    [...new Set(preGenEvents)].forEach((preEvt) => {
        ctx.eventSource.on(preEvt, refreshSelectiveRecallNow);
    });
    if (ctx.event_types.CHAT_CHANGED) {
        ctx.eventSource.on(ctx.event_types.CHAT_CHANGED, () => resetForContextChange(true));
    }
    if (ctx.event_types.APP_READY) {
        ctx.eventSource.on(ctx.event_types.APP_READY, () => resetForContextChange(false));
    }
    if (ctx.event_types.CHARACTER_PAGE_LOADED) {
        ctx.eventSource.on(ctx.event_types.CHARACTER_PAGE_LOADED, () => resetForContextChange(false));
    }
}

function init() {
    addExtensionSettingsPanel();
    addWandMenuButtons();
    registerChatHook();
    loadIgData().then((ig) => syncExtensionPromptsToChat(ig)).catch(() => syncExtensionPromptsToChat(null));
    const obs = new MutationObserver(() => {
        addExtensionSettingsPanel();
        addWandMenuButtons();
        registerChatHook();
    });
    obs.observe(document.body, { childList: true, subtree: true });
    console.log('[CharGram / ComfyUI Ref Picker] Loaded v3.24.0.');
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
