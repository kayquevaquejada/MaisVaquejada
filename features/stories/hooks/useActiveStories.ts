import { useState, useCallback } from 'react';
import { ActiveStoryGroup, StoryMediaItem } from '../types/Story';
import { storyService } from '../services/storyService';

export function useActiveStories() {
  const [activeStories, setActiveStories] = useState<ActiveStoryGroup[] | null>(null);
  const [loadingStories, setLoadingStories] = useState(false);

  const reloadActiveStories = useCallback(async () => {
    setLoadingStories(true);
    try {
      const groups = await storyService.listActiveStories();
      setActiveStories(groups);
      return groups;
    } catch (err) {
      console.error('[useActiveStories] Falha ao atualizar stories:', err);
      return null;
    } finally {
      setLoadingStories(false);
    }
  }, []);

  const prependMyStoryOptimistic = useCallback(
    (
      user: { id: string; username?: string; name?: string; avatar_url?: string },
      item: StoryMediaItem
    ) => {
      setActiveStories((prev) => {
        const list = prev ? [...prev] : [];
        const myIdx = list.findIndex((g) => g.id === user.id);
        if (myIdx >= 0) {
          const updated = {
            ...list[myIdx],
            hasNew: true,
            items: [item, ...list[myIdx].items],
          };
          list.splice(myIdx, 1);
          return [updated, ...list];
        }

        const usernameLabel = user.username
          ? user.username.startsWith('@')
            ? user.username
            : `@${user.username}`
          : '@meu-perfil';

        const newGroup: ActiveStoryGroup = {
          id: user.id,
          username: usernameLabel,
          avatar:
            user.avatar_url ||
            `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name || 'User')}&background=random`,
          items: [item],
          hasNew: true,
        };
        return [newGroup, ...list];
      });
    },
    []
  );

  return {
    activeStories,
    loadingStories,
    reloadActiveStories,
    prependMyStoryOptimistic,
  };
}
