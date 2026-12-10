import React from 'react';
import { EditorMode, EditorTool } from '../types/editor.types';

interface EditorToolbarProps {
  mode: EditorMode;
  activeTool: EditorTool;
  hasLocation: boolean;
  hasFilter: boolean;
  textCount: number;
  onBack: () => void;
  onAddText: () => void;
  onToggleLocation: () => void;
  onToggleFilters: () => void;
  onToggleCrop?: () => void;
}

export const EditorToolbar: React.FC<EditorToolbarProps> = ({
  mode,
  activeTool,
  hasLocation,
  hasFilter,
  textCount,
  onBack,
  onAddText,
  onToggleLocation,
  onToggleFilters,
  onToggleCrop,
}) => {
  return (
    <header className="absolute top-0 left-0 right-0 pt-[calc(env(safe-area-inset-top)+0.75rem)] px-4 pb-6 bg-gradient-to-b from-black/80 via-black/35 to-transparent flex items-center justify-between z-40 pointer-events-none">
      <button
        type="button"
        onClick={onBack}
        aria-label="Voltar e descartar edições"
        className="pointer-events-auto w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-black/55 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-90 transition-transform shadow-lg"
      >
        <span className="material-icons">arrow_back</span>
      </button>

      <div className="pointer-events-auto flex items-center gap-2">
        {mode === 'feed' && onToggleCrop && (
          <button
            type="button"
            onClick={onToggleCrop}
            aria-label="Ajustar recorte da foto"
            className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-full backdrop-blur-md border flex items-center justify-center active:scale-90 transition-all shadow-lg ${
              activeTool === 'crop'
                ? 'bg-[#ECA413] border-[#ECA413] text-black'
                : 'bg-black/55 border-white/15 text-white'
            }`}
          >
            <span className="material-icons text-xl">crop</span>
          </button>
        )}

        <button
          type="button"
          onClick={onAddText}
          aria-label="Adicionar texto sobre a foto"
          className={`relative w-11 h-11 min-w-[44px] min-h-[44px] rounded-full backdrop-blur-md border flex items-center justify-center active:scale-90 transition-all shadow-lg ${
            activeTool === 'text'
              ? 'bg-[#ECA413] border-[#ECA413] text-black'
              : 'bg-black/55 border-white/15 text-white'
          }`}
        >
          <span className="font-black text-sm tracking-tight">Aa</span>
          {textCount > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#ECA413] text-black text-[9px] font-black flex items-center justify-center">
              {textCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleLocation}
          aria-label="Adicionar localização na foto"
          className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-full backdrop-blur-md border flex items-center justify-center active:scale-90 transition-all shadow-lg ${
            activeTool === 'location' || hasLocation
              ? 'bg-[#ECA413] border-[#ECA413] text-black'
              : 'bg-black/55 border-white/15 text-white'
          }`}
        >
          <span className="material-icons text-xl">location_on</span>
        </button>

        <button
          type="button"
          onClick={onToggleFilters}
          aria-label="Escolher filtro de imagem"
          className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-full backdrop-blur-md border flex items-center justify-center active:scale-90 transition-all shadow-lg ${
            activeTool === 'filters' || hasFilter
              ? 'bg-[#ECA413] border-[#ECA413] text-black'
              : 'bg-black/55 border-white/15 text-white'
          }`}
        >
          <span className="material-icons text-xl">auto_awesome</span>
        </button>
      </div>
    </header>
  );
};
