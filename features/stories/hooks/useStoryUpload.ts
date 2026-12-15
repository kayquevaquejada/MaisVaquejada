import { useCallback, useRef, useState } from 'react';
import { createLogger, EditedMediaResult } from '../../../shared/media';
import { storyService } from '../services/storyService';
import { StoryMediaItem } from '../types/story.types';
import { prepareStoryMediaForUpload } from '../utils/compressStoryMedia';

const logger = createLogger('useStoryUpload');

export function useStoryUpload() {
  const [publishing, setPublishing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const clearError = useCallback(() => setError(null), []);

  const cancelUpload = useCallback(() => {
    abortRef.current?.abort();
    inFlightRef.current = false;
    setPublishing(false);
    setProgress(0);
  }, []);

  const publishEditedStory = useCallback(
    async (edited: EditedMediaResult): Promise<StoryMediaItem | null> => {
      // Idempotência: bloqueia toque duplo enquanto envio está ativo
      if (inFlightRef.current) return null;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setError('Sem conexão com a internet. Sua mídia foi mantida para tentar novamente.');
        return null;
      }

      inFlightRef.current = true;
      setPublishing(true);
      setProgress(5);
      setError(null);
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const prepared = await prepareStoryMediaForUpload(edited);
        if (controller.signal.aborted) return null;
        setProgress(20);

        const created = await storyService.publishStory({
          edited: prepared,
          onProgress: (pct) => setProgress(pct),
          signal: controller.signal,
        });

        setProgress(100);
        return created;
      } catch (err) {
        if (controller.signal.aborted) return null;
        logger.error('Erro ao publicar story', err);
        setError(
          err instanceof Error
            ? err.message
            : 'Falha ao publicar no status. Tente novamente.'
        );
        return null;
      } finally {
        inFlightRef.current = false;
        setPublishing(false);
      }
    },
    []
  );

  return {
    publishing,
    progress,
    error,
    clearError,
    cancelUpload,
    publishEditedStory,
  };
}
