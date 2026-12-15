import { useCallback, useEffect, useState } from 'react';
import { createLogger } from '../../../shared/media';
import { storyService } from '../services/storyService';
import {
  StoryGroup,
  StoryMediaItem,
  StoryPublishAuthorMeta,
} from '../types/story.types';
import {
  computeGroupHasUnviewed,
  isStoryExpired,
  sortStoryGroups,
} from '../utils/storyExpiry';

const logger = createLogger('useStoriesFeed');

export function useStoriesFeed(currentUserId?: string | null) {
  const [storyGroups, setStoryGroups] = useState<StoryGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStories = useCallback(async () => {
    try {
      setError(null);
      const groups = await storyService.listActiveStories(currentUserId);
      setStoryGroups(groups);
    } catch (err) {
      logger.error('Falha ao carregar barra de status', err);
      setError(err instanceof Error ? err.message : 'Erro ao carregar status.');
    } finally {
      setLoading(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    void loadStories();
  }, [loadStories]);

  // Limpa stories expirados em tempo real mesmo se usuário permanecer na tela
  useEffect(() => {
    const interval = window.setInterval(() => {
      const nowMs = Date.now();
      setStoryGroups((prev) => {
        let changed = false;
        const filtered = prev
          .map((group) => {
            const validItems = group.items.filter((it) => !isStoryExpired(it.expiresAt, nowMs));
            if (validItems.length !== group.items.length) changed = true;
            return {
              ...group,
              items: validItems,
              hasUnviewed: computeGroupHasUnviewed(validItems),
            };
          })
          .filter((group) => group.items.length > 0);
        return changed ? sortStoryGroups(filtered, currentUserId) : prev;
      });
    }, 30000);
    return () => window.clearInterval(interval);
  }, [currentUserId]);

  const addPublishedStoryOptimistic = useCallback(
    (author: StoryPublishAuthorMeta, created: StoryMediaItem) => {
      setStoryGroups((prev) => {
        const cleanUsername = (author.username || 'vaqueiro').replace(/^@/, '');
        const existingIdx = prev.findIndex((g) => g.userId === author.userId);
        let nextGroups: StoryGroup[];

        if (existingIdx >= 0) {
          nextGroups = prev.map((g, idx) => {
            if (idx !== existingIdx) return g;
            const items = [...g.items, created];
            return {
              ...g,
              items,
              hasUnviewed: computeGroupHasUnviewed(items),
              latestCreatedAt: created.createdAt,
            };
          });
        } else {
          const newGroup: StoryGroup = {
            userId: author.userId,
            username: `@${cleanUsername}`,
            avatarUrl:
              author.avatarUrl ||
              `https://ui-avatars.com/api/?name=${encodeURIComponent(cleanUsername)}&background=random`,
            items: [created],
            hasUnviewed: true,
            latestCreatedAt: created.createdAt,
          };
          nextGroups = [newGroup, ...prev];
        }

        return sortStoryGroups(nextGroups, currentUserId);
      });
    },
    [currentUserId]
  );

  const markItemViewedOptimistic = useCallback(
    (storyId: string) => {
      setStoryGroups((prev) => {
        const next = prev.map((group) => {
          const hasTarget = group.items.some((it) => it.id === storyId);
          if (!hasTarget) return group;
          const nextItems = group.items.map((it) =>
            it.id === storyId ? { ...it, isViewed: true } : it
          );
          return {
            ...group,
            items: nextItems,
            hasUnviewed: computeGroupHasUnviewed(nextItems),
          };
        });
        return sortStoryGroups(next, currentUserId);
      });
    },
    [currentUserId]
  );

  const removeStoryOptimistic = useCallback(
    (storyId: string) => {
      setStoryGroups((prev) => {
        const next = prev
          .map((group) => {
            const items = group.items.filter((it) => it.id !== storyId);
            return {
              ...group,
              items,
              hasUnviewed: computeGroupHasUnviewed(items),
            };
          })
          .filter((group) => group.items.length > 0);
        return sortStoryGroups(next, currentUserId);
      });
    },
    [currentUserId]
  );

  return {
    storyGroups,
    loading,
    error,
    reloadStories: loadStories,
    addPublishedStoryOptimistic,
    markItemViewedOptimistic,
    removeStoryOptimistic,
  };
}
