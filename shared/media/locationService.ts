import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { createLogger } from './logger';
import { SelectedLocation } from './types';

const logger = createLogger('locationService');

interface NominatimAddress {
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  state?: string;
  state_code?: string;
  suburb?: string;
}

interface NominatimItem {
  display_name?: string;
  name?: string;
  lat?: string;
  lon?: string;
  address?: NominatimAddress;
}

function formatLocationLabel(item: NominatimItem): SelectedLocation | null {
  const addr = item.address || {};
  const city =
    addr.city || addr.town || addr.village || addr.municipality || item.name || '';
  const state = addr.state || '';
  const parts = [city, state].filter(Boolean);
  const label =
    parts.length > 0
      ? parts.join(' - ')
      : (item.display_name || '').split(',').slice(0, 2).join(',').trim();

  if (!label) return null;

  const lat = item.lat ? Number(item.lat) : null;
  const lng = item.lon ? Number(item.lon) : null;

  return {
    label: label.slice(0, 80),
    city: city || undefined,
    state: state || undefined,
    latitude: Number.isFinite(lat) ? lat : null,
    longitude: Number.isFinite(lng) ? lng : null,
  };
}

export async function getCurrentCoordinates(): Promise<{ latitude: number; longitude: number }> {
  if (Capacitor.isNativePlatform()) {
    const pos = await Geolocation.getCurrentPosition({
      enableHighAccuracy: false,
      timeout: 8000,
    });
    return {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
    };
  }

  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Geolocalização indisponível neste dispositivo.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        }),
      () => reject(new Error('Não foi possível obter sua localização atual.')),
      { enableHighAccuracy: false, timeout: 8000 }
    );
  });
}

export async function fetchNearbyPlaces(
  latitude: number,
  longitude: number
): Promise<SelectedLocation[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&addressdetails=1&accept-language=pt-BR`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error('Serviço de localização indisponível.');
    const data = (await res.json()) as NominatimItem;
    const formatted = formatLocationLabel(data);
    const list: SelectedLocation[] = [];
    if (formatted) list.push(formatted);
    if (data.address?.suburb && formatted?.city) {
      list.push({
        label: `${data.address.suburb}, ${formatted.city}`,
        city: formatted.city,
        state: formatted.state,
        latitude,
        longitude,
      });
    }
    return list;
  } catch (err) {
    logger.warn('Falha ao buscar locais próximos', err);
    return [];
  } finally {
    window.clearTimeout(timer);
  }
}

export async function searchPlacesByQuery(query: string): Promise<SelectedLocation[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);
  try {
    const encoded = encodeURIComponent(trimmed);
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encoded}&addressdetails=1&countrycodes=br&limit=6&accept-language=pt-BR`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error('Falha na busca de locais.');
    const items = (await res.json()) as NominatimItem[];
    const results: SelectedLocation[] = [];
    const seen = new Set<string>();
    for (const item of items) {
      const formatted = formatLocationLabel(item);
      if (formatted && !seen.has(formatted.label.toLowerCase())) {
        seen.add(formatted.label.toLowerCase());
        results.push(formatted);
      }
    }
    return results;
  } catch (err) {
    logger.warn('Falha ao pesquisar locais', err);
    throw new Error('Não foi possível buscar locais. Verifique sua conexão.');
  } finally {
    window.clearTimeout(timer);
  }
}
