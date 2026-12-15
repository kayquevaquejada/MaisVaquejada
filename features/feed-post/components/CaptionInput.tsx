import React from 'react';
import { FEED_MAX_CAPTION_CHARS } from '../constants';

interface CaptionInputProps {
  value: string;
  onChange: (next: string) => void;
}

export function renderHighlightedCaption(text: string): React.ReactNode {
  if (!text) return null;
  const parts = text.split(/([@#][a-zA-Z0-9_À-ÿ]+)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('#') || part.startsWith('@')) {
      return (
        <span key={idx} className="text-[#ECA413] font-bold">
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const CaptionInput: React.FC<CaptionInputProps> = ({ value, onChange }) => {
  const remaining = FEED_MAX_CAPTION_CHARS - value.length;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between px-1">
        <label
          htmlFor="mv-post-caption"
          className="text-[10px] font-black uppercase tracking-widest text-white/50"
        >
          Legenda
        </label>
        <span
          className={`text-[10px] font-bold ${
            remaining < 100 ? 'text-[#ECA413]' : 'text-white/40'
          }`}
        >
          {value.length} / {FEED_MAX_CAPTION_CHARS}
        </span>
      </div>

      <textarea
        id="mv-post-caption"
        value={value}
        maxLength={FEED_MAX_CAPTION_CHARS}
        onChange={(e) => onChange(e.target.value.slice(0, FEED_MAX_CAPTION_CHARS))}
        placeholder="Escreva uma legenda... Use @mencoes e #hashtags"
        rows={4}
        className="w-full rounded-2xl bg-[#1A1108] border border-white/10 p-4 text-sm text-white placeholder:text-white/35 outline-none focus:border-[#ECA413] resize-none leading-relaxed"
      />

      {value.trim().length > 0 && /[@#][a-zA-Z0-9_À-ÿ]+/.test(value) && (
        <div className="rounded-xl bg-white/5 border border-white/5 px-3 py-2 text-xs text-white/80 leading-relaxed break-words">
          {renderHighlightedCaption(value)}
        </div>
      )}
    </div>
  );
};
