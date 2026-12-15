import React, { useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { MediaOverlayRenderer } from '../../../shared/media';
import { useStoryViewer } from '../hooks/useStoryViewer';
import { storyService } from '../services/storyService';
import { StoryGroup, StoryViewerEntry } from '../types/story.types';
import { formatStoryElapsed } from '../utils/storyExpiry';
import { StoryProgressBar } from './StoryProgressBar';
import { StoryReplyBar } from './StoryReplyBar';
import { StoryViewersSheet } from './StoryViewersSheet';

interface StoryViewerProps {
  groups: StoryGroup[];
  initialGroupIndex: number;
  currentUserId?: string | null;
  onClose: () => void;
  onViewed?: (storyId: string) => void;
  onDeleteStory: (storyId: string) => Promise<void>;
  onNavigateToProfile: (username: string) => void;
  onSendReply?: (targetUserId: string, storyMediaUrl: string, text: string) => Promise<void> | void;
}

export const StoryViewer: React.FC<StoryViewerProps> = ({
  groups,
  initialGroupIndex,
  currentUserId,
  onClose,
  onViewed,
  onDeleteStory,
  onNavigateToProfile,
  onSendReply,
}) => {
  const {
    itemIndex,
    currentGroup,
    currentItem,
    progressPct,
    isPaused,
    isBuffering,
    videoRef,
    setIsPaused,
    setIsBuffering,
    handleVideoTimeUpdate,
    goToNext,
    goToPrev,
    goToGroup,
  } = useStoryViewer({
    groups,
    initialGroupIndex,
    currentUserId,
    onViewed,
    onClose,
  });

  const [dragY, setDragY] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [viewersOpen, setViewersOpen] = useState(false);
  const [viewersLoading, setViewersLoading] = useState(false);
  const [viewers, setViewers] = useState<StoryViewerEntry[]>([]);
  const [isLiked, setIsLiked] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const wasHoldRef = useRef(false);

  const isOwnStory = Boolean(currentUserId && currentGroup?.userId === currentUserId);

  // Carrega status de curtida do story atual
  useEffect(() => {
    if (!currentItem || !currentUserId || isOwnStory) {
      setIsLiked(false);
      return;
    }
    void storyService.checkStoryLiked(currentItem.id, currentUserId).then(setIsLiked);
  }, [currentItem?.id, currentUserId, isOwnStory]);

  // Botão voltar físico do Android fecha o visualizador
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let handle: { remove: () => Promise<void> } | null = null;
    void CapApp.addListener('backButton', () => {
      onClose();
    }).then((h) => {
      handle = h;
    });
    return () => {
      void handle?.remove();
    };
  }, [onClose]);

  if (!currentGroup || !currentItem) return null;

  const openViewersList = async () => {
    setIsPaused(true);
    setViewersOpen(true);
    setViewersLoading(true);
    try {
      const list = await storyService.listStoryViewers(currentItem.id);
      setViewers(list);
    } finally {
      setViewersLoading(false);
    }
  };

  const handleDeleteCurrent = async () => {
    if (deleting) return;
    setDeleting(true);
    setIsPaused(true);
    try {
      await onDeleteStory(currentItem.id);
      setViewersOpen(false);
      setMenuOpen(false);
    } finally {
      setDeleting(false);
      setIsPaused(false);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    wasHoldRef.current = false;
    holdTimerRef.current = window.setTimeout(() => {
      wasHoldRef.current = true;
      setIsPaused(true);
    }, 220);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    if (!start) return;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;

    if (Math.abs(dx) > 12 || Math.abs(dy) > 12) {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
    }

    if (dy > 0 && Math.abs(dy) > Math.abs(dx)) {
      setDragY(dy);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    if (wasHoldRef.current) {
      wasHoldRef.current = false;
      setIsPaused(false);
      setDragY(0);
      touchStartRef.current = null;
      return;
    }

    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;

    const endTouch = e.changedTouches[0];
    const dx = endTouch.clientX - start.x;
    const dy = endTouch.clientY - start.y;

    if (dy > 95 && Math.abs(dy) > Math.abs(dx)) {
      onClose();
      return;
    }
    setDragY(0);

    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy)) {
      goToGroup(dx < 0 ? 1 : -1);
      return;
    }

    if (Math.abs(dx) < 15 && Math.abs(dy) < 15) {
      const screenW = window.innerWidth || 390;
      if (endTouch.clientX < screenW * 0.34) goToPrev();
      else goToNext();
    }
  };

  const handleClickDesktop = (e: React.MouseEvent) => {
    const screenW = window.innerWidth || 390;
    if (e.clientX < screenW * 0.34) goToPrev();
    else goToNext();
  };

  const hideChrome = isPaused && !viewersOpen && !menuOpen;

  return (
    <div
      className="fixed inset-0 z-[1400] bg-black flex flex-col justify-between select-none"
      style={{
        transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
        opacity: dragY > 0 ? Math.max(0.4, 1 - dragY / 320) : 1,
      }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onClick={handleClickDesktop}
    >
      {/* Área 9:16 centralizada sem cortar */}
      <div className="absolute inset-0 flex items-center justify-center bg-black">
        <div className="relative w-full h-full max-w-md aspect-[9/16] max-h-full overflow-hidden">
          {currentItem.mediaType === 'video' ? (
            <MediaOverlayRenderer
              filterId={currentItem.filterId}
              overlays={currentItem.overlays}
            >
              <video
                ref={videoRef}
                key={currentItem.id}
                src={currentItem.mediaUrl}
                playsInline
                autoPlay
                className="w-full h-full object-contain bg-black"
                onWaiting={() => setIsBuffering(true)}
                onPlaying={() => setIsBuffering(false)}
                onCanPlay={() => setIsBuffering(false)}
                onTimeUpdate={handleVideoTimeUpdate}
                onEnded={goToNext}
              />
            </MediaOverlayRenderer>
          ) : (
            <img
              key={currentItem.id}
              src={currentItem.mediaUrl}
              alt={`Status de ${currentGroup.username}`}
              className="w-full h-full object-contain bg-black"
            />
          )}

          {isBuffering && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/35 pointer-events-none">
              <div className="w-10 h-10 border-4 border-[#ECA413] border-t-transparent rounded-full animate-spin" />
            </div>
          )}
        </div>
      </div>

      {/* Cabeçalho e barras de progresso */}
      <header
        className={`relative z-20 px-4 space-y-3 bg-gradient-to-b from-black/80 via-black/40 to-transparent pb-6 transition-opacity duration-150 ${
          hideChrome ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))' }}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
      >
        <StoryProgressBar
          total={currentGroup.items.length}
          activeIndex={itemIndex}
          progressPct={progressPct}
        />

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigateToProfile(currentGroup.username.replace(/^@/, ''));
            }}
            className="flex items-center gap-2.5 min-w-0 text-left"
          >
            <img
              src={currentGroup.avatarUrl}
              alt={currentGroup.username}
              className="w-10 h-10 rounded-full object-cover border border-[#ECA413]"
            />
            <div className="min-w-0">
              <p className="text-xs font-black text-white truncate">{currentGroup.username}</p>
              <p className="text-[10px] font-bold text-white/70">
                {formatStoryElapsed(currentItem.createdAt)}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1">
            {isOwnStory && (
              <button
                type="button"
                aria-label="Opções do meu status"
                onClick={() => {
                  setIsPaused(true);
                  setMenuOpen(true);
                }}
                className="min-w-[44px] min-h-[44px] rounded-full text-white flex items-center justify-center"
              >
                <span className="material-icons">more_vert</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Fechar visualizador"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] rounded-full text-white flex items-center justify-center"
            >
              <span className="material-icons">close</span>
            </button>
          </div>
        </div>
      </header>

      {/* Rodapé: visualizadores (próprio) ou resposta/curtida (outros) */}
      <div
        className={`relative z-20 bg-gradient-to-t from-black/85 via-black/40 to-transparent pt-8 transition-opacity duration-150 ${
          hideChrome ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {isOwnStory ? (
          <div
            className="px-4 flex items-center justify-between"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => void openViewersList()}
              className="min-h-[44px] px-4 rounded-full bg-white/15 border border-white/20 text-white text-xs font-black flex items-center gap-2 backdrop-blur-md"
            >
              <span>👁</span>
              <span>{currentItem.viewsCount}</span>
            </button>
          </div>
        ) : (
          <StoryReplyBar
            canReply={Boolean(onSendReply)}
            isLiked={isLiked}
            onFocusChange={(focused) => setIsPaused(focused)}
            onToggleLike={() => {
              if (!currentUserId) return;
              const next = !isLiked;
              setIsLiked(next);
              void storyService.toggleStoryLike(currentItem.id, currentUserId, next).catch(() => {
                setIsLiked(!next);
              });
            }}
            onSendReply={
              onSendReply
                ? (txt) => onSendReply(currentGroup.userId, currentItem.mediaUrl, txt)
                : undefined
            }
          />
        )}
      </div>

      {/* Menu três pontos do autor */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-[1480] bg-black/75 flex items-end justify-center p-4"
          onClick={() => {
            setMenuOpen(false);
            setIsPaused(false);
          }}
        >
          <div
            className="w-full max-w-sm rounded-[28px] bg-[#161009] border border-white/15 p-3 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleDeleteCurrent()}
              className="w-full min-h-[48px] rounded-2xl bg-red-600/20 text-red-400 font-black text-xs uppercase tracking-widest"
            >
              {deleting ? 'Excluindo...' : 'Excluir status'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setIsPaused(false);
              }}
              className="w-full min-h-[44px] rounded-2xl bg-white/5 text-white/75 font-bold text-xs uppercase tracking-widest"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      <StoryViewersSheet
        isOpen={viewersOpen}
        loading={viewersLoading}
        viewers={viewers}
        viewsCount={currentItem.viewsCount}
        onClose={() => {
          setViewersOpen(false);
          setIsPaused(false);
        }}
        onDeleteStory={() => void handleDeleteCurrent()}
      />
    </div>
  );
};
