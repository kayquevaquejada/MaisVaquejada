import React from 'react';

export const MAX_CAPTION_LENGTH = 2200;

interface CaptionInputProps {
  caption: string;
  location: string;
  onChangeCaption: (val: string) => void;
  onChangeLocation: (val: string) => void;
  disabled?: boolean;
}

export const CaptionInput: React.FC<CaptionInputProps> = ({
  caption,
  location,
  onChangeCaption,
  onChangeLocation,
  disabled = false,
}) => {
  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between mb-1.5 px-1">
          <label
            htmlFor="feed-post-caption"
            className="text-[10px] font-black uppercase tracking-widest text-white/50"
          >
            Legenda (opcional)
          </label>
          <span
            className={`text-[10px] font-bold ${
              caption.length >= MAX_CAPTION_LENGTH ? 'text-[#ECA413]' : 'text-white/40'
            }`}
          >
            {caption.length} / {MAX_CAPTION_LENGTH}
          </span>
        </div>
        <textarea
          id="feed-post-caption"
          value={caption}
          maxLength={MAX_CAPTION_LENGTH}
          disabled={disabled}
          onChange={(e) => onChangeCaption(e.target.value)}
          rows={3}
          placeholder="Escreva algo sobre esse momento na vaquejada..."
          className="w-full rounded-2xl bg-white/5 border border-white/10 p-4 text-sm text-white placeholder:text-white/25 outline-none focus:border-[#ECA413] resize-none transition-colors disabled:opacity-50"
        />
      </div>

      <div>
        <label
          htmlFor="feed-post-location"
          className="block text-[10px] font-black uppercase tracking-widest text-white/50 mb-1.5 px-1"
        >
          Localização (opcional)
        </label>
        <div className="flex items-center gap-2.5 rounded-2xl bg-white/5 border border-white/10 px-4 py-3 focus-within:border-[#ECA413] transition-colors">
          <span className="material-icons text-[#ECA413] text-lg">place</span>
          <input
            id="feed-post-location"
            type="text"
            value={location}
            disabled={disabled}
            onChange={(e) => onChangeLocation(e.target.value)}
            placeholder="Ex: Parque / Cidade - UF"
            className="flex-1 bg-transparent text-xs text-white placeholder:text-white/25 outline-none disabled:opacity-50"
          />
        </div>
      </div>
    </div>
  );
};
