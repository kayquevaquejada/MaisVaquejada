import { useState, useRef, useEffect, useCallback } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  Camera,
  CameraDirection,
  CameraResultType,
  CameraSource,
  MediaTypeSelection,
} from '@capacitor/camera';
import {
  checkMediaPermission,
  markPermissionGranted,
  MediaPermissionKind,
  MediaPermissionStatus,
  requestMediaPermission,
} from '../../../shared/permissions';
import { readMediaUriAsBlob } from '../../../shared/media';
import { CapturedStoryMedia } from '../types/Story';

export type FlashMode = 'auto' | 'on' | 'off';

export function useStoryCamera(isOpen: boolean) {
  const isNative = Capacitor.isNativePlatform();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const isStartingRef = useRef(false);

  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
  const [flashMode, setFlashMode] = useState<FlashMode>('auto');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [permissionModal, setPermissionModal] = useState<{
    kind: MediaPermissionKind;
    status: MediaPermissionStatus;
    pendingAction: 'camera' | 'gallery';
  } | null>(null);

  const stopWebStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  const startWebStream = useCallback(async () => {
    if (isNative || !isOpen || isStartingRef.current) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Câmera ao vivo indisponível neste navegador. Use a galeria abaixo.');
      return;
    }

    isStartingRef.current = true;
    try {
      stopWebStream();
      setCameraError(null);

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode,
          width: { ideal: 1080 },
          height: { ideal: 1920 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      await markPermissionGranted('camera');
      setCameraReady(true);
    } catch (err: any) {
      console.error('[useStoryCamera] Erro ao iniciar stream de câmera:', err);
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setPermissionModal({
          kind: 'camera',
          status: 'denied',
          pendingAction: 'camera',
        });
      } else {
        setCameraError('Câmera indisponível neste dispositivo. Você pode escolher uma foto da galeria.');
      }
    } finally {
      isStartingRef.current = false;
    }
  }, [facingMode, isNative, isOpen, stopWebStream]);

  // Ciclo de vida: pausa/retoma ao ir para background e libera ao fechar
  useEffect(() => {
    if (!isOpen) {
      stopWebStream();
      return;
    }

    let listenerHandle: { remove: () => Promise<void> } | null = null;
    CapApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) {
        stopWebStream();
      } else if (!isNative && isOpen && !permissionModal) {
        startWebStream();
      }
    })
      .then((h) => {
        listenerHandle = h;
      })
      .catch(() => {});

    return () => {
      stopWebStream();
      listenerHandle?.remove();
    };
  }, [isOpen, isNative, permissionModal, startWebStream, stopWebStream]);

  useEffect(() => {
    if (!isOpen || isNative) return;
    let cancelled = false;

    const init = async () => {
      const status = await checkMediaPermission('camera');
      if (cancelled) return;
      if (status === 'granted') {
        await startWebStream();
      } else {
        setPermissionModal({ kind: 'camera', status, pendingAction: 'camera' });
      }
    };

    init();
    return () => {
      cancelled = true;
    };
  }, [isOpen, isNative, startWebStream]);

  const toggleFacingMode = useCallback(() => {
    setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
  }, []);

  const cycleFlashMode = useCallback(async () => {
    const order: FlashMode[] = ['auto', 'on', 'off'];
    const next = order[(order.indexOf(flashMode) + 1) % order.length];
    setFlashMode(next);

    const track = streamRef.current?.getVideoTracks()[0];
    if (track) {
      try {
        const caps = (track as any).getCapabilities?.() || {};
        if (caps.torch) {
          await track.applyConstraints({ advanced: [{ torch: next === 'on' } as any] });
        }
      } catch {
        // Ignora se dispositivo não suportar controle de lanterna via WebRTC
      }
    }
  }, [flashMode]);

  const captureWebPhoto = useCallback(async (): Promise<CapturedStoryMedia | null> => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError('A câmera ainda não está pronta. Aguarde um instante ou escolha da galeria.');
      return null;
    }

    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(20);
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Não foi possível capturar o quadro da câmera.');
    }

    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Falha ao gerar imagem da câmera.'))),
        'image/jpeg',
        0.92
      );
    });

    const previewUrl = URL.createObjectURL(blob);
    stopWebStream();
    return {
      blob,
      previewUrl,
      type: 'image',
      width: canvas.width,
      height: canvas.height,
    };
  }, [facingMode, stopWebStream]);

  const captureNativeCamera = useCallback(async (): Promise<CapturedStoryMedia | null> => {
    const status = await checkMediaPermission('camera');
    if (status !== 'granted') {
      setPermissionModal({ kind: 'camera', status, pendingAction: 'camera' });
      return null;
    }

    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(20);
    }

    try {
      const result = await Camera.takePhoto({
        quality: 90,
        correctOrientation: true,
        cameraDirection:
          facingMode === 'user' ? CameraDirection.Front : CameraDirection.Rear,
        presentationStyle: 'fullscreen',
      });

      const sourceUri = result.webPath || result.uri;
      if (!sourceUri) {
        return null;
      }

      const blob = await readMediaUriAsBlob(sourceUri);
      const previewUrl = URL.createObjectURL(blob);
      return { blob, previewUrl, type: 'image' };
    } catch (err: any) {
      const msg = String(err?.message || err || '');
      if (msg.toLowerCase().includes('cancel')) {
        return null;
      }
      console.error('[useStoryCamera] Falha na câmera nativa:', err);
      if (msg.includes('OS-PLUG-CAMR-0003') || msg.toLowerCase().includes('permission')) {
        setPermissionModal({ kind: 'camera', status: 'denied', pendingAction: 'camera' });
      } else {
        setCameraError(
          'Câmera indisponível neste dispositivo ou simulador. Escolha uma foto da galeria.'
        );
      }
      return null;
    }
  }, [facingMode]);

  const pickNativeGallery = useCallback(async (): Promise<CapturedStoryMedia | null> => {
    const status = await checkMediaPermission('photos');
    if (status !== 'granted') {
      setPermissionModal({ kind: 'photos', status, pendingAction: 'gallery' });
      return null;
    }

    try {
      const gallery = await Camera.chooseFromGallery({
        mediaType: MediaTypeSelection.Photo,
        allowMultipleSelection: false,
        quality: 90,
        correctOrientation: true,
      });

      const first = gallery?.results?.[0];
      const sourceUri = first?.webPath || first?.uri;
      if (!sourceUri) {
        // Fallback para API legacy caso a plataforma não retorne results
        const legacy = await Camera.getPhoto({
          quality: 90,
          resultType: CameraResultType.Uri,
          source: CameraSource.Photos,
        });
        if (!legacy.webPath) return null;
        const blob = await readMediaUriAsBlob(legacy.webPath);
        return { blob, previewUrl: URL.createObjectURL(blob), type: 'image' };
      }

      const blob = await readMediaUriAsBlob(sourceUri);
      return { blob, previewUrl: URL.createObjectURL(blob), type: 'image' };
    } catch (err: any) {
      const msg = String(err?.message || err || '');
      if (msg.toLowerCase().includes('cancel')) return null;
      console.error('[useStoryCamera] Erro ao abrir galeria nativa:', err);
      setCameraError('Não foi possível abrir sua galeria. Tente novamente.');
      return null;
    }
  }, []);

  const handlePermissionAllow = useCallback(async (): Promise<'camera' | 'gallery' | null> => {
    if (!permissionModal) return null;
    const { kind, pendingAction } = permissionModal;
    const nextStatus = await requestMediaPermission(kind);
    if (nextStatus === 'granted') {
      setPermissionModal(null);
      if (kind === 'camera' && !isNative) {
        await startWebStream();
      }
      return pendingAction;
    }
    setPermissionModal({ kind, status: nextStatus, pendingAction });
    return null;
  }, [isNative, permissionModal, startWebStream]);

  return {
    isNative,
    videoRef,
    facingMode,
    flashMode,
    cameraReady,
    cameraError,
    setCameraError,
    permissionModal,
    setPermissionModal,
    toggleFacingMode,
    cycleFlashMode,
    startWebStream,
    stopWebStream,
    captureWebPhoto,
    captureNativeCamera,
    pickNativeGallery,
    handlePermissionAllow,
  };
}
