import { useState, useRef, useCallback } from 'react';
import { postService } from '../services/postService';
import { PostCropRatio, PublishedFeedPost, SelectedPostMedia } from '../types/Post';

export function usePublishPost() {
  const [publishing, setPublishing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lockRef = useRef(false);

  const publishPost = useCallback(
    async (
      user: any,
      media: SelectedPostMedia,
      options: {
        caption: string;
        location?: string;
        aspectRatio: PostCropRatio;
      }
    ): Promise<PublishedFeedPost | null> => {
      if (lockRef.current) return null;
      if (!user?.id) {
        setError('Você precisa estar autenticado para publicar no Feed.');
        return null;
      }

      lockRef.current = true;
      setPublishing(true);
      setProgress(5);
      setError(null);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const created = await postService.createPost({
          userId: user.id,
          userMeta: {
            username: user.username,
            name: user.name,
            email: user.email,
            avatar_url: user.avatar_url,
            role: user.role,
          },
          blob: media.blob,
          mediaType: media.type,
          caption: options.caption,
          location: options.location,
          aspectRatio: options.aspectRatio,
          onProgress: (pct) => setProgress(pct),
          signal: controller.signal,
        });
        return created;
      } catch (err: any) {
        const message =
          err?.message || 'Erro ao enviar sua publicação. Verifique sua internet e tente novamente.';
        console.error('[usePublishPost] Erro ao publicar:', err);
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
    publishPost,
    cancelPublish,
    clearError,
  };
}
