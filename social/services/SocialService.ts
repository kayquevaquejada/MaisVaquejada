import { supabase } from '../../lib/supabase';
import { postService } from '../../features/feed-post';
import { storyService } from '../../features/stories';
import { SocialPost, Story, SocialComment, ArenaNotification, ChatMessage } from '../types';

export const SocialService = {
  async fetchFeed(userId: string): Promise<SocialPost[]> {
    return (await postService.listFeedPosts(userId, 50)) as unknown as SocialPost[];
  },

  async fetchStories(userId: string): Promise<Story[]> {
    const groups = await storyService.listActiveStories(userId);
    return groups.map((g) => ({
      id: g.userId,
      username: g.username,
      avatar: g.avatarUrl,
      hasNew: g.hasUnviewed,
      items: g.items.map((it) => ({
        id: it.id,
        url: it.mediaUrl,
        type: it.mediaType,
        duration: it.durationSeconds * 1000,
        created_at: it.createdAt,
      })),
    }));
  },

  async likePost(userId: string, postId: string) {
    const { error } = await supabase
      .from('post_likes')
      .insert({ user_id: userId, post_id: postId });
    if (error) {
      console.error('Erro ao curtir postagem', error);
      throw new Error('Falha ao processar curtida');
    }
  },

  async unlikePost(userId: string, postId: string) {
    const { error } = await supabase
      .from('post_likes')
      .delete()
      .eq('user_id', userId)
      .eq('post_id', postId);
    if (error) {
      console.error('Erro ao descurtir postagem', error);
      throw new Error('Falha ao remover curtida');
    }
  },

  async fetchComments(postId: string): Promise<SocialComment[]> {
    const { data, error } = await supabase
      .from('post_comments')
      .select(`*, profiles (username, avatar_url)`)
      .eq('post_id', postId)
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Erro ao carregar comentários', error);
      return [];
    }
    return (data || []).map((c: any) => ({
      id: c.id,
      post_id: c.post_id,
      user_id: c.user_id,
      username: c.profiles?.username || 'vaqueiro',
      text: c.content,
      created_at: c.created_at,
      avatar_url: c.profiles?.avatar_url,
    }));
  },

  async postComment(userId: string, postId: string, content: string) {
    const { data, error } = await supabase
      .from('post_comments')
      .insert({ user_id: userId, post_id: postId, content })
      .select(`*, profiles (username, avatar_url)`)
      .single();

    if (error) {
      console.error('Erro ao publicar comentário', error);
      throw new Error('Falha ao enviar comentário');
    }
    return data;
  },

  async fetchFollowing(userId: string): Promise<string[]> {
    const { data, error } = await supabase
      .from('follows')
      .select('following_id')
      .eq('follower_id', userId);

    if (error) {
      console.warn('Erro ao carregar lista de seguidores', error);
      return [];
    }
    return data?.map((f) => f.following_id) || [];
  },

  async fetchConversations(userId: string) {
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
      .order('created_at', { ascending: false });
    if (error) {
      console.warn('Erro ao carregar conversas', error);
      return [];
    }
    return data;
  },

  async deletePost(postId: string) {
    await postService.deletePost(postId);
    return true;
  },

  async deleteStory(storyId: string) {
    await storyService.deleteStory(storyId);
    return true;
  },
};

export type { SocialPost, Story, SocialComment, ArenaNotification, ChatMessage };
