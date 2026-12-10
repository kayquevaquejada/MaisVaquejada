import React from 'react';

interface MediaSourcePickerProps {
  onPickGallery: () => void;
  onTakePhoto: () => void;
  errorMessage?: string | null;
}

export const MediaSourcePicker: React.FC<MediaSourcePickerProps> = ({
  onPickGallery,
  onTakePhoto,
  errorMessage,
}) => {
  return (
    <div className="flex-1 flex flex-col justify-between p-6 pb-[calc(env(safe-area-inset-bottom)+2rem)]">
      <div className="flex-1 flex flex-col items-center justify-center text-center px-4">
        <div className="w-24 h-24 rounded-full bg-[#ECA413]/15 border border-[#ECA413]/30 flex items-center justify-center mb-6 shadow-lg shadow-[#ECA413]/10">
          <span className="material-icons text-5xl text-[#ECA413]">add_photo_alternate</span>
        </div>
        <h2 className="text-xl font-black text-white uppercase tracking-tight italic mb-2">
          Nova Postagem no Feed
        </h2>
        <p className="text-xs text-white/55 max-w-xs leading-relaxed">
          Escolha uma foto da sua galeria ou tire uma foto na hora para compartilhar no feed do +VAQUEJADA.
        </p>

        {errorMessage && (
          <div
            className="mt-6 w-full max-w-sm rounded-2xl bg-red-950/90 border border-red-500/40 p-4 text-left flex items-start gap-3"
            role="alert"
          >
            <span className="material-icons text-red-400 text-lg shrink-0 mt-0.5">error_outline</span>
            <p className="text-xs text-red-100 font-bold leading-relaxed">{errorMessage}</p>
          </div>
        )}
      </div>

      <div className="space-y-3 w-full max-w-md mx-auto">
        <button
          type="button"
          onClick={onPickGallery}
          aria-label="Escolher foto da galeria"
          className="w-full min-h-[54px] rounded-2xl bg-[#ECA413] text-black font-black text-xs uppercase tracking-widest flex items-center justify-center gap-3 shadow-xl shadow-[#ECA413]/20 active:scale-[0.98] transition-transform"
        >
          <span className="material-icons text-xl">photo_library</span>
          <span>Escolher da galeria</span>
        </button>

        <button
          type="button"
          onClick={onTakePhoto}
          aria-label="Tirar foto agora"
          className="w-full min-h-[54px] rounded-2xl bg-white/10 border border-white/15 text-white font-black text-xs uppercase tracking-widest flex items-center justify-center gap-3 active:scale-[0.98] transition-transform"
        >
          <span className="material-icons text-xl">photo_camera</span>
          <span>Tirar foto agora</span>
        </button>
      </div>
    </div>
  );
};
