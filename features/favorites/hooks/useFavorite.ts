import { useState, useEffect, useCallback, type MouseEvent } from 'react';
import {
  addFavorite,
  consumePendingFavorite,
  fetchUserFavoriteIds,
  removeFavorite,
  savePendingFavorite,
  shouldTriggerFirstFavoritePushPrompt,
} from '../services/favoritesService';

interface UseFavoritesOptions {
  userId?: string;
  onFirstFavoritePushPrompt?: () => void;
}

export function useFavorites({ userId, onFirstFavoritePushPrompt }: UseFavoritesOptions) {
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [pendingIds, setPendingIds] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  const reloadFavorites = useCallback(async () => {
    if (!userId) {
      setFavoriteIds([]);
      return;
    }
    const ids = await fetchUserFavoriteIds(userId);
    setFavoriteIds(ids);
  }, [userId]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (userId) {
        const addedFromLogin = await consumePendingFavorite(userId);
        const ids = await fetchUserFavoriteIds(userId);
        if (active) setFavoriteIds(ids);
        if (active && addedFromLogin && onFirstFavoritePushPrompt) {
          const shouldAsk = await shouldTriggerFirstFavoritePushPrompt();
          if (shouldAsk) onFirstFavoritePushPrompt();
        }
      } else if (active) {
        setFavoriteIds([]);
      }
    })();
    return () => {
      active = false;
    };
  }, [userId, onFirstFavoritePushPrompt]);

  const toggleFavorite = useCallback(
    async (vaquejadaId: string, e?: MouseEvent) => {
      if (e) {
        e.stopPropagation();
        e.preventDefault();
      }
      if (!vaquejadaId) return;

      if (!userId) {
        await savePendingFavorite(vaquejadaId);
        window.dispatchEvent(new CustomEvent('arena_show_login'));
        return;
      }

      if (pendingIds[vaquejadaId]) return;
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try {
          navigator.vibrate(20);
        } catch {}
      }

      const wasFav = favoriteIds.includes(vaquejadaId);
      const nextFavs = wasFav
        ? favoriteIds.filter((id) => id !== vaquejadaId)
        : [vaquejadaId, ...favoriteIds];

      setFavoriteIds(nextFavs);
      setPendingIds((prev) => ({ ...prev, [vaquejadaId]: true }));
      setError(null);

      try {
        if (wasFav) {
          await removeFavorite(userId, vaquejadaId);
        } else {
          await addFavorite(userId, vaquejadaId);
          if (onFirstFavoritePushPrompt) {
            const shouldAsk = await shouldTriggerFirstFavoritePushPrompt();
            if (shouldAsk) onFirstFavoritePushPrompt();
          }
        }
        window.dispatchEvent(new CustomEvent('arena_favorites_changed'));
      } catch (err: any) {
        console.error('[useFavorites] Revertendo favorito por erro:', err);
        setFavoriteIds((prev) => (wasFav ? [vaquejadaId, ...prev] : prev.filter((id) => id !== vaquejadaId)));
        const msg = err?.message || 'Não foi possível atualizar favorito.';
        setError(msg);
        window.dispatchEvent(new CustomEvent('arena_toast', { detail: msg }));
      } finally {
        setPendingIds((prev) => ({ ...prev, [vaquejadaId]: false }));
      }
    },
    [userId, favoriteIds, pendingIds, onFirstFavoritePushPrompt]
  );

  return {
    favoriteIds,
    isFavorited: (id: string) => favoriteIds.includes(id),
    isToggling: (id: string) => Boolean(pendingIds[id]),
    error,
    reloadFavorites,
    toggleFavorite,
  };
}
