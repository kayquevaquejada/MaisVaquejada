import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ActiveStoryGroup } from '../types/Story';

interface StoryViewerScreenProps {
  stories: ActiveStoryGroup[];
  initialUserIndex: number;
  currentUserId?: string;
  onClose: () => void;
  onNavigateToProfile: (username: string) => void;
  onDelete?: (storyId: string) => Promise<void> | void;
  onAddMore?: () => void;
}

function formatTimeInfo(createdAt?: string, expiresAt?: string): string {
  if (!createdAt) return '';
  const createdMs = new Date(createdAt).getTime();
  if (Number.isNaN(createdMs)) return '';

  const diffMins = Math.max(0, Math.floor((Date.now() - createdMs) / 60000));
  const publishedLabel =
    diffMins < 1
      ? 'agora'
      : diffMins < 60
        ? `há ${diffMins}m`
        : `há ${Math.floor(diffMins / 60)}h`;

  if (!expiresAt) return publishedLabel;
  const expiresMs = new Date(expiresAt).getTime();
  const remainingHours = Math.max(0, Math.ceil((expiresMs - Date.now()) / (1000 * 60 * 60)));
  return `${publishedLabel} • expira em ${remainingHours}h`;
}

export const StoryViewerScreen: React.FC<StoryViewerScreenProps> = ({
  stories,
  initialUserIndex,
  currentUserId,
  onClose,
  onNavigateToProfile,
  onDelete,
  onAddMore,
}) => {
  const [userIdx, setUserIdx] = useState(
    Math.max(0, Math.min(initialUserIndex, Math.max(0, stories.length - 1)))
  );
  const [itemIdx, setItemIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [dragY, setDragY] = useState(0);
  const touchStartY = useRef<number | null>(null);

  const group = stories[userIdx];
  const items = group?.items || [];
  const currentItem = items[itemIdx];
  const isOwner = Boolean(currentUserId && group?.id === currentUserId);

  const handleNext = useCallback(() => {
    if (!group || items.length === 0) {
      onClose();
      return;
    }
    if (itemIdx < items.length - 1) {
      setItemIdx((i) => i + 1);
      setProgress(0);
      return;
    }
    let nextGroup = userIdx + 1;
    while (nextGroup < stories.length && !stories[nextGroup]?.items?.length) {
      nextGroup++;
    }
    if (nextGroup < stories.length) {
      setUserIdx(nextGroup);
      setItemIdx(0);
      setProgress(0);
    } else {
      onClose();
    }
  }, [group, itemIdx, items.length, onClose, stories, userIdx]);

  const handlePrev = useCallback(() => {
    if (itemIdx > 0) {
      setItemIdx((i) => i - 1);
      setProgress(0);
      return;
    }
    let prevGroup = userIdx - 1;
    while (prevGroup >= 0 && !stories[prevGroup]?.items?.length) {
      prevGroup--;
    }
    if (prevGroup >= 0) {
      setUserIdx(prevGroup);
      setItemIdx(Math.max(0, (stories[prevGroup]?.items?.length || 1) - 1));
      setProgress(0);
    } else {
      onClose();
    }
  }, [itemIdx, onClose, stories, userIdx]);

  useEffect(() => {
    if (!currentItem || paused) return;
    const duration = currentItem.duration || 5000;
    const stepMs = 50;
    const increment = (stepMs / duration) * 100;

    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev + increment >= 100) {
          handleNext();
          return 0;
        }
        return prev + increment;
      });
    }, stepMs);

    return () => clearInterval(timer);
  }, [currentItem, handleNext, paused]);

  if (!group || !currentItem) return null;

  return (
    <div
      className="fixed inset-0 h-[100dvh] z-[1160] bg-black flex flex-col justify-between overflow-hidden"
      style={{
        transform: dragY > 0 ? `translateY(${dragY}px)` : 'none',
        opacity: dragY > 0 ? Math.max(0.35, 1 - dragY / 350) : 1,
      }}
      onTouchStart={(e) => {
        touchStartY.current = e.touches[0].clientY;
        setPaused(true);
      }}
      onTouchMove={(e) => {
        if (touchStartY.current === null) return;
        const delta = e.touches[0].clientY - touchStartY.current;
        if (delta > 15) setDragY(delta);
      }}
      onTouchEnd={() => {
        setPaused(false);
        if (dragY > 120) {
          onClose();
        } else {
          setDragY(0);
        }
        touchStartY.current = null;
      }}
    >
      {/* Barras de progresso + cabeçalho */}
      <div className="relative z-30 pt-[calc(env(safe-area-inset-top)+0.75rem)] px-4 bg-gradient-to-b from-black/80 via-black/35 to-transparent pb-6">
        <div className="flex gap-1.5 mb-3">
          {items.map((item, idx) => (
            <div key={item.id} className="flex-1 h-1 rounded-full bg-white/25 overflow-hidden">
              <div
                className="h-full bg-[#ECA413] transition-[width] duration-75"
                style={{
                  width:
                    idx < itemIdx ? '100%' : idx === itemIdx ? `${progress}%` : '0%',
                }}
              />
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigateToProfile(group.username)}
            className="flex items-center gap-3 text-left min-h-[44px]"
          >
            <img
              src={group.avatar}
              alt={group.username}
              className="w-9 h-9 rounded-full object-cover border border-[#ECA413]/50"
            />
            <div>
              <p className="text-xs font-black text-white">{group.username}</p>
              <p className="text-[10px] font-bold text-white/65">
                {formatTimeInfo(currentItem.created_at, currentItem.expires_at)}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2">
            {isOwner && onAddMore && (
              <button
                type="button"
                onClick={onAddMore}
                aria-label="Adicionar outro Story"
                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-white/10 text-[#ECA413] flex items-center justify-center active:scale-90 transition-transform"
              >
                <span className="material-icons">add</span>
              </button>
            )}
            {isOwner && onDelete && (
              <button
                type="button"
                onClick={() => onDelete(currentItem.id)}
                aria-label="Excluir este Story"
                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-white/10 text-red-400 flex items-center justify-center active:scale-90 transition-transform"
              >
                <span className="material-icons">delete_outline</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar visualizador de Story"
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-white/10 text-white flex items-center justify-center active:scale-90 transition-transform"
            >
              <span className="material-icons">close</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mídia central + áreas de toque esquerda/direita */}
      <div className="flex-1 relative flex items-center justify-center bg-black overflow-hidden">
        {currentItem.type === 'video' ? (
          <video
            src={currentItem.url}
            autoPlay
            playsInline
            className="w-full h-full object-contain"
          />
        ) : (
          <img
            src={currentItem.url}
            alt={`Story de ${group.username}`}
            className="w-full h-full object-contain"
          />
        )}

        <button
          type="button"
          aria-label="Story anterior"
          onClick={handlePrev}
          className="absolute inset-y-0 left-0 w-1/3 z-20 bg-transparent"
        />
        <button
          type="button"
          aria-label="Próximo Story"
          onClick={handleNext}
          className="absolute inset-y-0 right-0 w-2/3 z-20 bg-transparent"
        />
      </div>
    </div>
  );
};
