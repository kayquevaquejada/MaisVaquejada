import { supabase } from '../../../lib/supabase';
import {
  createLogger,
  EditedMediaResult,
  MediaFilterId,
  MediaOverlayLayer,
} from '../../../shared/media';
import {
  StoryGroup,
  StoryMediaItem,
  StoryViewerEntry,
} from '../types/story.types';
import {
  computeGroupHasUnviewed,
  isStoryExpired,
  sortStoryGroups,
} from '../utils/storyExpiry';
import {
  abortStoryStorageUpload,
  requestStorySignedUpload,
  uploadBlobToSignedUrl,
} from './storyStorage';

const logger = createLogger('storyService');

interface RawStoryRow {
  id: string;
  user_id: string;
  media_url: string;
  media_type?: string | null;
  duration_seconds?: number | null;
  width?: number | null;
  height?: number | null;
  storage_path?: string | null;
  filter_id?: string | null;
  overlays_json?: unknown;
  location_name?: string | null;
  location_lat?: number | null;
  location_lng?: number | null;
  created_at: string;
  expires_at: string;
  views_count?: number | null;
  is_active?: boolean | null;
  profiles?: {
    id?: string;
    username?: string | null;
    name?: string | null;
    avatar_url?: string | null;
  } | null;
}

export function mapStoryRowToItem(
  row: RawStoryRow,
  viewedStoryIds: Set<string>
): StoryMediaItem {
  const overlays = Array.isArray(row.overlays_json)
    ? (row.overlays_json as MediaOverlayLayer[])
    : [];

  return {
    id: row.id,
    userId: row.user_id,
    mediaUrl: row.media_url,
    mediaType: row.media_type === 'video' ? 'video' : 'image',
    durationSeconds: Number(row.duration_seconds || 15),
    width: row.width ?? null,
    height: row.height ?? null,
    storagePath: row.storage_path ?? null,
    filterId: (row.filter_id as MediaFilterId) || 'normal',
    overlays,
    location: row.location_name
      ? {
          label: row.location_name,
          latitude: row.location_lat ?? null,
          longitude: row.location_lng ?? null,
        }
      : null,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    viewsCount: Number(row.views_count || 0),
    isActive: row.is_active !== false,
    isViewed: viewedStoryIds.has(row.id),
  };
}

export function groupStoryItemsByAuthor(
  rows: RawStoryRow[],
  viewedStoryIds: Set<string>,
  currentUserId?: string | null
): StoryGroup[] {
  const map = new Map<string, StoryGroup>();

  for (const row of rows) {
    if (row.is_active === false || isStoryExpired(row.expires_at)) continue;

    const item = mapStoryRowToItem(row, viewedStoryIds);
    const rawUsername = row.profiles?.username || row.profiles?.name || 'vaqueiro';
    const existing = map.get(row.user_id);

    if (!existing) {
      map.set(row.user_id, {
        userId: row.user_id,
        username: rawUsername.startsWith('@') ? rawUsername : `@${rawUsername}`,
        avatarUrl:
          row.profiles?.avatar_url ||
          `https://ui-avatars.com/api/?name=${encodeURIComponent(rawUsername)}&background=random`,
        items: [item],
        hasUnviewed: !item.isViewed,
        latestCreatedAt: item.createdAt,
      });
    } else {
      existing.items.push(item);
      existing.hasUnviewed = computeGroupHasUnviewed(existing.items);
      if (new Date(item.createdAt).getTime() > new Date(existing.latestCreatedAt).getTime()) {
        existing.latestCreatedAt = item.createdAt;
      }
    }
  }

  // Itens de cada usuário exibidos em ordem cronológica (mais antigo → mais recente)
  const groups = Array.from(map.values()).map((group) => ({
    ...group,
    items: [...group.items].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    ),
  }));

  return sortStoryGroups(groups, currentUserId);
}

export const storyService = {
  async listActiveStories(currentUserId?: string | null): Promise<StoryGroup[]> {
    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from('stories')
      .select(
        'id, user_id, media_url, media_type, duration_seconds, width, height, storage_path, filter_id, overlays_json, location_name, location_lat, location_lng, created_at, expires_at, views_count, is_active, profiles:user_id (id, username, name, avatar_url)'
      )
      .eq('is_active', true)
      .gt('expires_at', nowIso)
      .order('created_at', { ascending: false });

    if (error) {
      logger.error('Erro ao listar stories ativos', error);
      throw new Error('Não foi possível carregar os status.');
    }

    const rows = (data || []) as unknown as RawStoryRow[];
    const storyIds = rows.map((r) => r.id);

    const viewedIds = new Set<string>();
    if (currentUserId && storyIds.length > 0) {
      const { data: viewsData } = await supabase
        .from('story_views')
        .select('story_id')
        .eq('viewer_id', currentUserId)
        .in('story_id', storyIds);

      (viewsData || []).forEach((v: { story_id: string }) => viewedIds.add(v.story_id));
    }

    return groupStoryItemsByAuthor(rows, viewedIds, currentUserId);
  },

  async publishStory(params: {
    edited: EditedMediaResult;
    onProgress?: (pct: number) => void;
    signal?: AbortSignal;
  }): Promise<StoryMediaItem> {
    const { edited, onProgress, signal } = params;
    const mimeType =
      edited.blob.type || (edited.mediaType === 'video' ? 'video/mp4' : 'image/jpeg');

    const signed = await requestStorySignedUpload({
      mimeType,
      sizeBytes: edited.blob.size,
      mediaType: edited.mediaType,
      durationSeconds: edited.durationSeconds,
    });

    try {
      await uploadBlobToSignedUrl(signed.signedUrl, edited.blob, mimeType, onProgress, signal);

      if (signal?.aborted) {
        await abortStoryStorageUpload([signed.storagePath]);
        throw new Error('Publicação cancelada.');
      }

      const { data, error } = await supabase.functions.invoke('stories-manage', {
        body: {
          action: 'publish',
          storagePath: signed.storagePath,
          mediaType: edited.mediaType,
          durationSeconds: edited.durationSeconds,
          width: edited.width,
          height: edited.height,
          filterId: edited.mediaType === 'video' ? edited.filterId : 'normal',
          overlays: edited.mediaType === 'video' ? edited.overlays : [],
          locationName: edited.location?.label ?? null,
          locationLat: edited.location?.latitude ?? null,
          locationLng: edited.location?.longitude ?? null,
        },
      });

      if (error || !data?.story) {
        await abortStoryStorageUpload([signed.storagePath]);
        throw new Error(
          (data as { error?: string } | null)?.error ||
            error?.message ||
            'Não foi possível finalizar a publicação do status.'
        );
      }

      onProgress?.(100);
      return mapStoryRowToItem(data.story as RawStoryRow, new Set<string>());
    } catch (err) {
      await abortStoryStorageUpload([signed.storagePath]);
      throw err instanceof Error ? err : new Error('Falha ao publicar status.');
    }
  },

  async deleteStory(storyId: string): Promise<void> {
    const { data, error } = await supabase.functions.invoke('stories-manage', {
      body: { action: 'delete', storyId },
    });
    if (error || !(data as { ok?: boolean } | null)?.ok) {
      logger.error('Erro ao excluir story', error || data);
      throw new Error(
        (data as { error?: string } | null)?.error ||
          error?.message ||
          'Não foi possível excluir o status.'
      );
    }
  },

  async markStoryViewed(storyId: string, viewerId: string): Promise<void> {
    if (!storyId || !viewerId) return;
    const { error } = await supabase
      .from('story_views')
      .upsert(
        { story_id: storyId, viewer_id: viewerId },
        { onConflict: 'story_id,viewer_id', ignoreDuplicates: true }
      );
    if (error) {
      logger.warn('Falha ao registrar visualização do status', error);
    }
  },

  async listStoryViewers(storyId: string): Promise<StoryViewerEntry[]> {
    const { data, error } = await supabase
      .from('story_views')
      .select('viewer_id, viewed_at, profiles:viewer_id (username, name, avatar_url)')
      .eq('story_id', storyId)
      .order('viewed_at', { ascending: false });

    if (error) {
      logger.error('Erro ao buscar visualizadores', error);
      throw new Error('Não foi possível carregar quem visualizou.');
    }

    return (data || []).map((row: Record<string, unknown>) => {
      const prof = row.profiles as
        | { username?: string | null; name?: string | null; avatar_url?: string | null }
        | undefined;
      return {
        viewerId: String(row.viewer_id),
        username: prof?.username || 'vaqueiro',
        name: prof?.name || prof?.username || 'Vaqueiro',
        avatarUrl: prof?.avatar_url ?? null,
        viewedAt: String(row.viewed_at),
      };
    });
  },

  async checkStoryLiked(storyId: string, userId: string): Promise<boolean> {
    if (!storyId || !userId) return false;
    const { data } = await supabase
      .from('story_likes')
      .select('story_id')
      .eq('story_id', storyId)
      .eq('user_id', userId)
      .maybeSingle();
    return Boolean(data);
  },

  async toggleStoryLike(storyId: string, userId: string, nextLiked: boolean): Promise<void> {
    if (nextLiked) {
      const { error } = await supabase
        .from('story_likes')
        .upsert({ story_id: storyId, user_id: userId }, { onConflict: 'story_id,user_id' });
      if (error) throw new Error('Não foi possível curtir o status.');
      return;
    }

    const { error } = await supabase
      .from('story_likes')
      .delete()
      .eq('story_id', storyId)
      .eq('user_id', userId);
    if (error) throw new Error('Não foi possível remover a curtida.');
  },
};
