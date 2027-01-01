import { useState, useRef, useEffect } from 'react';
import {
  Send,
  Wand2,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Instagram,
  Sparkles,
  BookOpen,
  SlidersHorizontal,
} from 'lucide-react';
import {
  ChatMessage,
  ExtensionSettings,
  PersonaContext,
  timeAgo,
} from '../core/comfyRefEngine';
import { ResilientImage } from './ResilientImage';

interface ChatSimulatorPanelProps {
  chat: ChatMessage[];
  persona: PersonaContext;
  settings: ExtensionSettings;
  followers: number;
  lastPrompt: string;
  avatarUrl: string;
  onSendMessage: (text: string) => void;
  onUpdatePersona: (patch: Partial<PersonaContext>) => void;
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => void;
  onOpenChatImageModal: () => void;
  onFocusCharGramTab: (tab: 'feed' | 'studio' | 'profile' | 'settings') => void;
}

export function ChatSimulatorPanel({
  chat,
  persona,
  settings,
  followers,
  lastPrompt,
  avatarUrl,
  onSendMessage,
  onUpdatePersona,
  onUpdateSettings,
  onOpenChatImageModal,
  onFocusCharGramTab,
}: ChatSimulatorPanelProps) {
  const [draftMsg, setDraftMsg] = useState('');
  const [wandOpen, setWandOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [presetOpen, setPresetOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chat.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftMsg.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setDraftMsg('');
  };

  return (
    <section
      aria-label="TauriTavern Chat Simulator"
      className="flex flex-col h-full bg-[#11151d] border border-[#1d2430] rounded-xl overflow-hidden"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[#1d2430] bg-[#0e1219]">
        <div className="flex items-center gap-3 min-w-[200px] flex-1">
          <ResilientImage
            src={avatarUrl}
            alt={persona.charName}
            className="w-9 h-9 rounded-full object-cover border border-[#2a3342] shrink-0"
          />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#f4f6fa] truncate">
              TauriTavern Chat · {persona.charName}
            </h2>
            <div className="flex items-center gap-1.5 text-xs text-[#8d98aa] font-mono-tabular">
              <span className="whitespace-nowrap">{chat.length} messages</span>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">{followers.toLocaleString()} IG followers</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPresetOpen((v) => !v)}
            aria-expanded={presetOpen}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              presetOpen
                ? 'bg-[#1a2232] border-[#3b82f6] text-[#f4f6fa]'
                : 'bg-[#161b26] border-[#263042] text-[#c4cddb] hover:text-white hover:border-[#37445c]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Preset & Lore
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            aria-expanded={drawerOpen}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              drawerOpen
                ? 'bg-[#1a2232] border-[#3b82f6] text-[#f4f6fa]'
                : 'bg-[#161b26] border-[#263042] text-[#c4cddb] hover:text-white hover:border-[#37445c]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Ext Drawer
          </button>
        </div>
      </div>

      {/* Collapsible Active Preset & Lorebook Context */}
      {presetOpen && (
        <div className="px-5 py-4 border-b border-[#1d2430] bg-[#0c1016] space-y-3 max-h-64 overflow-y-auto">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#e2e8f0]">
              Active Chat Completion Preset (Primary Authority)
            </span>
            <label className="inline-flex items-center gap-2 text-xs text-[#9aa4b2] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.useActivePreset}
                onChange={(e) => onUpdateSettings({ useActivePreset: e.target.checked })}
                className="accent-[#3b82f6] rounded"
              />
              Inject first
            </label>
          </div>
          <textarea
            aria-label="Active Chat Completion Preset"
            value={persona.activePreset}
            onChange={(e) => onUpdatePersona({ activePreset: e.target.value })}
            rows={2}
            className="w-full bg-[#131823] border border-[#242e3f] rounded-lg px-3 py-2 text-xs text-[#e6ebf5] focus:outline-none focus:border-[#3b82f6] resize-none"
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-xs text-[#8d98aa] mb-1">Current Scenario</span>
              <textarea
                value={persona.scenario}
                onChange={(e) => onUpdatePersona({ scenario: e.target.value })}
                rows={2}
                className="w-full bg-[#131823] border border-[#242e3f] rounded-lg px-3 py-2 text-xs text-[#e6ebf5] focus:outline-none focus:border-[#3b82f6] resize-none"
              />
            </label>
            <div>
              <span className="block text-xs text-[#8d98aa] mb-1">
                Embedded Lorebook ({persona.lorebook.length} entries)
              </span>
              <ul className="space-y-1 text-xs text-[#b5c0d0] bg-[#131823] border border-[#242e3f] rounded-lg p-2.5 max-h-20 overflow-y-auto">
                {persona.lorebook.map((entry, idx) => (
                  <li key={idx} className="truncate">
                    {entry}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Collapsible TauriTavern Extensions Drawer */}
      {drawerOpen && (
        <div className="px-5 py-4 border-b border-[#1d2430] bg-[#0c1016] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#e2e8f0]">
              ComfyUI Ref Picker & IG Drawer
            </span>
            <span className="text-xs text-[#8d98aa] font-mono-tabular">
              {settings.genMode === 'edit' ? 'Face+Glasses Lock' : 'Loose Reference'} ·{' '}
              {settings.qualityMode === 'detail' ? 'Detail 20-step' : 'Turbo 8-step'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={onOpenChatImageModal}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#2563eb] hover:bg-[#1d4ed8] text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Generate Image
            </button>
            <button
              type="button"
              onClick={() => onFocusCharGramTab('feed')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#182030] hover:bg-[#222d42] border border-[#2a364b] text-[#e6ebf5] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Instagram className="w-3.5 h-3.5" />
              Open Feed
            </button>
            <button
              type="button"
              onClick={() => onFocusCharGramTab('studio')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#182030] hover:bg-[#222d42] border border-[#2a364b] text-[#e6ebf5] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Post Studio
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-[#c4cddb]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoPostEnabled}
                onChange={(e) => onUpdateSettings({ autoPostEnabled: e.target.checked })}
                className="accent-[#3b82f6]"
              />
              Auto-create IG Story / Post while chatting
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoOnReply}
                onChange={(e) => onUpdateSettings({ autoOnReply: e.target.checked })}
                className="accent-[#3b82f6]"
              />
              Auto-send image to chat after replies
            </label>
          </div>

          <details className="text-xs">
            <summary className="cursor-pointer text-[#8d98aa] hover:text-[#e2e8f0] select-none">
              Show Last Prompt Used
            </summary>
            <p className="mt-1.5 p-2.5 rounded-lg bg-[#131823] border border-[#242e3f] text-[#cbd5e1] font-mono text-[11px] leading-relaxed break-words">
              {lastPrompt || '(none yet — generate an image first)'}
            </p>
          </details>
        </div>
      )}

      {/* Chat Transcript */}
      <div
        ref={scrollRef}
        data-testid="chat-transcript"
        className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
      >
        {chat.map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-3 ${msg.isUser ? 'flex-row-reverse' : 'flex-row'}`}
          >
            {!msg.isUser ? (
              <ResilientImage
                src={avatarUrl}
                alt={msg.name}
                className="w-8 h-8 rounded-full object-cover border border-[#283244] shrink-0 mt-0.5"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-[#1e293b] border border-[#334155] flex items-center justify-center text-xs font-semibold text-[#e2e8f0] shrink-0 mt-0.5">
                {msg.name.slice(0, 1).toUpperCase()}
              </div>
            )}

            <div className={`max-w-[82%] space-y-1.5 ${msg.isUser ? 'items-end text-right' : 'items-start'}`}>
              <div
                className={`flex items-center gap-2 text-xs text-[#8d98aa] ${
                  msg.isUser ? 'justify-end' : 'justify-start'
                }`}
              >
                <span className="font-medium text-[#cbd5e1]">{msg.name}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{timeAgo(msg.sendDate)}</span>
              </div>

              <div
                className={`rounded-xl px-3.5 py-2.5 text-sm leading-relaxed text-left ${
                  msg.isUser
                    ? 'bg-[#1d3354] border border-[#2b4c7e] text-[#f1f5f9]'
                    : 'bg-[#161c27] border border-[#232c3d] text-[#e6ebf5]'
                }`}
              >
                {msg.mes && <p className="whitespace-pre-wrap">{msg.mes}</p>}
                {msg.image && (
                  <div className={msg.mes ? 'mt-2.5' : ''}>
                    <ResilientImage
                      src={msg.image}
                      alt={msg.imageTitle || 'Generated CharGram image'}
                      className="w-full max-w-[260px] rounded-lg object-cover border border-[#2c374c]"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Composer + Wand Menu */}
      <div className="relative px-4 py-3 border-t border-[#1d2430] bg-[#0e1219]">
        {wandOpen && (
          <div
            role="menu"
            aria-label="Extensions Wand Menu"
            className="absolute bottom-16 left-4 w-64 bg-[#151b26] border border-[#2b364a] rounded-xl shadow-2xl p-1.5 z-20 space-y-0.5"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setWandOpen(false);
                onOpenChatImageModal();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#e6ebf5] hover:bg-[#1f293a] transition-colors text-left cursor-pointer"
            >
              <ImageIcon className="w-4 h-4 text-[#60a5fa]" />
              Generate Image (from Chat)
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setWandOpen(false);
                onFocusCharGramTab('feed');
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#e6ebf5] hover:bg-[#1f293a] transition-colors text-left cursor-pointer"
            >
              <Instagram className="w-4 h-4 text-[#f472b6]" />
              Open Instagram (CharGram)
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setWandOpen(false);
                onFocusCharGramTab('studio');
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#e6ebf5] hover:bg-[#1f293a] transition-colors text-left cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#fbbf24]" />
              IG Post / Story Studio
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setWandOpen((v) => !v)}
            aria-label="Open extensions wand menu"
            aria-expanded={wandOpen}
            className={`w-10 h-10 rounded-lg border flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
              wandOpen
                ? 'bg-[#1f2b40] border-[#3b82f6] text-white'
                : 'bg-[#161b26] border-[#263042] text-[#c4cddb] hover:text-white hover:border-[#37445c]'
            }`}
          >
            <Wand2 className="w-4 h-4" />
          </button>

          <input
            type="text"
            aria-label="Message Alin in TauriTavern chat"
            value={draftMsg}
            onChange={(e) => setDraftMsg(e.target.value)}
            placeholder={`Message ${persona.charName} (grows IG followers organically)...`}
            className="flex-1 min-w-0 h-10 bg-[#141923] border border-[#242e3f] rounded-lg px-3.5 text-sm text-[#f4f6fa] placeholder:text-[#6f7c91] focus:outline-none focus:border-[#3b82f6]"
          />

          <button
            type="submit"
            disabled={!draftMsg.trim()}
            aria-label="Send chat message"
            className="h-10 px-4 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            Send
          </button>
        </form>
      </div>
    </section>
  );
}
