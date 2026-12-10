import { supabase } from '../../../lib/supabase';
import { NewPostPayload, PublishedFeedPost } from '../types/Post';
import { removePostStorageObject, uploadPostMedia } from './postStorage';

async function ensurePostAuthorProfile(
  userId: string,
  userMeta?: NewPostPayload['userMeta']
): Promise<void> {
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
    baseUsername.length >= 6
      ? baseUsername
      : `${baseUsername || 'vaqueiro'}${Math.floor(100 + Math.random() * 900)}`;

  const { error: insertError } = await supabase.from('profiles').insert({
    id: userId,
    name: userMeta?.name || userMeta?.email || 'Vaqueiro',
    email: userMeta?.email || null,
    username: finalUsername,
    role: userMeta?.role || 'USER',
  });

  if (insertError) throw insertError;
}

export const postService = {
  async createPost(payload: NewPostPayload): Promise<PublishedFeedPost> {
    if (!payload.userId) {
      throw new Error('Faça login para publicar no Feed.');
    }

    await ensurePostAuthorProfile(payload.userId, payload.userMeta);

    const uploaded = await uploadPostMedia(payload.userId, payload.blob, payload.mediaType, {
      onProgress: payload.onProgress,
      signal: payload.signal,
    });

    if (payload.signal?.aborted) {
      await removePostStorageObject(uploaded.storagePath);
      throw new Error('Publicação cancelada.');
    }

    const cleanCaption = payload.caption.trim();
    const cleanLocation = (payload.location || '').trim();

    const { data, error: insertError } = await supabase
      .from('posts')
      .insert({
        id: uploaded.postId,
        user_id: payload.userId,
        media_url: uploaded.publicUrl,
        media_type: payload.mediaType,
        caption: cleanCaption,
        location: cleanLocation || null,
        aspect_ratio: payload.aspectRatio,
        zoom: 1,
        offset_x: 0,
        offset_y: 0,
      })
      .select()
      .single();

    if (insertError) {
      console.error('[postService] Falha ao gravar post no banco; revertendo Storage:', insertError);
      await removePostStorageObject(uploaded.storagePath);
      throw new Error('Não foi possível salvar sua publicação. Tente novamente.');
    }

    payload.onProgress?.(100);

    const hashtags = (cleanCaption.match(/#[a-z0-9_À-ÿ]+/gi) || []).slice(0, 10);

    return {
      id: data.id,
      userId: payload.userId,
      username: payload.userMeta?.username || payload.userMeta?.name || 'vaqueiro',
      avatarUrl: payload.userMeta?.avatar_url,
      isVerified: Boolean(payload.userMeta?.role?.includes('ADMIN')),
      location: cleanLocation || 'Brasil',
      imageUrl: data.media_url,
      likes: 0,
      comments: 0,
      caption: cleanCaption,
      hashtags,
      timeAgo: 'AGORA',
      isFeature: false,
      isLiked: false,
      aspect_ratio: payload.aspectRatio,
    };
  },
};
