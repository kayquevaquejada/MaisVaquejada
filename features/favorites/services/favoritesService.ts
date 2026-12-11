import { Preferences } from '@capacitor/preferences';
import { supabase } from '../../../lib/supabase';
import { isEventPast } from '../../../lib/eventUtils';
import type { FavoriteRecord, ProximityBadgeInfo } from '../types/Favorite';

const PENDING_FAVORITE_KEY = 'vaquejada_pending_favorite_event_v1';
const FIRST_FAV_PROMPT_SHOWN_KEY = 'vaquejada_first_fav_prompt_shown_v1';

export async function fetchUserFavoriteIds(userId?: string): Promise<string[]> {
  if (!userId) return [];
  const { data, error } = await supabase
    .from('favorites')
    .select('vaquejada_id')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[favoritesService] Erro ao buscar favoritos:', error);
    return [];
  }
  return (data || []).map((r: any) => r.vaquejada_id).filter(Boolean);
}

export async function fetchUserFavoriteRecords(userId: string): Promise<FavoriteRecord[]> {
  const { data, error } = await supabase
    .from('favorites')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[favoritesService] Erro ao listar favoritos:', error);
    throw new Error('Não foi possível carregar suas vaquejadas favoritas.');
  }
  return (data || []) as FavoriteRecord[];
}

export async function addFavorite(userId: string, vaquejadaId: string): Promise<void> {
  const { error } = await supabase.from('favorites').upsert(
    { user_id: userId, vaquejada_id: vaquejadaId },
    { onConflict: 'user_id,vaquejada_id', ignoreDuplicates: true }
  );
  if (error) {
    console.error('[favoritesService] Erro ao favoritar:', error);
    throw new Error('Não foi possível salvar nos favoritos. Tente novamente.');
  }
}

export async function removeFavorite(userId: string, vaquejadaId: string): Promise<void> {
  const { error } = await supabase
    .from('favorites')
    .delete()
    .eq('user_id', userId)
    .eq('vaquejada_id', vaquejadaId);

  if (error) {
    console.error('[favoritesService] Erro ao desfavoritar:', error);
    throw new Error('Não foi possível remover dos favoritos. Tente novamente.');
  }
}

export async function savePendingFavorite(vaquejadaId: string): Promise<void> {
  await Preferences.set({ key: PENDING_FAVORITE_KEY, value: vaquejadaId }).catch(() => undefined);
}

export async function consumePendingFavorite(userId?: string): Promise<string | null> {
  if (!userId) return null;
  try {
    const { value } = await Preferences.get({ key: PENDING_FAVORITE_KEY });
    if (!value) return null;
    await Preferences.remove({ key: PENDING_FAVORITE_KEY });
    await addFavorite(userId, value);
    return value;
  } catch {
    return null;
  }
}

export async function shouldTriggerFirstFavoritePushPrompt(): Promise<boolean> {
  try {
    const { value } = await Preferences.get({ key: FIRST_FAV_PROMPT_SHOWN_KEY });
    if (value === 'true') return false;
    await Preferences.set({ key: FIRST_FAV_PROMPT_SHOWN_KEY, value: 'true' });
    return true;
  } catch {
    return false;
  }
}

export function computeProximityBadge(event: any): ProximityBadgeInfo {
  if (!event) return { label: 'Em breve', isPast: false, daysUntil: null };
  if (isEventPast(event)) {
    return { label: 'Encerrada', isPast: true, daysUntil: null };
  }

  const sd = event.start_date ? String(event.start_date).slice(0, 10) : null;
  if (!sd || !/^\d{4}-\d{2}-\d{2}$/.test(sd)) {
    return { label: 'Em breve', isPast: false, daysUntil: null };
  }

  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = sd.split('-').map(Number);
  const eventUtc = Date.UTC(y, m - 1, d);
  const diffDays = Math.round((eventUtc - todayUtc) / (24 * 60 * 60 * 1000));

  if (diffDays <= 0) return { label: 'Hoje', isPast: false, daysUntil: 0 };
  if (diffDays === 1) return { label: 'Amanhã', isPast: false, daysUntil: 1 };
  return { label: `Em ${diffDays} dias`, isPast: false, daysUntil: diffDays };
}

export function sortFavoritesForList(events: any[]): { upcoming: any[]; past: any[] } {
  const upcoming: any[] = [];
  const past: any[] = [];

  for (const ev of events || []) {
    if (!ev) continue;
    if (isEventPast(ev)) past.push(ev);
    else upcoming.push(ev);
  }

  upcoming.sort((a, b) => {
    const da = a.start_date ? new Date(a.start_date).getTime() : Number.MAX_SAFE_INTEGER;
    const db = b.start_date ? new Date(b.start_date).getTime() : Number.MAX_SAFE_INTEGER;
    return da - db;
  });

  past.sort((a, b) => {
    const da = a.start_date ? new Date(a.start_date).getTime() : 0;
    const db = b.start_date ? new Date(b.start_date).getTime() : 0;
    return db - da;
  });

  return { upcoming, past };
}
