import { Capacitor } from '@capacitor/core';
import { Camera } from '@capacitor/camera';
import { Geolocation } from '@capacitor/geolocation';
import { Preferences } from '@capacitor/preferences';

export type MediaPermissionKind = 'camera' | 'photos' | 'location';
export type MediaPermissionStatus = 'undecided' | 'granted' | 'denied' | 'restricted';

const STORAGE_KEYS: Record<MediaPermissionKind, string> = {
  camera: 'arena_perm_granted_camera_v1',
  photos: 'arena_perm_granted_photos_v1',
  location: 'arena_perm_granted_location_v1',
};

function mapCapacitorState(raw?: string): MediaPermissionStatus {
  if (raw === 'granted' || raw === 'limited') return 'granted';
  if (raw === 'denied') return 'denied';
  return 'undecided';
}

async function getPersistedGranted(kind: MediaPermissionKind): Promise<boolean> {
  try {
    const { value } = await Preferences.get({ key: STORAGE_KEYS[kind] });
    return value === 'true';
  } catch {
    return false;
  }
}

async function setPersistedGranted(kind: MediaPermissionKind, granted: boolean): Promise<void> {
  try {
    if (granted) {
      await Preferences.set({ key: STORAGE_KEYS[kind], value: 'true' });
    } else {
      await Preferences.remove({ key: STORAGE_KEYS[kind] });
    }
  } catch (err) {
    console.warn('[permissionService] Falha ao persistir estado de permissão:', err);
  }
}

export async function checkMediaPermission(kind: MediaPermissionKind): Promise<MediaPermissionStatus> {
  const isNative = Capacitor.isNativePlatform();

  if (kind === 'location') {
    if (isNative) {
      try {
        const status = await Geolocation.checkPermissions();
        const mapped = mapCapacitorState(status.location);
        await setPersistedGranted('location', mapped === 'granted');
        return mapped;
      } catch (err) {
        console.error('[permissionService] Erro ao checar permissão de localização:', err);
        const cached = await getPersistedGranted('location');
        return cached ? 'granted' : 'undecided';
      }
    }

    try {
      if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
        const result = await navigator.permissions.query({ name: 'geolocation' });
        if (result.state === 'granted') {
          await setPersistedGranted('location', true);
          return 'granted';
        }
        if (result.state === 'denied') {
          await setPersistedGranted('location', false);
          return 'denied';
        }
      }
    } catch {
      // Ignora em navegadores sem permissions.query('geolocation')
    }
    const cached = await getPersistedGranted('location');
    return cached ? 'granted' : 'undecided';
  }

  if (isNative) {
    try {
      const status = await Camera.checkPermissions();
      const mapped = mapCapacitorState(kind === 'camera' ? status.camera : status.photos);
      if (mapped === 'granted') {
        await setPersistedGranted(kind, true);
      } else if (mapped === 'denied') {
        await setPersistedGranted(kind, false);
      }
      return mapped;
    } catch (err) {
      console.error('[permissionService] Erro ao checar permissão nativa:', kind, err);
      const cached = await getPersistedGranted(kind);
      return cached ? 'granted' : 'undecided';
    }
  }

  // Web: galeria via seletor de arquivo não exige permissão antecipada
  if (kind === 'photos') {
    return 'granted';
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      const result = await navigator.permissions.query({ name: 'camera' as PermissionName });
      if (result.state === 'granted') {
        await setPersistedGranted('camera', true);
        return 'granted';
      }
      if (result.state === 'denied') {
        await setPersistedGranted('camera', false);
        return 'denied';
      }
    }
  } catch {
    // Alguns navegadores (Safari/iOS WebView) não suportam permissions.query('camera')
  }

  const cached = await getPersistedGranted('camera');
  return cached ? 'granted' : 'undecided';
}

export async function requestMediaPermission(kind: MediaPermissionKind): Promise<MediaPermissionStatus> {
  const isNative = Capacitor.isNativePlatform();

  if (kind === 'location') {
    if (isNative) {
      try {
        const result = await Geolocation.requestPermissions({ permissions: ['location'] });
        const mapped = mapCapacitorState(result.location);
        await setPersistedGranted('location', mapped === 'granted');
        return mapped;
      } catch (err) {
        console.error('[permissionService] Erro ao solicitar permissão de localização:', err);
        return 'denied';
      }
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return 'restricted';
    }

    return new Promise<MediaPermissionStatus>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async () => {
          await setPersistedGranted('location', true);
          resolve('granted');
        },
        async (err) => {
          await setPersistedGranted('location', false);
          if (err?.code === 1) {
            resolve('denied');
          } else {
            resolve('restricted');
          }
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
      );
    });
  }

  if (isNative) {
    try {
      const result = await Camera.requestPermissions({
        permissions: [kind],
      });
      const mapped = mapCapacitorState(kind === 'camera' ? result.camera : result.photos);
      await setPersistedGranted(kind, mapped === 'granted');
      return mapped;
    } catch (err) {
      console.error('[permissionService] Erro ao solicitar permissão nativa:', kind, err);
      return 'denied';
    }
  }

  if (kind === 'photos') {
    await setPersistedGranted('photos', true);
    return 'granted';
  }

  // Na Web, dispara getUserMedia para obter o consentimento do navegador e libera o stream imediatamente
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return 'restricted';
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    stream.getTracks().forEach((t) => t.stop());
    await setPersistedGranted('camera', true);
    return 'granted';
  } catch (err: any) {
    console.error('[permissionService] Permissão de câmera negada na Web:', err);
    await setPersistedGranted('camera', false);
    if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
      return 'denied';
    }
    return 'restricted';
  }
}

export async function markPermissionGranted(kind: MediaPermissionKind): Promise<void> {
  await setPersistedGranted(kind, true);
}

export function openAppSettings(): boolean {
  const platform = Capacitor.getPlatform();
  if (platform === 'ios') {
    try {
      window.location.href = 'app-settings:';
      return true;
    } catch (err) {
      console.warn('[permissionService] Não foi possível abrir Ajustes iOS automaticamente:', err);
      return false;
    }
  }
  return false;
}
