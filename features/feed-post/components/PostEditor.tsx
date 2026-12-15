import React from 'react';
import { EditedMediaResult, MediaEditor, SelectedLocation } from '../../../shared/media';
import { FeedMediaDraft } from '../types/post.types';

interface PostEditorProps {
  items: FeedMediaDraft[];
  activeIndex: number;
  initialLocation: SelectedLocation | null;
  onSelectItem: (index: number) => void;
  onCancel: () => void;
  onSaveItemAndContinue: (
    index: number,
    edited: EditedMediaResult,
    moveToCaption: boolean
  ) => void;
}

export const PostEditor: React.FC<PostEditorProps> = ({
  items,
  activeIndex,
  initialLocation,
  onSelectItem,
  onCancel,
  onSaveItemAndContinue,
}) => {
  const current = items[activeIndex];
  if (!current) return null;

  return (
    <div className="fixed inset-0 z-[1320] bg-[#0F0A05]">
      {items.length > 1 && (
        <div
          className="fixed left-1/2 -translate-x-1/2 z-[1360] flex items-center gap-1.5 bg-black/75 border border-white/15 rounded-full px-3 py-1 backdrop-blur-md"
          style={{ top: 'max(0.85rem, env(safe-area-inset-top, 0px))' }}
        >
          {items.map((it, idx) => (
            <button
              key={it.id}
              type="button"
              onClick={() => onSelectItem(idx)}
              className={`w-6 h-6 rounded-full text-[10px] font-black transition-all ${
                idx === activeIndex ? 'bg-[#ECA413] text-black' : 'bg-white/15 text-white/75'
              }`}
            >
              {idx + 1}
            </button>
          ))}
        </div>
      )}

      <MediaEditor
        key={current.id}
        mode="feed"
        sourceBlob={current.sourceBlob}
        sourcePreviewUrl={current.sourcePreviewUrl}
        mediaType={current.mediaType}
        width={current.width}
        height={current.height}
        durationSeconds={current.durationSeconds}
        initialAspectRatio={current.aspectRatio}
        initialFilterId={current.filterId}
        initialOverlays={current.overlays}
        initialLocation={initialLocation}
        primaryButtonLabel={
          activeIndex < items.length - 1 ? `Avançar (${activeIndex + 1}/${items.length})` : 'Avançar'
        }
        confirmDiscardMessage="Descartar publicação?"
        onCancel={onCancel}
        onComplete={(result) => {
          const isLast = activeIndex >= items.length - 1;
          onSaveItemAndContinue(activeIndex, result, isLast);
        }}
      />
    </div>
  );
};
