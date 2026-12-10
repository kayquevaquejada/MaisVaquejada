import React from 'react';
import { PostCropRatio, SelectedPostMedia } from '../types/Post';
import { CaptionInput } from '../components/CaptionInput';

interface PostPreviewScreenProps {
  media: SelectedPostMedia;
  cropRatio: PostCropRatio;
  caption: string;
  location: string;
  publishing: boolean;
  progress: number;
  error: string | null;
  onChangeRatio: (ratio: PostCropRatio) => void;
  onChangeCaption: (val: string) => void;
  onChangeLocation: (val: string) => void;
  onBack: () => void;
  onPublish: () => void;
  onCancelUpload: () => void;
  onDismissError: () => void;
}

export const PostPreviewScreen: React.FC<PostPreviewScreenProps> = ({
  media,
  cropRatio,
  caption,
  location,
  publishing,
  progress,
  error,
  onChangeRatio,
  onChangeCaption,
  onChangeLocation,
  onBack,
  onPublish,
  onCancelUpload,
  onDismissError,
}) => {
  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#0F0A05]">
      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        {/* Prévia com recorte 1:1 e 4:5 */}
        <div className="relative mx-auto w-full max-w-sm rounded-[28px] overflow-hidden bg-neutral-950 border border-white/10 shadow-2xl">
          <div
            className="w-full overflow-hidden flex items-center justify-center bg-black transition-all duration-200"
            style={{
              aspectRatio: cropRatio === '1:1' ? '1 / 1' : '4 / 5',
            }}
          >
            {media.type === 'video' ? (
              <video
                src={media.previewUrl}
                controls
                playsInline
                className="w-full h-full object-cover"
              />
            ) : (
              <img
                src={media.previewUrl}
                alt="Prévia da publicação"
                className="w-full h-full object-cover"
              />
            )}
          </div>

          {publishing && (
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center z-20">
              <div className="w-10 h-10 rounded-full border-4 border-[#ECA413]/25 border-t-[#ECA413] animate-spin mb-3" />
              <p className="text-white font-black text-xs uppercase tracking-widest mb-2">
                Publicando... {progress}%
              </p>
              <div className="w-full max-w-[200px] h-2 rounded-full bg-white/15 overflow-hidden mb-4">
                <div
                  className="h-full bg-[#ECA413] transition-all duration-200"
                  style={{ width: `${Math.max(8, progress)}%` }}
                />
              </div>
              <button
                type="button"
                onClick={onCancelUpload}
                className="min-h-[44px] px-4 rounded-full bg-white/10 border border-white/20 text-white text-[10px] font-black uppercase tracking-widest"
              >
                Cancelar envio
              </button>
            </div>
          )}
        </div>

        {/* Seletor de proporção 1:1 e 4:5 */}
        {media.type === 'image' && (
          <div className="flex items-center justify-center gap-3">
            {(['1:1', '4:5'] as PostCropRatio[]).map((ratio) => (
              <button
                key={ratio}
                type="button"
                disabled={publishing}
                onClick={() => onChangeRatio(ratio)}
                aria-label={`Recortar imagem na proporção ${ratio}`}
                className={`min-h-[44px] px-5 rounded-full text-xs font-black uppercase tracking-widest border transition-all ${
                  cropRatio === ratio
                    ? 'bg-[#ECA413] border-[#ECA413] text-black shadow-lg shadow-[#ECA413]/20'
                    : 'bg-white/5 border-white/10 text-white/65 hover:text-white'
                }`}
              >
                Proporção {ratio}
              </button>
            ))}
          </div>
        )}

        <CaptionInput
          caption={caption}
          location={location}
          onChangeCaption={onChangeCaption}
          onChangeLocation={onChangeLocation}
          disabled={publishing}
        />
      </div>

      {/* Rodapé de publicação */}
      <div className="p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] bg-[#0F0A05] border-t border-white/10 space-y-3">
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
            onClick={onBack}
            disabled={publishing}
            className="flex-1 min-h-[50px] rounded-2xl bg-white/10 border border-white/15 text-white font-black text-xs uppercase tracking-widest active:scale-95 transition-transform disabled:opacity-40"
          >
            Editar foto
          </button>

          <button
            type="button"
            onClick={onPublish}
            disabled={publishing}
            aria-label={error ? 'Tentar novamente publicar post' : 'Publicar no Feed'}
            className="flex-[2] min-h-[50px] rounded-2xl bg-[#ECA413] text-black font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 shadow-xl shadow-[#ECA413]/25 active:scale-95 transition-transform disabled:opacity-50"
          >
            <span className="material-icons text-lg">{error ? 'refresh' : 'send'}</span>
            <span>{publishing ? 'Publicando...' : error ? 'Tentar novamente' : 'Publicar'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
