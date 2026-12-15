import React, { useState } from 'react';
import { MediaOverlayRenderer } from '../../../shared/media';
import { FeedMediaDraft } from '../types/post.types';

interface MediaCarouselPreviewProps {
  items: FeedMediaDraft[];
  onEditItem?: (index: number) => void;
}

export const MediaCarouselPreview: React.FC<MediaCarouselPreviewProps> = ({
  items,
  onEditItem,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = items[activeIndex] || items[0];
  if (!current) return null;

  const previewUrl = current.editedPreviewUrl || current.sourcePreviewUrl;

  return (
    <div className="space-y-2.5">
      <div className="relative w-full aspect-[4/5] max-h-[360px] rounded-[24px] overflow-hidden bg-black border border-white/10">
        {current.mediaType === 'video' ? (
          <MediaOverlayRenderer filterId={current.filterId} overlays={current.overlays}>
            <video
              src={previewUrl}
              muted
              autoPlay
              loop
              playsInline
              className="w-full h-full object-contain bg-black"
            />
          </MediaOverlayRenderer>
        ) : (
          <img
            src={previewUrl}
            alt={`Slide ${activeIndex + 1}`}
            className="w-full h-full object-contain bg-black"
          />
        )}

        {onEditItem && (
          <button
            type="button"
            onClick={() => onEditItem(activeIndex)}
            className="absolute top-3 right-3 min-h-[40px] px-3.5 rounded-full bg-black/75 border border-white/20 text-white text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 backdrop-blur-md"
          >
            <span className="material-icons text-sm text-[#ECA413]">edit</span>
            Editar item
          </button>
        )}

        {items.length > 1 && (
          <>
            {activeIndex > 0 && (
              <button
                type="button"
                aria-label="Item anterior"
                onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/65 text-white flex items-center justify-center"
              >
                <span className="material-icons">chevron_left</span>
              </button>
            )}
            {activeIndex < items.length - 1 && (
              <button
                type="button"
                aria-label="Próximo item"
                onClick={() => setActiveIndex((i) => Math.min(items.length - 1, i + 1))}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/65 text-white flex items-center justify-center"
              >
                <span className="material-icons">chevron_right</span>
              </button>
            )}
          </>
        )}
      </div>

      {items.length > 1 && (
        <div className="flex items-center justify-center gap-1.5">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Ir para slide ${idx + 1}`}
              onClick={() => setActiveIndex(idx)}
              className={`h-2 rounded-full transition-all ${
                idx === activeIndex ? 'w-5 bg-[#ECA413]' : 'w-2 bg-white/25'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
};
