import React, { useEffect, useRef, useState } from 'react';
import {
  FeedMediaPublishedItem,
  PublishedPostItem,
  renderHighlightedCaption,
} from '../../features/feed-post';
import { MediaOverlayRenderer } from '../../shared/media';

interface PostCardProps {
  post: PublishedPostItem;
  isLiked: boolean;
  likeCount: number;
  commentCount: number;
  onLike: (post: PublishedPostItem) => void;
  onComment: (post: PublishedPostItem) => void;
  onShare: (post: PublishedPostItem) => void;
  onNavigateToProfile: (username: string) => void;
  onOptions: (post: PublishedPostItem) => void;
  currentUserId?: string;
  isAdmin?: boolean;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  isLiked,
  likeCount,
  commentCount,
  onLike,
  onComment,
  onShare,
  onNavigateToProfile,
  onOptions,
  currentUserId,
  isAdmin,
}) => {
  const mediaList: FeedMediaPublishedItem[] =
    post.mediaItems && post.mediaItems.length > 0
      ? post.mediaItems
      : [
          {
            url: post.imageUrl,
            storagePath: null,
            thumbnailUrl: null,
            type: post.mediaType === 'video' ? 'video' : 'image',
            aspectRatio: post.aspect_ratio || '4:5',
            width: null,
            height: null,
            durationSeconds: null,
            order: 0,
            filterId: post.filter_id || 'normal',
            overlays: post.overlays_json || [],
          },
        ];

  const [slideIndex, setSlideIndex] = useState(0);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [showLikeAnim, setShowLikeAnim] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(true);

  const mediaContainerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const touchStartX = useRef<number | null>(null);

  const currentMedia = mediaList[slideIndex] || mediaList[0];

  useEffect(() => {
    setImgLoaded(false);
    setImgError(false);
  }, [currentMedia?.url]);

  // Vídeo: autoplay mudo ao entrar na tela e pausa ao sair da viewport
  useEffect(() => {
    const el = mediaContainerRef.current;
    const vid = videoRef.current;
    if (!el || !vid || currentMedia?.type !== 'video') return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.55) {
            void vid.play().catch(() => {});
          } else {
            vid.pause();
          }
        }
      },
      { threshold: [0.2, 0.55] }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [currentMedia?.type, currentMedia?.url]);

  const handleDoubleTap = () => {
    if (!isLiked) {
      onLike(post);
    }
    setShowLikeAnim(true);
    window.setTimeout(() => setShowLikeAnim(false), 750);
  };

  const aspectStyle: React.CSSProperties =
    currentMedia?.aspectRatio === '1:1'
      ? { aspectRatio: '1 / 1' }
      : currentMedia?.aspectRatio === '4:5'
        ? { aspectRatio: '4 / 5' }
        : { minHeight: '300px', maxHeight: '78vh' };

  return (
    <article className="mb-2 last:mb-0 border-t border-white/5 pt-2">
      {/* Cabeçalho */}
      <div className="px-5 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onNavigateToProfile(post.username || post.userId)}
            className="w-10 h-10 rounded-full border border-[#ECA413]/30 p-0.5 active:scale-95 transition-transform bg-neutral-800 shrink-0"
          >
            <img
              className="w-full h-full object-cover rounded-full"
              src={
                post.avatarUrl ||
                `https://ui-avatars.com/api/?name=${encodeURIComponent(post.username)}&background=random`
              }
              alt={post.username}
            />
          </button>
          <div className="min-w-0">
            <button
              type="button"
              className="flex items-center gap-1 hover:underline text-left"
              onClick={() => onNavigateToProfile(post.username || post.userId)}
            >
              <span className="font-black text-[13px] text-white tracking-tight truncate">
                {post.username}
              </span>
              {post.isVerified && (
                <span className="material-icons text-[#ECA413] text-[14px]">verified</span>
              )}
            </button>
            <div className="flex items-center gap-1 opacity-65">
              <span className="material-icons text-[#ECA413] text-[10px]">place</span>
              <span className="text-[9px] font-black text-white uppercase tracking-wider truncate">
                {post.location}
              </span>
            </div>
          </div>
        </div>

        {(currentUserId === post.userId || isAdmin) && (
          <button
            type="button"
            aria-label="Opções da publicação"
            onClick={() => onOptions(post)}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center -mr-2 hover:bg-white/5 rounded-full transition-colors active:scale-90"
          >
            <span className="material-icons text-white/45 text-[24px]">more_vert</span>
          </button>
        )}
      </div>

      {/* Mídia com suporte a carrossel e vídeo */}
      <div
        ref={mediaContainerRef}
        style={aspectStyle}
        className="relative w-full overflow-hidden bg-neutral-900 flex items-center justify-center"
        onDoubleClick={handleDoubleTap}
        onTouchStart={(e) => {
          if (mediaList.length > 1) touchStartX.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null || mediaList.length <= 1) return;
          const dx = e.changedTouches[0].clientX - touchStartX.current;
          touchStartX.current = null;
          if (dx < -45) setSlideIndex((i) => Math.min(mediaList.length - 1, i + 1));
          else if (dx > 45) setSlideIndex((i) => Math.max(0, i - 1));
        }}
      >
        {currentMedia?.type === 'video' ? (
          <div
            className="relative w-full h-full cursor-pointer"
            onClick={() => {
              const nextMuted = !isVideoMuted;
              setIsVideoMuted(nextMuted);
              if (videoRef.current) videoRef.current.muted = nextMuted;
            }}
          >
            <MediaOverlayRenderer
              filterId={currentMedia.filterId}
              overlays={currentMedia.overlays}
            >
              <video
                ref={videoRef}
                key={currentMedia.url}
                src={currentMedia.url}
                poster={currentMedia.thumbnailUrl || undefined}
                muted={isVideoMuted}
                loop
                playsInline
                className="w-full h-full object-cover bg-black"
              />
            </MediaOverlayRenderer>
            <button
              type="button"
              aria-label={isVideoMuted ? 'Ativar som do vídeo' : 'Silenciar vídeo'}
              className="absolute bottom-3 right-3 w-9 h-9 rounded-full bg-black/70 text-white flex items-center justify-center backdrop-blur-md"
            >
              <span className="material-icons text-base">
                {isVideoMuted ? 'volume_off' : 'volume_up'}
              </span>
            </button>
          </div>
        ) : !imgError ? (
          <>
            {!imgLoaded && (
              <div className="absolute inset-0 bg-neutral-800/80 animate-pulse" />
            )}
            <img
              className={`w-full h-full transition-opacity duration-300 ${
                currentMedia?.aspectRatio === 'original' ? 'object-contain' : 'object-cover'
              } ${imgLoaded ? 'opacity-100' : 'opacity-0'}`}
              src={currentMedia?.url}
              alt={`Publicação de ${post.username}`}
              onLoad={() => setImgLoaded(true)}
              onError={() => {
                console.error('[PostCard] Falha ao carregar mídia:', currentMedia?.url);
                setImgError(true);
              }}
            />
          </>
        ) : (
          <div className="flex flex-col items-center opacity-30 py-20">
            <span className="material-icons text-4xl mb-2">image_not_supported</span>
            <span className="text-[10px] font-black uppercase tracking-widest">
              Mídia indisponível
            </span>
          </div>
        )}

        {mediaList.length > 1 && (
          <>
            <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/70 text-white text-[10px] font-black backdrop-blur-md">
              {slideIndex + 1}/{mediaList.length}
            </div>
            {slideIndex > 0 && (
              <button
                type="button"
                aria-label="Mídia anterior"
                onClick={(e) => {
                  e.stopPropagation();
                  setSlideIndex((i) => Math.max(0, i - 1));
                }}
                className="hidden sm:flex absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/60 text-white items-center justify-center"
              >
                <span className="material-icons text-base">chevron_left</span>
              </button>
            )}
            {slideIndex < mediaList.length - 1 && (
              <button
                type="button"
                aria-label="Próxima mídia"
                onClick={(e) => {
                  e.stopPropagation();
                  setSlideIndex((i) => Math.min(mediaList.length - 1, i + 1));
                }}
                className="hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/60 text-white items-center justify-center"
              >
                <span className="material-icons text-base">chevron_right</span>
              </button>
            )}
          </>
        )}

        {showLikeAnim && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
            <span className="material-icons text-white text-[80px] animate-ping drop-shadow-2xl">
              favorite
            </span>
          </div>
        )}
      </div>

      {/* Pontos de paginação do carrossel */}
      {mediaList.length > 1 && (
        <div className="flex items-center justify-center gap-1.5 pt-2.5">
          {mediaList.map((m, idx) => (
            <button
              key={`${post.id}-dot-${idx}-${m.url}`}
              type="button"
              aria-label={`Slide ${idx + 1}`}
              onClick={() => setSlideIndex(idx)}
              className={`h-1.5 rounded-full transition-all ${
                idx === slideIndex ? 'w-4 bg-[#ECA413]' : 'w-1.5 bg-white/25'
              }`}
            />
          ))}
        </div>
      )}

      {/* Barra de ações */}
      <div className="px-5 py-3.5 flex justify-between items-center">
        <div className="flex gap-6 items-center">
          <button
            type="button"
            aria-label="Curtir publicação"
            onClick={() => onLike(post)}
            className="flex items-center gap-2 active:scale-125 transition-transform"
          >
            <span
              className={`material-icons text-[26px] transition-colors ${
                isLiked ? 'text-red-500' : 'text-white'
              }`}
            >
              {isLiked ? 'favorite' : 'favorite_border'}
            </span>
            <span className="text-[14px] font-black text-white/90 tracking-tight">
              {likeCount}
            </span>
          </button>

          <button
            type="button"
            aria-label="Comentar"
            onClick={() => onComment(post)}
            className="flex items-center gap-2"
          >
            <span className="material-icons text-[24px] text-white">chat_bubble_outline</span>
            <span className="text-[14px] font-black text-white/90 tracking-tight">
              {commentCount}
            </span>
          </button>

          <button
            type="button"
            aria-label="Compartilhar"
            onClick={() => onShare(post)}
          >
            <span className="material-icons text-[24px] text-white">send</span>
          </button>
        </div>

        <span className="material-icons text-[24px] text-white/30">bookmark_border</span>
      </div>

      {/* Conteúdo / Legenda */}
      <div className="px-5 pb-6 space-y-1.5">
        {likeCount > 0 && (
          <p className="text-[13px] font-black text-white">
            {likeCount} {likeCount === 1 ? 'curtida' : 'curtidas'}
          </p>
        )}

        {post.caption && (
          <p className="text-[13.5px] leading-snug break-words">
            <button
              type="button"
              className="font-black mr-2 text-white hover:underline"
              onClick={() => onNavigateToProfile(post.username || post.userId)}
            >
              {post.username}
            </button>
            <span className="text-white/90 font-medium">
              {renderHighlightedCaption(post.caption)}
            </span>
          </p>
        )}

        {commentCount > 0 && (
          <button
            type="button"
            onClick={() => onComment(post)}
            className="text-[11px] font-black opacity-45 text-white uppercase tracking-widest block py-0.5 active:opacity-100"
          >
            Ver todos os {commentCount} comentários
          </button>
        )}

        <div className="text-[9px] font-black opacity-30 text-white uppercase tracking-[0.15em]">
          {post.timeAgo}
        </div>
      </div>
    </article>
  );
};
