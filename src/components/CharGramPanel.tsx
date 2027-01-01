import { useState, useRef } from 'react';
import {
  Heart,
  MessageCircle,
  Send,
  Download,
  Trash2,
  PlusSquare,
  Plus,
  Home,
  Sparkles,
  User,
  Settings as SettingsIcon,
  RefreshCw,
  Pencil,
  Check,
  Wifi,
} from 'lucide-react';
import {
  EXPRESSION_CHIPS,
  ExtensionSettings,
  FORMAT_PRESETS,
  FormatPresetKey,
  IgData,
  IgDraft,
  IgPost,
  MAX_REFS,
  ReferencePhoto,
  testComfyConnection,
  timeAgo,
} from '../core/comfyRefEngine';
import { ResilientImage } from './ResilientImage';

export type CharGramTab = 'feed' | 'studio' | 'profile' | 'settings';

interface CharGramPanelProps {
  activeTab: CharGramTab;
  onTabChange: (tab: CharGramTab) => void;
  ig: IgData;
  library: ReferencePhoto[];
  selectedRefIds: string[];
  editedDataUrls: Record<string, string>;
  settings: ExtensionSettings;
  studioIdea: string;
  studioCaption: string;
  studioLocation: string;
  studioExpression: string;
  studioStatus: { msg: string; cls: '' | 'ok' | 'err' };
  isGenerating: boolean;
  latestDraftId: string | null;
  avatarUrl: string;
  onStudioFieldChange: (field: 'idea' | 'caption' | 'location' | 'expression', value: string) => void;
  onToggleRef: (id: string) => void;
  onUploadRefs: (files: FileList) => void;
  onDeleteRef: (id: string) => void;
  onEditRef: (item: ReferencePhoto) => void;
  onGenerateIdea: () => void;
  onGenerateStudioPicture: () => void;
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => void;
  onToggleLike: (postId: string) => void;
  onCopyPostToStory: (post: IgPost) => void;
  onDeletePost: (postId: string) => void;
  onSharePostToChat: (post: IgPost) => void;
  onGenerateFollowerComments: (postId: string, direction: string) => void;
  onAddUserComment: (postId: string, text: string) => void;
  onDeleteComment: (postId: string, commentId: string) => void;
  onOpenStoryViewer: (startIdx: number) => void;
  onOpenPostDetail: (postId: string) => void;
  onOpenEditProfile: () => void;
  onRefreshStatusNote: () => void;
  onPublishDraftToPost: (draft: IgDraft, caption: string, location: string) => void;
  onPublishDraftToStory: (draft: IgDraft, caption: string) => void;
  onSendDraftToChat: (draft: IgDraft, caption: string) => void;
  onDiscardDraft: (draftId: string) => void;
  onResetEdits: () => void;
  onClearDrafts: () => void;
  onClearPostsAndStories: () => void;
}

export function PostCard({
  ig,
  post,
  avatarUrl,
  onOpenProfile,
  onToggleLike,
  onCopyToStory,
  onDeletePost,
  onShareToChat,
  onGenerateComments,
  onAddUserComment,
  onDeleteComment,
}: {
  ig: IgData;
  post: IgPost;
  avatarUrl: string;
  onOpenProfile: () => void;
  onToggleLike: () => void;
  onCopyToStory: () => void;
  onDeletePost: () => void;
  onShareToChat: () => void;
  onGenerateComments: (direction: string) => void;
  onAddUserComment: (text: string) => void;
  onDeleteComment: (commentId: string) => void;
}) {
  const [commentDir, setCommentDir] = useState('');
  const [commentText, setCommentText] = useState('');

  const handleUserCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const t = commentText.trim();
    if (!t) return;
    onAddUserComment(t);
    setCommentText('');
  };

  return (
    <article className="border-b border-[#1c222e] pb-4">
      <div className="flex items-center justify-between px-3.5 py-2.5">
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex items-center gap-2.5 text-left cursor-pointer group"
        >
          <ResilientImage
            src={avatarUrl}
            alt={ig.profile.displayName}
            className="w-8 h-8 rounded-full object-cover border border-[#2c3547]"
          />
          <div>
            <div className="text-xs font-semibold text-[#f4f6fa] group-hover:underline">
              {ig.profile.handle}
            </div>
            {post.location && (
              <div className="text-[11px] text-[#8a96a8]">{post.location}</div>
            )}
          </div>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onCopyToStory}
            aria-label={`Copy post ${post.id} to story`}
            title="Copy to Story"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#9aa4b2] hover:text-white hover:bg-[#19202d] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onDeletePost}
            aria-label={`Delete post ${post.id}`}
            title="Delete Post"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#9aa4b2] hover:text-[#f87171] hover:bg-[#2a171c] transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="w-full bg-[#080a0f] overflow-hidden">
        <ResilientImage
          src={post.dataUrl}
          alt={post.caption || `Post by ${ig.profile.handle}`}
          className="w-full max-h-[460px] object-cover block"
        />
      </div>

      <div className="flex items-center justify-between px-2.5 pt-2 pb-1">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleLike}
            aria-label={post.liked ? 'Unlike post' : 'Like post'}
            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              post.liked ? 'text-[#f43f5e]' : 'text-[#d8dee9] hover:bg-[#19202d]'
            }`}
          >
            <Heart className="w-5 h-5" fill={post.liked ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            onClick={() => onGenerateComments(commentDir)}
            aria-label="Generate follower comments"
            title="Generate AI Follower Comments"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#d8dee9] hover:bg-[#19202d] transition-colors cursor-pointer"
          >
            <MessageCircle className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onShareToChat}
            aria-label="Share post to chat"
            title="Share to Chat"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#d8dee9] hover:bg-[#19202d] transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>

        <a
          href={post.dataUrl}
          download={`chargram_${post.id}.png`}
          aria-label="Download post image"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-[#d8dee9] hover:bg-[#19202d] transition-colors"
        >
          <Download className="w-4 h-4" />
        </a>
      </div>

      <div className="px-3.5 space-y-2 text-[13px] leading-relaxed">
        <div className="font-semibold text-[#f4f6fa] font-mono-tabular">
          {post.likes.toLocaleString()} likes
        </div>

        {post.caption && (
          <p className="text-[#e6ebf5]">
            <span className="font-semibold mr-1.5 text-white">{ig.profile.handle}</span>
            {post.caption}
          </p>
        )}

        {post.comments.length > 0 && (
          <div className="space-y-1.5 pt-0.5">
            {post.comments.map((c) => (
              <div key={c.id} className="flex items-start justify-between gap-2 text-xs text-[#d6deeb]">
                <span>
                  <strong className="font-semibold text-white mr-1.5">{c.author}</strong>
                  {c.text}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteComment(c.id)}
                  aria-label={`Delete comment by ${c.author}`}
                  className="text-[#69758a] hover:text-[#f87171] px-1 cursor-pointer shrink-0"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="text-[11px] text-[#7c889c] font-mono-tabular">
          {timeAgo(post.createdAt)}
        </div>

        {post.prompt && (
          <details className="pt-0.5">
            <summary className="text-[11px] text-[#8a96a8] hover:text-[#cbd5e1] cursor-pointer select-none">
              Show prompt used
            </summary>
            <div className="mt-1.5 p-2.5 rounded-lg bg-[#0c1016] border border-[#1e2636] text-[11px] font-mono text-[#c5d0e0] whitespace-pre-wrap break-words">
              {post.prompt}
            </div>
          </details>
        )}

        {/* v3.5.0 Custom comment vibe direction */}
        <div className="flex items-center gap-2 pt-1.5 border-t border-[#181f2b]">
          <input
            type="text"
            aria-label="Comment vibe direction"
            value={commentDir}
            onChange={(e) => setCommentDir(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onGenerateComments(commentDir);
              }
            }}
            placeholder="Comment vibe (e.g. teasing / hype / asking location)..."
            className="flex-1 min-w-0 bg-transparent text-xs text-[#cbd5e1] placeholder:text-[#667387] focus:outline-none py-1.5"
          />
          <button
            type="button"
            onClick={() => onGenerateComments(commentDir)}
            className="px-2.5 py-1.5 rounded-lg bg-[#182030] hover:bg-[#232f46] border border-[#28354a] text-xs font-medium text-[#e2e8f0] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Generate Comments
          </button>
        </div>

        {/* User comment form */}
        <form
          onSubmit={handleUserCommentSubmit}
          className="flex items-center gap-2 pt-1 border-t border-[#181f2b]"
        >
          <input
            type="text"
            aria-label="Add a comment"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Add a comment..."
            className="flex-1 min-w-0 bg-transparent text-xs text-[#f4f6fa] placeholder:text-[#667387] focus:outline-none py-1.5"
          />
          <button
            type="submit"
            disabled={!commentText.trim()}
            className="px-3 py-1.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-40 text-xs font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Post
          </button>
        </form>
      </div>
    </article>
  );
}

function DraftReviewCard({
  draft,
  isLatest,
  onPublishPost,
  onPublishStory,
  onSendToChat,
  onDiscard,
}: {
  draft: IgDraft;
  isLatest: boolean;
  onPublishPost: (caption: string, location: string) => void;
  onPublishStory: (caption: string) => void;
  onSendToChat: (caption: string) => void;
  onDiscard: () => void;
}) {
  const [caption, setCaption] = useState(draft.caption);
  const [location, setLocation] = useState(draft.location);

  return (
    <div className="bg-[#121722] border border-[#253044] rounded-xl p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#f4f6fa]">
          {isLatest ? 'Generated Preview — Choose Destination' : 'Saved Draft'}
        </span>
        <span className="text-[11px] text-[#8a96a8] font-mono-tabular">
          {FORMAT_PRESETS[draft.format]?.label || 'Post'} · {timeAgo(draft.createdAt)}
        </span>
      </div>

      <ResilientImage
        src={draft.dataUrl}
        alt="Generated draft preview"
        className="w-full max-h-72 object-contain bg-[#090c11] rounded-lg"
      />

      <input
        type="text"
        aria-label="Draft caption"
        value={caption}
        onChange={(e) => setCaption(e.target.value)}
        placeholder="Caption..."
        className="w-full bg-[#0c1017] border border-[#242e3f] rounded-lg px-3 py-2 text-xs text-[#f4f6fa] focus:outline-none focus:border-[#3b82f6]"
      />
      <input
        type="text"
        aria-label="Draft location"
        value={location}
        onChange={(e) => setLocation(e.target.value)}
        placeholder="Location..."
        className="w-full bg-[#0c1017] border border-[#242e3f] rounded-lg px-3 py-2 text-xs text-[#f4f6fa] focus:outline-none focus:border-[#3b82f6]"
      />

      <details className="text-xs">
        <summary className="text-[#8a96a8] hover:text-[#cbd5e1] cursor-pointer select-none">
          View exact ComfyUI prompt used
        </summary>
        <div className="mt-1.5 p-2.5 rounded-lg bg-[#0b0e14] border border-[#1e2636] text-[11px] font-mono text-[#cbd5e1] whitespace-pre-wrap break-words">
          {draft.prompt}
        </div>
      </details>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onPublishPost(caption.trim(), location.trim())}
          className="px-3 py-2 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
        >
          Publish Post
        </button>
        <button
          type="button"
          onClick={() => onPublishStory(caption.trim())}
          className="px-3 py-2 rounded-lg ig-ring-gradient text-xs font-semibold text-white whitespace-nowrap cursor-pointer hover:brightness-110"
        >
          Publish Story
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onSendToChat(caption.trim())}
          className="px-3 py-1.5 rounded-lg bg-[#1a2232] hover:bg-[#243047] border border-[#2b374d] text-xs font-medium text-[#e2e8f0] whitespace-nowrap cursor-pointer"
        >
          Send to Chat
        </button>
        <button
          type="button"
          onClick={onDiscard}
          className="px-3 py-1.5 rounded-lg bg-[#2a171c] hover:bg-[#3a1f26] border border-[#5b2833] text-xs font-medium text-[#fca5a5] whitespace-nowrap cursor-pointer"
        >
          Discard
        </button>
      </div>
    </div>
  );
}

export function CharGramPanel({
  activeTab,
  onTabChange,
  ig,
  library,
  selectedRefIds,
  editedDataUrls,
  settings,
  studioIdea,
  studioCaption,
  studioLocation,
  studioExpression,
  studioStatus,
  isGenerating,
  latestDraftId,
  avatarUrl,
  onStudioFieldChange,
  onToggleRef,
  onUploadRefs,
  onDeleteRef,
  onEditRef,
  onGenerateIdea,
  onGenerateStudioPicture,
  onUpdateSettings,
  onToggleLike,
  onCopyPostToStory,
  onDeletePost,
  onSharePostToChat,
  onGenerateFollowerComments,
  onAddUserComment,
  onDeleteComment,
  onOpenStoryViewer,
  onOpenPostDetail,
  onOpenEditProfile,
  onRefreshStatusNote,
  onPublishDraftToPost,
  onPublishDraftToStory,
  onSendDraftToChat,
  onDiscardDraft,
  onResetEdits,
  onClearDrafts,
  onClearPostsAndStories,
}: CharGramPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [connResult, setConnResult] = useState<{ text: string; tone: '' | 'ok' | 'err' }>({
    text: '',
    tone: '',
  });
  const [testingConn, setTestingConn] = useState(false);

  const handleTestComfy = async () => {
    setTestingConn(true);
    setConnResult({ text: 'Testing ComfyUI endpoint...', tone: '' });
    try {
      const info = await testComfyConnection(settings.comfyUrl);
      setConnResult({ text: `Connected: ${info}`, tone: 'ok' });
    } catch (err) {
      setConnResult({
        text: `Failed: ${err instanceof Error ? err.message : String(err)}`,
        tone: 'err',
      });
    } finally {
      setTestingConn(false);
    }
  };

  const previewDraft = latestDraftId ? ig.drafts.find((d) => d.id === latestDraftId) : null;
  const otherDrafts = ig.drafts.filter((d) => !previewDraft || d.id !== previewDraft.id);

  return (
    <section
      aria-label="CharGram Live Preview"
      className="flex flex-col h-full bg-[#090c10] border border-[#1d2430] rounded-xl overflow-hidden"
    >
      {/* Top Bar */}
      <div className="h-12 px-4 border-b border-[#1c222e] flex items-center justify-between shrink-0 bg-[#0b0e14]">
        <span className="font-display font-bold text-base tracking-tight text-white">
          CharGram
        </span>
        <div className="flex items-center gap-2 text-xs text-[#8a96a8]">
          <span>@{ig.profile.handle}</span>
          <button
            type="button"
            onClick={() => onTabChange('studio')}
            aria-label="Create Post or Story"
            title="Create Post / Story"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#e2e8f0] hover:bg-[#19202d] transition-colors cursor-pointer"
          >
            <PlusSquare className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Main View */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === 'feed' && (
          <div>
            {/* Stories Tray */}
            <div className="flex items-end gap-4 px-4 py-3.5 border-b border-[#1c222e] overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() =>
                  ig.stories.length ? onOpenStoryViewer(0) : onTabChange('studio')
                }
                className="flex flex-col items-center gap-1.5 min-w-[96px] max-w-[136px] shrink-0 relative cursor-pointer group"
              >
                {ig.profile.statusNote && (
                  <span className="text-[11px] leading-snug text-[#e2e8f0] bg-[#1a2232] border border-[#2d3a52] rounded-lg px-2.5 py-1 max-w-[136px] line-clamp-2 text-center mb-0.5">
                    {ig.profile.statusNote}
                  </span>
                )}
                <div
                  className={`w-16 h-16 rounded-full p-[2.5px] relative ${
                    ig.stories.length ? 'ig-ring-gradient' : 'bg-[#2a3342]'
                  }`}
                >
                  <ResilientImage
                    src={avatarUrl}
                    alt={ig.profile.displayName}
                    className="w-full h-full rounded-full object-cover border-2 border-[#090c10]"
                  />
                  {!ig.stories.length && (
                    <span className="absolute -right-0.5 -bottom-0.5 w-5 h-5 rounded-full bg-[#2563eb] text-white text-xs font-bold border-2 border-[#090c10] flex items-center justify-center">
                      +
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-[#cbd5e1] max-w-[90px] truncate">
                  {ig.profile.handle}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onTabChange('studio')}
                className="flex flex-col items-center gap-1.5 w-[74px] shrink-0 cursor-pointer group"
              >
                <div className="w-16 h-16 rounded-full bg-[#131823] border border-dashed border-[#344259] group-hover:border-[#3b82f6] flex items-center justify-center text-[#60a5fa] transition-colors">
                  <Plus className="w-5 h-5" />
                </div>
                <span className="text-[11px] text-[#9aa4b2]">New Post</span>
              </button>
            </div>

            {/* Feed Posts */}
            {ig.posts.length === 0 ? (
              <div className="py-16 px-6 text-center space-y-3">
                <p className="text-sm text-[#8a96a8]">
                  No posts yet for <strong className="text-[#e2e8f0]">@{ig.profile.handle}</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => onTabChange('studio')}
                  className="px-4 py-2 rounded-lg ig-ring-gradient text-xs font-semibold text-white cursor-pointer"
                >
                  Create First Post or Story
                </button>
              </div>
            ) : (
              ig.posts.map((post) => (
                <PostCard
                  key={post.id}
                  ig={ig}
                  post={post}
                  avatarUrl={avatarUrl}
                  onOpenProfile={() => onTabChange('profile')}
                  onToggleLike={() => onToggleLike(post.id)}
                  onCopyToStory={() => onCopyPostToStory(post)}
                  onDeletePost={() => onDeletePost(post.id)}
                  onShareToChat={() => onSharePostToChat(post)}
                  onGenerateComments={(dir) => onGenerateFollowerComments(post.id, dir)}
                  onAddUserComment={(text) => onAddUserComment(post.id, text)}
                  onDeleteComment={(cid) => onDeleteComment(post.id, cid)}
                />
              ))
            )}
          </div>
        )}

        {activeTab === 'studio' && (
          <div className="p-4 space-y-4">
            {/* Reference Picker */}
            <div className="bg-[#11151d] border border-[#1d2430] rounded-xl p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#f4f6fa]">
                  1. Reference Photos ({selectedRefIds.length}/{MAX_REFS} selected)
                </span>
                <div>
                  <input
                    ref={fileInputRef}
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
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2.5 py-1 rounded-lg bg-[#1a2232] hover:bg-[#243047] border border-[#2a364b] text-xs font-medium text-[#e2e8f0] whitespace-nowrap cursor-pointer"
                  >
                    + Add Photo
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {library.length === 0 ? (
                  <div className="col-span-3 py-6 text-center text-xs text-[#8a96a8]">
                    Add reference photos to lock identity & glasses.
                  </div>
                ) : (
                  library.map((item) => {
                    const selIdx = selectedRefIds.indexOf(item.id);
                    const isSelected = selIdx >= 0;
                    const displayUrl = editedDataUrls[item.id] || item.dataUrl;
                    return (
                      <div
                        key={item.id}
                        className={`relative aspect-square rounded-lg overflow-hidden border-2 bg-[#0a0d12] transition-colors ${
                          isSelected ? 'border-[#3b82f6]' : 'border-[#232b3a]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onToggleRef(item.id)}
                          aria-label={`${isSelected ? 'Deselect' : 'Select'} reference ${item.name}`}
                          className="w-full h-full block cursor-pointer"
                        >
                          <ResilientImage
                            src={displayUrl}
                            alt={item.name}
                            className="w-full h-full object-cover"
                          />
                        </button>
                        {isSelected && (
                          <span className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-[#2563eb] text-white text-[10px] font-bold font-mono-tabular flex items-center justify-center pointer-events-none">
                            {selIdx + 1}
                          </span>
                        )}
                        <div className="absolute bottom-1 left-1 right-1 flex justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => onEditRef(item)}
                            className="px-1.5 py-0.5 rounded bg-black/75 hover:bg-[#2563eb] text-[10px] font-medium text-white cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRef(item.id)}
                            aria-label={`Remove reference ${item.name}`}
                            className="px-1.5 py-0.5 rounded bg-black/75 hover:bg-[#dc2626] text-[10px] font-medium text-white cursor-pointer"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Post / Story Studio Controls */}
            <div className="bg-[#11151d] border border-[#1d2430] rounded-xl p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#f4f6fa]">
                  2. Post & Story Studio
                </span>
                <button
                  type="button"
                  onClick={onGenerateIdea}
                  className="px-2.5 py-1 rounded-lg bg-[#1a2232] hover:bg-[#243047] border border-[#2a364b] text-xs font-medium text-[#e2e8f0] whitespace-nowrap cursor-pointer"
                >
                  Generate Idea & Caption
                </button>
              </div>

              <textarea
                aria-label="Scene idea"
                value={studioIdea}
                onChange={(e) => onStudioFieldChange('idea', e.target.value)}
                rows={3}
                placeholder="Describe action, outfit, place, mood (leave blank to use latest chat scene)..."
                className="w-full bg-[#0b0e14] border border-[#242e3f] rounded-lg px-3 py-2 text-xs text-[#f4f6fa] placeholder:text-[#667387] focus:outline-none focus:border-[#3b82f6] resize-y"
              />

              {/* Expression Chips */}
              <div className="space-y-1.5">
                <span className="block text-[11px] text-[#8a96a8]">Facial Expression</span>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  {EXPRESSION_CHIPS.map((chip) => {
                    const active = studioExpression === chip.id;
                    return (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => onStudioFieldChange('expression', chip.id)}
                        className={`px-2.5 py-1 rounded-md text-xs whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#2563eb] border-[#3b82f6] text-white font-medium'
                            : 'bg-[#161c27] border-[#253044] text-[#cbd5e1] hover:text-white'
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Format Preset */}
              <div className="space-y-1.5">
                <span className="block text-[11px] text-[#8a96a8]">Format</span>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#0b0e14] rounded-lg border border-[#1e2636]">
                  {(['post', 'square', 'story'] as FormatPresetKey[]).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => onUpdateSettings({ formatPreset: fmt })}
                      className={`py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        settings.formatPreset === fmt
                          ? 'bg-[#1e2d47] text-white'
                          : 'text-[#8a96a8] hover:text-white'
                      }`}
                    >
                      {FORMAT_PRESETS[fmt].label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mode + Quality + Caption Style */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ genMode: 'edit' })}
                  className={`py-1.5 px-2 rounded-lg text-xs border transition-colors truncate cursor-pointer ${
                    settings.genMode === 'edit'
                      ? 'bg-[#17263d] border-[#3b82f6] text-white font-medium'
                      : 'bg-[#0e1219] border-[#232c3d] text-[#9aa4b2]'
                  }`}
                >
                  Face+Glasses Lock
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ genMode: 'new_scene' })}
                  className={`py-1.5 px-2 rounded-lg text-xs border transition-colors truncate cursor-pointer ${
                    settings.genMode === 'new_scene'
                      ? 'bg-[#17263d] border-[#3b82f6] text-white font-medium'
                      : 'bg-[#0e1219] border-[#232c3d] text-[#9aa4b2]'
                  }`}
                >
                  Loose Reference
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ qualityMode: 'turbo' })}
                  className={`py-1.5 px-2 rounded-lg text-xs border transition-colors truncate cursor-pointer ${
                    settings.qualityMode === 'turbo'
                      ? 'bg-[#17263d] border-[#3b82f6] text-white font-medium'
                      : 'bg-[#0e1219] border-[#232c3d] text-[#9aa4b2]'
                  }`}
                >
                  Fast Turbo (8 step)
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ qualityMode: 'detail' })}
                  className={`py-1.5 px-2 rounded-lg text-xs border transition-colors truncate cursor-pointer ${
                    settings.qualityMode === 'detail'
                      ? 'bg-[#17263d] border-[#3b82f6] text-white font-medium'
                      : 'bg-[#0e1219] border-[#232c3d] text-[#9aa4b2]'
                  }`}
                >
                  High Detail (20 step)
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ captionStyle: 'story' })}
                  className={`py-1.5 px-2 rounded-lg text-xs border transition-colors truncate cursor-pointer ${
                    settings.captionStyle !== 'prose'
                      ? 'bg-[#17263d] border-[#3b82f6] text-white font-medium'
                      : 'bg-[#0e1219] border-[#232c3d] text-[#9aa4b2]'
                  }`}
                >
                  Caption: Story
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ captionStyle: 'prose' })}
                  className={`py-1.5 px-2 rounded-lg text-xs border transition-colors truncate cursor-pointer ${
                    settings.captionStyle === 'prose'
                      ? 'bg-[#17263d] border-[#3b82f6] text-white font-medium'
                      : 'bg-[#0e1219] border-[#232c3d] text-[#9aa4b2]'
                  }`}
                >
                  Caption: Prose
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  aria-label="Studio caption"
                  value={studioCaption}
                  onChange={(e) => onStudioFieldChange('caption', e.target.value)}
                  placeholder="Caption (editable)..."
                  className="sm:col-span-2 bg-[#0b0e14] border border-[#242e3f] rounded-lg px-3 py-2 text-xs text-[#f4f6fa] focus:outline-none focus:border-[#3b82f6]"
                />
                <input
                  type="text"
                  aria-label="Studio location"
                  value={studioLocation}
                  onChange={(e) => onStudioFieldChange('location', e.target.value)}
                  placeholder="Location"
                  className="bg-[#0b0e14] border border-[#242e3f] rounded-lg px-3 py-2 text-xs text-[#f4f6fa] focus:outline-none focus:border-[#3b82f6]"
                />
              </div>

              <button
                type="button"
                disabled={isGenerating}
                onClick={onGenerateStudioPicture}
                className="w-full py-2.5 rounded-lg ig-ring-gradient text-xs font-semibold text-white disabled:opacity-50 hover:brightness-110 transition-all cursor-pointer"
              >
                {isGenerating ? 'Generating Preview...' : 'Generate Picture'}
              </button>

              <div
                className={`text-xs rounded-lg px-3 py-2 border ${
                  studioStatus.cls === 'err'
                    ? 'bg-[#211216] border-[#612731] text-[#fca5a5]'
                    : studioStatus.cls === 'ok'
                    ? 'bg-[#102018] border-[#23563a] text-[#86efac]'
                    : 'bg-[#0c1017] border-[#212a3a] text-[#9aa4b2]'
                }`}
              >
                {studioStatus.msg}
              </div>
            </div>

            {/* Latest Preview */}
            {previewDraft && (
              <DraftReviewCard
                draft={previewDraft}
                isLatest={true}
                onPublishPost={(cap, loc) => onPublishDraftToPost(previewDraft, cap, loc)}
                onPublishStory={(cap) => onPublishDraftToStory(previewDraft, cap)}
                onSendToChat={(cap) => onSendDraftToChat(previewDraft, cap)}
                onDiscard={() => onDiscardDraft(previewDraft.id)}
              />
            )}

            {/* Unpublished Drafts */}
            {otherDrafts.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-[#9aa4b2]">
                  Unpublished Drafts ({otherDrafts.length})
                </h3>
                {otherDrafts.map((d) => (
                  <DraftReviewCard
                    key={d.id}
                    draft={d}
                    isLatest={false}
                    onPublishPost={(cap, loc) => onPublishDraftToPost(d, cap, loc)}
                    onPublishStory={(cap) => onPublishDraftToStory(d, cap)}
                    onSendToChat={(cap) => onSendDraftToChat(d, cap)}
                    onDiscard={() => onDiscardDraft(d.id)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'profile' && (
          <div className="p-4 space-y-4">
            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={() =>
                  ig.stories.length ? onOpenStoryViewer(0) : onOpenEditProfile()
                }
                aria-label="Open story or edit profile"
                className={`w-20 h-20 rounded-full p-[2.5px] shrink-0 cursor-pointer ${
                  ig.stories.length ? 'ig-ring-gradient' : 'bg-[#2a3342]'
                }`}
              >
                <ResilientImage
                  src={avatarUrl}
                  alt={ig.profile.displayName}
                  className="w-full h-full rounded-full object-cover border-2 border-[#090c10]"
                />
              </button>

              <div className="grid grid-cols-3 flex-1 text-center gap-2">
                <div>
                  <div className="text-base font-bold text-white font-mono-tabular">
                    {ig.posts.length.toLocaleString()}
                  </div>
                  <div className="text-xs text-[#8a96a8]">Posts</div>
                </div>
                <div>
                  <div className="text-base font-bold text-white font-mono-tabular">
                    {ig.profile.followers.toLocaleString()}
                  </div>
                  <div className="text-xs text-[#8a96a8]">Followers</div>
                </div>
                <div>
                  <div className="text-base font-bold text-white font-mono-tabular">
                    {ig.profile.following.toLocaleString()}
                  </div>
                  <div className="text-xs text-[#8a96a8]">Following</div>
                </div>
              </div>
            </div>

            <div className="space-y-0.5 text-sm">
              <div className="font-semibold text-white">{ig.profile.displayName}</div>
              <div className="text-xs text-[#8a96a8]">@{ig.profile.handle}</div>
              <p className="text-xs text-[#dce3ee] whitespace-pre-wrap pt-1 leading-relaxed">
                {ig.profile.bio}
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 bg-[#11151d] border border-[#1d2430] rounded-xl px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="text-[11px] text-[#8a96a8]">Status Note</div>
                <div className="text-xs text-[#f4f6fa] truncate">
                  {ig.profile.statusNote || 'No status yet — refresh to generate.'}
                </div>
              </div>
              <button
                type="button"
                onClick={onRefreshStatusNote}
                aria-label="Refresh status note"
                className="w-8 h-8 rounded-lg bg-[#1a2232] hover:bg-[#243047] border border-[#2a364b] flex items-center justify-center text-[#e2e8f0] shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onOpenEditProfile}
                className="py-2 rounded-lg bg-[#161c27] hover:bg-[#1f2838] border border-[#273245] text-xs font-medium text-[#e6ebf5] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit Profile
              </button>
              <button
                type="button"
                onClick={() => onTabChange('studio')}
                className="py-2 rounded-lg ig-ring-gradient text-xs font-semibold text-white hover:brightness-110 cursor-pointer"
              >
                Create Post / Story
              </button>
            </div>

            <div className="pt-2 border-t border-[#1c222e] text-xs text-[#8a96a8]">
              Posts ({ig.posts.length}) · Stories ({ig.stories.length})
            </div>

            <div className="grid grid-cols-3 gap-1">
              {ig.posts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onOpenPostDetail(p.id)}
                  aria-label={`Open post ${p.caption.slice(0, 30)}`}
                  className="aspect-square bg-[#11151d] overflow-hidden cursor-pointer relative group"
                >
                  <ResilientImage
                    src={p.dataUrl}
                    alt={p.caption || 'Post thumbnail'}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                </button>
              ))}
              {ig.stories.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onOpenStoryViewer(idx)}
                  aria-label={`Open story ${idx + 1}`}
                  className="aspect-square bg-[#11151d] overflow-hidden cursor-pointer relative group"
                >
                  <ResilientImage
                    src={s.dataUrl}
                    alt={s.caption || 'Story thumbnail'}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                  <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-medium text-white">
                    Story
                  </span>
                </button>
              ))}
              {ig.posts.length === 0 && ig.stories.length === 0 && (
                <div className="col-span-3 py-8 text-center text-xs text-[#7c889c]">
                  No posts or stories yet.
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="p-4 space-y-4">
            <div className="bg-[#11151d] border border-[#1d2430] rounded-xl p-3.5 space-y-3">
              <h3 className="text-xs font-semibold text-[#f4f6fa]">ComfyUI Connection</h3>
              <label className="block space-y-1">
                <span className="text-[11px] text-[#8a96a8]">
                  ComfyUI URL (trycloudflare or 127.0.0.1:8188)
                </span>
                <input
                  type="url"
                  value={settings.comfyUrl}
                  onChange={(e) => onUpdateSettings({ comfyUrl: e.target.value })}
                  placeholder="https://your-tunnel.trycloudflare.com"
                  className="w-full bg-[#0b0e14] border border-[#242e3f] rounded-lg px-3 py-2 text-xs text-[#f4f6fa] focus:outline-none focus:border-[#3b82f6]"
                />
              </label>

              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  disabled={testingConn}
                  onClick={handleTestComfy}
                  className="px-3 py-1.5 rounded-lg bg-[#1a2232] hover:bg-[#243047] border border-[#2a364b] text-xs font-medium text-[#e2e8f0] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Wifi className="w-3.5 h-3.5" />
                  {testingConn ? 'Testing...' : 'Test Connection'}
                </button>
                {connResult.text && (
                  <span
                    className={`text-xs ${
                      connResult.tone === 'ok'
                        ? 'text-[#86efac]'
                        : connResult.tone === 'err'
                        ? 'text-[#fca5a5]'
                        : 'text-[#8a96a8]'
                    }`}
                  >
                    {connResult.text}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#8a96a8]">Steps (Turbo)</span>
                  <input
                    type="number"
                    min={4}
                    max={40}
                    value={settings.steps}
                    onChange={(e) => onUpdateSettings({ steps: Number(e.target.value) || 8 })}
                    className="w-full bg-[#0b0e14] border border-[#242e3f] rounded-lg px-3 py-1.5 text-xs font-mono-tabular text-[#f4f6fa] focus:outline-none focus:border-[#3b82f6]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#8a96a8]">Resolution</span>
                  <input
                    type="number"
                    min={512}
                    max={1536}
                    step={32}
                    value={settings.resolution}
                    onChange={(e) => onUpdateSettings({ resolution: Number(e.target.value) || 1024 })}
                    className="w-full bg-[#0b0e14] border border-[#242e3f] rounded-lg px-3 py-1.5 text-xs font-mono-tabular text-[#f4f6fa] focus:outline-none focus:border-[#3b82f6]"
                  />
                </label>
              </div>
            </div>

            <div className="bg-[#11151d] border border-[#1d2430] rounded-xl p-3.5 space-y-3">
              <h3 className="text-xs font-semibold text-[#f4f6fa]">Autonomous Instagram</h3>
              <label className="flex items-center gap-2 text-xs text-[#d6deeb] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.autoPostEnabled}
                  onChange={(e) => onUpdateSettings({ autoPostEnabled: e.target.checked })}
                  className="accent-[#3b82f6]"
                />
                Create Stories / Posts automatically while chatting
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#8a96a8]">Frequency</span>
                  <select
                    value={settings.autoPostEvery}
                    onChange={(e) => onUpdateSettings({ autoPostEvery: Number(e.target.value) || 4 })}
                    className="w-full bg-[#0b0e14] border border-[#242e3f] rounded-lg px-2.5 py-1.5 text-xs text-[#f4f6fa]"
                  >
                    <option value={2}>Every 2 replies</option>
                    <option value={4}>Every 4 replies</option>
                    <option value={6}>Every 6 replies</option>
                    <option value={10}>Every 10 replies</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#8a96a8]">When generated</span>
                  <select
                    value={settings.autoPostBehavior}
                    onChange={(e) =>
                      onUpdateSettings({
                        autoPostBehavior: e.target.value as ExtensionSettings['autoPostBehavior'],
                      })
                    }
                    className="w-full bg-[#0b0e14] border border-[#242e3f] rounded-lg px-2.5 py-1.5 text-xs text-[#f4f6fa]"
                  >
                    <option value="draft">Save as Draft</option>
                    <option value="publish_story">Auto-publish Story</option>
                    <option value="publish_post">Auto-publish Post</option>
                  </select>
                </label>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#d6deeb] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.autoStatusEnabled}
                  onChange={(e) => onUpdateSettings({ autoStatusEnabled: e.target.checked })}
                  className="accent-[#3b82f6]"
                />
                Auto-update Status Note from chat mood
              </label>

              <label className="flex items-center gap-2 text-xs text-[#d6deeb] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.autoReplyComments}
                  onChange={(e) => onUpdateSettings({ autoReplyComments: e.target.checked })}
                  className="accent-[#3b82f6]"
                />
                Reply automatically when you comment on a post
              </label>

              <label className="flex items-center gap-2 text-xs text-[#d6deeb] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.useActivePreset}
                  onChange={(e) => onUpdateSettings({ useActivePreset: e.target.checked })}
                  className="accent-[#3b82f6]"
                />
                Run AI prompts through active Chat Completion preset
              </label>
            </div>

            <div className="bg-[#11151d] border border-[#1d2430] rounded-xl p-3.5 space-y-2.5">
              <h3 className="text-xs font-semibold text-[#f4f6fa]">Maintenance</h3>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onResetEdits}
                  className="px-3 py-1.5 rounded-lg bg-[#1a2232] hover:bg-[#243047] border border-[#2a364b] text-xs font-medium text-[#e2e8f0] cursor-pointer"
                >
                  Reset Lasso/Crop Edits
                </button>
                <button
                  type="button"
                  onClick={onClearDrafts}
                  className="px-3 py-1.5 rounded-lg bg-[#2a171c] hover:bg-[#3a1f26] border border-[#5b2833] text-xs font-medium text-[#fca5a5] cursor-pointer"
                >
                  Clear Drafts
                </button>
                <button
                  type="button"
                  onClick={onClearPostsAndStories}
                  className="px-3 py-1.5 rounded-lg bg-[#2a171c] hover:bg-[#3a1f26] border border-[#5b2833] text-xs font-medium text-[#fca5a5] cursor-pointer"
                >
                  Clear Posts & Stories
                </button>
              </div>
              <p className="text-[11px] text-[#7c889c]">
                Clearing posts or stories never removes saved reference photos.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Bottom 4-Tab Nav */}
      <nav
        aria-label="CharGram Navigation"
        className="h-14 border-t border-[#1c222e] bg-[#0b0e14] grid grid-cols-4 shrink-0"
      >
        {(
          [
            { id: 'feed', label: 'Feed', Icon: Home },
            { id: 'studio', label: 'Studio', Icon: Sparkles, count: ig.drafts.length },
            { id: 'profile', label: 'Profile', Icon: User },
            { id: 'settings', label: 'Settings', Icon: SettingsIcon },
          ] as const
        ).map(({ id, label, Icon, ...rest }) => {
          const active = activeTab === id;
          const count = 'count' in rest ? rest.count : 0;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onTabChange(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] relative transition-colors cursor-pointer ${
                active ? 'text-white font-semibold' : 'text-[#7c889c] hover:text-[#cbd5e1]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
              {count > 0 && (
                <span className="absolute top-1.5 right-[calc(50%-18px)] min-w-[16px] h-4 px-1 rounded-full bg-[#e11d48] text-[9px] font-bold font-mono-tabular text-white flex items-center justify-center">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </section>
  );
}
