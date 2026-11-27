import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Story } from '../types';

interface StoryViewerProps {
  stories: (Story & { isAd?: boolean; campaign?: any })[];
  initialUserIndex: number;
  onClose: () => void;
  onNavigateToProfile: (username: string) => void;
  onShare: (post: any) => void;
  onDelete?: (storyId: string) => void;
  onAdClick?: (campaign: any) => void;
  onAdImpression?: (campaignId: string) => void;
  currentUserId?: string;
}

export const StoryViewer: React.FC<StoryViewerProps> = ({
  stories,
  initialUserIndex,
  onClose: handleCloseStory,
  onNavigateToProfile,
  onShare,
  onDelete,
  onAdClick,
  onAdImpression,
  currentUserId
}) => {
  const [activeUserIndex, setActiveUserIndex] = useState(
    Math.max(0, Math.min(initialUserIndex, (stories?.length || 1) - 1))
  );
  const [activeItemIndex, setActiveItemIndex] = useState(0);
  const [storyProgress, setStoryProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  // Swipe-down state
  const touchStartY = useRef<number | null>(null);
  const touchStartX = useRef<number | null>(null);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const mountedAt = useRef<number>(Date.now());

  // Video reference
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const progressInterval = useRef<NodeJS.Timeout | null>(null);

  const currentUser = stories?.[activeUserIndex];
  const items = currentUser?.items || [];
  const currentItem = items[activeItemIndex];

  const isVideo = Boolean(
    currentItem?.type === 'video' ||
    (currentItem?.url && /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(currentItem.url))
  );

  const handleNextStory = useCallback(() => {
    if (!currentUser || items.length === 0) {
      handleCloseStory();
      return;
    }

    if (activeItemIndex < items.length - 1) {
      setActiveItemIndex(prev => prev + 1);
      setStoryProgress(0);
    } else if (activeUserIndex < (stories?.length || 0) - 1) {
      // Find next user with non-empty items
      let nextIdx = activeUserIndex + 1;
      while (nextIdx < stories.length && (!stories[nextIdx].items || stories[nextIdx].items.length === 0)) {
        nextIdx++;
      }
      if (nextIdx < stories.length) {
        setActiveUserIndex(nextIdx);
        setActiveItemIndex(0);
        setStoryProgress(0);
      } else {
        handleCloseStory();
      }
    } else {
      handleCloseStory();
    }
  }, [currentUser, items.length, activeItemIndex, activeUserIndex, stories, handleCloseStory]);

  const handlePrevStory = useCallback(() => {
    if (!currentUser || items.length === 0) {
      handleCloseStory();
      return;
    }

    if (activeItemIndex > 0) {
      setActiveItemIndex(prev => prev - 1);
      setStoryProgress(0);
    } else if (activeUserIndex > 0) {
      let prevIdx = activeUserIndex - 1;
      while (prevIdx >= 0 && (!stories[prevIdx].items || stories[prevIdx].items.length === 0)) {
        prevIdx--;
      }
      if (prevIdx >= 0) {
        setActiveUserIndex(prevIdx);
        setActiveItemIndex(stories[prevIdx].items.length - 1);
        setStoryProgress(0);
      } else {
        handleCloseStory();
      }
    } else {
      handleCloseStory();
    }
  }, [currentUser, items.length, activeItemIndex, activeUserIndex, stories, handleCloseStory]);

  // Track impressions for ads
  useEffect(() => {
    if (currentUser?.isAd && currentUser.campaign?.id && onAdImpression) {
      onAdImpression(currentUser.campaign.id);
    }
  }, [currentUser, onAdImpression]);

  // Progress timer for images
  useEffect(() => {
    if (isVideo) {
      if (progressInterval.current) {
        clearInterval(progressInterval.current);
        progressInterval.current = null;
      }
      return;
    }

    if (!currentUser || !currentItem || isPaused) {
      if (progressInterval.current) {
        clearInterval(progressInterval.current);
        progressInterval.current = null;
      }
      return;
    }

    const duration = currentItem.duration || (currentUser.isAd ? 7000 : 5000);
    const stepTime = 50;
    const stepIncrement = (stepTime / duration) * 100;

    progressInterval.current = setInterval(() => {
      setStoryProgress(prev => {
        if (prev >= 100) {
          handleNextStory();
          return 0;
        }
        return Math.min(prev + stepIncrement, 100);
      });
    }, stepTime);

    return () => {
      if (progressInterval.current) {
        clearInterval(progressInterval.current);
        progressInterval.current = null;
      }
    };
  }, [activeUserIndex, activeItemIndex, isPaused, isVideo, currentUser, currentItem, handleNextStory]);

  // Synchronize video playback with pause/play
  useEffect(() => {
    if (!isVideo || !videoRef.current) return;

    if (isPaused) {
      videoRef.current.pause();
    } else {
      videoRef.current.play().catch(() => {});
    }
  }, [isPaused, isVideo]);

  // Keyboard navigation for computer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        handleNextStory();
      } else if (e.key === 'ArrowLeft') {
        handlePrevStory();
      } else if (e.key === 'Escape') {
        handleCloseStory();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleNextStory, handlePrevStory, handleCloseStory]);

  // Swipe-down & Pause gesture handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
    touchStartX.current = e.touches[0].clientX;
    setIsPaused(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartY.current === null || touchStartX.current === null) return;
    const deltaY = e.touches[0].clientY - touchStartY.current;
    const deltaX = e.touches[0].clientX - touchStartX.current;

    // Only initiate drag if predominantly downward
    if (deltaY > 15 && Math.abs(deltaY) > Math.abs(deltaX)) {
      setIsDragging(true);
      setDragY(deltaY);
    }
  };

  const handleTouchEnd = () => {
    const elapsed = Date.now() - mountedAt.current;
    setIsPaused(false);

    // Prevent immediate accidental close on touch-up right after opening
    if (elapsed > 250 && isDragging && dragY > 140) {
      handleCloseStory();
    } else {
      setDragY(0);
      setIsDragging(false);
    }

    touchStartY.current = null;
    touchStartX.current = null;
  };

  const formatRelativeTime = (dateStr?: string) => {
    if (!dateStr) return '';
    try {
      const now = new Date();
      const past = new Date(dateStr);
      const diffInMs = now.getTime() - past.getTime();
      const diffInMins = Math.floor(diffInMs / (1000 * 60));
      const diffInHours = Math.floor(diffInMs / (1000 * 60 * 60));

      if (diffInMins < 1) return 'agora';
      if (diffInMins < 60) return `${diffInMins}m`;
      return `${diffInHours}h`;
    } catch (e) {
      return '';
    }
  };

  const [replyText, setReplyText] = useState('');
  const [likedStories, setLikedStories] = useState<Set<string>>(new Set());

  const handleToggleLike = () => {
    if (!currentItem) return;
    setLikedStories(prev => {
      const next = new Set(prev);
      if (next.has(currentItem.id)) next.delete(currentItem.id);
      else next.add(currentItem.id);
      return next;
    });
    if (navigator.vibrate) navigator.vibrate(10);
  };

  const handleSendReply = () => {
    if (!replyText.trim() || !currentUser || !currentItem) return;
    onShare({
      type: 'story_reply',
      username: currentUser.username.replace('@', ''),
      mediaUrl: currentItem.url,
      text: replyText.trim(),
      targetUserId: currentUser.id
    });
    setReplyText('');
    setStoryProgress(0);
    setIsPaused(false);
  };

  const handleDelete = () => {
    if (!currentItem || !onDelete) return;
    if (confirm('Deseja excluir este story permanentemente?')) {
      onDelete(currentItem.id);
    }
  };

  if (!currentUser || !currentItem) {
    return null;
  }

  const opacity = Math.max(0.3, 1 - dragY / 400);
  const isLiked = likedStories.has(currentItem.id);

  return (
    <div
      className="fixed inset-0 z-[500] bg-black flex flex-col pointer-events-auto"
      style={{
        transform: `translateY(${dragY}px)`,
        opacity,
        transition: isDragging ? 'none' : 'transform 0.3s cubic-bezier(0.32,0.72,0,1), opacity 0.3s ease',
      }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onMouseDown={() => setIsPaused(true)}
      onMouseUp={() => setIsPaused(false)}
    >
      {/* Progress Bars */}
      <div className="absolute top-4 left-0 right-0 px-3 flex gap-1.5 z-30">
        {items.map((_, i) => (
          <div key={i} className="flex-1 h-1 bg-white/20 rounded-full overflow-hidden">
            <div
              className="h-full bg-white transition-all duration-100 ease-linear"
              style={{
                width: i < activeItemIndex ? '100%' : (i === activeItemIndex ? `${storyProgress}%` : '0%')
              }}
            />
          </div>
        ))}
      </div>

      {/* Story Header */}
      <div className="absolute top-8 left-0 right-0 px-4 flex justify-between items-center z-30">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full border border-white/20 p-0.5 bg-neutral-900">
            <img
              className="w-full h-full object-cover rounded-full"
              src={currentUser.avatar}
              alt={currentUser.username}
              onError={(e) => {
                (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${currentUser.username}&background=random`;
              }}
            />
          </div>
          <div className="flex items-center gap-2">
            <span
              onClick={(e) => {
                e.stopPropagation();
                currentUser.isAd ? null : onNavigateToProfile(currentUser.username);
              }}
              className="text-white text-xs font-black uppercase tracking-widest drop-shadow-md cursor-pointer hover:underline"
            >
              {currentUser.username}
            </span>
            {!currentUser.isAd && currentItem.created_at && (
              <span className="text-white/60 text-[10px] font-bold drop-shadow-md">
                • {formatRelativeTime(currentItem.created_at)}
              </span>
            )}
            {currentUser.isAd && (
              <span className="text-[8px] bg-[#ECA413] text-black font-black tracking-widest uppercase px-1.5 py-0.5 rounded shadow">
                Patrocinado
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          {isVideo && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setIsMuted(prev => !prev);
              }}
              className="w-9 h-9 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center text-white active:scale-90 transition-transform"
              title={isMuted ? 'Ativar som' : 'Desativar som'}
            >
              <span className="material-icons text-lg">{isMuted ? 'volume_off' : 'volume_up'}</span>
            </button>
          )}

          {currentUser.id === currentUserId && !currentUser.isAd && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleDelete();
              }}
              className="w-9 h-9 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center text-red-500 active:scale-90 transition-transform"
              title="Excluir story"
            >
              <span className="material-icons text-lg">delete_outline</span>
            </button>
          )}

          <button
            onClick={(e) => {
              e.stopPropagation();
              handleCloseStory();
            }}
            className="w-9 h-9 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center text-white active:scale-90 transition-transform"
            title="Fechar story"
          >
            <span className="material-icons text-lg">close</span>
          </button>
        </div>
      </div>

      {/* Swipe down hint */}
      {dragY > 40 && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none">
          <div className="bg-black/60 backdrop-blur-md border border-white/10 text-white text-xs font-black uppercase tracking-widest px-5 py-2.5 rounded-full shadow-2xl">
            Solte para fechar
          </div>
        </div>
      )}

      {/* Story Media Content */}
      <div className="absolute inset-0 flex items-center justify-center bg-black overflow-hidden">
        {isVideo ? (
          <video
            ref={videoRef}
            src={currentItem.url}
            playsInline
            autoPlay
            muted={isMuted}
            className="w-full h-full object-contain"
            onTimeUpdate={(e) => {
              const video = e.currentTarget;
              if (video.duration > 0) {
                setStoryProgress((video.currentTime / video.duration) * 100);
              }
            }}
            onEnded={() => {
              setStoryProgress(100);
              handleNextStory();
            }}
          />
        ) : (
          <img
            src={currentItem.url}
            className="w-full max-h-full transition-transform duration-100 ease-out"
            style={{
              transform: `translate(${(currentItem as any).offset_x || 0}px, ${(currentItem as any).offset_y || 0}px) scale(${(currentItem as any).zoom || 1})`,
              aspectRatio: (currentItem as any).aspect_ratio === '1:1' ? '1/1' : (currentItem as any).aspect_ratio === '4:5' ? '4/5' : (currentItem as any).aspect_ratio === '16:9' ? '16/9' : 'auto',
              objectFit: ((currentItem as any).aspect_ratio && (currentItem as any).aspect_ratio !== 'original') ? 'cover' : 'contain',
              maxHeight: '100%',
              width: '100%'
            }}
            alt="Story content"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/70 pointer-events-none" />
      </div>

      {/* Navigation Tap Zones */}
      <div className="absolute inset-x-0 top-20 bottom-24 flex z-20">
        <div
          className="flex-1 cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            handlePrevStory();
          }}
          title="Anterior"
        />
        <div
          className="flex-1 cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            handleNextStory();
          }}
          title="Próximo"
        />
      </div>

      {/* Story Footer */}
      {!currentUser.isAd ? (
        <div className="absolute bottom-6 left-0 right-0 px-4 flex gap-3 items-center z-30" onClick={(e) => e.stopPropagation()}>
          <div className="flex-1 h-12 bg-white/10 backdrop-blur-md rounded-full border border-white/20 flex items-center px-4">
            <input
              className="bg-transparent border-none outline-none text-white text-sm w-full placeholder:text-white/40 py-1"
              placeholder="Enviar mensagem..."
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              onFocus={() => setIsPaused(true)}
              onBlur={() => setIsPaused(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSendReply();
                }
              }}
            />
          </div>
          <button
            onClick={handleToggleLike}
            className={`w-12 h-12 rounded-full bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20 transition-all active:scale-125 ${isLiked ? 'text-red-500' : 'text-white'}`}
          >
            <span className="material-icons">{isLiked ? 'favorite' : 'favorite_border'}</span>
          </button>
          <button
            onClick={handleSendReply}
            className="w-12 h-12 rounded-full bg-[#ECA413] text-black flex items-center justify-center shadow-lg active:scale-95 transition-transform"
          >
            <span className="material-icons">send</span>
          </button>
        </div>
      ) : (
        <div className="absolute bottom-8 left-0 right-0 px-6 z-30" onClick={(e) => e.stopPropagation()}>
          <div className="bg-black/70 backdrop-blur-xl border border-white/10 p-5 rounded-3xl mb-4 shadow-2xl">
            <h3 className="text-white font-black uppercase text-sm mb-1">{currentUser.campaign?.public_title}</h3>
            {currentUser.campaign?.description && (
              <p className="text-white/70 text-xs font-medium mb-3">{currentUser.campaign.description}</p>
            )}
            <button
              onClick={() => onAdClick && onAdClick(currentUser.campaign)}
              className="w-full bg-[#ECA413] text-black py-3.5 rounded-xl font-black tracking-widest uppercase text-xs flex items-center justify-center gap-2 active:scale-95 transition-transform shadow-lg"
            >
              <span className="material-icons text-[18px]">touch_app</span>
              {currentUser.campaign?.cta_text || 'Acessar Agora'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
