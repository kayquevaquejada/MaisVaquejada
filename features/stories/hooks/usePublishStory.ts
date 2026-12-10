import { useState, useRef, useCallback } from 'react';
import { storyService } from '../services/storyService';
import { CapturedStoryMedia, StoryMediaItem } from '../types/Story';

export function usePublishStory() {
  const [publishing, setPublishing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lockRef = useRef(false);

  const publishStory = useCallback(
    async (
      user: any,
      media: CapturedStoryMedia
    ): Promise<StoryMediaItem | null> => {
      if (lockRef.current) return null;
      if (!user?.id) {
        setError('Você precisa estar autenticado para publicar um Story.');
        return null;
      }

      lockRef.current = true;
      setPublishing(true);
      setProgress(5);
      setError(null);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const created = await storyService.createStory({
          userId: user.id,
          userMeta: {
            username: user.username,
            name: user.name,
            email: user.email,
            avatar_url: user.avatar_url,
          },
          blob: media.blob,
          mediaType: media.type,
          onProgress: (pct) => setProgress(pct),
          signal: controller.signal,
        });
        return created;
      } catch (err: any) {
        const message = err?.message || 'Erro ao publicar seu Story. Verifique sua internet e tente novamente.';
        console.error('[usePublishStory] Erro na publicação:', err);
        setError(message);
        return null;
      } finally {
        lockRef.current = false;
        abortRef.current = null;
        setPublishing(false);
      }
    },
    []
  );

  const cancelPublish = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    publishing,
    progress,
    error,
    publishStory,
    cancelPublish,
    clearError,
  };
}
