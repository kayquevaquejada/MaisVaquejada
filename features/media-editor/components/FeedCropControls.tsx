import React from 'react';
import { EditorCropState, FeedCropAspect } from '../types/editor.types';

interface FeedCropControlsProps {
  crop: EditorCropState;
  onChangeAspect: (aspect: FeedCropAspect) => void;
  onStartZoom: () => void;
  onChangeZoom: (zoom: number) => void;
  onResetPosition: () => void;
  onClose: () => void;
}

export const FeedCropControls: React.FC<FeedCropControlsProps> = ({
  crop,
  onChangeAspect,
  onStartZoom,
  onChangeZoom,
  onResetPosition,
  onClose,
}) => {
  return (
    <div
      className="bg-[#140E08]/95 backdrop-blur-xl border-t border-white/10 rounded-t-[28px] px-5 pt-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] shadow-2xl animate-in slide-in-from-bottom-4 duration-200 space-y-4"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="material-icons text-[#ECA413] text-base">crop</span>
          <span className="text-[11px] font-black uppercase tracking-widest text-white">
            Recorte do Post
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[36px] px-3.5 rounded-full bg-[#ECA413] text-black font-black text-[10px] uppercase tracking-widest active:scale-95 transition-transform"
        >
          Concluir
        </button>
      </div>

      <div className="flex items-center justify-center gap-3">
        {(['1:1', '4:5'] as FeedCropAspect[]).map((aspect) => (
          <button
            key={aspect}
            type="button"
            onClick={() => onChangeAspect(aspect)}
            className={`min-h-[44px] px-5 rounded-full text-xs font-black uppercase tracking-widest border transition-all ${
              crop.aspect === aspect
                ? 'bg-[#ECA413] border-[#ECA413] text-black'
                : 'bg-white/5 border-white/15 text-white/70'
            }`}
          >
            Proporção {aspect}
          </button>
        ))}
        <button
          type="button"
          onClick={onResetPosition}
          aria-label="Centralizar imagem"
          className="min-h-[44px] px-4 rounded-full text-[10px] font-black uppercase tracking-wider bg-white/5 border border-white/10 text-white/70"
        >
          Centralizar
        </button>
      </div>

      <div className="flex items-center gap-3 px-1">
        <span className="material-icons text-white/50 text-lg">zoom_in</span>
        <input
          type="range"
          min={1}
          max={3}
          step={0.05}
          value={crop.zoom}
          onPointerDown={onStartZoom}
          onChange={(e) => onChangeZoom(parseFloat(e.target.value))}
          aria-label="Zoom da foto"
          className="flex-1 accent-[#ECA413] h-1.5 bg-white/15 rounded-full"
        />
        <span className="text-xs font-black text-[#ECA413] w-10 text-right">
          {crop.zoom.toFixed(1)}x
        </span>
      </div>
    </div>
  );
};
