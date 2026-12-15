import { useCallback, useEffect, useRef, useState } from 'react';
import { STORY_IMAGE_DURATION_MS, STORY_MAX_SECONDS } from '../constants';
import { storyService } from '../services/storyService';
import { StoryGroup, StoryMediaItem } from '../types/story.types';
import { isStoryExpired } from '../utils/storyExpiry';

interface UseStoryViewerOptions {
  groups: StoryGroup[];
  initialGroupIndex: number;
  currentUserId?: string | null;
  onViewed?: (storyId: string) => void;
  onClose: () => void;
}

export function useStoryViewer({
  groups,
  initialGroupIndex,
  currentUserId,
  onViewed,
  onClose,
}: UseStoryViewerOptions) {
  const safeInitial = Math.max(0, Math.min(initialGroupIndex, Math.max(0, groups.length - 1)));
  const [groupIndex, setGroupIndex] = useState(safeInitial);
  const [itemIndex, setItemIndex] = useState(0);
  const [progressPct, setProgressPct] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);

  const markedIdsRef = useRef<Set<string>>(new Set());
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const currentGroup = groups[groupIndex];
  const currentItem: StoryMediaItem | undefined = currentGroup?.items[itemIndex];

  const goToNext = useCallback(() => {
    if (!currentGroup) {
      onClose();
      return;
    }

    if (itemIndex < currentGroup.items.length - 1) {
      setItemIndex((i) => i + 1);
      setProgressPct(0);
      return;
    }

    let nextGroupIdx = groupIndex + 1;
    while (nextGroupIdx < groups.length && groups[nextGroupIdx].items.length === 0) {
      nextGroupIdx++;
    }
    if (nextGroupIdx < groups.length) {
      setGroupIndex(nextGroupIdx);
      setItemIndex(0);
      setProgressPct(0);
      return;
    }

    onClose();
  }, [currentGroup, itemIndex, groupIndex, groups, onClose]);

  const goToPrev = useCallback(() => {
    if (!currentGroup) {
      onClose();
      return;
    }

    if (itemIndex > 0) {
      setItemIndex((i) => i - 1);
      setProgressPct(0);
      return;
    }

    let prevGroupIdx = groupIndex - 1;
    while (prevGroupIdx >= 0 && groups[prevGroupIdx].items.length === 0) {
      prevGroupIdx--;
    }
    if (prevGroupIdx >= 0) {
      const targetItems = groups[prevGroupIdx].items;
      setGroupIndex(prevGroupIdx);
      setItemIndex(Math.max(0, targetItems.length - 1));
      setProgressPct(0);
      return;
    }

    setProgressPct(0);
  }, [currentGroup, itemIndex, groupIndex, groups, onClose]);

  const goToGroup = useCallback(
    (delta: 1 | -1) => {
      const next = groupIndex + delta;
      if (next < 0 || next >= groups.length) {
        onClose();
        return;
      }
      setGroupIndex(next);
      setItemIndex(0);
      setProgressPct(0);
    },
    [groupIndex, groups.length, onClose]
  );

  // Marca como visto ao exibir item ativo e protege contra expiração durante exibição
  useEffect(() => {
    if (!currentItem) return;
    if (isStoryExpired(currentItem.expiresAt)) {
      goToNext();
      return;
    }

    if (currentUserId && currentItem.userId !== currentUserId && !markedIdsRef.current.has(currentItem.id)) {
      markedIdsRef.current.add(currentItem.id);
      const timer = window.setTimeout(() => {
        void storyService.markStoryViewed(currentItem.id, currentUserId);
        onViewed?.(currentItem.id);
      }, 450);
      return () => window.clearTimeout(timer);
    }
  }, [currentItem, currentUserId, goToNext, onViewed]);

  // Pré-carrega o próximo item para evitar engasgo
  useEffect(() => {
    if (!currentGroup) return;
    const nextItem =
      currentGroup.items[itemIndex + 1] ?? groups[groupIndex + 1]?.items[0];
    if (!nextItem) return;

    if (nextItem.mediaType === 'image') {
      const img = new Image();
      img.src = nextItem.mediaUrl;
    }
  }, [currentGroup, itemIndex, groups, groupIndex]);

  // Timer real para foto (15s) ou acompanhamento do vídeo (até 15s)
  useEffect(() => {
    if (!currentItem || isPaused || isBuffering) return;
    if (currentItem.mediaType === 'video') return;

    const totalMs = STORY_IMAGE_DURATION_MS;
    let lastTs = performance.now();
    let elapsedMs = (progressPct / 100) * totalMs;

    const tick = (now: number) => {
      const delta = now - lastTs;
      lastTs = now;
      elapsedMs += delta;
      const pct = Math.min(100, (elapsedMs / totalMs) * 100);
      setProgressPct(pct);
      if (pct >= 100) {
        goToNext();
        return;
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [currentItem, isPaused, isBuffering, goToNext]);

  // Controla play/pause do vídeo
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !currentItem || currentItem.mediaType !== 'video') return;
    if (isPaused) {
      vid.pause();
    } else {
      void vid.play().catch(() => {
        // Fallback silencioso se autoplay aguardar interação
      });
    }
  }, [isPaused, currentItem]);

  const handleVideoTimeUpdate = useCallback(() => {
    const vid = videoRef.current;
    if (!vid) return;
    const maxSec = Math.min(STORY_MAX_SECONDS, vid.duration || currentItem?.durationSeconds || STORY_MAX_SECONDS);
    const pct = Math.min(100, (vid.currentTime / Math.max(0.1, maxSec)) * 100);
    setProgressPct(pct);
    if (vid.currentTime >= STORY_MAX_SECONDS) {
      goToNext();
    }
  }, [currentItem, goToNext]);

  // Pausa ao trocar de aba/app
  useEffect(() => {
    const onVisibility = () => setIsPaused(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  return {
    groupIndex,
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
  };
}
