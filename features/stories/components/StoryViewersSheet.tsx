import React from 'react';
import { StoryViewerEntry } from '../types/story.types';
import { formatStoryElapsed } from '../utils/storyExpiry';

interface StoryViewersSheetProps {
  isOpen: boolean;
  loading: boolean;
  viewers: StoryViewerEntry[];
  viewsCount: number;
  onClose: () => void;
  onDeleteStory: () => void;
}

export const StoryViewersSheet: React.FC<StoryViewersSheetProps> = ({
  isOpen,
  loading,
  viewers,
  viewsCount,
  onClose,
  onDeleteStory,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[1500] bg-black/75 backdrop-blur-sm flex items-end justify-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Visualizações do status"
    >
      <div
        className="w-full max-w-md bg-[#161009] border-t border-white/15 rounded-t-[28px] p-5 space-y-4 max-h-[65vh] flex flex-col"
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom, 0px))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-icons text-[#ECA413]">visibility</span>
            <h3 className="text-sm font-black uppercase text-white">
              Visualizações ({Math.max(viewsCount, viewers.length)})
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Excluir este status"
              onClick={onDeleteStory}
              className="min-w-[44px] min-h-[44px] rounded-full bg-red-500/15 text-red-400 flex items-center justify-center"
            >
              <span className="material-icons text-xl">delete_outline</span>
            </button>
            <button
              type="button"
              aria-label="Fechar lista de visualizadores"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 text-white flex items-center justify-center"
            >
              <span className="material-icons text-xl">close</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2.5">
          {loading ? (
            <p className="text-xs text-white/60 text-center py-8">Carregando...</p>
          ) : viewers.length === 0 ? (
            <p className="text-xs text-white/50 text-center py-8">
              Nenhuma visualização registrada ainda.
            </p>
          ) : (
            viewers.map((viewer) => (
              <div
                key={viewer.viewerId}
                className="flex items-center justify-between p-2.5 rounded-2xl bg-white/5 border border-white/5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={
                      viewer.avatarUrl ||
                      `https://ui-avatars.com/api/?name=${encodeURIComponent(viewer.username)}&background=random`
                    }
                    alt={viewer.username}
                    className="w-10 h-10 rounded-full object-cover bg-neutral-800 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-black text-white truncate">
                      {viewer.name}
                    </p>
                    <p className="text-[10px] text-white/50 truncate">@{viewer.username}</p>
                  </div>
                </div>
                <span className="text-[10px] text-white/45 font-bold shrink-0">
                  {formatStoryElapsed(viewer.viewedAt)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
