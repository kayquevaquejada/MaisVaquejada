import React, { useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { FEED_MAX_ITEMS } from '../constants';
import { FeedMediaDraft } from '../types/post.types';

interface MediaPickerProps {
  items: FeedMediaDraft[];
  loading: boolean;
  error: string | null;
  isLimitedAccess: boolean;
  onAddFiles: (files: FileList) => void;
  onOpenCamera: () => void;
  onRemoveItem: (id: string) => void;
  onManageLimited: () => void;
  onNext: () => void;
  onClose: () => void;
}

function formatDurationBadge(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const MediaPicker: React.FC<MediaPickerProps> = ({
  items,
  loading,
  error,
  isLimitedAccess,
  onAddFiles,
  onOpenCamera,
  onRemoveItem,
  onManageLimited,
  onNext,
  onClose,
}) => {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const camFallbackRef = useRef<HTMLInputElement | null>(null);
  const isNative = Capacitor.isNativePlatform();

  return (
    <div className="fixed inset-0 z-[1250] bg-[#0F0A05] flex flex-col">
      <header
        className="px-4 pb-3 border-b border-white/10 flex items-center justify-between bg-[#0F0A05]"
        style={{ paddingTop: 'max(0.85rem, env(safe-area-inset-top, 0px))' }}
      >
        <button
          type="button"
          aria-label="Fechar nova publicação"
          onClick={onClose}
          className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 text-white flex items-center justify-center"
        >
          <span className="material-icons">close</span>
        </button>
        <h2 className="text-sm font-black uppercase tracking-widest text-white">
          Nova publicação
        </h2>
        <button
          type="button"
          disabled={items.length === 0 || loading}
          onClick={onNext}
          className="min-h-[44px] px-4 rounded-full bg-[#ECA413] text-black font-black text-xs uppercase tracking-widest disabled:opacity-35"
        >
          Avançar
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {isLimitedAccess && (
          <div className="rounded-2xl bg-[#ECA413]/15 border border-[#ECA413]/35 p-3 flex items-center justify-between gap-3">
            <p className="text-[11px] text-white/85 leading-snug">
              Acesso limitado às fotos selecionadas.
            </p>
            <button
              type="button"
              onClick={onManageLimited}
              className="min-h-[36px] px-3 rounded-xl bg-[#ECA413] text-black text-[10px] font-black uppercase shrink-0"
            >
              Gerenciar seleção
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={items.length >= FEED_MAX_ITEMS || loading}
            onClick={() => galleryInputRef.current?.click()}
            className="min-h-[56px] rounded-2xl bg-[#1A1108] border border-white/15 px-4 flex items-center justify-center gap-2 text-white font-black text-xs uppercase active:scale-95 transition-transform disabled:opacity-40"
          >
            <span className="material-icons text-[#ECA413]">photo_library</span>
            <span>{items.length > 0 ? 'Adicionar mais' : 'Galeria'}</span>
          </button>

          <button
            type="button"
            disabled={items.length >= FEED_MAX_ITEMS || loading}
            onClick={() => {
              if (isNative) onOpenCamera();
              else camFallbackRef.current?.click();
            }}
            className="min-h-[56px] rounded-2xl bg-[#1A1108] border border-white/15 px-4 flex items-center justify-center gap-2 text-white font-black text-xs uppercase active:scale-95 transition-transform disabled:opacity-40"
          >
            <span className="material-icons text-[#ECA413]">photo_camera</span>
            <span>Câmera</span>
          </button>
        </div>

        {error && (
          <div className="rounded-2xl bg-red-950/85 border border-red-400/40 p-3.5 text-xs text-red-100">
            {error}
          </div>
        )}

        {loading && (
          <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#ECA413] font-bold">
            <div className="w-4 h-4 border-2 border-[#ECA413] border-t-transparent rounded-full animate-spin" />
            <span>Processando seleção...</span>
          </div>
        )}

        {items.length === 0 ? (
          <div className="rounded-[28px] bg-[#161009] border border-dashed border-white/15 py-16 px-6 text-center space-y-3">
            <span className="material-icons text-4xl text-[#ECA413]">collections</span>
            <p className="text-xs font-black uppercase text-white/80">
              Selecione fotos ou vídeos (até {FEED_MAX_ITEMS} itens)
            </p>
            <p className="text-[11px] text-white/50">
              Vídeos de até 60 segundos. Escolha da galeria ou capture na hora pela câmera.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-black uppercase tracking-widest text-white/50">
                Selecionados ({items.length}/{FEED_MAX_ITEMS})
              </span>
              <span className="text-[10px] text-white/40 font-bold">
                Ordem do carrossel
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="relative aspect-[4/5] rounded-2xl overflow-hidden bg-neutral-900 border border-white/10"
                >
                  {item.thumbnailPreviewUrl ? (
                    <img
                      src={item.thumbnailPreviewUrl}
                      alt={`Item ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <video
                      src={item.sourcePreviewUrl}
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  )}

                  <span className="absolute top-2 left-2 w-6 h-6 rounded-full bg-[#ECA413] text-black text-[11px] font-black flex items-center justify-center shadow">
                    {idx + 1}
                  </span>

                  <button
                    type="button"
                    aria-label={`Remover item ${idx + 1}`}
                    onClick={() => onRemoveItem(item.id)}
                    className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/75 text-white flex items-center justify-center"
                  >
                    <span className="material-icons text-sm">close</span>
                  </button>

                  {item.mediaType === 'video' && (
                    <div className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-md bg-black/80 text-white text-[10px] font-black flex items-center gap-1">
                      <span className="material-icons text-[12px] text-[#ECA413]">videocam</span>
                      <span>{formatDurationBadge(item.durationSeconds)}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <input
        ref={galleryInputRef}
        type="file"
        multiple
        accept="image/*,video/mp4,video/quicktime,video/webm"
        onChange={(e) => {
          if (e.target.files) onAddFiles(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={camFallbackRef}
        type="file"
        accept="image/*,video/*"
        capture="environment"
        onChange={(e) => {
          if (e.target.files) onAddFiles(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />
    </div>
  );
};
