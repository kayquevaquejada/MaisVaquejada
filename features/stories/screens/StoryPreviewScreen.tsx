import React from 'react';
import { CapturedStoryMedia } from '../types/Story';

interface StoryPreviewScreenProps {
  media: CapturedStoryMedia;
  publishing: boolean;
  progress: number;
  error: string | null;
  onRetake: () => void;
  onPublish: () => void;
  onCancelUpload: () => void;
  onDismissError: () => void;
}

export const StoryPreviewScreen: React.FC<StoryPreviewScreenProps> = ({
  media,
  publishing,
  progress,
  error,
  onRetake,
  onPublish,
  onCancelUpload,
  onDismissError,
}) => {
  return (
    <div className="fixed inset-0 h-[100dvh] z-[1150] bg-black flex flex-col justify-between">
      {/* Top Bar */}
      <div className="absolute top-0 left-0 right-0 pt-[calc(env(safe-area-inset-top)+1rem)] px-5 flex items-center justify-between z-30">
        <button
          type="button"
          onClick={publishing ? onCancelUpload : onRetake}
          aria-label={publishing ? 'Cancelar envio' : 'Descartar e refazer foto'}
          className="min-w-[44px] min-h-[44px] px-4 rounded-full bg-black/55 backdrop-blur-md border border-white/15 flex items-center justify-center gap-1.5 text-white text-xs font-black uppercase tracking-wider active:scale-95 transition-transform"
        >
          <span className="material-icons text-base">
            {publishing ? 'close' : 'arrow_back'}
          </span>
          <span>{publishing ? 'Cancelar' : 'Refazer'}</span>
        </button>

        <span className="px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/10 text-[10px] font-black uppercase tracking-widest text-[#ECA413]">
          Prévia 9:16
        </span>

        <div className="w-11" />
      </div>

      {/* 9:16 Media Frame */}
      <div className="flex-1 flex items-center justify-center bg-black overflow-hidden px-2 pt-[calc(env(safe-area-inset-top)+3.5rem)] pb-2">
        <div className="relative w-full max-w-[420px] aspect-[9/16] max-h-full rounded-[28px] overflow-hidden bg-neutral-950 border border-white/10 shadow-2xl">
          {media.type === 'video' ? (
            <video
              src={media.previewUrl}
              controls
              autoPlay
              loop
              playsInline
              className="w-full h-full object-cover"
            />
          ) : (
            <img
              src={media.previewUrl}
              alt="Pré-visualização do Story"
              className="w-full h-full object-cover"
            />
          )}

          {publishing && (
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center z-20">
              <div className="w-12 h-12 rounded-full border-4 border-[#ECA413]/25 border-t-[#ECA413] animate-spin mb-4" />
              <p className="text-white font-black text-xs uppercase tracking-widest mb-3">
                Publicando Story... {progress}%
              </p>
              <div className="w-full max-w-[220px] h-2 rounded-full bg-white/15 overflow-hidden mb-5">
                <div
                  className="h-full bg-[#ECA413] transition-all duration-200"
                  style={{ width: `${Math.max(8, progress)}%` }}
                />
              </div>
              <button
                type="button"
                onClick={onCancelUpload}
                className="min-h-[44px] px-5 rounded-full bg-white/10 border border-white/20 text-white text-[10px] font-black uppercase tracking-widest active:scale-95 transition-transform"
              >
                Cancelar envio
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Actions */}
      <div className="p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] bg-black/95 border-t border-white/10 space-y-3">
        {error && (
          <div
            className="rounded-2xl bg-red-950/90 border border-red-500/40 p-3.5 flex items-center gap-3"
            role="alert"
          >
            <span className="material-icons text-red-400 text-lg shrink-0">error_outline</span>
            <p className="flex-1 text-xs font-bold text-red-100 leading-snug">{error}</p>
            <button
              type="button"
              onClick={onDismissError}
              aria-label="Fechar erro"
              className="w-8 h-8 flex items-center justify-center text-white/60 hover:text-white"
            >
              <span className="material-icons text-base">close</span>
            </button>
          </div>
        )}

        <div className="flex gap-3 max-w-md mx-auto">
          <button
            type="button"
            onClick={onRetake}
            disabled={publishing}
            className="flex-1 min-h-[50px] rounded-2xl bg-white/10 border border-white/15 text-white font-black text-xs uppercase tracking-widest active:scale-95 transition-transform disabled:opacity-40"
          >
            Descartar
          </button>

          <button
            type="button"
            onClick={onPublish}
            disabled={publishing}
            aria-label={error ? 'Tentar novamente publicação do Story' : 'Publicar Story'}
            className="flex-[2] min-h-[50px] rounded-2xl bg-[#ECA413] text-black font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 shadow-xl shadow-[#ECA413]/25 active:scale-95 transition-transform disabled:opacity-50"
          >
            <span className="material-icons text-lg">
              {error ? 'refresh' : 'send'}
            </span>
            <span>
              {publishing ? 'Publicando...' : error ? 'Tentar novamente' : 'Publicar Story'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
