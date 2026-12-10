import { supabase } from '../../../lib/supabase';
import { ActiveStoryGroup, StoryMediaItem } from '../types/Story';
import {
  extractStoryStoragePath,
  removeStoryStorageObject,
  uploadStoryMedia,
} from './storyStorage';

export interface CreateStoryInput {
  userId: string;
  userMeta?: {
    username?: string;
    name?: string;
    email?: string;
    avatar_url?: string;
  };
  blob: Blob;
  mediaType: 'image' | 'video';
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}

async function ensureUserProfile(userId: string, userMeta?: CreateStoryInput['userMeta']): Promise<void> {
  const { data: existing, error } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw error;
  if (existing) return;

  const baseUsername = (
    userMeta?.username ||
    (userMeta?.email || 'vaqueiro').split('@')[0]
  )
    .toLowerCase()
    .replace(/\W/g, '');
  const finalUsername =
    baseUsername.length >= 6 ? baseUsername : `${baseUsername || 'vaqueiro'}${Math.floor(100 + Math.random() * 900)}`;

  const { error: insertError } = await supabase.from('profiles').insert({
    id: userId,
    name: userMeta?.name || userMeta?.email || 'Vaqueiro',
    email: userMeta?.email || null,
    username: finalUsername,
    role: 'USER',
  });

  if (insertError) throw insertError;
}

export const storyService = {
  async listActiveStories(): Promise<ActiveStoryGroup[]> {
    const nowIso = new Date().toISOString();

    const { data, error } = await supabase
      .from('stories')
      .select('*, profiles:user_id (username, avatar_url)')
      .gt('expires_at', nowIso)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[storyService] Erro ao listar stories ativos:', error);
      throw new Error('Não foi possível carregar os Stories.');
    }

    const grouped: Record<string, ActiveStoryGroup> = {};

    for (const row of data || []) {
      if (row.is_active === false) continue;

      const rawUsername = row.profiles?.username || 'vaqueiro';
      const groupKey = row.user_id || rawUsername;

      if (!grouped[groupKey]) {
        grouped[groupKey] = {
          id: row.user_id,
          username: `@${rawUsername}`,
          avatar:
            row.profiles?.avatar_url ||
            `https://ui-avatars.com/api/?name=${encodeURIComponent(rawUsername)}&background=random`,
          items: [],
          hasNew: true,
        };
      }

      const item: StoryMediaItem = {
        id: row.id,
        url: row.media_url,
        type: row.media_type === 'video' ? 'video' : 'image',
        duration: 5000,
        created_at: row.created_at,
        expires_at: row.expires_at,
        views_count: row.views_count ?? 0,
        is_active: row.is_active ?? true,
      };

      grouped[groupKey].items.push(item);
    }

    return Object.values(grouped);
  },

  async createStory(input: CreateStoryInput): Promise<StoryMediaItem> {
    if (!input.userId) {
      throw new Error('Faça login para publicar um Story.');
    }

    await ensureUserProfile(input.userId, input.userMeta);

    const uploaded = await uploadStoryMedia(input.userId, input.blob, input.mediaType, {
      onProgress: input.onProgress,
      signal: input.signal,
    });

    if (input.signal?.aborted) {
      await removeStoryStorageObject(uploaded.storagePath);
      throw new Error('Publicação cancelada.');
    }

    // Fallback de 24h caso o trigger de servidor ainda não esteja aplicado no Postgres;
    // com o trigger aplicado, o servidor sobrescreve created_at e expires_at via UTC.
    const fallbackExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const { data, error: insertError } = await supabase
      .from('stories')
      .insert({
        id: uploaded.storyId,
        user_id: input.userId,
        media_url: uploaded.publicUrl,
        media_type: input.mediaType,
        expires_at: fallbackExpiresAt,
      })
      .select()
      .single();

    if (insertError) {
      console.error('[storyService] Falha ao salvar Story no banco; revertendo Storage:', insertError);
      await removeStoryStorageObject(uploaded.storagePath);
      throw new Error('Não foi possível salvar o Story no servidor. Tente novamente.');
    }

    input.onProgress?.(100);

    return {
      id: data.id,
      url: data.media_url,
      type: data.media_type === 'video' ? 'video' : 'image',
      duration: 5000,
      created_at: data.created_at,
      expires_at: data.expires_at,
      views_count: data.views_count ?? 0,
      is_active: data.is_active ?? true,
    };
  },

  async deleteStory(storyId: string): Promise<void> {
    const { data: story, error: fetchErr } = await supabase
      .from('stories')
      .select('id, media_url')
      .eq('id', storyId)
      .maybeSingle();

    if (fetchErr) {
      console.error('[storyService] Erro ao buscar Story para exclusão:', fetchErr);
      throw new Error('Falha ao localizar o Story.');
    }
    if (!story) {
      throw new Error('Story não encontrado.');
    }

    const { error: deleteErr } = await supabase.from('stories').delete().eq('id', storyId);
    if (deleteErr) {
      console.error('[storyService] Erro ao excluir Story:', deleteErr);
      throw new Error('Não foi possível excluir o Story.');
    }

    const storagePath = extractStoryStoragePath(story.media_url);
    if (storagePath) {
      await removeStoryStorageObject(storagePath);
    }
  },
};
