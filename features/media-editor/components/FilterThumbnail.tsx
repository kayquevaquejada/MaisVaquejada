import React from 'react';
import { FilterPreset } from '../types/editor.types';

interface FilterThumbnailProps {
  preset: FilterPreset;
  thumbnailUrl?: string;
  fallbackUrl: string;
  selected: boolean;
  onSelect: () => void;
}

export const FilterThumbnail: React.FC<FilterThumbnailProps> = ({
  preset,
  thumbnailUrl,
  fallbackUrl,
  selected,
  onSelect,
}) => {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={`Aplicar filtro ${preset.name}`}
      aria-pressed={selected}
      className="flex flex-col items-center gap-1.5 shrink-0 min-w-[68px] active:scale-95 transition-transform"
    >
      <div
        className={`w-16 h-16 rounded-2xl overflow-hidden border-2 transition-all bg-neutral-900 ${
          selected
            ? 'border-[#ECA413] ring-2 ring-[#ECA413]/35 scale-105'
            : 'border-white/15 opacity-80 hover:opacity-100'
        }`}
      >
        <img
          src={thumbnailUrl || fallbackUrl}
          alt={preset.name}
          className="w-full h-full object-cover"
          draggable={false}
        />
      </div>
      <span
        className={`text-[10px] font-black uppercase tracking-wider whitespace-nowrap ${
          selected ? 'text-[#ECA413]' : 'text-white/65'
        }`}
      >
        {preset.name}
      </span>
    </button>
  );
};
