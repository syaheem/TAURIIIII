import { useState, useRef } from 'react';
import { X, RefreshCw, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  IgData,
  IgPost,
  MAX_REFS,
  ReferencePhoto,
  simulateBio,
  simulateStatusNote,
  timeAgo,
} from '../core/comfyRefEngine';
import { ResilientImage } from './ResilientImage';
import { PostCard } from './CharGramPanel';

/* --- v3.5.0 Chat Image Modal --- */
interface ChatImageModalProps {
  library: ReferencePhoto[];
  selectedRefIds: string[];
  editedDataUrls: Record<string, string>;
  lastPrompt: string;
  isGenerating: boolean;
  onToggleRef: (id: string) => void;
  onUploadRefs: (files: FileList) => void;
  onRegeneratePrompt: () => string;
  onRunGeneration: (customPrompt?: string) => Promise<{ ok: boolean; msg: string; prompt?: string }>;
  onClose: () => void;
}

export function ChatImageModal({
  library,
  selectedRefIds,
  editedDataUrls,
  lastPrompt,
  isGenerating,
  onToggleRef,
  onUploadRefs,
  onRegeneratePrompt,
  onRunGeneration,
  onClose,
}: ChatImageModalProps) {
  const [promptDraft, setPromptDraft] = useState(lastPrompt);
  const [promptExpanded, setPromptExpanded] = useState(Boolean(lastPrompt));
  const [status, setStatus] = useState<{ msg: string; cls: '' | 'ok' | 'err' }>({ msg: '', cls: '' });
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleGenerate = async (customPrompt?: string) => {
    setStatus({
      msg: customPrompt
        ? 'Running Qwen-Image-2.1 with your edited prompt...'
        : 'Reading active preset, lorebooks & last 3 chat messages...',
      cls: '',
    });
    const res = await onRunGeneration(customPrompt);
    if (res.prompt) {
      setPromptDraft(res.prompt);
      setPromptExpanded(true);
    }
    setStatus({ msg: res.msg, cls: res.ok ? 'ok' : 'err' });
  };

  const handleRegenPrompt = () => {
    const fresh = onRegeneratePrompt();
    setPromptDraft(fresh);
    setPromptExpanded(true);
    setStatus({
      msg: 'Prompt regenerated from active preset + last 3 messages. Edit above or click Run This Prompt.',
      cls: 'ok',
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Generate Image from Chat"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-[#11151d] border border-[#253044] rounded-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#1d2430]">
          <h3 className="text-sm font-semibold text-white">Generate Image (from Chat)</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Generate Image modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8a96a8] hover:text-white hover:bg-[#1a2232] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5 overflow-y-auto">
          <div className="grid grid-cols-3 gap-2.5 max-h-56 overflow-y-auto p-2 bg-[#0b0e14] border border-[#1d2430] rounded-lg">
            {library.map((item) => {
              const selIdx = selectedRefIds.indexOf(item.id);
              const isSelected = selIdx >= 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onToggleRef(item.id)}
                  aria-label={`${isSelected ? 'Deselect' : 'Select'} ${item.name}`}
                  className={`relative aspect-square rounded-lg overflow-hidden border-2 cursor-pointer ${
                    isSelected ? 'border-[#3b82f6]' : 'border-[#232b3a]'
                  }`}
                >
                  <ResilientImage
                    src={editedDataUrls[item.id] || item.dataUrl}
                    alt={item.name}
                    className="w-full h-full object-cover"
                  />
                  {isSelected && (
                    <span className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-[#2563eb] text-white text-[10px] font-bold font-mono-tabular flex items-center justify-center">
                      {selIdx + 1}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={() => handleGenerate()}
            className="w-full py-2.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-50 text-sm font-semibold text-white transition-colors cursor-pointer"
          >
            {isGenerating ? 'Generating...' : 'Generate'}
          </button>

          {status.msg && (
            <div
              className={`text-xs rounded-lg px-3 py-2 border ${
                status.cls === 'err'
                  ? 'bg-[#211216] border-[#612731] text-[#fca5a5]'
                  : status.cls === 'ok'
                  ? 'bg-[#102018] border-[#23563a] text-[#86efac]'
                  : 'bg-[#0c1017] border-[#212a3a] text-[#9aa4b2]'
              }`}
            >
              {status.msg}
            </div>
          )}

          <div className="border-t border-[#1d2430] pt-2.5 space-y-2">
            <button
              type="button"
              onClick={() => setPromptExpanded((v) => !v)}
              className="text-xs text-[#9aa4b2] hover:text-white cursor-pointer"
            >
              {promptExpanded ? 'Hide editable prompt' : 'Show / Edit prompt used'}
            </button>

            {promptExpanded && (
              <div className="space-y-2">
                <textarea
                  aria-label="Editable Qwen-Image prompt"
                  value={promptDraft}
                  onChange={(e) => setPromptDraft(e.target.value)}
                  rows={4}
                  placeholder="Generated English prompt will appear here..."
                  className="w-full bg-[#0b0e14] border border-[#242e3f] rounded-lg p-2.5 text-xs font-mono text-[#dce3ee] focus:outline-none focus:border-[#3b82f6]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleRegenPrompt}
                    className="py-1.5 px-3 rounded-lg bg-[#1a2232] hover:bg-[#243047] border border-[#2a364b] text-xs font-medium text-[#e2e8f0] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Regenerate Prompt
                  </button>
                  <button
                    type="button"
                    disabled={isGenerating || !promptDraft.trim()}
                    onClick={() => handleGenerate(promptDraft.trim())}
                    className="py-1.5 px-3 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
                  >
                    Run This Prompt
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between pt-1">
            <div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) onUploadRefs(e.target.files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="px-3 py-1.5 rounded-lg bg-[#161c27] hover:bg-[#1f2838] border border-[#273245] text-xs font-medium text-[#cbd5e1] cursor-pointer"
              >
                + Add Photo
              </button>
            </div>
            <span className="text-xs text-[#8a96a8] font-mono-tabular">
              {selectedRefIds.length} / {MAX_REFS} selected
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* --- Fullscreen Story Viewer --- */
interface StoryViewerModalProps {
  ig: IgData;
  avatarUrl: string;
  startIndex: number;
  onDeleteStory: (storyId: string) => void;
  onReplyToStory: (storyCaption: string, replyText: string) => void;
  onClose: () => void;
}

export function StoryViewerModal({
  ig,
  avatarUrl,
  startIndex,
  onDeleteStory,
  onReplyToStory,
  onClose,
}: StoryViewerModalProps) {
  const [idx, setIdx] = useState(Math.max(0, Math.min(ig.stories.length - 1, startIndex)));
  const [reply, setReply] = useState('');

  const story = ig.stories[idx];
  if (!story) return null;

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const val = reply.trim();
    if (!val) return;
    onReplyToStory(story.caption, val);
    setReply('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Story Viewer"
      className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-0 sm:p-4"
    >
      <div className="relative w-full max-w-[420px] h-full sm:h-[86vh] bg-[#080a0f] sm:rounded-2xl overflow-hidden flex flex-col justify-between border border-[#1f2634]">
        <ResilientImage
          src={story.dataUrl}
          alt={story.caption || 'CharGram Story'}
          className="absolute inset-0 w-full h-full object-cover"
        />

        {/* Top overlay */}
        <div className="relative z-10 p-3.5 bg-gradient-to-b from-black/80 via-black/40 to-transparent space-y-2.5">
          <div className="flex gap-1">
            {ig.stories.map((s, i) => (
              <div key={s.id} className="flex-1 h-1 rounded-full bg-white/30 overflow-hidden">
                <div className={`h-full bg-white ${i <= idx ? 'w-full' : 'w-0'}`} />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <ResilientImage
                src={avatarUrl}
                alt={ig.profile.displayName}
                className="w-8 h-8 rounded-full object-cover border border-white/30"
              />
              <div>
                <div className="text-xs font-semibold text-white">{ig.profile.handle}</div>
                <div className="text-[11px] text-white/75 font-mono-tabular">
                  {timeAgo(story.createdAt)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  onDeleteStory(story.id);
                  if (ig.stories.length <= 1) onClose();
                  else setIdx((i) => Math.max(0, Math.min(i, ig.stories.length - 2)));
                }}
                aria-label="Delete story"
                className="w-8 h-8 rounded-full bg-black/50 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close story viewer"
                className="w-8 h-8 rounded-full bg-black/50 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Navigation controls */}
        <div className="relative z-10 flex items-center justify-between px-2 pointer-events-none">
          <button
            type="button"
            disabled={idx === 0}
            onClick={() => setIdx((i) => Math.max(0, i - 1))}
            aria-label="Previous story"
            className="pointer-events-auto w-9 h-9 rounded-full bg-black/45 hover:bg-black/75 disabled:opacity-0 text-white flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (idx < ig.stories.length - 1) setIdx((i) => i + 1);
              else onClose();
            }}
            aria-label="Next story"
            className="pointer-events-auto w-9 h-9 rounded-full bg-black/45 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Bottom caption + reply */}
        <div className="relative z-10 p-4 bg-gradient-to-t from-black/85 via-black/50 to-transparent space-y-2.5">
          {story.caption && (
            <p className="text-sm text-white leading-snug drop-shadow">{story.caption}</p>
          )}
          <form onSubmit={handleSend} className="flex items-center gap-2">
            <input
              type="text"
              aria-label="Reply to story"
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder="Reply to story (sends to chat)..."
              className="flex-1 bg-black/60 border border-white/25 rounded-full px-3.5 py-2 text-xs text-white placeholder:text-white/65 focus:outline-none focus:border-white"
            />
            <button
              type="submit"
              disabled={!reply.trim()}
              className="px-3.5 py-2 rounded-full bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
            >
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

/* --- Edit Profile Modal --- */
interface EditProfileModalProps {
  ig: IgData;
  library: ReferencePhoto[];
  editedDataUrls: Record<string, string>;
  recentChat: string;
  onSave: (patch: Partial<IgData['profile']>) => void;
  onClose: () => void;
}

export function EditProfileModal({
  ig,
  library,
  editedDataUrls,
  recentChat,
  onSave,
  onClose,
}: EditProfileModalProps) {
  const [displayName, setDisplayName] = useState(ig.profile.displayName);
  const [handle, setHandle] = useState(ig.profile.handle);
  const [statusNote, setStatusNote] = useState(ig.profile.statusNote);
  const [bio, setBio] = useState(ig.profile.bio);
  const [followers, setFollowers] = useState(String(ig.profile.followers));
  const [following, setFollowing] = useState(String(ig.profile.following));
  const [avatarRefId, setAvatarRefId] = useState(ig.profile.avatarRefId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      displayName: displayName.trim() || ig.profile.displayName,
      handle: handle.trim().replace(/^@/, '') || ig.profile.handle,
      statusNote: statusNote.trim(),
      statusUpdatedAt: Date.now(),
      bio: bio.trim(),
      followers: Math.max(0, Number(followers) || 0),
      following: Math.max(0, Number(following) || 0),
      avatarRefId,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit CharGram Profile"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-[#11151d] border border-[#253044] rounded-xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#1d2430]">
          <h3 className="text-sm font-semibold text-white">Edit Profile</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Edit Profile modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8a96a8] hover:text-white hover:bg-[#1a2232] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          <label className="block space-y-1">
            <span className="text-xs text-[#8a96a8]">Display Name</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full bg-[#0b0e14] border border-[#242e3f] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#3b82f6]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-[#8a96a8]">Handle</span>
            <input
              type="text"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              className="w-full bg-[#0b0e14] border border-[#242e3f] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#3b82f6]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-[#8a96a8]">Status Note</span>
            <input
              type="text"
              maxLength={60}
              value={statusNote}
              onChange={(e) => setStatusNote(e.target.value)}
              className="w-full bg-[#0b0e14] border border-[#242e3f] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#3b82f6]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-[#8a96a8]">Bio</span>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full bg-[#0b0e14] border border-[#242e3f] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#3b82f6]"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs text-[#8a96a8]">Followers</span>
              <input
                type="number"
                value={followers}
                onChange={(e) => setFollowers(e.target.value)}
                className="w-full bg-[#0b0e14] border border-[#242e3f] rounded-lg px-3 py-2 text-xs font-mono-tabular text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-[#8a96a8]">Following</span>
              <input
                type="number"
                value={following}
                onChange={(e) => setFollowing(e.target.value)}
                className="w-full bg-[#0b0e14] border border-[#242e3f] rounded-lg px-3 py-2 text-xs font-mono-tabular text-white"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs text-[#8a96a8]">Profile Avatar</span>
            <div className="grid grid-cols-4 gap-2">
              {library.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setAvatarRefId(item.id)}
                  className={`aspect-square rounded-lg overflow-hidden border-2 cursor-pointer ${
                    avatarRefId === item.id ? 'border-[#3b82f6]' : 'border-[#232b3a]'
                  }`}
                >
                  <ResilientImage
                    src={editedDataUrls[item.id] || item.dataUrl}
                    alt={item.name}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setBio(simulateBio(displayName || 'Alin'));
                setStatusNote(simulateStatusNote(recentChat, Date.now()));
              }}
              className="px-3 py-1.5 rounded-lg bg-[#1a2232] hover:bg-[#243047] border border-[#2a364b] text-xs font-medium text-[#e2e8f0] cursor-pointer"
            >
              Generate Bio & Note
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-semibold text-white cursor-pointer"
            >
              Save
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

/* --- Post Detail Modal (from Profile Grid) --- */
export function PostDetailModal({
  ig,
  post,
  avatarUrl,
  onToggleLike,
  onCopyToStory,
  onDeletePost,
  onShareToChat,
  onGenerateComments,
  onAddUserComment,
  onDeleteComment,
  onClose,
}: {
  ig: IgData;
  post: IgPost;
  avatarUrl: string;
  onToggleLike: () => void;
  onCopyToStory: () => void;
  onDeletePost: () => void;
  onShareToChat: () => void;
  onGenerateComments: (direction: string) => void;
  onAddUserComment: (text: string) => void;
  onDeleteComment: (commentId: string) => void;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Post Details"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-[#090c10] border border-[#253044] rounded-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#1c222e]">
          <h3 className="text-sm font-semibold text-white">@{ig.profile.handle}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Post Detail"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8a96a8] hover:text-white hover:bg-[#1a2232] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto">
          <PostCard
            ig={ig}
            post={post}
            avatarUrl={avatarUrl}
            onOpenProfile={onClose}
            onToggleLike={onToggleLike}
            onCopyToStory={onCopyToStory}
            onDeletePost={() => {
              onDeletePost();
              onClose();
            }}
            onShareToChat={onShareToChat}
            onGenerateComments={onGenerateComments}
            onAddUserComment={onAddUserComment}
            onDeleteComment={onDeleteComment}
          />
        </div>
      </div>
    </div>
  );
}
