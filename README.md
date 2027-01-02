# ComfyUI Ref Picker, CharGram & WhatsApp (Extension for TauriTavern / SillyTavern)

Turn your character's smartphone into a living **Instagram (`CharGram`) + WhatsApp (`CharWA`) + Private Notes + Plot Director** suite powered by **Gemma 4** (or any active TauriTavern LLM / per-subsystem Connection Profile) + **ComfyUI Qwen-Image-2.1**, with a persistent reference photo library and Lasso/Crop/Resize editor.

## What's New in v3.29.0
- **Fixed Back-and-Forth Lorebook Brainstorm Sync & Contradiction:**
  - `chatLorebookWorkshopWithLLM` now reads a live, full-coverage digest (`6000` chars) merging `ig.lorebook`, embedded Character Card `character_book`, AND hydrated TauriTavern World Info books (`discoverNativeWorldBookNames` + `hydrateNativeWorldInfoBooks`) on every single turn — so back-and-forth talk always sees your current lorebook!
  - Fixed the contradictory prompt bug between `generateLorebookFromWorkshopChatWithLLM` and `generateLorebookEntriesWithLLM` (`allowUpdates: true` + `existingId` matching in `mergeLorebookEntries`), so discussed updates merge cleanly **in place** instead of failing or duplicating.
  - Persisted `ig.loreWorkshop` across reloads/character switches, and `✓ Apply to Lorebook` keeps the brainstorm chat open with a live confirmation bubble instead of wiping your conversation.
- **Intuitive 3-Pane Lorebook Backbone Hub + 1-Tap `📡 Sync from RP Chat`:**
  - Reorganized the Lorebook tab into 3 fast sub-tabs (**`💬 Brainstorm`**, **`📚 Entries`**, **`🎯 Recall`**) with category/status filter chips, quick brainstorm starter chips (`Audit gaps`, `Sharpen triggers`, `Secrets & hooks`, `Compare with RP`), per-entry **`💬` Talk** focus pill, live **`👁️ Inspect Exact Injected RP Prompt`** preview, **`☁️ Push WI`** to TauriTavern World Info, **1-hop keyword recursion** in `routeSelectiveContext`, `MESSAGE_EDITED`/`DELETED`/`SWIPED` recall hooks, and a dedicated `lorebook` Connection Profile slot (gracefully falling back to `plotDirector`).

## What's New in v3.28.0
- **Universal 1-Click Retry Across WhatsApp, CharGram Comments, Stories, Smart Lorebook & Plot:**
  - Tap **`↻ Retry`** inside any WhatsApp chat (`retryLastWhatsAppGenerationWithLLM`) to cleanly undo and regenerate the last backfill, Continue (+8), Web Find, or Live Reply burst with a fresh angle.
  - Tap **`↻ Retry`** inside CharGram post comments (`data-act="ai-comments-retry"`), Story Viewer replies (`#crp-sv-retry-replies`), Smart Lorebook (`#crp-lore-retry-btn` — replaces only the last generated batch while keeping your synced original & manual entries intact), and Plot Director (`#crp-plot-retry`).
- **Character History Cards Deck -> Flood WhatsApp with Her Backstory:**
  - Generating your **Smart Lorebook** or **Story / Plot Arc** (or tapping **`🃏 History Cards`** inside WhatsApp) automatically produces a selectable 2-column deck of **10 Character History Cards** (`generateWhatsAppHistoryCardsWithLLM`) grounded in her Lorebook, Story, and Character Card.
  - Check any cards you like (or tap **`↻ Retry Cards`** for a brand-new deck) and hit **`⚡ Flood WhatsApp (N)`** (`floodWhatsAppFromHistoryCardsWithLLM`) to automatically populate matching or brand-new WhatsApp Groups & DMs with timestamped historical chats showing her lived-in past.

## What's New in v3.27.0
- **Normal Chatbot Back-and-Forth Lorebook Brainstormer (No Entries Created Until Satisfied):**
  - The Smart Lorebook Workshop now talks back and forth with you like a normal conversational chatbot (`chatLorebookWorkshopWithLLM`) — critiquing and improving your prompt, suggesting sharper hooks/worldbuilding details, and answering questions **without generating any Lorebook entries yet**.
  - Only when you explicitly click **`✓ Satisfied — Generate Entries`** (`generateLorebookFromWorkshopChatWithLLM`) does it synthesize your full brainstorm chat + custom knowledge + synced lorebook into final keyword-triggered Lorebook entries.
- **Import & Sync Original Lorebook (World Info `.json` or Character Card `character_book`):**
  - Import your original SillyTavern / TauriTavern World Info `.json` OR Character Card V2/V3 `.json` (`syncOriginalLorebookIntoIg`), or tap **`↻ Sync Card Lorebook`** (`extractCharacterCardLorebookEntries`) to pull embedded lore directly from the active character card in **Merge** or **Replace** mode.
  - The synced Original Lorebook is automatically read by the Brainstorm Chat, Smart Selective Recall, and Multiverse Rewriter so everything stays in sync.
- **Direct Inline Editing for Her Profile Caption, Status Note & Post Captions:**
  - Tap **`Edit caption`** (or click her bio directly) on her CharGram Profile tab to edit her **Profile Caption / Bio** or **Status Note** inline (with optional **✨ AI Bio** rewrite), and tap the pencil button on any CharGram post (Feed or Profile Grid) to edit its **caption & location** inline (`updateCharProfileCaption`, `updateIgPostCaption`).

## What's New in v3.26.0
- **Interactive Back-and-Forth Lorebook Workshop (Saves Only When You Hit Satisfied):**
  - The AI Lorebook Generator now opens a live back-and-forth **Lorebook Co-Creation Workshop** (`runLorebookWorkshopTurnWithLLM`) instead of silently overwriting or dumping entries straight into your Lorebook.
  - Review staged draft entries, tap AI clarifying questions to answer them, send unlimited rounds of feedback (edit, split, drop, re-tone, toggle `Always` / `Spoiler`), and **nothing is committed to your active Lorebook until you explicitly click `✓ Satisfied — Save`** (`commitLorebookWorkshopDraft`).
- **Multiverse Chat Rewriter (Current RP Chat or `.jsonl` -> Plot-Faithful AU Adaptation):**
  - Open the new **Multiverse** tab (`#crp-ig-top-multiverse` or directly from Smart Lorebook) to load your **current RP chat session** OR import any **`.jsonl` / chat file** (`parseChatForMultiverse`).
  - Rewrite the entire chat (or a chosen turn range) in chunked, continuity-bridged batches (`rewriteMultiverseChatWithLLM`) to match your **Smart Lorebook**, **custom Universe / AU prompt**, and **Character Dynamic** while locking onto the **Original Plot Spine** (`Strict`, `Balanced`, or `Flexible` fidelity) so the story stays true to its original plot.
  - Compare rewritten turns against the original canon, inline-edit or AI-redo individual turns (`rewriteSingleMultiverseMessageWithLLM`), **Export as a ready-to-import `.jsonl` branch** (`exportMultiverseToJsonl`), or **Apply to Current Chat** with 1-click **Undo Apply** backup restoration.

## What's New in v3.25.0
- **Zero Preloaded WhatsApp Stickers + Multi-Upload Custom Sticker Tray:**
  - Removed all preloaded emoji/meme stickers (`WA_BUILT_IN_STICKERS = []`) and the meme maker. Your WhatsApp sticker tray is now 100% yours: batch-upload multiple PNG, WebP (transparent cutouts preserved), or animated GIF stickers at once (up to 60 stickers), and AI characters only reference stickers you actually uploaded (0 prompt tokens spent when empty).
- **Authentic Instagram (`CharGram`) Threaded Comment Section:**
  - Rebuilt the CharGram comment section to look and feel just like real Instagram: circular 32px/24px comment avatars, inline bold handle + quiet `Author` tag + comment text with `@mention` & `#hashtag` highlighting, muted timestamp / likes / `Reply` metadata strip, right-aligned interactive Heart like buttons, indented nested reply threads with Instagram's hairline `——— View N replies` / `Hide replies` toggle, `View all N comments` collapse, `Replying to @handle` banner with clean bottom blue `Post` composer, and a collapsible **`✨ AI Comments & Replies`** drawer that keeps all dynamic AI reply, argument, and tone controls cleanly tucked out of the way.

## What's New in v3.24.0
- **Zero-Cost Smart Selective Context Router (`routeSelectiveContext`):**
  - Instead of dumping every WhatsApp chat, CharGram post, Private Note, and Lorebook fact into every small roleplay reply, the extension now runs a zero-latency local keyword & entity matcher across your last **1–6 RP turns** (default: **3**) right before generation (`MESSAGE_SENT` / `GENERATION_STARTED`).
  - **0 tokens on unrelated casual turns**, keeping KV prefix caching warm and prose razor-sharp while automatically pulling in ONLY the relevant Lorebook entries, WhatsApp chats (by contact/group name or topic), Private Notes, or CharGram posts when mentioned.
  - Tap **`📌`** (**Pin to Scene**) on any WhatsApp chat or Smart Lorebook entry to force-include it for the current scene, and inspect live triggered items & `% tokens saved` in **`📚 Smart Lorebook`** or **Settings**.
- **AI Smart Lorebook Generator + Custom User Knowledge (`📚` Tab):**
  - Generate compact, keyword-triggered Lorebook entries (`generateLorebookEntriesWithLLM`) from any combination of your current **RP Chat, Character Card, WhatsApp, CharGram, Plot, and Private Notes** — **plus a dedicated Custom Knowledge box** where you can inject your own worldbuilding, locations, relationships, secrets, or rules directly.
  - Full inline editing, keyword tags, **Constant** / **🔒 Spoiler** / **📌 Pin to Scene** toggles, and 1-click **TauriTavern / SillyTavern World Info `.json` Export & Import** (defaulting to Depth-2 in-chat injection so new triggers never break static system KV caching).

## What's New in v3.23.0
- **WhatsApp (`CharWA`) Single-Message & Multi-Select AI Rewrite:**
  - Tap **`✨ AI`** on any single message bubble (or tap **`☑ Select`** in the chat header to select any subset of messages) and click **`✨ AI Rewrite`** (`rewriteWaMessagesWithLLM`) with an optional direction to surgically rewrite only those messages in-place while preserving surrounding context, sender voices, and timeline relevance — plus batch **`📖 RP`** share and **`🗑️`** delete.
- **Lively Malaysian & TikTok Viral WhatsApp Stickers (`🎭`):**
  - Built-in 30-sticker Malaysian + TikTok viral reaction pack (`WA_BUILT_IN_STICKERS` — *KOYAK*, *ASTAGHFIRULLAH*, *MENYALA ABANGKU*, *TIBERR*, *GENG BAWANG*, *OTW DAH (BARU BANGUN)*, *PENAT LAH*, *EH SERIOUS LA?*, *BLUE TICK*, *NGOPII JOM MAMAK*, *BOMBASTIC SIDE EYE*, *HUH?? APA BENDA NI*, *DELULU*, *MENANGIS GELAK SIA*, *SAPO TANYO?*, and more!) filtered by **`All` | `🇲🇾 MY Viral` | `🎵 TikTok` | `❤️ Cute` | `⭐ Custom`**.
  - Upload your own PNG/WebP/JPG stickers (`+ Upload`) or create instant custom Malaysian meme stickers right inside the tray (`+ Make`), and AI characters naturally drop stickers during live chats!
- **Normal Live WhatsApp Roleplay Conversations (Pretend to be Her, You, or Anyone!):**
  - Upgraded live auto-reply (`triggerWaLiveReply`) with a 1-tap **`⚡ Live Reply`** toggle right beside `Send as:`: pretend to be **Her**, **You**, or **any group/DM contact** and the other person or group members immediately reply live with realistic typing indicators.
- **Live API Cost Estimator & Main RP Reply Cost Calculator:**
  - Added **API Pricing Model** selector (`Local/Free`, `Gemini 2.5 Flash`, `DeepSeek V3`, `GPT-4o-mini`, `DeepSeek R1`, `OpenRouter Mid-Tier`, `Gemini 2.5 Pro`, `GPT-4o`, `Claude Sonnet`, or **Custom `$/1M` rates**) in **Settings → ⚡ Token Economy, Anti-Spoiler & API Cost Estimator**, showing live session USD spend, KV cache savings, and probable **Main RP Reply Cost** (1st turn uncached, next turn ~80% KV cached, and per-100-replies) calculated from your active preset, character card, extension injections, and live RP history.

## What's New in v3.22.0
- **Long-Form Plot Director (Up to 60 Beats + Multi-Chapter Chunked Generation):**
  - Lifted the old 12-beat cap across `Plot Director` (`MAX_PLOT_BEATS = 60`): choose **`Auto-scale from RP history`**, **`Match my beats`**, or **`6`, `8`, `12`, `16`, `20`, `24`, `30`, `40`, `50` beats** — plus tap **`➕ Extend (+6)`** (`extendPlotArcWithLLM`) anytime to seamlessly append new continuation chapters without losing progress on existing beats.
  - Arcs over 12 beats automatically build in sequential **multi-chapter batches (8–10 beats per call)** with a compact continuity bridge from previous chapters, eliminating JSON truncation while keeping token usage lean.
- **Multi-RP `.jsonl` Import (Replay 1–10+ Long RP Histories Together):**
  - Select **1 or up to 20 `.jsonl` RP chat files at once** (or click **`+ Add More .jsonl`** to stack sessions chronologically) via `parseMultipleChatHistoriesJsonl` — each RP session gets dedicated chapter slicing (`importedChatChapters`) so every chapter batch reads the exact chronological slice of your RP history instead of compressing 10 RPs into 28 lines.
- **Enhanced Live-Scene Interactions (`✨ Interaction Upgrade`):**
  - Every beat now carries an editable **`Interaction & Chemistry Upgrade`** (`interaction`) field designed for **Replay & Enhance** mode—guiding *how* the live back-and-forth unfolds (push-pull banter, unspoken subtext, micro-reactions, earned tension, and slow-burn pacing instead of rushing straight to the finish) and injecting cleanly into the **Current Active Beat** with zero future spoiler leaks.

## What's New in v3.21.0
- **Token Economy Engine & Prompt Deduplication (40–60% Fewer Tokens + Better KV Caching):**
  - Eliminated double/triple injections of lorebooks, chat history, Plot Director snippets, and full IG comment rubrics across every Instagram, WhatsApp, and preset-sandwich call (`getTokenBudget`, `compactPhotoVisual`, `getCompactIgVoiceGuide`, plus KV-cache-friendly static-before-volatile ordering in `buildCanonicalTimelineContext`).
  - Added **Token Economy Mode** (`Ultra-Lean`, `Balanced`, `Full`) and a live **Session Token & KV Cache** readout in **Settings** (`#crp-ig-s-token-mode`, `#crp-ig-token-stats`), plus a lean ~350-char query builder for WhatsApp **Web Find** (`suggestWaSearchQueryWithLLM`).
- **Fixed WhatsApp (`CharWA`) History & Continue UI Bug:**
  - Fixed the stale detached chat-clone bug where clicking **`📜 +15 Earlier History`**, **`✨ Continue (+8)`**, **`🌐 Web Find`**, or **`✨ AI Add Member`** re-rendered `normalizeWaData` mid-flight and mutated an orphaned chat object—causing the toast to report new messages while the UI showed nothing. All handlers and generators now resolve the live chat via `resolveLiveWaChat(ig, chatId)`, accept `text`/`message`/`content`/`body` fallbacks, and scroll cleanly to newly prepended (`waScrollToTop`) or appended (`waScrollToBottom`) messages without `renderIgApp` overriding scroll position.
- **Anti-Spoiler Shield & Relevance Isolation (Stop Premature Spoilers & Irrelevant User Mentions):**
  - Added **Hide Future Spoilers (Active Beat Only)** (`settings.plotHideSpoilers`, on by default in **Plot Director** & **Settings**): hides `Planned Endgame` and `UPCOMING PLANNED BEATS` from live RP/social prompts and skips spoiler/endgame/twist-tagged Character Book & World Info entries (`isSpoilerLoreEntry`), keeping the active beat's twist strictly as subtle subtext.
  - Scoped WhatsApp groups (`buildWaWorldContextBlock`) and public IG calls so non-user groups/public comment sections do **not** inject `{{user}}`'s persona or 1-on-1 RP history—stopping unrelated coworkers and strangers from constantly dragging in your character.
- **Creative, Razor-Sharp Instagram Replies & Dynamic AI Buttons:**
  - Upgraded `buildReplyToneDirective`, `generateDynamicReplyButtonsForComment`, `generateDynamicReplyButtonsForPost`, `generateCharReplyToComment`, `generateCharRepliesBatch`, and `generateStoryReplies` to kill flat/dry 3-word templates and unlock genuinely inventive wit, deadpan irony, ego traps, petty genius callbacks, and wildly distinct contextual reply buttons (6–24 words, still honoring her persona, active preset, and zero fake warmth).

## What's New in v3.20.0
- **Dynamic AI-Generated Contextual Reply Buttons (No More Rigid Presets!):**
  - Every non-character comment on a CharGram post or Story now arrives with **fresh, AI-generated contextual reply action buttons** (`replyOptions`) tailored specifically to THAT comment, the commenter's motive, the photo (`visionDesc`), her persona/lorebook, and her synced cross-app memory (recent RP chat, Plot beats, Private Notes, WhatsApp drama, and CharGram feed).
  - Tap **`✨ AI`** / **`↻`** on any individual comment (or **`✨ AI Reply Buttons`** / **`↻ New AI Buttons`** on the post card) anytime to conjure **brand-new, never-repeated** contextual reply buttons (`generateDynamicReplyButtonsForComment`, `generateDynamicReplyButtonsForPost`, `generateDynamicReplyButtonsForStoryReply`) that adapt immediately as the conversation and memory evolve.
  - Clicking any AI-generated chip executes that exact nuanced tactical reaction via `buildReplyToneDirective` (with legacy manual tone presets tucked cleanly inside a collapsible `Presets` disclosure).
- **Cruder, Rawer, Unfiltered Instagram Comments & Full Cross-App Memory Sync:**
  - Upgraded `DEFAULT_IG_COMMENT_STYLE_PROMPT` (with automatic migration from v3.17–v3.19 defaults while keeping custom user prompts intact) and all IG comment/reply/argument/story prompts so anonymous horny burners, trolls, and hostile commenters write genuinely raw, crude, unfiltered real-world internet speech with zero PG softening or bot praise—always deferring to your active TauriTavern preset as #1 authority.
  - Enriched `buildCanonicalTimelineContext` with synced cross-app memory (pinned/recent Private Notes, recent WhatsApp highlights, and recent CharGram posts/status) guarded by strict `publicSafe` kinship sanitization, and wired it across **every** Instagram generator (`generatePostBundleWithGemma`, `generateCaptionForScene`, `generateStatusNoteWithGemma`, `generateBioWithGemma`, `generateAiCommentsForPost`, `generateCharReplyToComment`, `generateRandomReplyToCharComment`, `generateCommentArgumentThread`, `generateCharRepliesBatch`, `generateReactionsToUserPost`, and `generateStoryReplies`).
- **Polish Fixes:**
  - Fixed `generateAiCommentsForPost` anti-echo retry to preserve the user's selected comment count and scaled token budget, scoped `<details>` state preservation inside `replacePostCardInPlace` to `details[data-act="prompt-details"]`, persisted `replyOptions` across uploads/stories/random replies/arguments, and updated startup version log to `v3.20.0`.

## What's New in v3.19.0
- **Canonical Timeline, Persona, Lorebook & Preset Context Everywhere:**
  - Added `buildCanonicalTimelineContext` combining Character Card/persona, lorebooks, active Plot Director timeline (completed & active beats), user persona (when non-public), and recent RP history—always deferring to your active TauriTavern preset as #1 authority and wired across WhatsApp, CharGram comments/replies, follower growth insights, and followed accounts (with strict public kinship guard so `"Maklang"` never leaks to strangers).
- **Lively WhatsApp with Web/Google Search Finds, Images, Link Cards & Organic Small Talk:**
  - Added **`🌐 Web Find`** (`#crp-wa-web-drop` / `generateWaWebDropWithLLM`) right inside every WhatsApp chat: picks a natural search query fitting the group type, persona, preset, and timeline, fetches real articles and photos via CORS-safe Wikipedia/Wikimedia Commons APIs (`searchWebForWaTopic`, downloading images to compressed offline data URLs when permitted, with clickable **Open Link** & **Google Search** browser fallback), and drops a lively 4–6 message small-talk burst reacting to it.
  - Upgraded `normalizeWaMessage`, `appendWaMessages`, and chat bubble rendering to support `imageUrl` and rich `linkPreview` cards (with `waWebSearchEnabled` toggle in Settings).
  - Enhanced WhatsApp group & history prompts to weave in abundant unguided everyday small talk (food/mamak cravings, weather/rain/jam, shift rants, random links/memes) instead of feeling stiffly scripted.

## What's New in v3.18.1
- **Controllable Comment Count, AI-Driven Reply Modes & `👯 Friend` Button:**
  - Pick how many comments to generate (`1`, `2`, `3`, `4`, `6`, `8`) right inside each CharGram post card (`data-act="ai-comment-count"`).
  - Added a compact **Reply Mode** pill bar (`🤖 AI`, `🔥 Argue`, `💖 Compliment`, `💋 Seduce`, `👯 Friend`, `🧊 Cold`) so **AI Auto** lets TauriTavern's AI decide how she naturally reacts, or you can steer her reply tone directly — wired into both per-comment `Reply`, batch `💬 Reply`, and auto-replies without scrolling or re-rendering.
  - Added **`👯 Friend`** (`data-act="ai-friend-comment"`) to drop realistic IRL friend/bestie/coworker comments (reusing accounts she follows in `followingList` when matching).

## What's New in v3.18.0
- **Fixed WhatsApp Create Group / DM Modal Bug (Hidden Behind RP Text):**
  - Added missing fixed-overlay CSS for `.crp-ig-modal-bd`, `#crp-wa-modal-bd`, `.crp-ig-modal`, `.crp-ig-modal-head`, and `.crp-ig-modal-body` at `z-index: 99996` (above `#crp-ig-backdrop` at `99990`) so **+ New Group** and **+ New DM** pop cleanly on top of the phone UI instead of rendering behind roleplay text. Added `Escape`-key close with listener cleanup and full modal cleanup inside `closeInstagramApp()`.
- **Immersive Followers System (5,000++ Default + Exact Selection + Growth Activity Log):**
  - Set default starting followers to **5,420** (5,000++), preserved manual follower counts cleanly, and fixed a double-increment bug inside `handleChatReplyHook`.
  - Tap the **Followers** stat on Profile to open **Followers & Growth Insights** (`openFollowersInsightsModal`): pick quick presets (`5,500`, `10,000`, `25,000`, `50,000`) or enter any exact number, read the live **Growth Activity Log** showing **WHY** followers increased after chats, posts, stories, and comment arguments (with sample new follower handles), or tap **✨ Why Followers Grew** for AI-generated surge insights (`charGram` profile).
- **Interactive `Following` List — Profiles, ComfyUI Image Generation & Likes:**
  - Tap the **Following** stat on Profile to open **Following** (`openFollowingModal`): generate realistic accounts she follows (`generateFollowingAccountsWithLLM`), add/remove/follow-unfollow accounts, open any followed account's profile, generate or upload their **profile image** (`generateFollowingAvatarWithComfy`) and **posts + images** (`generateFollowingAccountPostWithLLM`) via ComfyUI text-to-image (omitting reference `vae` so Maklang's face is never injected onto other people; graceful card fallback if ComfyUI is offline), and **like** their posts in-place with persistence.

## What's New in v3.17.0
- **Live Smartphone Pulse Pill, Lock-Screen Notifications & Cross-App RP Awareness:**
  - **Floating Phone Pulse Pill (`#crp-phone-pill`):** Unobtrusive top-right floating pill (clear of `#form_sheld` and `#send_form`, auto-hidden whenever the Phone Overlay is open) showing live WhatsApp unread count, activity pulse dot, and Plot % completion.
  - **Lock-Screen Notification Banners:** Brief slide-in banners when new autonomous Posts/Stories, Plot Beat completions, Private Notes, or DM replies arrive — with a 1-tap **Open** button jumping straight to that tab or chat.
  - **KV-Cache Friendly Cross-App Awareness (`crp_phone_awareness`):** Injects a compact (`<= 700 chars`), deterministic summary of her top pinned Private Note, latest WhatsApp headline, and latest CharGram update into live RP chat at Depth 2 — omitting volatile timestamps/counters and only updating when facts actually change so prompt prefix caches stay warm.
- **New App — `Her Private Notes` (Top-Bar Notes Icon, Drawer & Wand Menu):**
  - Captures her raw, unfiltered inner thoughts, suspicions, confessions, and late-night venting (`✨ AI Write` or manual memos) grounded across RP chat, active Plot Beat, WhatsApp drama, and CharGram comments — with pin/unpin, inline editing, deletion, and **Share to RP**.
- **CharWA Live DM Auto-Reply (`typing...`) & Voice-Note Waveform Bubbles:**
  - Sending a message as **You** in a Personal DM triggers a live animated **`typing...`** bubble and 1–3 realistic split reply bubbles via the `whatsapp` subsystem profile.
  - Voice-note messages (`🎤`) render with deterministic multi-bar waveforms, `0:00 / duration` simulated timer playback, optional `speechSynthesis` fallback, and collapsible transcripts.
- **Per-Subsystem Connection Profiles (`R4` — Zero-Mutation Token Cache Preservation):**
  - Bind dedicated TauriTavern **Connection Profiles** or **Model Targets** independently for **Plot Director**, **ComfyUI Image Prompt**, **CharGram Social**, **WhatsApp (CharWA)**, and **Vision Inspector** without ever switching your active RP profile or busting your main RP KV/prompt cache.
  - Routes dedicated profiles via `ConnectionManagerRequestService` (supporting `CONNECT_API_MAP` Chat Completion, Text Completion, proxy profiles, and `secret_id`) or `ChatCompletionService.processRequest(..., false)` with live `cachedTokens` telemetry badges and per-subsystem **Test** buttons in **Settings**.
- **Multi-Reference Fidelity & Permanent Face/Expression Lock (`R3`):**
  - `inspectAllSelectedReferences` inspects up to all 3 selected reference photos (fingerprint-cached & invalidated on Lasso/Crop edits, with geometric aspect-ratio fallback) before BOTH post/story idea generation and ComfyUI prompt drafting, synthesizing pose/angle/gaze compatibility constraints anchored to Ref #1.
  - Strengthened `stripExpressionMutations` (protecting the lock footer before stripping mouth/eye/gaze mutations), added `STRICT_FACE_FREEZE_NEGATIVE_BOOST`, and tightened `ModelSamplingFlux` (`max_shift: 0.65`, `base_shift: 0.45`).
- **Malaysian Spoken Prose & Mobile Dialogue Naturalness + Auto-Migration (`R2`):**
  - Upgraded `DEFAULT_NATURAL_PROSE_PROMPT`, `DEFAULT_IG_COMMENT_STYLE_PROMPT`, captions, and WhatsApp generators with natural clause-level Malay/English/Manglish code-switching, consistent social-register pronouns (`saya/awak`, `aku/kau`, `I/you`), authentic mobile shorthand (`kt`, `xde`, `mmg`, `mcm`, `je`, `ni`, `tu`, `weh`), and anti-caricature guards (preserving custom user prompts).
- **Comprehensive Reliability & Bug Fixes (`R1`):**
  - **Plot Director:** Preserves `native_first` active-preset priority while isolating `crp_*` extension prompts during structural JSON/OOC calls, prevents `TempResponseLength` from lowering preset max tokens, repairs truncated/malformed JSON (`cleanJsonBlock`) without double-prepending `{"title": "`, binds `input` + `change` listeners, persists `targetBeatCount`, fixes done->active slider demotion & active-beat deletion promotion, handles `ctx.groupId`, and prevents stale async `CHAT_CHANGED` overwrites.
  - **CharGram:** Fixes Profile Post Detail Modal auto-reply card replacement, rejects character-handle echoes on Random Replies, skips destructive re-renders while typing inside phone inputs, downscales uploaded photos (`1440px` JPEG), and protects manual follower edits via `profileVersion`.
  - **WhatsApp (`CharWA`):** Applies kinship sanitization to non-family groups/DMs, keeps search focus during typing, preserves composer drafts and backfill scroll position, restricts `You` in `Send as` to allowed chats, and prevents duplicate User DM creation.
  - **ComfyUI Ref Picker:** Fixes early Cancel races & `AbortController` timeouts across upload/queue/poll, and cleans up editor `window` drag listeners via `AbortController`.

## What's New in v3.16.0
- **WhatsApp (`CharWA`) — Generate One Curated Group at a Time + Prompt Group Type & Members First:**
  - Replaced the bulk 6-chat **Populate Her Phone** action with a focused single-group workflow (**+ New Group** / **+ New DM**).
  - Before generating a group, choose or type the **Group Type** (quick chips: *Work / Colleagues*, *Besties / Gossip*, *Family*, *Uni / Alumni*, *Neighbors / Taman*, *Hobby / Club*, *Secret / Drama*, or custom), specify **Members, Names, Roles & Personalities** (faithfully honored without dropping or renaming requested members), optionally set the topic/drama, emoji, group name, and history length (`10`, `15`, or `20` messages), while avoiding duplicates of existing chats on her phone.
- **Fixed CharGram UI Scroll-Reset Bug:**
  - Liking a post now updates the heart and like count **directly in the DOM** with zero re-render.
  - Commenting, deleting, replying, and generating AI comments/arguments now replace only the single post card via `replacePostCardInPlace` (preserving typed drafts, expanded prompt details, and exact scroll position).
  - `renderIgApp` now preserves scroll position and suppresses fade-slide re-animations (`crp-no-anim`) on same-view updates, and WhatsApp chats only jump to bottom when opening a chat, sending a message, or finishing **Continue (+8)**.
- **Upgraded Chat Image Prompting & Reference Picture Suitability:**
  - Chat image prompts now mirror Post Generation craft: concise character world/wardrobe lore context, single cohesive photographic framing, and an optional scene/framing steering input inside the Chat Image Modal.
  - Added `inspectReferenceFraming` (cached per reference photo with graceful fallback) plus a strict **Reference Picture Suitability** rule across chat & post generation so close-up selfie/portrait references never get forced into broken rear views, extreme side profiles, bird's-eye/worm's-eye angles, or tiny distant full-body shots.
- **Random User Replies to Maklang & Long Back-and-Forth Comment Arguments:**
  - Character comments now expose **Random Reply** (`generateRandomReplyToCharComment`) so random followers or the same opponent fire back at her, plus **🔥 Argue** (`generateCommentArgumentThread`) on every comment and in the post toolbar to generate escalating 4-turn alternating arguments (tap again to keep escalating endlessly) with chain context (`collectCommentChainContext`), visual thread indentation, and strict kinship sanitization.
- **Improved Roleplay & Chat Prompting (Auto-Migrated from v3.15.2):**
  - Upgraded `DEFAULT_NATURAL_PROSE_PROMPT` with **Emotional Inertia & Earned Shifts**, **Physical/Spatial/Wardrobe Continuity**, **Active Scene Ownership & Zero Godmoding**, **Pacing Calibration**, and sharper spoken rhythm—plus upgraded WhatsApp split-texting/timing realism and clean auto-migration from v3.15.2 defaults while keeping custom user prompts untouched.

## What's New in v3.15.2
- **Killed AI Positivity & Flattery Bias across Comments, Replies, Stories, WhatsApp & Main RP:**
  - **Removed hidden `"ALWAYS reply warmly"` override:** Fixed `buildAudienceAddressingRule`, which was silently forcing warm/polite replies even toward creepy or rude strangers. She can now respond with genuine disgust, cold dismissal, annoyance, defensiveness, or dry exhaustion depending on who commented.
  - **Realistic, mixed-to-negative public comment sections (not a flattering fan club):** Upgraded `DEFAULT_IG_COMMENT_STYLE_PROMPT` and unprompted comment/story casts so lewdness from strangers reads like real, intrusive, uncomfortable internet harassment (entitled, degrading, or hypocritical) rather than flattering compliments—mixed with moral policing, petty/envious snark, and grounded IRL voices.
  - **Unvarnished RP & WhatsApp Social Realism + Auto-Migration:** Updated `DEFAULT_NATURAL_PROSE_PROMPT` (live RP chat) and WhatsApp voice rules to kill artificial positivity/sycophancy across NPCs and bystanders, with automatic migration from v3.15.1 defaults while preserving custom prompts.

## What's New in v3.15.1
- **Commenter Perspective Engine ("Who Am I? Why Am I Commenting? How Would I Actually Type?"):**
  - **Private perspective-first reasoning (`who` → `text`):** Every AI Instagram comment, user-post reaction, and story reply now grounds the commenter's exact identity, anonymity level, and hidden motive privately inside `"who"` *before* writing `"text"` (e.g., an unfiltered shameless pervert / thirsty burner lurker vs. a cocky flirt vs. a petty/nosy acquaintance vs. a blunt IRL coworker/friend)—making unprompted comment threads genuinely vivid, varied, and rewarding.
  - **Zero Prompt-Parroting + Automatic Anti-Echo Retry:** Typing a comment direction (or WhatsApp topic direction) now translates your intent into lived-in human speech instead of echoing or quoting your prompt wording/labels back. Includes a deterministic `isCommentEchoingDirection` guard that automatically retries once if the LLM parrots your direction literally.
  - **Motive-Aware Character Replies (`angle` → `reply`):** When your character replies to comments (single or batch), she now silently reads *who* commented and *why* (including stored commenter `persona`) before crafting her comeback—cutting shutdowns or sly bait for shameless creeps, inside banter for coworkers, and personal chemistry for you.
  - **Auto-Migration for Existing Users:** Automatically upgrades previous default Natural Prose & IG Voice prompts in Settings while keeping any custom-edited prompts untouched.

## What's New in v3.15.0
- **Polished, Lively & Intuitive Smartphone UI:**
  - **Clean 5-tab bottom bar + top-bar Settings gear:** Fixed the old 4-column nav overflow and upgraded the phone overlay with frosted glass top/bottom bars, crisp active-tab accent indicators, smooth pop/slide micro-interactions, live unread badges, and automatic **CharGram ↔ WhatsApp Emerald** theme morphing.
- **Full WhatsApp Feature (`CharWA` — Her Groups, Multi-Day History, Member Curation & Personal DMs):**
  - **Auto-Populate Her Phone in 1 Click (`✨ Populate Her Phone`):** Generates 3–4 realistic WhatsApp Groups she's in (friends, workplace, family, or secret circles grounded in her Character Card, Lorebook, Plot Director & RP chat) PLUS 3–4 Personal 1-on-1 DMs—all generated directly inside TauriTavern with your active Chat Completion Preset as #1 authority.
  - **Tons of Multi-Day Message History (`📜 +15 Earlier History` & `✨ Continue (+8)`):** Tap **+15 Earlier History** repeatedly inside any group or DM to backfill rich multi-day backstory (`2 WEEKS AGO`, `LAST WEEK`, `3 DAYS AGO`, `YESTERDAY`, `TODAY`) with quoted replies, double-texting, blue read ticks, and emoji reactions—or tap **Continue (+8)** with an optional topic/drama direction prompt to keep the chat alive.
  - **Full Group & Member Curation (`👥 Curate`):** Create custom groups (`+ Group`), edit group name/icon/description, toggle whether `{{user}}` is in the group (or peek at her private groups), edit/add/remove every member's **Name, Role, Personality/Texting Style, and Admin badge**, or click **✨ AI Add Member** to invent someone new who fits the group's chemistry.
  - **Personal Messages (`+ DM`) & Interactive Composer:** Generate or create private 1-on-1 DMs (with You or any contact from her life), send messages as **Her**, **You**, or **any curated member**, attach photos, quote-reply, react (`😂 ❤️ 👀`), inline-edit/delete messages, or click **Share to RP** to drop a peeking snippet straight into your main TauriTavern chat.
  - **Quick Launch Anywhere:** Accessible from the bottom **WhatsApp** tab, the Extensions Drawer (**Open WhatsApp**), and the Wand Menu (**Open WhatsApp (CharWA)**).

## What's New in v3.14.0
- **Upload Photos to Post Directly for Your Character (or You) + Auto-Vision:**
  - **Post As switcher (`👩 Character` vs `🧑 You`):** Upload any photo from your device and publish it directly as a Feed Post or Story for your character (e.g. Maklang) OR for yourself — with quick **📤 Upload** buttons in the **Feed tray**, **Profile tab**, and **Studio tab** (no ComfyUI required!).
  - **Automatic follower comments & character replies:** Publishing an uploaded photo for your character automatically generates follower comments + her replies reacting to the real uploaded picture.
- **Visible, Easy-to-Use & Bulletproof Gemma 4 Vision:**
  - **Instant visual feedback everywhere:** Uploading a photo auto-inspects it with Gemma 4 Vision and displays a clear green **👁️ Gemma 4 Vision sees:** card right inside the composer (plus dedicated **👁️ Inspect Photo** and **✨ Vision Caption** buttons). Every Feed post card now has a 1-tap **👁️ Vision Scan / Re-scan** button right on the action bar, and **Settings** includes a 3-step Vision Quick Guide + **👁️ Test Vision Now** button.
  - **Direct Multimodal API Fallback:** If TauriTavern's `generateQuietPrompt` and `generateRaw` flatten/strip multimodal `image_url` blocks, CharGram now automatically escalates through `ChatCompletionService.processRequest` and `/api/backends/chat-completions/generate` with `image_inlining: true` and `detail: 'auto'`.
- **Natural Gemma 4 Prose & Realistic Instagram Voice Pack (Active Preset Priority):**
  - **Fixes stiff/melodramatic Gemma 4 prose in both IG & Main RP Chat:** Built-in editable **Natural Human Prose** prompt (cuts AI clichés like *"shiver down spine"*, *"breath hitched"*, *"eyes darkened with a mix of"*, and anti-echoes the user) plus a **Real Human Instagram Voice** prompt (casual thumb-typed 3–13 word phone comments, natural slang/code-switching, zero bot spam).
  - **Live RP Chat Sync + 1-Click Copy:** Optionally injects the Natural Prose guide into your live TauriTavern RP chat at Depth 1 (always deferring to your active preset as #1 authority), plus a **📋 Copy RP Prompt** button in Settings if you want to paste it straight into your TauriTavern preset.
- **Plot Director / Story Arc Architect (`🗺️ Plot` Tab — Full Author Spoilers & Live Progress):**
  - **Structure your entire plot perfectly:** Write your premise, planned twists, and endgame (full author spoilers encouraged!), then click **✨ AI Structure Plot (Active Preset)** to generate sequential multi-act beats (`Act 1`, `Act 2`, `Act 3`, `Climax`, `Epilogue`) with concrete scene goals, twists, and completion triggers—or build/reorder/edit beats manually.
  - **Live granular progress tracking & RP Chat Sync:** Track overall completion `%` and per-beat `0–100%` progress bars, click **📡 Scan Chat & Update Progress** (or enable auto-tracking every 2 replies) to automatically score progress and advance to the next beat, and live-inject the current active beat + subtle upcoming foreshadowing into your TauriTavern RP chat while keeping your active preset #1 priority.

## What's New in v3.13.1
- **Fixed Gemma 4 Vision silently dropping images in TauriTavern / SillyTavern:**
  - **Automatic temporary `image_inlining` boost:** SillyTavern/TauriTavern's `generateQuietPrompt({ quietImage })` silently drops inline images unless Chat Completion's **"Send inline images"** (`image_inlining`) is enabled. CharGram now temporarily enables `image_inlining` during Vision calls (and restores your exact prior setting immediately afterward).
  - **Silent image-drop detection & automatic multimodal fallback:** Added `isImageNotSeenResponse` detection (`NO_IMAGE_VISIBLE`, *"I can't see any image"*, *"no image attached"*, etc.) and a Vision-first routing order so if `generateQuietPrompt` silently drops the image, CharGram immediately escalates to OpenAI multimodal `generateRaw` (`image_url`) instead of accepting or caching a blind/hallucinated reply.
  - **Strict pixel-only inspection & `👁️ Test Vision` diagnostic:** `inspectImageWithVision` now strictly inspects pixels (ignoring unrelated chat history and never caching failed/blind text), supports `forceRefresh` on **👁️ Vision Caption**, and adds a 1-click **👁️ Test Vision** button in **Settings → Active Preset Inspector** (sending a deterministic red square with `"7"`) so you can verify your local Gemma 4 `mmproj` vision projector in seconds.

## What's New in v3.13.0
- **Gemma 4 31B Native Vision Image Captioning & Visual Awareness:**
  - **Real pixel-level image inspection:** Gemma 4 31B is natively multimodal—CharGram now inspects actual generated photos AND your own ("Me") uploaded photos via `quietImage` / multimodal `image_url` (with automatic text-only fallback if you switch to a text-only model), caches `visionDesc` per post/story/draft, and feeds real visual details into captions, follower comments, character replies, user-post reactions, and story replies.
  - **One-tap `👁️ Vision Caption` buttons:** Caption rendered drafts in **Studio** and your own uploaded photos in **My Post / My Story** directly from what Gemma 4 sees in the picture, with an expandable `👁️ Gemma 4 Vision sees...` preview on posts and drafts and a toggle in **Settings**.
- **Permanent Double-Down Face & Expression Lock (Prompts + ComfyUI Model Flow):**
  - **Frozen face & expression by default:** Enabled permanently (`strictFaceFreeze: true`) with prominent **🔒 Double-Down Face Lock (No Expression Change)** buttons in **IG Studio**, **Chat Image Modal**, and **Settings**.
  - **Prompt layer:** Blocks expression chips, strips expression-altering words (`smiling widely`, `winking`, `pouting`, `open mouth`, etc.) even on manually edited prompts, and instructs changing ONLY background, lighting, body pose, hands, props, and outfit while keeping her original facial expression 100% untouched.
  - **ComfyUI model flow layer:** Always splices `vae` reference latents on `TextEncodeQwenImage21`, permanently guards against expression drift in both Turbo & High Detail negative prompts + appends `STRICT_FACE_FREEZE_NEGATIVE_BOOST`, and tightens `ModelSamplingFlux` (`max_shift: 0.65`, `base_shift: 0.45`) for maximum identity fidelity.
- **Blunt User Comment Prompt Priority & Reliability Fixes:**
  - **Comment direction followed bluntly:** Typing a prompt in a post's comment direction box now elevates it to top-priority across ALL generated comments (without watering it down with unrelated workplace archetypes) and carries the thread vibe into character batch replies.
  - **Reliability audit fixes:** Added ComfyUI polling transient-network retry (up to 4 retries) + 10-minute timeout guard so generation never locks up, added a live **Cancel** button to the Chat Image Modal, preserved `visionDesc` across draft/post/story conversions, and surfaced auto-reply warnings instead of silent failures.

## What's New in v3.12.0
- **Always routes through TauriTavern's Native Active Preset Pipeline first:**
  - **Fixes `generateRaw` bypassing your active preset:** All extension AI calls (Chat Image Prompts, IG Studio Posts/Stories, Captions, Comments, Replies, Story Replies, Bios, and Status Notes) now run through TauriTavern's native `generateQuietPrompt` active-preset pipeline FIRST by default—preserving every enabled toggle, `prompt_order` (`100001`), multi-role turn, depth injection, `{{setvar}}`/`{{getvar}}` macro, World Info, and sampler setting in your active preset (while still preserving entries whose `injection_trigger` excludes `quiet`).
  - **Settings → Preset Routing Mode & 🧪 Test Preset:** Verify your active preset live in one click right inside **Settings → Active Preset Inspector**, or switch between `Native Active Preset Pipeline first` (default) and `Raw Preset Sandwich first`.
- **Photo-aware Instagram Comments, Replies, Stories, Captions, Bios & Notes:**
  - **Real visual context in every comment & reply:** Automatically extracts a clean summary of what is actually visible in the generated photo or story (stripping ComfyUI boilerplate & facial-lock footers) and feeds it into follower comments, single character replies, batch replies, user-post reactions, and story replies so commenters react to the real outfit, pose, lighting, props, and scene instead of guessing from a short caption.
  - **Anti-slop realism & richer follower variety:** Upgraded comment and reply prompts with anti-repetition rules, distinct follower archetypes (coworker/friend referencing her job, cheeky/flirty mutual, casual followers asking specific questions), snappy 5–18 word human IG banter, and full **Custom Prompt Guide** propagation across captions, comments, replies, bios, and status notes.
- **Native Gemma 4 API format compatibility:**
  - **Native Gemma 4 thinking-tag stripping:** `stripReasoningBlocks` now cleanly removes Gemma 4's native `<|thought>...</|thought>`, `<|thought>...<thought|>`, and `<|channel>thought...<channel|>` blocks so chain-of-thought tokens never break JSON parsing or leak into captions/comments.
  - **Strict role-alternating message builder:** Added `main_api_role_safe` fallback merging leading system turns and enforcing strict `user`/`assistant` alternation so strict endpoints (Chutes, OpenRouter, vLLM, llama.cpp running Gemma 4) never fail with `"Roles must alternate"` template errors.

## What's New in v3.11.0
- **Full Uncensored Preset Enforcement across the entire extension:**
  - **Complete preset & jailbreak extraction:** Reads live preset prompts from `chatCompletionSettings` / `oai_settings` / `PresetManager`, falls back to `jailbreak_prompt` / `nsfw_prompt` / `main_prompt` when enabled built-in entries have empty content, includes Character Card `post_history_instructions` (UJB) & `system_prompt`, and detects all assistant prefill fields (`assistant_prefill`, `prefill`, `start_reply_with`).
  - **Universal string + prefill Main API sandwich & JSON prefill preservation:** Works on every TauriTavern / SillyTavern build (both structured-array and string+`prefill` `generateRaw`), preserves your uncensoring assistant prefill even on JSON calls (posts, comments, replies, story replies), routes Bios & Status Notes through the full preset sandwich, and automatically preserves jailbreak entries whose `injection_trigger` excludes `quiet`.
  - **Stronger refusal detection & continuation-prefill recovery:** Catches subtle, Malay, JSON-embedded, and reference-image-mentioning refusals, automatically retries with a continuation prefill if an upstream model refuses, and removes safety-trigger words and forced-clothing phrasing from image prompts.

## What's New in v3.10.2
- **Warm public follower replies using "saya", "Kaklin", or "Alin" (never DM refusals):** Fixed follower & story reply prompts so she always replies warmly and naturally to public followers/mutuals using **"saya"**, **"Kaklin"**, or **"Alin"** instead of **"Maklang"** (which stays reserved exclusively for talking directly to you), without triggering "don't open DMs from strangers" refusals.

## What's New in v3.10.1
- **Private family addressing ("Maklang") reserved strictly for you:** She now only uses **"Maklang"** / **"Mak Lang"** when speaking directly to you (replying to your comments, your posts, or your stories). When writing public captions/bios/notes or replying to random followers/strangers, she switches to normal pronouns (`saya`/`aku`/`I`), and random strangers will never call her "Maklang" either.

## What's New in v3.10.0
- **Character replies to random people's comments too:** Every random follower comment (and your own comments) now has a **Reply** button so your character can reply directly with `@handle`, plus a one-tap **💬 Character Reply** button for unanswered comments and automatic character replies after generating follower comments.
- **Create Your Own ("Me") Posts & Stories + Story Replies:** Tap **Your Story** or **My Post** right in the Feed to publish your own photo or styled text-card Post or Story—your character and random followers automatically react and comment on your posts and reply to your stories right inside the upgraded interactive **Story Viewer** (where your character can also reply to random people's story replies!).
- **Captions that genuinely reflect her job & persona:** Expanded Character Card extraction (`description`, `personality`, `scenario`, `mes_example`, lorebooks, and World Info) is now always included in caption, bio, status note, and comment prompts (even when active presets are on), plus a dedicated **✨ Caption** button in Studio.

## What's New in v3.9.0
- **Chat Image & IG Studio fully decoupled:** **Generate Image (from Chat)** (`state.chatLastPrompt`) and **IG Post & Story Studio** (`state.studioLastPrompt`) now keep completely separate prompt editors and pipelines—prompting an Instagram Post/Story in Studio no longer inherits the last chat prompt or pulls unrelated chat scenes into your IG post.
- **Custom Extension Design / Style Guide Prompt:** Add a persistent custom prompt guide (in **Settings**, **IG Studio**, or the **Chat Image Modal**) to steer visual design, lighting, outfits, framing, and aesthetics across all generations.
- **Permanent Facial & Glasses Lock:** Facial, glasses, hair, and reference-image locking is now enforced at every layer—inside drafted prompts, inside `executeComfyGeneration` (even when you manually edit a prompt before clicking **Run This Prompt**), inside ComfyUI `vae` reference latents, and in both Turbo and High Detail negative prompts.

## What's New in v3.8.0
- **True Main API + Active Uncensoring Preset routing for image prompts:** Image prompt generation now always routes through TauriTavern's active Main API (`ctx.mainApi`) with the full active preset sandwich (`pre-chat` → character/lore → untruncated recent chat → user request → post-history/jailbreak/uncensoring prompts → assistant prefill), and no longer silently substitutes a hardcoded local template if the Main API fails or refuses.
- **Actual latest chat messages (no IG bundle overwrite or 350-char cutoff):** **Generate Image (from Chat)** and **Draft / Regenerate Prompt** now read the actual latest chat messages directly (stripping `<think>` reasoning blocks and preserving up to 1,800 chars at the tail of long messages) instead of pre-running an Instagram post bundle that overwrote the chat scene.
- **Consistent Face + Glasses Lock & Reference Image format everywhere:** Both **Generate Image (from Chat)** and **IG Studio** share the same `Face+Glasses Lock (Local Match)` / `Loose Reference` control and enforce the exact reference-image anchor (`place the woman from the reference image...`) plus full face, glasses, hair, and identity lock on every drafted prompt while still letting you freely edit anything in the Prompt Editor before clicking **Run This Prompt**.

## What's New in v3.7.0
- **Exact Steps Picker in every media generator:** Choose your exact sampling step count (`1–50` or quick chips `4 / 8 / 12 / 16 / 20 / 28`) directly inside **Post & Story Studio** and the **Generate Image (from Chat)** modal—`buildWorkflow` now honors your exact step count in both Turbo and High Detail modes without clamping.
- **Draft & Edit ComfyUI Prompts before generating:** Both **Studio** and the **Chat Image Modal** include an always-available **Prompt Editor** with **Draft / Regenerate Prompt** (generate the English prompt first without starting ComfyUI) and **Run This Prompt** so you can tweak clothing, pose, lighting, or details before running ComfyUI.

## What's New in v3.6.0
- **Fixed TauriTavern Active Preset adherence across all CharGram AI features:**
  - **Live `prompt_order` (`100001`) priority:** Prioritizes TauriTavern's active Chat Completion prompt order (`100001`) over legacy `100000`, strictly respects enabled/disabled toggles, never force-reinjects disabled `main`/`nsfw`/`jailbreak` prompts, and expands `{{char}}` / `{{user}}` / variable macros via `substituteParams()`.
  - **Zero truncation:** Removed the 4,000-character preset slice that previously cut off bottom style/post-history instructions.
  - **No double-injection & reasoning-safe token limits:** Sends clean task directives to native `generateQuietPrompt()` without duplicating the preset and without tiny `responseLength` caps (`80`–`420`) that starved thinking/reasoning models into silent fallbacks.
  - **Full multi-role `generateRaw` fallback:** If an endpoint rejects quiet system prompts, falls back to a complete, role-preserving message array built from your active preset, character lorebooks, and recent chat.
  - **Active Preset Inspector in Settings:** View the detected preset name, order source (`100001`), active prompt count, full character size, reasoning detection, and last execution path right inside CharGram Settings.

## What's New in v2.0.0
- **Fixed the "only changed the hijab / didn't move pose or expression" issue:**
  - **New Scene mode (default):** Omits `vae` on `TextEncodeQwenImage21` (`keep_vision=True`) so Qwen3-VL passes her face & glasses semantically **without** pixel-locking the original pose, background, outfit, or expression.
  - **In-Place Edit mode:** Connects `vae` (`ref_latents`) for strict pixel-locked edits with imperative 4-part edit prompts.
  - **High Detail mode:** Bypasses the 8-step Turbo LoRA (20 steps, CFG 3.5) for sharper facial expressions & glasses.
  - **Expression Quick-Chips:** Pick an exact expression (`Warm Smile`, `Big Laugh`, `Shy Glance`, `Wink`, `Sleepy Calm`, `Excited`, `Looking Away`, `Pouting`, `Surprised`, `Confident`).
  - **Strict age-word stripping** + face & glasses lock.
  - **Reliable LLM calls:** Uses `generateRaw` first so OpenAI-compatible endpoints like Chutes never reject empty `messages: []`.
- **Full Instagram-style UI (`CharGram`):**
  - **Feed:** Stories ring, vertical posts, likes, captions, comments, AI mutual-friend comments, auto replies to your comments, Share-to-Chat.
  - **Profile:** Avatar with Story ring, floating Status Note bubble, editable bio/handle/followers, 3-column grid.
  - **Studio (one unified generator):** Pick 1–3 saved reference photos (Lasso / Crop / Resize), dictate what she posts or let Gemma 4 generate the idea + caption, pick `Post 4:5` / `Square 1:1` / `Story 9:16`, preview the result, and choose **Publish Post**, **Publish Story**, **Send to Chat**, or **Discard** (plus Unpublished Drafts tray).
  - **Autonomous while chatting:** Optional auto-update Status Note and auto-create Stories/Posts every N replies (either saved as Drafts for your approval or auto-published).

## Install / Update in TauriTavern
1. **Extensions → Download Extensions & Assets → Install Extension**:
   ```
   https://github.com/syaheem/comfy-ref-picker
   ```
2. Reload TauriTavern.
3. Open via **wand icon → `Open Instagram (CharGram)`** or **Extensions → `ComfyUI Ref Picker & IG`**.
