import { supabase } from '../../../lib/supabase';
import { LocationPlace } from '../types/editor.types';

const searchCache = new Map<string, LocationPlace[]>();
let cachedParks: LocationPlace[] | null = null;
let cachedParksAt = 0;
const PARKS_CACHE_TTL_MS = 5 * 60 * 1000;

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseCityState(locationStr?: string): { city: string; state: string } {
  if (!locationStr) return { city: '', state: '' };
  const parts = locationStr.split(/[-,]/).map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return { city: parts[0], state: parts[parts.length - 1].toUpperCase() };
  }
  return { city: parts[0] || '', state: '' };
}

export async function getVaquejadaParks(
  nearLat?: number,
  nearLng?: number
): Promise<LocationPlace[]> {
  const now = Date.now();
  if (!cachedParks || now - cachedParksAt > PARKS_CACHE_TTL_MS) {
    try {
      const { data, error } = await supabase
        .from('events')
        .select('id, title, park, location, latitude, longitude')
        .eq('is_paused', false)
        .limit(80);

      if (error) throw error;

      const dedup = new Map<string, LocationPlace>();
      for (const ev of data || []) {
        const name = (ev.park || ev.title || '').trim();
        if (!name) continue;
        const { city, state } = parseCityState(ev.location);
        const key = `${name.toLowerCase()}|${city.toLowerCase()}`;
        if (dedup.has(key)) continue;

        dedup.set(key, {
          id: `park-${ev.id}`,
          name,
          city: city || ev.location || '',
          state,
          lat: typeof ev.latitude === 'number' ? ev.latitude : 0,
          lng: typeof ev.longitude === 'number' ? ev.longitude : 0,
          source: 'vaquejada_park',
        });
      }
      cachedParks = Array.from(dedup.values());
      cachedParksAt = now;
    } catch (err) {
      console.warn('[placesService] Não foi possível carregar parques do Supabase:', err);
      cachedParks = cachedParks || [];
    }
  }

  return cachedParks
    .map((place) => {
      if (
        typeof nearLat === 'number' &&
        typeof nearLng === 'number' &&
        place.lat !== 0 &&
        place.lng !== 0
      ) {
        return {
          ...place,
          distanceKm: Number(haversineKm(nearLat, nearLng, place.lat, place.lng).toFixed(1)),
        };
      }
      return place;
    })
    .sort((a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999));
}

export async function reverseGeocodePlace(lat: number, lng: number): Promise<LocationPlace> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&addressdetails=1`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    throw new Error('Não foi possível identificar sua localização atual.');
  }

  const data = await res.json();
  const addr = data?.address || {};
  const neighbourhood = addr.suburb || addr.neighbourhood || addr.road || '';
  const city = addr.city || addr.town || addr.village || addr.municipality || '';
  const state = (addr.state_code || addr['ISO3166-2-lvl4']?.split('-')[1] || addr.state || '').toString();
  const placeName =
    data?.name ||
    (neighbourhood && city ? `${neighbourhood}, ${city}` : city || data?.display_name?.split(',')[0]) ||
    'Localização atual';

  return {
    id: `osm-rev-${lat.toFixed(4)}-${lng.toFixed(4)}`,
    name: placeName,
    city: city || neighbourhood,
    state,
    lat,
    lng,
    source: 'osm_nominatim',
    distanceKm: 0,
  };
}

export async function searchPlaces(
  query: string,
  nearLat?: number,
  nearLng?: number
): Promise<LocationPlace[]> {
  const clean = query.trim();
  const parks = await getVaquejadaParks(nearLat, nearLng);

  if (clean.length < 2) {
    return parks.slice(0, 15);
  }

  const lower = clean.toLowerCase();
  const matchingParks = parks.filter(
    (p) =>
      p.name.toLowerCase().includes(lower) ||
      p.city.toLowerCase().includes(lower) ||
      p.state.toLowerCase().includes(lower)
  );

  const cacheKey = `${lower}|${nearLat?.toFixed(2) ?? 'x'}|${nearLng?.toFixed(2) ?? 'x'}`;
  if (searchCache.has(cacheKey)) {
    const cachedOsm = searchCache.get(cacheKey)!;
    return mergePlaces(matchingParks, cachedOsm);
  }

  try {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(clean)}&format=jsonv2&limit=8&countrycodes=br&addressdetails=1`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      throw new Error(`Erro na busca de locais (${res.status})`);
    }

    const rawList = await res.json();
    const osmPlaces: LocationPlace[] = (rawList || []).map((item: any) => {
      const addr = item.address || {};
      const lat = parseFloat(item.lat);
      const lng = parseFloat(item.lon);
      const city = addr.city || addr.town || addr.village || addr.municipality || '';
      const state = (addr['ISO3166-2-lvl4']?.split('-')[1] || addr.state || '').toString();
      const shortName = item.name || item.display_name?.split(',')[0] || clean;

      const distanceKm =
        typeof nearLat === 'number' &&
        typeof nearLng === 'number' &&
        !Number.isNaN(lat) &&
        !Number.isNaN(lng)
          ? Number(haversineKm(nearLat, nearLng, lat, lng).toFixed(1))
          : undefined;

      return {
        id: `osm-${item.place_id}`,
        name: shortName,
        city,
        state,
        lat: Number.isNaN(lat) ? 0 : lat,
        lng: Number.isNaN(lng) ? 0 : lng,
        source: 'osm_nominatim',
        distanceKm,
      };
    });

    searchCache.set(cacheKey, osmPlaces);
    return mergePlaces(matchingParks, osmPlaces);
  } catch (err) {
    console.warn('[placesService] Busca externa falhou, retornando parques locais:', err);
    if (matchingParks.length > 0) return matchingParks;
    throw err;
  }
}

function mergePlaces(primary: LocationPlace[], secondary: LocationPlace[]): LocationPlace[] {
  const seen = new Set<string>();
  const result: LocationPlace[] = [];

  for (const item of [...primary, ...secondary]) {
    const key = `${item.name.toLowerCase()}|${item.city.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

export function formatLocationLabel(place: Pick<LocationPlace, 'name' | 'city' | 'state'>): string {
  const parts = [place.name];
  const cityState = [place.city, place.state].filter(Boolean).join(', ');
  if (cityState && !place.name.toLowerCase().includes(place.city.toLowerCase())) {
    parts.push(cityState);
  }
  return parts.join(' – ');
}

export function buildManualPlace(nameInput: string): LocationPlace {
  const clean = nameInput.trim();
  return {
    id: `manual-${Date.now()}`,
    name: clean,
    city: '',
    state: '',
    lat: 0,
    lng: 0,
    source: 'manual',
  };
}
