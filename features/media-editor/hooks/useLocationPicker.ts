import { useState, useEffect, useCallback } from 'react';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import {
  checkMediaPermission,
  MediaPermissionStatus,
  requestMediaPermission,
} from '../../../shared/permissions';
import {
  getVaquejadaParks,
  reverseGeocodePlace,
  searchPlaces,
} from '../services/placesService';
import { LocationPlace } from '../types/editor.types';

export function useLocationPicker(isOpen: boolean) {
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState<LocationPlace[]>([]);
  const [loading, setLoading] = useState(false);
  const [detectingGps, setDetectingGps] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [permissionPromptStatus, setPermissionPromptStatus] =
    useState<MediaPermissionStatus | null>(null);

  const loadInitialPlaces = useCallback(async (nearLat?: number, nearLng?: number) => {
    setLoading(true);
    setError(null);
    try {
      const list = await getVaquejadaParks(nearLat, nearLng);
      setPlaces(list);
    } catch (err: any) {
      console.error('[useLocationPicker] Erro ao carregar locais:', err);
      setError('Não foi possível carregar locais próximos. Você pode digitar manualmente.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Debounce na busca para respeitar rate-limit da API de lugares
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const results = await searchPlaces(query, coords?.lat, coords?.lng);
        if (!cancelled) setPlaces(results);
      } catch (err: any) {
        if (!cancelled) {
          console.error('[useLocationPicker] Erro na busca:', err);
          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            setError('Sem conexão com a internet. Você ainda pode marcar um local manualmente.');
          } else {
            setError('Erro ao buscar locais. Tente novamente ou digite o nome do local.');
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, query.trim() ? 480 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [coords?.lat, coords?.lng, isOpen, query]);

  const readCurrentGpsAndSuggest = useCallback(async (): Promise<LocationPlace | null> => {
    setDetectingGps(true);
    setError(null);
    try {
      let lat: number;
      let lng: number;

      if (Capacitor.isNativePlatform()) {
        const pos = await Geolocation.getCurrentPosition({
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 60000,
        });
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
      } else {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: false,
            timeout: 10000,
            maximumAge: 60000,
          });
        });
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
      }

      setCoords({ lat, lng });
      const suggested = await reverseGeocodePlace(lat, lng);
      await loadInitialPlaces(lat, lng);
      return suggested;
    } catch (err: any) {
      console.error('[useLocationPicker] Erro ao obter localização atual:', err);
      setError('Não foi possível obter sua localização atual. Busque o local manualmente.');
      return null;
    } finally {
      setDetectingGps(false);
    }
  }, [loadInitialPlaces]);

  const requestCurrentLocationWithPermission = useCallback(async (): Promise<LocationPlace | null> => {
    const status = await checkMediaPermission('location');
    if (status === 'granted') {
      return readCurrentGpsAndSuggest();
    }
    setPermissionPromptStatus(status);
    return null;
  }, [readCurrentGpsAndSuggest]);

  const handleAllowLocationPermission = useCallback(async (): Promise<LocationPlace | null> => {
    const next = await requestMediaPermission('location');
    if (next === 'granted') {
      setPermissionPromptStatus(null);
      return readCurrentGpsAndSuggest();
    }
    setPermissionPromptStatus(next);
    return null;
  }, [readCurrentGpsAndSuggest]);

  return {
    query,
    setQuery,
    places,
    loading,
    detectingGps,
    error,
    permissionPromptStatus,
    setPermissionPromptStatus,
    requestCurrentLocationWithPermission,
    handleAllowLocationPermission,
  };
}
