import { Capacitor } from '@capacitor/core';
import { Camera } from '@capacitor/camera';
import { Geolocation } from '@capacitor/geolocation';
import { Preferences } from '@capacitor/preferences';
import { createLogger } from './logger';
import { MediaPermissionKind, MediaPermissionStatus } from './types';

const logger = createLogger('permissions');

const STORAGE_KEYS: Record<MediaPermissionKind, string> = {
  camera: 'mv_perm_camera_v2',
  microphone: 'mv_perm_microphone_v2',
  photos: 'mv_perm_photos_v2',
  location: 'mv_perm_location_v2',
};

function mapNativePermissionState(raw?: string): MediaPermissionStatus {
  if (raw === 'granted') return 'granted';
  if (raw === 'limited') return 'limited';
  if (raw === 'denied') return 'denied';
  return 'undecided';
}

async function readCachedPermission(kind: MediaPermissionKind): Promise<MediaPermissionStatus | null> {
  try {
    const { value } = await Preferences.get({ key: STORAGE_KEYS[kind] });
    if (
      value === 'granted' ||
      value === 'limited' ||
      value === 'denied' ||
      value === 'restricted'
    ) {
      return value;
    }
    return null;
  } catch (err) {
    logger.warn('Falha ao ler cache de permissão', err);
    return null;
  }
}

async function persistPermission(
  kind: MediaPermissionKind,
  status: MediaPermissionStatus
): Promise<void> {
  try {
    if (status === 'undecided') {
      await Preferences.remove({ key: STORAGE_KEYS[kind] });
    } else {
      await Preferences.set({ key: STORAGE_KEYS[kind], value: status });
    }
  } catch (err) {
    logger.warn('Falha ao salvar estado de permissão', err);
  }
}

async function queryBrowserPermission(
  name: 'camera' | 'microphone' | 'geolocation'
): Promise<MediaPermissionStatus | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
      return null;
    }
    const result = await navigator.permissions.query({
      name: name as PermissionName,
    });
    if (result.state === 'granted') return 'granted';
    if (result.state === 'denied') return 'denied';
    return 'undecided';
  } catch {
    return null;
  }
}

export async function checkMediaPermission(
  kind: MediaPermissionKind
): Promise<MediaPermissionStatus> {
  const isNative = Capacitor.isNativePlatform();

  if (kind === 'location') {
    if (isNative) {
      try {
        const res = await Geolocation.checkPermissions();
        const mapped = mapNativePermissionState(res.location);
        await persistPermission('location', mapped);
        return mapped;
      } catch (err) {
        logger.error('Erro ao checar permissão de localização nativa', err);
        return (await readCachedPermission('location')) ?? 'undecided';
      }
    }
    const webStatus = await queryBrowserPermission('geolocation');
    if (webStatus && webStatus !== 'undecided') {
      await persistPermission('location', webStatus);
      return webStatus;
    }
    return (await readCachedPermission('location')) ?? 'undecided';
  }

  if (kind === 'microphone') {
    const webStatus = await queryBrowserPermission('microphone');
    if (webStatus && webStatus !== 'undecided') {
      await persistPermission('microphone', webStatus);
      return webStatus;
    }
    return (await readCachedPermission('microphone')) ?? 'undecided';
  }

  if (isNative) {
    try {
      const res = await Camera.checkPermissions();
      const raw = kind === 'camera' ? res.camera : res.photos;
      const mapped = mapNativePermissionState(raw);
      if (mapped !== 'undecided') {
        await persistPermission(kind, mapped);
      }
      return mapped;
    } catch (err) {
      logger.error('Erro ao checar permissão nativa de câmera/fotos', err);
      return (await readCachedPermission(kind)) ?? 'undecided';
    }
  }

  if (kind === 'photos') {
    // Em WebView sem plugin de biblioteca, o seletor nativo <input type="file"> gerencia acesso
    return (await readCachedPermission('photos')) ?? 'undecided';
  }

  const webCam = await queryBrowserPermission('camera');
  if (webCam && webCam !== 'undecided') {
    await persistPermission('camera', webCam);
    return webCam;
  }
  return (await readCachedPermission('camera')) ?? 'undecided';
}

export async function requestMediaPermission(
  kind: MediaPermissionKind
): Promise<MediaPermissionStatus> {
  const isNative = Capacitor.isNativePlatform();

  if (kind === 'location') {
    if (isNative) {
      try {
        const res = await Geolocation.requestPermissions({ permissions: ['location'] });
        const mapped = mapNativePermissionState(res.location);
        await persistPermission('location', mapped);
        return mapped;
      } catch (err) {
        logger.error('Erro ao solicitar localização nativa', err);
        return 'denied';
      }
    }

    return new Promise((resolve) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        void persistPermission('location', 'restricted').then(() => resolve('restricted'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        () => {
          void persistPermission('location', 'granted').then(() => resolve('granted'));
        },
        (err) => {
          const next: MediaPermissionStatus = err.code === err.PERMISSION_DENIED ? 'denied' : 'undecided';
          void persistPermission('location', next).then(() => resolve(next));
        },
        { enableHighAccuracy: false, timeout: 6000 }
      );
    });
  }

  if (kind === 'microphone') {
    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        await persistPermission('microphone', 'restricted');
        return 'restricted';
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      await persistPermission('microphone', 'granted');
      return 'granted';
    } catch (err) {
      logger.warn('Permissão de microfone negada ou indisponível', err);
      const deniedStatus: MediaPermissionStatus =
        err instanceof DOMException && err.name === 'NotAllowedError' ? 'denied' : 'restricted';
      await persistPermission('microphone', deniedStatus);
      return deniedStatus;
    }
  }

  if (isNative) {
    try {
      const res = await Camera.requestPermissions({
        permissions: kind === 'camera' ? ['camera'] : ['photos'],
      });
      const raw = kind === 'camera' ? res.camera : res.photos;
      const mapped = mapNativePermissionState(raw);
      await persistPermission(kind, mapped);
      return mapped;
    } catch (err) {
      logger.error('Erro ao solicitar permissão nativa', err);
      await persistPermission(kind, 'denied');
      return 'denied';
    }
  }

  if (kind === 'photos') {
    await persistPermission('photos', 'granted');
    return 'granted';
  }

  try {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      await persistPermission('camera', 'restricted');
      return 'restricted';
    }
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    stream.getTracks().forEach((track) => track.stop());
    await persistPermission('camera', 'granted');
    return 'granted';
  } catch (err) {
    logger.warn('Permissão de câmera web negada ou indisponível', err);
    const status: MediaPermissionStatus =
      err instanceof DOMException && err.name === 'NotAllowedError' ? 'denied' : 'restricted';
    await persistPermission('camera', status);
    return status;
  }
}

export async function markPhotosLimitedOrGranted(status: MediaPermissionStatus): Promise<void> {
  await persistPermission('photos', status);
}

export function openAppSettings(): void {
  const platform = Capacitor.getPlatform();
  try {
    if (platform === 'ios') {
      window.location.href = 'app-settings:';
      return;
    }
    if (platform === 'android') {
      const win = window as unknown as {
        Capacitor?: {
          Plugins?: {
            App?: { openUrl?: (opts: { url: string }) => Promise<void> };
          };
        };
      };
      const openUrl = win.Capacitor?.Plugins?.App?.openUrl;
      if (typeof openUrl === 'function') {
        void openUrl({ url: 'package:com.maisvaquejada.app' });
        return;
      }
    }
  } catch (err) {
    logger.warn('Não foi possível abrir configurações diretamente', err);
  }
  window.dispatchEvent(
    new CustomEvent('arena_toast', {
      detail: 'Abra Ajustes > +Vaquejada no seu aparelho e ative as permissões.',
    })
  );
}
