import { useState, useEffect, useCallback } from 'react';
import { postService, PublishedPostItem } from '../../features/feed-post';

export function useFeed(userId: string | undefined) {
  const [posts, setPosts] = useState<PublishedPostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(
    async (refresh = false) => {
      if (refresh) setIsRefreshing(true);
      else setLoading(true);

      setError(null);
      try {
        const feedPosts = await postService.listFeedPosts(userId, 50);
        setPosts(feedPosts);
      } catch (err: unknown) {
        console.error('useFeed error:', err);
        setError(
          err instanceof Error ? err.message : 'Erro ao carregar feed social'
        );
      } finally {
        setLoading(false);
        setIsRefreshing(false);
      }
    },
    [userId]
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return {
    posts,
    loading,
    isRefreshing,
    error,
    refresh: () => loadData(true),
    setPosts,
  };
}
