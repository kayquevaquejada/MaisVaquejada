import { useCallback, useRef, useState } from 'react';
import { createLogger } from '../../../shared/media';
import { postService } from '../services/postService';
import {
  FeedBackgroundUploadState,
  FeedComposerSubmitPayload,
  PublishedPostItem,
} from '../types/post.types';
import { prepareFeedDraftItems } from '../utils/compressPostMedia';

const logger = createLogger('usePostUpload');

export function usePostUpload(onSuccess: (post: PublishedPostItem) => void) {
  const [uploadState, setUploadState] = useState<FeedBackgroundUploadState>({
    phase: 'idle',
    progress: 0,
    errorMessage: null,
    previewThumbUrl: null,
  });

  const lastPayloadRef = useRef<FeedComposerSubmitPayload | null>(null);
  const inFlightRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const runUpload = useCallback(
    async (payload: FeedComposerSubmitPayload) => {
      if (inFlightRef.current) return;

      lastPayloadRef.current = payload;
      const thumbUrl =
        payload.items[0]?.editedPreviewUrl ||
        payload.items[0]?.thumbnailPreviewUrl ||
        payload.items[0]?.sourcePreviewUrl ||
        null;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setUploadState({
          phase: 'error',
          progress: 0,
          errorMessage: 'Sem internet no momento. Suas mídias e legenda estão salvas para tentar novamente.',
          previewThumbUrl: thumbUrl,
        });
        return;
      }

      inFlightRef.current = true;
      const controller = new AbortController();
      abortRef.current = controller;

      setUploadState({
        phase: 'uploading',
        progress: 6,
        errorMessage: null,
        previewThumbUrl: thumbUrl,
      });

      try {
        const prepared = await prepareFeedDraftItems(payload.items);
        if (controller.signal.aborted) return;

        setUploadState((prev) => ({ ...prev, progress: 18 }));

        const created = await postService.createPost({
          items: prepared,
          caption: payload.caption,
          location: payload.location,
          onProgress: (pct) => {
            setUploadState((prev) => ({
              ...prev,
              progress: Math.max(prev.progress, pct),
            }));
          },
          signal: controller.signal,
        });

        // Limpa URLs temporárias do rascunho somente após publicação confirmada
        payload.items.forEach((d) => {
          URL.revokeObjectURL(d.sourcePreviewUrl);
          if (d.editedPreviewUrl) URL.revokeObjectURL(d.editedPreviewUrl);
          if (d.thumbnailPreviewUrl && d.thumbnailPreviewUrl !== d.sourcePreviewUrl) {
            URL.revokeObjectURL(d.thumbnailPreviewUrl);
          }
        });
        lastPayloadRef.current = null;

        setUploadState({
          phase: 'idle',
          progress: 100,
          errorMessage: null,
          previewThumbUrl: null,
        });

        onSuccess(created);
      } catch (err) {
        if (controller.signal.aborted) return;
        logger.error('Falha no envio em segundo plano da publicação', err);
        setUploadState({
          phase: 'error',
          progress: 0,
          errorMessage:
            err instanceof Error
              ? err.message
              : 'Não foi possível publicar no Feed. Tente novamente.',
          previewThumbUrl: thumbUrl,
        });
      } finally {
        inFlightRef.current = false;
      }
    },
    [onSuccess]
  );

  const retryLastUpload = useCallback(() => {
    if (lastPayloadRef.current && !inFlightRef.current) {
      void runUpload(lastPayloadRef.current);
    }
  }, [runUpload]);

  const discardFailedUpload = useCallback(() => {
    abortRef.current?.abort();
    inFlightRef.current = false;
    if (lastPayloadRef.current) {
      lastPayloadRef.current.items.forEach((d) => {
        URL.revokeObjectURL(d.sourcePreviewUrl);
        if (d.editedPreviewUrl) URL.revokeObjectURL(d.editedPreviewUrl);
        if (d.thumbnailPreviewUrl && d.thumbnailPreviewUrl !== d.sourcePreviewUrl) {
          URL.revokeObjectURL(d.thumbnailPreviewUrl);
        }
      });
      lastPayloadRef.current = null;
    }
    setUploadState({
      phase: 'idle',
      progress: 0,
      errorMessage: null,
      previewThumbUrl: null,
    });
  }, []);

  return {
    uploadState,
    startBackgroundUpload: runUpload,
    retryLastUpload,
    discardFailedUpload,
  };
}
