import React, { useState } from 'react';
import { FilterPreset } from '../types/editor.types';
import { FilterThumbnail } from './FilterThumbnail';

interface FilterStripProps {
  filters: FilterPreset[];
  thumbnails: Record<string, string>;
  fallbackUrl: string;
  selectedFilterId: string;
  intensity: number;
  onSelectFilter: (filterId: string) => void;
  onStartIntensityDrag: () => void;
  onChangeIntensity: (value: number) => void;
  onClose: () => void;
}

export const FilterStrip: React.FC<FilterStripProps> = ({
  filters,
  thumbnails,
  fallbackUrl,
  selectedFilterId,
  intensity,
  onSelectFilter,
  onStartIntensityDrag,
  onChangeIntensity,
  onClose,
}) => {
  const [showSlider, setShowSlider] = useState(false);

  const handleThumbTap = (filterId: string) => {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(10);
    }
    if (filterId === selectedFilterId && filterId !== 'original') {
      setShowSlider((prev) => !prev);
      return;
    }
    setShowSlider(false);
    onSelectFilter(filterId);
  };

  return (
    <div
      className="bg-[#140E08]/95 backdrop-blur-xl border-t border-white/10 rounded-t-[28px] px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+1rem)] shadow-2xl animate-in slide-in-from-bottom-4 duration-200"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between mb-3 px-1">
        <div className="flex items-center gap-2">
          <span className="material-icons text-[#ECA413] text-base">auto_awesome</span>
          <span className="text-[11px] font-black uppercase tracking-widest text-white">
            Filtros
          </span>
          {selectedFilterId !== 'original' && (
            <button
              type="button"
              onClick={() => setShowSlider((s) => !s)}
              className="text-[10px] font-black px-2 py-0.5 rounded-full bg-white/10 text-[#ECA413]"
            >
              {intensity}% {showSlider ? '▲' : '▼'}
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Concluir seleção de filtro"
          className="min-h-[36px] px-3.5 rounded-full bg-[#ECA413] text-black font-black text-[10px] uppercase tracking-widest active:scale-95 transition-transform"
        >
          Concluir
        </button>
      </div>

      {showSlider && selectedFilterId !== 'original' && (
        <div className="flex items-center gap-3 px-2 py-2.5 mb-2 rounded-2xl bg-white/5 border border-white/10">
          <span className="text-[10px] font-black uppercase tracking-wider text-white/60">
            Intensidade
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={intensity}
            onPointerDown={onStartIntensityDrag}
            onChange={(e) => onChangeIntensity(Number(e.target.value))}
            aria-label="Intensidade do filtro"
            className="flex-1 accent-[#ECA413] h-1.5 bg-white/15 rounded-full"
          />
          <span className="text-xs font-black text-[#ECA413] w-9 text-right">{intensity}%</span>
        </div>
      )}

      <div className="flex gap-3 overflow-x-auto hide-scrollbar py-1 px-1">
        {filters.map((preset) => (
          <FilterThumbnail
            key={preset.id}
            preset={preset}
            thumbnailUrl={thumbnails[preset.id]}
            fallbackUrl={fallbackUrl}
            selected={selectedFilterId === preset.id}
            onSelect={() => handleThumbTap(preset.id)}
          />
        ))}
      </div>
    </div>
  );
};
