import React, { useState } from 'react';
import { EditedMediaResult, MediaEditor } from '../../../shared/media';
import { useStoryUpload } from '../hooks/useStoryUpload';
import { StoryDraftMedia, StoryMediaItem } from '../types/story.types';

interface StoryEditorProps {
  draft: StoryDraftMedia;
  onDiscard: () => void;
  onPublished: (created: StoryMediaItem) => void;
}

export const StoryEditor: React.FC<StoryEditorProps> = ({
  draft,
  onDiscard,
  onPublished,
}) => {
  const { publishing, progress, error, clearError, cancelUpload, publishEditedStory } =
    useStoryUpload();
  const [lastEdited, setLastEdited] = useState<EditedMediaResult | null>(null);

  const runPublish = async (edited: EditedMediaResult) => {
    setLastEdited(edited);
    const created = await publishEditedStory(edited);
    if (created) {
      if (edited.previewUrl !== draft.previewUrl) {
        URL.revokeObjectURL(edited.previewUrl);
      }
      onPublished(created);
    }
  };

  return (
    <div className="fixed inset-0 z-[1350] bg-[#0F0A05]">
      <MediaEditor
        mode="story"
        sourceBlob={draft.blob}
        sourcePreviewUrl={draft.previewUrl}
        mediaType={draft.mediaType}
        width={draft.width}
        height={draft.height}
        durationSeconds={draft.durationSeconds}
        primaryButtonLabel="Publicar no status"
        confirmDiscardMessage="Descartar este status?"
        onCancel={() => {
          if (publishing) cancelUpload();
          onDiscard();
        }}
        onComplete={(edited) => void runPublish(edited)}
      />

      {publishing && (
        <div className="fixed inset-0 z-[1480] bg-black/80 backdrop-blur-md flex items-center justify-center p-6">
          <div className="w-full max-w-xs rounded-[28px] bg-[#161009] border border-white/15 p-6 space-y-4 text-center">
            <p className="text-xs font-black uppercase tracking-widest text-[#ECA413]">
              Publicando no status...
            </p>
            <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#ECA413] transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="text-[11px] text-white/70 font-bold">{progress}%</p>
            <button
              type="button"
              onClick={cancelUpload}
              className="min-h-[44px] px-5 rounded-2xl bg-white/10 text-white text-xs font-black uppercase tracking-widest"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {error && lastEdited && !publishing && (
        <div className="fixed inset-0 z-[1490] bg-black/80 backdrop-blur-md flex items-center justify-center p-6">
          <div className="w-full max-w-sm rounded-[28px] bg-[#161009] border border-red-400/35 p-6 space-y-4 text-center">
            <span className="material-icons text-4xl text-red-400">cloud_off</span>
            <h4 className="text-sm font-black uppercase text-white">
              Erro ao publicar status
            </h4>
            <p className="text-xs text-white/75 leading-relaxed">{error}</p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => void runPublish(lastEdited)}
                className="w-full min-h-[48px] rounded-2xl bg-[#ECA413] text-black font-black text-xs uppercase tracking-widest"
              >
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={clearError}
                className="w-full min-h-[44px] rounded-2xl bg-white/10 text-white font-bold text-xs uppercase tracking-widest"
              >
                Voltar à edição
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
