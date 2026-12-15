import { supabase } from '../../../lib/supabase';
import {
  createLogger,
  CropAspectRatio,
  MediaFilterId,
  MediaOverlayLayer,
  SelectedLocation,
} from '../../../shared/media';
import {
  FeedMediaPublishedItem,
  PreparedFeedMedia,
  PublishedPostItem,
} from '../types/post.types';
import {
  abortPostStorageUploads,
  requestPostSignedUpload,
  uploadPostBlobToSignedUrl,
} from './postStorage';

const logger = createLogger('postService');

interface RawPostRow {
  id: string;
  user_id: string;
  media_url: string;
  media_type?: string | null;
  caption?: string | null;
  location?: string | null;
  aspect_ratio?: string | null;
  filter_id?: string | null;
  overlays_json?: unknown;
  media_items?: unknown;
  created_at: string;
  profiles?: {
    id?: string;
    username?: string | null;
    name?: string | null;
    avatar_url?: string | null;
    role?: string | null;
  } | null;
}

export function formatPostTimeAgo(isoDate: string): string {
  if (!isoDate) return 'AGORA';
  const diffSec = Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000);
  if (diffSec < 60) return 'AGORA';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `HÁ ${mins} MIN`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `HÁ ${hours} H`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `HÁ ${days} D`;
  return new Date(isoDate).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

export function extractHashtags(caption: string): string[] {
  return (caption.match(/#[a-z0-9_À-ÿ]+/gi) || []).slice(0, 12);
}

export function mapRawPostToFeedItem(
  row: RawPostRow,
  likeCount: number,
  commentCount: number,
  isLiked: boolean
): PublishedPostItem {
  const caption = row.caption || '';
  const rawItems = Array.isArray(row.media_items) ? row.media_items : [];
  const mediaItems: FeedMediaPublishedItem[] =
    rawItems.length > 0
      ? rawItems.map((m: Record<string, unknown>, idx: number) => ({
          url: String(m.url || row.media_url),
          storagePath: typeof m.storagePath === 'string' ? m.storagePath : null,
          thumbnailUrl: typeof m.thumbnailUrl === 'string' ? m.thumbnailUrl : null,
          type: m.type === 'video' ? 'video' : 'image',
          aspectRatio: (m.aspectRatio as CropAspectRatio) || (row.aspect_ratio as CropAspectRatio) || '4:5',
          width: typeof m.width === 'number' ? m.width : null,
          height: typeof m.height === 'number' ? m.height : null,
          durationSeconds: typeof m.durationSeconds === 'number' ? m.durationSeconds : null,
          order: typeof m.order === 'number' ? m.order : idx,
          filterId: (m.filterId as MediaFilterId) || 'normal',
          overlays: Array.isArray(m.overlays) ? (m.overlays as MediaOverlayLayer[]) : [],
        }))
      : [
          {
            url: row.media_url,
            storagePath: null,
            thumbnailUrl: null,
            type: row.media_type === 'video' ? 'video' : 'image',
            aspectRatio: (row.aspect_ratio as CropAspectRatio) || '4:5',
            width: null,
            height: null,
            durationSeconds: null,
            order: 0,
            filterId: (row.filter_id as MediaFilterId) || 'normal',
            overlays: Array.isArray(row.overlays_json)
              ? (row.overlays_json as MediaOverlayLayer[])
              : [],
          },
        ];

  return {
    id: row.id,
    userId: row.user_id,
    username: row.profiles?.username || row.profiles?.name || 'vaqueiro',
    avatarUrl: row.profiles?.avatar_url || undefined,
    isVerified: Boolean(row.profiles?.role?.includes('ADMIN')),
    location: row.location || 'Brasil',
    imageUrl: row.media_url,
    mediaType: row.media_type === 'video' ? 'video' : 'image',
    mediaItems,
    likes: likeCount,
    comments: commentCount,
    caption,
    hashtags: extractHashtags(caption),
    timeAgo: formatPostTimeAgo(row.created_at),
    createdAt: row.created_at,
    isLiked,
    aspect_ratio: (row.aspect_ratio as CropAspectRatio) || mediaItems[0]?.aspectRatio || '4:5',
    filter_id: (row.filter_id as MediaFilterId) || 'normal',
    overlays_json: Array.isArray(row.overlays_json)
      ? (row.overlays_json as MediaOverlayLayer[])
      : [],
  };
}

export const postService = {
  async listFeedPosts(userId?: string | null, limit = 50): Promise<PublishedPostItem[]> {
    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from('posts')
      .select('*, profiles (id, username, name, avatar_url, role)')
      .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      logger.error('Erro ao listar posts do feed', error);
      throw new Error('Não foi possível carregar o feed.');
    }

    const rows = (data || []) as unknown as RawPostRow[];
    if (rows.length === 0) return [];

    const postIds = rows.map((r) => r.id);
    const [likesRes, commentsRes, myLikesRes] = await Promise.all([
      supabase.from('post_likes').select('post_id').in('post_id', postIds).limit(10000),
      supabase.from('post_comments').select('post_id').in('post_id', postIds).limit(10000),
      userId
        ? supabase.from('post_likes').select('post_id').eq('user_id', userId).in('post_id', postIds)
        : Promise.resolve({ data: [] as Array<{ post_id: string }> }),
    ]);

    const likeCounts: Record<string, number> = {};
    (likesRes.data || []).forEach((l: { post_id: string }) => {
      likeCounts[l.post_id] = (likeCounts[l.post_id] || 0) + 1;
    });

    const commentCounts: Record<string, number> = {};
    (commentsRes.data || []).forEach((c: { post_id: string }) => {
      commentCounts[c.post_id] = (commentCounts[c.post_id] || 0) + 1;
    });

    const myLikedSet = new Set((myLikesRes.data || []).map((l: { post_id: string }) => l.post_id));

    return rows.map((row) =>
      mapRawPostToFeedItem(
        row,
        likeCounts[row.id] || 0,
        commentCounts[row.id] || 0,
        myLikedSet.has(row.id)
      )
    );
  },

  async createPost(params: {
    items: PreparedFeedMedia[];
    caption: string;
    location: SelectedLocation | null;
    onProgress?: (pct: number) => void;
    signal?: AbortSignal;
  }): Promise<PublishedPostItem> {
    const { items, caption, location, onProgress, signal } = params;
    const uploadedPaths: string[] = [];

    try {
      const uploadedItems: Array<Record<string, unknown>> = [];
      const totalItems = items.length;

      for (let idx = 0; idx < totalItems; idx++) {
        const item = items[idx];
        const mimeType =
          item.blob.type || (item.mediaType === 'video' ? 'video/mp4' : 'image/jpeg');

        const signedMain = await requestPostSignedUpload({
          mimeType,
          sizeBytes: item.blob.size,
          mediaType: item.mediaType,
          durationSeconds: item.durationSeconds,
          variant: 'main',
        });
        uploadedPaths.push(signedMain.storagePath);

        await uploadPostBlobToSignedUrl(
          signedMain.signedUrl,
          item.blob,
          mimeType,
          (itemPct) => {
            const base = (idx / totalItems) * 88;
            const step = (itemPct / 100) * (88 / totalItems);
            onProgress?.(Math.min(92, Math.round(base + step)));
          },
          signal
        );

        let thumbnailStoragePath: string | null = null;
        if (item.mediaType === 'video' && item.thumbnailBlob) {
          const signedThumb = await requestPostSignedUpload({
            mimeType: 'image/jpeg',
            sizeBytes: item.thumbnailBlob.size,
            mediaType: 'image',
            variant: 'thumb',
          });
          uploadedPaths.push(signedThumb.storagePath);
          await uploadPostBlobToSignedUrl(
            signedThumb.signedUrl,
            item.thumbnailBlob,
            'image/jpeg',
            undefined,
            signal
          );
          thumbnailStoragePath = signedThumb.storagePath;
        }

        uploadedItems.push({
          storagePath: signedMain.storagePath,
          thumbnailStoragePath,
          mediaType: item.mediaType,
          aspectRatio: item.aspectRatio,
          width: item.width,
          height: item.height,
          durationSeconds: item.durationSeconds,
          order: item.order,
          filterId: item.filterId,
          overlays: item.overlays,
        });
      }

      if (signal?.aborted) {
        await abortPostStorageUploads(uploadedPaths);
        throw new Error('Publicação cancelada.');
      }

      onProgress?.(95);
      const { data, error } = await supabase.functions.invoke('feed-posts-manage', {
        body: {
          action: 'publish',
          items: uploadedItems,
          caption: caption.trim(),
          locationName: location?.label ?? null,
          locationLat: location?.latitude ?? null,
          locationLng: location?.longitude ?? null,
        },
      });

      if (error || !data?.post) {
        await abortPostStorageUploads(uploadedPaths);
        throw new Error(
          (data as { error?: string } | null)?.error ||
            error?.message ||
            'Não foi possível criar a publicação.'
        );
      }

      onProgress?.(100);
      return mapRawPostToFeedItem(data.post as RawPostRow, 0, 0, false);
    } catch (err) {
      await abortPostStorageUploads(uploadedPaths);
      throw err instanceof Error ? err : new Error('Erro ao publicar no Feed.');
    }
  },

  async updatePost(
    postId: string,
    caption: string,
    locationName: string
  ): Promise<PublishedPostItem> {
    const { data, error } = await supabase.functions.invoke('feed-posts-manage', {
      body: {
        action: 'update',
        postId,
        caption: caption.trim(),
        locationName: locationName.trim(),
      },
    });
    if (error || !data?.post) {
      logger.error('Erro ao editar post', error || data);
      throw new Error(
        (data as { error?: string } | null)?.error ||
          error?.message ||
          'Não foi possível atualizar a publicação.'
      );
    }
    return mapRawPostToFeedItem(data.post as RawPostRow, 0, 0, false);
  },

  async deletePost(postId: string): Promise<void> {
    const { data, error } = await supabase.functions.invoke('feed-posts-manage', {
      body: { action: 'delete', postId },
    });
    if (error || !(data as { ok?: boolean } | null)?.ok) {
      logger.error('Erro ao excluir post', error || data);
      throw new Error(
        (data as { error?: string } | null)?.error ||
          error?.message ||
          'Não foi possível excluir a publicação.'
      );
    }
  },
};
