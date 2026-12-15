import React from 'react';
import { FeedBackgroundUploadState } from '../types/post.types';

interface UploadProgressProps {
  state: FeedBackgroundUploadState;
  onRetry: () => void;
  onDiscard: () => void;
}

export const UploadProgress: React.FC<UploadProgressProps> = ({
  state,
  onRetry,
  onDiscard,
}) => {
  if (state.phase === 'idle') return null;

  return (
    <div className="mx-4 my-3 rounded-2xl bg-[#1A1108] border border-white/10 p-3.5 shadow-lg">
      <div className="flex items-center gap-3">
        {state.previewThumbUrl && (
          <img
            src={state.previewThumbUrl}
            alt="Prévia da publicação"
            className="w-11 h-11 rounded-xl object-cover bg-neutral-800 shrink-0"
          />
        )}

        <div className="flex-1 min-w-0">
          {state.phase === 'uploading' ? (
            <>
              <div className="flex items-center justify-between text-xs font-black text-white">
                <span>Publicando…</span>
                <span className="text-[#ECA413]">{state.progress}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden mt-2">
                <div
                  className="h-full bg-[#ECA413] transition-all duration-200"
                  style={{ width: `${state.progress}%` }}
                />
              </div>
            </>
          ) : (
            <div className="space-y-1">
              <p className="text-xs font-black text-red-400">Falha ao publicar</p>
              <p className="text-[11px] text-white/75 line-clamp-2">{state.errorMessage}</p>
            </div>
          )}
        </div>

        {state.phase === 'error' && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[40px] px-3 rounded-xl bg-[#ECA413] text-black text-[11px] font-black uppercase"
            >
              Tentar novamente
            </button>
            <button
              type="button"
              aria-label="Descartar publicação com erro"
              onClick={onDiscard}
              className="min-w-[40px] min-h-[40px] rounded-xl bg-white/10 text-white/70 flex items-center justify-center"
            >
              <span className="material-icons text-base">close</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
