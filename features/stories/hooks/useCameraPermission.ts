import { useCallback, useState } from 'react';
import {
  checkMediaPermission,
  MediaPermissionKind,
  MediaPermissionStatus,
  openAppSettings,
  requestMediaPermission,
} from '../../../shared/media';

export interface CameraPermissionFlow {
  explainerOpen: boolean;
  explainerKind: MediaPermissionKind;
  explainerStatus: MediaPermissionStatus;
  micMissingForVideo: boolean;
  requesting: boolean;
  openWithPermissionCheck: (onGranted: () => void) => Promise<void>;
  confirmAllow: () => Promise<void>;
  dismissExplainer: () => void;
  openSettings: () => void;
}

export function useCameraPermission(): CameraPermissionFlow {
  const [explainerOpen, setExplainerOpen] = useState(false);
  const [explainerKind, setExplainerKind] = useState<MediaPermissionKind>('camera');
  const [explainerStatus, setExplainerStatus] = useState<MediaPermissionStatus>('undecided');
  const [micMissingForVideo, setMicMissingForVideo] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [pendingCallback, setPendingCallback] = useState<(() => void) | null>(null);

  const openWithPermissionCheck = useCallback(async (onGranted: () => void) => {
    const camStatus = await checkMediaPermission('camera');
    const micStatus = await checkMediaPermission('microphone');

    if (camStatus === 'granted') {
      setMicMissingForVideo(micStatus === 'denied' || micStatus === 'restricted');
      onGranted();
      return;
    }

    setPendingCallback(() => onGranted);
    setExplainerKind('camera');
    setExplainerStatus(camStatus);
    setExplainerOpen(true);
  }, []);

  const confirmAllow = useCallback(async () => {
    setRequesting(true);
    try {
      const nextCam = await requestMediaPermission('camera');
      if (nextCam !== 'granted') {
        setExplainerStatus(nextCam);
        return;
      }

      // Solicita microfone para vídeo sem bloquear captura de foto caso o usuário negue áudio
      const nextMic = await requestMediaPermission('microphone');
      setMicMissingForVideo(nextMic !== 'granted');

      setExplainerOpen(false);
      const cb = pendingCallback;
      setPendingCallback(null);
      cb?.();
    } finally {
      setRequesting(false);
    }
  }, [pendingCallback]);

  const dismissExplainer = useCallback(() => {
    setExplainerOpen(false);
    setPendingCallback(null);
  }, []);

  return {
    explainerOpen,
    explainerKind,
    explainerStatus,
    micMissingForVideo,
    requesting,
    openWithPermissionCheck,
    confirmAllow,
    dismissExplainer,
    openSettings: openAppSettings,
  };
}
