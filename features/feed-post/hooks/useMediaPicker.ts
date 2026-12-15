import { useCallback, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import {
  checkMediaPermission,
  createLogger,
  generateVideoThumbnailBlob,
  markPhotosLimitedOrGranted,
  MediaPermissionKind,
  MediaPermissionStatus,
  openAppSettings,
  requestMediaPermission,
} from '../../../shared/media';
import { FEED_MAX_ITEMS, FEED_MAX_ITEMS_MSG } from '../constants';
import { FeedMediaDraft } from '../types/post.types';
import { validateFeedMediaFile } from '../utils/validatePostMedia';

const logger = createLogger('useMediaPicker');

export function useMediaPicker() {
  const [items, setItems] = useState<FeedMediaDraft[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [permKind, setPermKind] = useState<MediaPermissionKind>('photos');
  const [permStatus, setPermStatus] = useState<MediaPermissionStatus>('undecided');
  const [explainerOpen, setExplainerOpen] = useState(false);
  const [requestingPerm, setRequestingPerm] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  const ensurePermissionAndRun = useCallback(
    async (kind: 'photos' | 'camera', onReady: () => void) => {
      const current = await checkMediaPermission(kind);
      setPermStatus(current);
      if (current === 'granted' || current === 'limited') {
        onReady();
        return;
      }
      setPermKind(kind);
      setPendingAction(() => onReady);
      setExplainerOpen(true);
    },
    []
  );

  const confirmPermissionAllow = useCallback(async () => {
    setRequestingPerm(true);
    try {
      const next = await requestMediaPermission(permKind);
      setPermStatus(next);
      if (next === 'granted' || next === 'limited') {
        setExplainerOpen(false);
        const cb = pendingAction;
        setPendingAction(null);
        cb?.();
      }
    } finally {
      setRequestingPerm(false);
    }
  }, [permKind, pendingAction]);

  const dismissPermission = useCallback(() => {
    setExplainerOpen(false);
    setPendingAction(null);
  }, []);

  const addFiles = useCallback(
    async (files: FileList | File[]) => {
      setError(null);
      const fileArray = Array.from(files);
      if (fileArray.length === 0) return;

      const availableSlots = FEED_MAX_ITEMS - items.length;
      if (availableSlots <= 0) {
        setError(FEED_MAX_ITEMS_MSG);
        return;
      }

      const slice = fileArray.slice(0, availableSlots);
      if (fileArray.length > availableSlots) {
        setError(FEED_MAX_ITEMS_MSG);
      }

      setLoading(true);
      const nextDrafts: FeedMediaDraft[] = [];

      try {
        for (const file of slice) {
          const valid = await validateFeedMediaFile(file, file.name);
          const previewUrl = URL.createObjectURL(file);
          let thumbUrl = previewUrl;

          if (valid.kind === 'video') {
            try {
              const thumbBlob = await generateVideoThumbnailBlob(previewUrl);
              thumbUrl = URL.createObjectURL(thumbBlob);
            } catch {
              thumbUrl = '';
            }
          }

          nextDrafts.push({
            id: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            sourceBlob: file,
            sourcePreviewUrl: previewUrl,
            mediaType: valid.kind,
            width: valid.width,
            height: valid.height,
            durationSeconds: valid.durationSeconds,
            thumbnailPreviewUrl: thumbUrl,
            aspectRatio: valid.kind === 'video' ? '4:5' : '4:5',
            filterId: 'normal',
            overlays: [],
          });
        }

        await markPhotosLimitedOrGranted(permStatus === 'limited' ? 'limited' : 'granted');
        setItems((prev) => [...prev, ...nextDrafts]);
      } catch (err) {
        logger.error('Erro ao validar mídias selecionadas', err);
        nextDrafts.forEach((d) => {
          URL.revokeObjectURL(d.sourcePreviewUrl);
          if (d.thumbnailPreviewUrl && d.thumbnailPreviewUrl !== d.sourcePreviewUrl) {
            URL.revokeObjectURL(d.thumbnailPreviewUrl);
          }
        });
        setError(
          err instanceof Error ? err.message : 'Não foi possível adicionar a mídia selecionada.'
        );
      } finally {
        setLoading(false);
      }
    },
    [items.length, permStatus]
  );

  const captureNativePhoto = useCallback(async (): Promise<void> => {
    setError(null);
    if (items.length >= FEED_MAX_ITEMS) {
      setError(FEED_MAX_ITEMS_MSG);
      return;
    }

    if (!Capacitor.isNativePlatform()) return;

    try {
      const photo = await Camera.getPhoto({
        quality: 90,
        allowEditing: false,
        resultType: CameraResultType.Uri,
        source: CameraSource.Camera,
        correctOrientation: true,
      });
      if (!photo.webPath) return;
      const res = await fetch(photo.webPath);
      const blob = await res.blob();
      const file = new File([blob], `camera_${Date.now()}.jpg`, {
        type: blob.type || 'image/jpeg',
      });
      await addFiles([file]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.toLowerCase().includes('cancel')) {
        setError('Não foi possível capturar foto pela câmera.');
      }
    }
  }, [items.length, addFiles]);

  const removeItem = useCallback((id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) {
        URL.revokeObjectURL(target.sourcePreviewUrl);
        if (target.editedPreviewUrl) URL.revokeObjectURL(target.editedPreviewUrl);
        if (target.thumbnailPreviewUrl && target.thumbnailPreviewUrl !== target.sourcePreviewUrl) {
          URL.revokeObjectURL(target.thumbnailPreviewUrl);
        }
      }
      return prev.filter((i) => i.id !== id);
    });
  }, []);

  const updateItem = useCallback((updated: FeedMediaDraft) => {
    setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
  }, []);

  const clearAll = useCallback(() => {
    setItems((prev) => {
      prev.forEach((d) => {
        URL.revokeObjectURL(d.sourcePreviewUrl);
        if (d.editedPreviewUrl) URL.revokeObjectURL(d.editedPreviewUrl);
        if (d.thumbnailPreviewUrl && d.thumbnailPreviewUrl !== d.sourcePreviewUrl) {
          URL.revokeObjectURL(d.thumbnailPreviewUrl);
        }
      });
      return [];
    });
    setError(null);
  }, []);

  return {
    items,
    loading,
    error,
    permKind,
    permStatus,
    explainerOpen,
    requestingPerm,
    setError,
    ensurePermissionAndRun,
    confirmPermissionAllow,
    dismissPermission,
    openSettings: openAppSettings,
    addFiles,
    captureNativePhoto,
    removeItem,
    updateItem,
    clearAll,
  };
}
