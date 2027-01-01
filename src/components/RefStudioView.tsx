import { useRef, useState } from 'react';
import { Upload, Trash2, Check } from 'lucide-react';
import {
  EXPRESSION_CHIPS,
  ExtensionSettings,
  MAX_REFS,
  ReferencePhoto,
} from '../core/comfyRefEngine';
import { ResilientImage } from './ResilientImage';
import { RefEditorCanvas } from './RefEditorModal';

interface RefStudioViewProps {
  library: ReferencePhoto[];
  selectedRefIds: string[];
  editedDataUrls: Record<string, string>;
  settings: ExtensionSettings;
  studioExpression: string;
  studioIdea: string;
  lastPrompt: string;
  onToggleRef: (id: string) => void;
  onUploadRefs: (files: FileList) => void;
  onDeleteRef: (id: string) => void;
  onApplyEdit: (id: string, dataUrl: string) => void;
  onRevertEdit: (id: string) => void;
  onStudioFieldChange: (field: 'idea' | 'expression', value: string) => void;
  onSendToStudioAndGenerate: () => void;
}

export function RefStudioView({
  library,
  selectedRefIds,
  editedDataUrls,
  settings,
  studioExpression,
  studioIdea,
  lastPrompt,
  onToggleRef,
  onUploadRefs,
  onDeleteRef,
  onApplyEdit,
  onRevertEdit,
  onStudioFieldChange,
  onSendToStudioAndGenerate,
}: RefStudioViewProps) {
  const [focusedId, setFocusedId] = useState<string>(library[0]?.id || '');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const activeItem =
    library.find((x) => x.id === focusedId) || library[0] || null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full">
      {/* Left: Reference Library */}
      <section className="lg:col-span-4 bg-[#11151d] border border-[#1d2430] rounded-xl p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">Reference Library</h2>
            <p className="text-xs text-[#8a96a8] font-mono-tabular">
              {selectedRefIds.length} / {MAX_REFS} active · {library.length} saved
            </p>
          </div>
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
              className="px-3 py-2 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Add Photo
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 overflow-y-auto pr-1">
          {library.map((item) => {
            const selIdx = selectedRefIds.indexOf(item.id);
            const isSelected = selIdx >= 0;
            const isFocused = activeItem?.id === item.id;
            const isEdited = Boolean(editedDataUrls[item.id]);

            return (
              <div
                key={item.id}
                className={`rounded-xl overflow-hidden border transition-colors bg-[#0b0e14] flex flex-col ${
                  isFocused
                    ? 'border-[#3b82f6]'
                    : 'border-[#202938] hover:border-[#324057]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setFocusedId(item.id)}
                  className="relative aspect-square w-full overflow-hidden cursor-pointer block"
                >
                  <ResilientImage
                    src={editedDataUrls[item.id] || item.dataUrl}
                    alt={item.name}
                    className="w-full h-full object-cover"
                  />
                  {isSelected && (
                    <span className="absolute top-2 left-2 w-5 h-5 rounded-full bg-[#2563eb] text-white text-[10px] font-bold font-mono-tabular flex items-center justify-center">
                      {selIdx + 1}
                    </span>
                  )}
                </button>
                <div className="p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-1 text-xs">
                    <span className="text-[#dce3ee] truncate font-medium">{item.name}</span>
                    {isEdited && (
                      <span className="text-[10px] text-[#60a5fa] shrink-0">Edited</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleRef(item.id)}
                      className={`flex-1 py-1 rounded-md text-[11px] font-medium border transition-colors inline-flex items-center justify-center gap-1 cursor-pointer ${
                        isSelected
                          ? 'bg-[#17263d] border-[#3b82f6] text-white'
                          : 'bg-[#141a25] border-[#253044] text-[#9aa4b2] hover:text-white'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3" />}
                      {isSelected ? `Ref ${selIdx + 1}` : 'Select'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRef(item.id)}
                      aria-label={`Delete ${item.name}`}
                      className="w-7 h-7 rounded-md bg-[#141a25] hover:bg-[#2a171c] border border-[#253044] text-[#8a96a8] hover:text-[#fca5a5] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Right: Live Canvas Editor + Expression Prep */}
      <section className="lg:col-span-8 flex flex-col gap-5">
        <div className="bg-[#11151d] border border-[#1d2430] rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Lasso, Crop & Resize Canvas
              </h2>
              <p className="text-xs text-[#8a96a8]">
                {activeItem
                  ? `Editing ${activeItem.name} · outputs PNG with alpha channel into JoinImageWithAlpha`
                  : 'Select or upload a reference photo to edit.'}
              </p>
            </div>
          </div>

          {activeItem ? (
            <RefEditorCanvas
              item={activeItem}
              currentDataUrl={editedDataUrls[activeItem.id] || activeItem.dataUrl}
              hasEdits={Boolean(editedDataUrls[activeItem.id])}
              onApply={(url) => onApplyEdit(activeItem.id, url)}
              onRevert={() => onRevertEdit(activeItem.id)}
            />
          ) : (
            <div className="py-16 text-center text-sm text-[#8a96a8]">
              Add a reference photo on the left to start editing.
            </div>
          )}
        </div>

        <div className="bg-[#11151d] border border-[#1d2430] rounded-xl p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">Quick Scene & Expression Prep</h3>
              <p className="text-xs text-[#8a96a8] font-mono-tabular">
                {settings.qualityMode === 'detail' ? 'High Detail (20 steps · CFG 3.5)' : `Turbo (${settings.steps} steps · CFG ${settings.cfg})`} · {settings.resolution}px base
              </p>
            </div>
            <button
              type="button"
              onClick={onSendToStudioAndGenerate}
              className="px-4 py-2 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
            >
              Generate in CharGram Studio
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {EXPRESSION_CHIPS.map((chip) => {
              const active = studioExpression === chip.id;
              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => onStudioFieldChange('expression', chip.id)}
                  className={`px-3 py-1.5 rounded-md text-xs whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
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

          <textarea
            aria-label="Scene description for Studio"
            value={studioIdea}
            onChange={(e) => onStudioFieldChange('idea', e.target.value)}
            rows={2}
            placeholder="Describe outfit, pose, lighting, and location..."
            className="w-full bg-[#0b0e14] border border-[#242e3f] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#3b82f6]"
          />

          {lastPrompt && (
            <div className="text-xs text-[#9aa4b2] bg-[#0b0e14] border border-[#1e2636] rounded-lg p-3 font-mono leading-relaxed">
              <span className="text-[#60a5fa] block mb-1 font-sans font-medium">Last Prompt Sent</span>
              {lastPrompt}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
