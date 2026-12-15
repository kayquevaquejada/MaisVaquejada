import React, { useState, useEffect } from 'react';
import { useFeed } from '../hooks/useFeed';
import { useSocialInteractions } from '../hooks/useSocialInteractions';
import { useDMs } from '../hooks/useDMs';
import { useNotifications } from '../hooks/useNotifications';
import { useInternalAds } from '../hooks/useInternalAds';
import { Preferences } from '@capacitor/preferences';
import { PostCard } from '../components/PostCard';
import { SponsoredFeedCard } from '../components/SponsoredFeedCard';
import { StoryBar } from '../components/StoryBar';
import { StoryViewer } from '../components/StoryViewer';
import { CommentSheet } from '../components/CommentSheet';
import { NotificationsPanel } from '../components/NotificationsPanel';
import { DMInbox } from '../components/DMInbox';
import { ChatThread } from '../components/ChatThread';
import { ShareSheet } from '../components/ShareSheet';
import { SocialErrorBoundary } from '../components/SocialErrorBoundary';
import { supabase } from '../../lib/supabase';
import { SocialService } from '../services/SocialService';
import { useCall } from '../../context/CallContext';
import GuestCTA from '../../components/GuestCTA';
import {
  StoryCamera,
  StoryGroup,
  StoryMediaItem,
  StoryViewer as FeatureStoryViewer,
  useCameraPermission,
  useStoriesFeed,
} from '../../features/stories';
import {
  PostComposer,
  postService,
  PublishedPostItem,
  UploadProgress,
  usePostUpload,
} from '../../features/feed-post';
import { PermissionExplainerModal } from '../../shared/media';


interface SocialFeedScreenProps {
  user: any;
  onMediaCreation: (mode: 'FEED' | 'STORY') => void;
}

const SocialFeedScreen: React.FC<SocialFeedScreenProps> = ({ user, onMediaCreation: _onMediaCreation }) => {
  const { posts, loading, isRefreshing, error, refresh, setPosts } = useFeed(user?.id);
  const {
    storyGroups,
    loading: storiesLoading,
    reloadStories,
    addPublishedStoryOptimistic,
    markItemViewedOptimistic,
    removeStoryOptimistic,
  } = useStoriesFeed(user?.id);
  const cameraPerm = useCameraPermission();
  const [isStoryCameraOpen, setIsStoryCameraOpen] = useState(false);
  const [isPostComposerOpen, setIsPostComposerOpen] = useState(false);
  const [socialToast, setSocialToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const { uploadState, startBackgroundUpload, retryLastUpload, discardFailedUpload } = usePostUpload(
    (created: PublishedPostItem) => {
      setPosts((prev) => [created, ...prev]);
      setSocialToast({ message: 'Publicação enviada para o Feed!', type: 'success' });
      if (feedContainerRef.current) {
        feedContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
      refresh();
    }
  );
  const { notifications, unreadCount, markAsRead } = useNotifications(user?.id);
  const { likedPosts, likeCounts, toggleLike, commentsMap, commentCounts, loadComments, postComment, commentLoading, initFromFeed } = useSocialInteractions(user);
  const { conversations, activeMessages, fetchConversations, fetchMessages, sendMessage } = useDMs(user);
  const { injectAdsIntoFeed, trackImpression, trackClickAndAct } = useInternalAds({ 
    placement: 'social_feed_native', 
    userId: user?.id,
    insertionFrequency: 4
  });
  
  const { injectAdsIntoFeed: injectStoryAds, trackImpression: trackStoryImpression, trackClickAndAct: trackStoryClick } = useInternalAds({ 
    placement: 'story_sponsored', 
    userId: user?.id,
    insertionFrequency: 5
  });
  const { startCall } = useCall();

  // State for overlays
  const feedContainerRef = React.useRef<HTMLDivElement>(null);
  const savedScrollTop = React.useRef<number>(0);
  const [activeStoryIndex, setActiveStoryIndex] = useState<number | null>(null);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isDMScreenOpen, setIsDMScreenOpen] = useState(false);
  const [activeChatPartnetId, setActiveChatPartnerId] = useState<string | null>(null);
  const [isFollowLoading, setIsFollowLoading] = useState(false);
  const [activeCommentPostId, setActiveCommentPostId] = useState<string | null>(null);
  const [activeSharePost, setActiveSharePost] = useState<any | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [spotlightPostId, setSpotlightPostId] = useState<string | null>(null);
  
  // Post Options & Editing
  const [optionsPost, setOptionsPost] = useState<any | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editCaption, setEditCaption] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    refresh();
  }, []);

  // Persistence: Load overlays state

  useEffect(() => {
    const loadOverlays = async () => {
      if (!user?.id) return;
      try {
        const { value: state } = await Preferences.get({ key: `social_overlays_state_${user.id}` });
        if (state) {
          const parsed = JSON.parse(state);
          if (parsed.isNotificationsOpen) setIsNotificationsOpen(true);
          if (parsed.isDMScreenOpen) setIsDMScreenOpen(true);
          if (parsed.activeChatPartnetId) {
            setActiveChatPartnerId(parsed.activeChatPartnetId);
            fetchMessages(parsed.activeChatPartnetId);
          }
        }
      } catch (e) {}
    };
    loadOverlays();
  }, [user?.id, fetchMessages]);

  // Persistence: Save overlays state
  useEffect(() => {
    if (!user?.id) return;
    Preferences.set({
      key: `social_overlays_state_${user.id}`,
      value: JSON.stringify({ isNotificationsOpen, isDMScreenOpen, activeChatPartnetId })
    });
  }, [isNotificationsOpen, isDMScreenOpen, activeChatPartnetId, user?.id]);

  // Derived stories to include active sponsored placements
  const mixedStoryGroups = React.useMemo<StoryGroup[]>(() => {
    return injectStoryAds(storyGroups).map((item: any) => {
      if (item.isAd) {
        return {
          userId: `ad-${item.campaign.id}`,
          username: item.campaign.advertiser_name,
          avatarUrl: item.campaign.advertiser_logo_url || item.campaign.main_media_url,
          hasUnviewed: true,
          latestCreatedAt: item.campaign.created_at || new Date().toISOString(),
          isAd: true,
          campaign: item.campaign,
          items: [
            {
              id: item.campaign.id,
              userId: `ad-${item.campaign.id}`,
              mediaUrl: item.campaign.main_media_url,
              mediaType: item.campaign.media_type === 'video' ? 'video' : 'image',
              durationSeconds: 5,
              width: null,
              height: null,
              storagePath: null,
              filterId: 'normal',
              overlays: [],
              location: null,
              createdAt: item.campaign.created_at || new Date().toISOString(),
              expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
              viewsCount: 0,
              isActive: true,
              isViewed: false,
            },
          ],
        };
      }
      return item as StoryGroup;
    });
  }, [storyGroups, injectStoryAds]);

  const mixedLegacyStoriesForAds = React.useMemo(() => {
    return mixedStoryGroups.map((g) => ({
      id: g.userId,
      username: g.username,
      avatar: g.avatarUrl,
      hasNew: g.hasUnviewed,
      isAd: g.isAd,
      campaign: g.campaign,
      items: g.items.map((it) => ({
        id: it.id,
        url: it.mediaUrl,
        type: it.mediaType,
        duration: it.durationSeconds * 1000,
        created_at: it.createdAt,
      })),
    }));
  }, [mixedStoryGroups]);

  const realStoryGroupsOnly = React.useMemo(
    () => mixedStoryGroups.filter((g) => !g.isAd),
    [mixedStoryGroups]
  );

  const handleOpenStory = (index: number) => {
    if (feedContainerRef.current) {
      savedScrollTop.current = feedContainerRef.current.scrollTop;
    }
    setActiveStoryIndex(index);
  };

  const handleCloseStory = () => {
    setActiveStoryIndex(null);
    requestAnimationFrame(() => {
      if (feedContainerRef.current && savedScrollTop.current > 0) {
        feedContainerRef.current.scrollTop = savedScrollTop.current;
      }
    });
  };

  // Navigation Utilities
  const navigateToProfile = (username: string) => {
    // Não altera UUIDs ou strings sem '@'
    const formatted = username.startsWith('@') ? username.substring(1) : username;
    const isMe = user && (formatted === user.username || username === 'meu-perfil');
    window.dispatchEvent(new CustomEvent('arena_navigate', { 
      detail: { view: 'PROFILE', username: isMe ? null : formatted } 
    }));
  };

  const handleNotificationPress = (notif: any) => {
    if (notif.type === 'message') {
      setActiveChatPartnerId(notif.actor_id);
      setIsDMScreenOpen(true);
      setIsNotificationsOpen(false);
    } else {
      // Usa actor_id como fallback para usuários sem username
      const target = notif.actor_username || notif.actor_id;
      if (target) navigateToProfile(target);
      setIsNotificationsOpen(false);
    }
  };

  const handlePostPress = (postId: string) => {
    setSpotlightPostId(postId);
    setIsNotificationsOpen(false);
  };

  const handleSendMessage = (text: string) => {
    if (activeChatPartnetId) {
      sendMessage(activeChatPartnetId, text);
    }
  };

  // Initialize like/comment counts when posts arrive
  React.useEffect(() => {
    if (posts.length > 0) initFromFeed(posts);
  }, [posts, initFromFeed]);

  // Handle cross-view navigation to DM
  useEffect(() => {
    const pending = sessionStorage.getItem('arena_pending_dm');
    if (pending) {
      sessionStorage.removeItem('arena_pending_dm');
      try {
        const parsed = JSON.parse(pending);
        // Inject into searchResults transiently so activePartner resolves it 
        setSearchResults(prev => {
           if (!prev.find(p => p.id === parsed.id)) {
              return [...prev, { id: parsed.id, username: parsed.username, avatar_url: parsed.avatar_url }];
           }
           return prev;
        });
        setIsDMScreenOpen(true);
        setActiveChatPartnerId(parsed.id);
        fetchMessages(parsed.id);
      } catch (e) {
        // Fallback
        setIsDMScreenOpen(true);
        setActiveChatPartnerId(pending);
        fetchMessages(pending);
      }
    }
  }, [fetchMessages]);

  const handlePostComment = async (postId: string, text: string) => {
    const post = posts.find(p => p.id === postId);
    await postComment(postId, text, post?.userId);
  };

  const handleDeletePost = async () => {
    if (!optionsPost || !confirm('Tem certeza que deseja excluir esta postagem permanentemente?')) return;
    try {
      await postService.deletePost(optionsPost.id);
      setPosts((prev) => prev.filter((p) => p.id !== optionsPost.id));
      setOptionsPost(null);
      setSocialToast({ message: 'Publicação excluída.', type: 'info' });
    } catch (err: any) {
      console.error('Erro ao excluir post:', err);
      alert('Erro ao excluir: ' + (err.message || 'Erro desconhecido'));
    }
  };

  const handleDeleteStory = async (storyId: string) => {
    try {
      await SocialService.deleteStory(storyId);
      removeStoryOptimistic(storyId);
      setActiveStoryIndex(null);
      await reloadStories();
      setSocialToast({ message: 'Status excluído.', type: 'info' });
    } catch (err: any) {
      setSocialToast({ message: 'Erro ao excluir status: ' + (err?.message || 'tente novamente'), type: 'error' });
    }
  };

  const handleUpdatePost = async () => {
    if (!optionsPost) return;
    setSavingEdit(true);
    try {
      const updated = await postService.updatePost(optionsPost.id, editCaption, editLocation);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === optionsPost.id
            ? { ...p, caption: updated.caption, location: updated.location, hashtags: updated.hashtags }
            : p
        )
      );
      setIsEditing(false);
      setOptionsPost(null);
      setSocialToast({ message: 'Publicação atualizada!', type: 'success' });
    } catch (err: any) {
      alert('Erro ao atualizar: ' + err.message);
    } finally {
      setSavingEdit(false);
    }
  };


  // Search Logic
  useEffect(() => {
    const search = async () => {
      if (searchQuery.length < 2) {
        setSearchResults([]);
        return;
      }
      const cleanQuery = searchQuery.replace('@', '').trim();
      const { data } = await supabase
        .from('profiles')
        .select('id, username, name, full_name, avatar_url, role')
        .or(`username.ilike.%${cleanQuery}%,name.ilike.%${cleanQuery}%,full_name.ilike.%${cleanQuery}%`)
        .neq('id', user?.id)
        .limit(15);
      setSearchResults(data || []);
    };
    const timer = setTimeout(search, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, user?.id]);

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center p-10 text-center bg-background-dark min-h-screen">
          <span className="material-icons text-red-500 text-6xl mb-4">error_outline</span>
          <h2 className="text-[#ECA413] font-black uppercase tracking-tighter mb-2 italic">Ops! Erro de conexão</h2>
          <p className="text-white/60 text-xs mb-6 max-w-xs">{error}</p>
          <button onClick={refresh} className="px-6 py-3 bg-[#ECA413] text-background-dark rounded-full font-black uppercase text-[10px] tracking-widest">Recarregar Feed</button>
      </div>
    );
  }

  const activePostForComments = posts.find(p => p.id === activeCommentPostId);
  const activePartner = conversations.find(c => c.other_user_id === activeChatPartnetId) || searchResults.find(r => r.id === activeChatPartnetId);

  const handleOpenStoryFlow = () => {
    if (!user?.id) {
      window.dispatchEvent(new CustomEvent('arena_show_login'));
      return;
    }
    void cameraPerm.openWithPermissionCheck(() => setIsStoryCameraOpen(true));
  };

  const handleOpenFeedPostFlow = () => {
    if (!user?.id) {
      window.dispatchEvent(new CustomEvent('arena_show_login'));
      return;
    }
    setIsPostComposerOpen(true);
  };

  const handleStoryPublished = (created: StoryMediaItem) => {
    setIsStoryCameraOpen(false);
    if (user?.id) {
      addPublishedStoryOptimistic(
        {
          userId: user.id,
          username: user.username,
          name: user.name,
          avatarUrl: user.avatar_url,
        },
        created
      );
    }
    setSocialToast({ message: 'Status publicado! Visível por 24h.', type: 'success' });
    void reloadStories();
  };

  return (
    <div ref={feedContainerRef} className="flex-1 bg-background-dark overflow-y-auto font-display relative">
      {socialToast && (
        <div
          onClick={() => setSocialToast(null)}
          className={`fixed top-14 left-1/2 -translate-x-1/2 z-[1500] px-4 py-2.5 rounded-2xl border text-xs font-black shadow-xl backdrop-blur-md cursor-pointer ${
            socialToast.type === 'error'
              ? 'bg-red-950/90 border-red-400/40 text-red-100'
              : 'bg-[#1A1108]/95 border-[#ECA413]/45 text-white'
          }`}
        >
          {socialToast.message}
        </div>
      )}
      {/* Header */}
      <header className="flex justify-between items-center px-4 py-3 sticky top-0 z-50 bg-background-dark/95 backdrop-blur-md border-b border-white/5">
        <div className="flex flex-col">
          <h1 className="text-2xl font-black uppercase tracking-tighter text-[#ECA413] italic truncate">+VAQUEJADA</h1>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button 
            className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/5 active:scale-90 transition-all" 
            onClick={() => setIsSearchOpen(true)}
          >
            <span className="material-icons text-2xl text-white">search</span>
          </button>
          
          <button 
            className="w-10 h-10 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/5 active:scale-90 transition-all" 
            aria-label="Criar publicação no Feed"
            onClick={handleOpenFeedPostFlow}
          >
            <span className="material-icons text-2xl text-white">add</span>
          </button>

          <button 
            className="relative w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/5 active:scale-90 transition-all" 
            onClick={() => { setIsNotificationsOpen(true); markAsRead(); }}
          >
            <span className={`material-icons text-2xl ${isNotificationsOpen ? 'text-[#ECA413]' : 'text-white'}`}>favorite_border</span>
            {unreadCount > 0 && (
              <span className="absolute top-2 right-2 w-2 h-2 bg-[#ECA413] rounded-full animate-pulse"></span>
            )}
          </button>
          
          <button 
            className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/5 active:scale-90 transition-all" 
            onClick={() => { setIsDMScreenOpen(true); fetchConversations(); }}
          >
            <span className="material-icons text-2xl text-white">send</span>
          </button>
        </div>
      </header>

      {/* Stories */}
      <StoryBar 
        groups={mixedStoryGroups}
        loading={storiesLoading}
        user={user} 
        onMePress={handleOpenStoryFlow} 
        onStoryPress={handleOpenStory}
      />

      <GuestCTA user={user} />

      <UploadProgress
        state={uploadState}
        onRetry={retryLastUpload}
        onDiscard={discardFailedUpload}
      />

      {/* Feed */}
      <main className="pb-40">
        {loading && !isRefreshing ? (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <div className="w-8 h-8 border-2 border-[#ECA413] border-t-transparent rounded-full animate-spin" />
            <p className="text-[10px] font-black text-[#ECA413] uppercase tracking-widest animate-pulse">Carregando Arena...</p>
          </div>
        ) : posts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 px-10 text-center opacity-20">
            <span className="material-icons text-6xl mb-4">grid_view</span>
            <p className="text-xs font-black uppercase tracking-widest">Nenhuma postagem encontrada no momento</p>
          </div>
        ) : (
          injectAdsIntoFeed(posts).map((item: any, index: number) => {
            if (item.isAd) {
              return (
                <SponsoredFeedCard 
                  key={`ad-${item.campaign.id}-${index}`}
                  campaign={item.campaign}
                  feedPosition={index}
                  onImpression={trackImpression}
                  onClick={trackClickAndAct}
                />
              );
            }
            const post = item;
            return (
              <PostCard 
                key={post.id}
                post={post}
                isLiked={likedPosts.has(post.id)}
                likeCount={likeCounts[post.id] || 0}
                commentCount={commentCounts[post.id] || 0}
                onLike={toggleLike}
                onComment={(p) => { setActiveCommentPostId(p.id); loadComments(p.id); }}
                onShare={(p) => setActiveSharePost(p)}
                onNavigateToProfile={navigateToProfile}
                onOptions={(p) => {
                   setOptionsPost(p);
                   setEditCaption(p.caption || '');
                   setEditLocation(p.location || '');
                }}
                currentUserId={user?.id}
                isAdmin={user?.isMaster || user?.admin_social || user?.role === 'ADMIN_MASTER'}
              />
            );
          })
        )}
      </main>

      {/* Overlays */}
      {activeStoryIndex !== null && mixedStoryGroups[activeStoryIndex]?.isAd && (
        <StoryViewer 
          stories={mixedLegacyStoriesForAds} 
          initialUserIndex={activeStoryIndex} 
          onClose={handleCloseStory}
          onNavigateToProfile={navigateToProfile}
          onShare={async (data: any) => {
            if (data.type === 'story_reply') {
              try {
                const payload = JSON.stringify({
                  type: 'story_reply',
                  mediaUrl: data.mediaUrl,
                  text: data.text,
                  username: data.username
                });
                await sendMessage(data.targetUserId, payload);
              } catch (e) {
                console.error('Erro ao responder story:', e);
              }
            }
          }}
          onAdImpression={(id) => trackStoryImpression(id, activeStoryIndex)}
          onAdClick={trackStoryClick}
          currentUserId={user?.id}
          onDelete={handleDeleteStory}
        />
      )}

      {activeStoryIndex !== null && !mixedStoryGroups[activeStoryIndex]?.isAd && (
        <FeatureStoryViewer
          groups={realStoryGroupsOnly}
          initialGroupIndex={Math.max(
            0,
            realStoryGroupsOnly.findIndex(
              (g) => g.userId === mixedStoryGroups[activeStoryIndex]?.userId
            )
          )}
          currentUserId={user?.id}
          onClose={handleCloseStory}
          onViewed={markItemViewedOptimistic}
          onNavigateToProfile={navigateToProfile}
          onDeleteStory={handleDeleteStory}
          onSendReply={async (targetUserId, mediaUrl, text) => {
            const payload = JSON.stringify({
              type: 'story_reply',
              mediaUrl,
              text,
              username: user?.username || 'vaqueiro',
            });
            await sendMessage(targetUserId, payload);
            setSocialToast({ message: 'Resposta enviada!', type: 'success' });
          }}
        />
      )}

      <StoryCamera
        isOpen={isStoryCameraOpen}
        micMissingForVideo={cameraPerm.micMissingForVideo}
        onClose={() => setIsStoryCameraOpen(false)}
        onPublished={handleStoryPublished}
      />

      <PermissionExplainerModal
        isOpen={cameraPerm.explainerOpen}
        kind={cameraPerm.explainerKind}
        status={cameraPerm.explainerStatus}
        requesting={cameraPerm.requesting}
        title="Acessar câmera e microfone"
        description="Para postar no seu status precisamos acessar a câmera e o microfone."
        onAllow={() => void cameraPerm.confirmAllow()}
        onOpenSettings={cameraPerm.openSettings}
        onClose={cameraPerm.dismissExplainer}
      />

      <PostComposer
        isOpen={isPostComposerOpen}
        onClose={() => setIsPostComposerOpen(false)}
        onSubmitBackground={startBackgroundUpload}
      />

      {isNotificationsOpen && (
        <NotificationsPanel 
          notifications={notifications}
          onClose={() => setIsNotificationsOpen(false)}
          onNotificationPress={handleNotificationPress}
          onPostPress={handlePostPress}
        />
      )}

      {isDMScreenOpen && (
        <div className="fixed inset-0 z-[200] bg-background-dark flex flex-col animate-in slide-in-from-right duration-300">
          {activeChatPartnetId ? (
            <ChatThread 
              partnerId={activeChatPartnetId}
              partnerUsername={activePartner?.other_username || activePartner?.username || '...'}
              partnerAvatar={activePartner?.other_avatar || activePartner?.avatar_url}
              messages={activeMessages}
              currentUserId={user?.id}
              onSendMessage={handleSendMessage}
              onCall={(type) => startCall?.([activeChatPartnetId], type)}
              onBack={() => setActiveChatPartnerId(null)}
              onNavigateToProfile={navigateToProfile}
              onViewPost={handlePostPress}
            />
          ) : (
            <div className="flex flex-col h-full">
              <header className="px-6 py-4 flex items-center justify-between border-b border-white/5 bg-background-dark/95 backdrop-blur-md">
                <div className="flex items-center gap-4">
                  <button onClick={() => setIsDMScreenOpen(false)} className="material-icons text-white">arrow_back</button>
                  <h3 className="text-xs font-black uppercase tracking-widest text-white">Mensagens</h3>
                </div>
              </header>
              <DMInbox 
                conversations={conversations}
                onSelectConversation={(id) => { setActiveChatPartnerId(id); fetchMessages(id); }}
                onSearch={setSearchQuery}
                searchQuery={searchQuery}
                searchResults={searchResults}
                userId={user?.id}
              />
            </div>
          )}
        </div>
      )}

      {activeCommentPostId && activePostForComments && (
        <CommentSheet 
          post={activePostForComments}
          comments={commentsMap[activeCommentPostId] || []}
          user={user}
          onClose={() => setActiveCommentPostId(null)}
          onPostComment={(text) => handlePostComment(activeCommentPostId, text)}
          onNavigateToProfile={navigateToProfile}
        />
      )}

      {/* Search Overlay */}
      {isSearchOpen && (
        <div className="fixed inset-0 z-[300] bg-background-dark flex flex-col animate-in fade-in slide-in-from-top duration-300">
          {/* Search Header */}
          <header className="px-4 py-3 pt-12 flex items-center gap-3 border-b border-white/5 bg-background-dark/95 backdrop-blur-xl">
            <button onClick={() => { setIsSearchOpen(false); setSearchQuery(''); setSearchResults([]); }} className="material-icons text-white shrink-0 active:scale-90 transition-transform">arrow_back</button>
            <div className="flex-1 flex items-center bg-white/5 rounded-2xl px-4 py-3 border border-white/10 shadow-inner">
              <span className="material-icons text-[#ECA413] text-[20px] mr-2">search</span>
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-transparent border-none outline-none text-white text-sm w-full placeholder:text-white/20 font-bold"
                placeholder="Quem você está procurando?"
              />
              {searchQuery && (
                <button onClick={() => { setSearchQuery(''); setSearchResults([]); }} className="material-icons text-white/30 text-[18px] hover:text-white">close</button>
              )}
            </div>
          </header>

          {/* Results Area */}
          <div className="flex-1 overflow-y-auto bg-background-dark">
            {searchQuery.length < 2 ? (
              <div className="flex flex-col items-center justify-center py-24 opacity-30">
                <div className="w-20 h-20 rounded-full bg-white/5 flex items-center justify-center mb-6">
                  <span className="material-icons text-5xl text-[#ECA413]">person_search</span>
                </div>
                <p className="text-sm font-black uppercase tracking-[0.2em] text-white">Buscar Vaqueiros</p>
                <p className="text-[10px] text-white/40 mt-2 uppercase tracking-widest font-bold">Digite @username ou nome</p>
              </div>
            ) : searchResults.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-24 opacity-30">
                <div className="w-20 h-20 rounded-full bg-white/5 flex items-center justify-center mb-6">
                  <span className="material-icons text-5xl text-red-500/50">search_off</span>
                </div>
                <p className="text-sm font-black uppercase tracking-[0.2em] text-white">Sem resultados</p>
                <p className="text-[10px] text-white/40 mt-2 uppercase tracking-widest font-bold">Tente outro termo de busca</p>
              </div>
            ) : (
              <div className="px-2 py-4">
                <h3 className="px-4 mb-4 text-[10px] font-black uppercase tracking-[0.2em] text-white/20">Resultados da Busca</h3>
                <div className="space-y-2">
                  {searchResults.map((result: any) => (
                    <div
                      key={result.id}
                      onClick={() => { setIsSearchOpen(false); setSearchQuery(''); navigateToProfile(result.username || result.id); }}
                      className="flex items-center gap-4 px-4 py-4 rounded-3xl bg-white/5 border border-white/5 cursor-pointer hover:bg-white/10 active:scale-[0.98] transition-all"
                    >
                      <div className="w-14 h-14 rounded-full border-2 border-[#ECA413]/30 p-0.5 shrink-0 bg-neutral-900 overflow-hidden shadow-lg shadow-black/40">
                        <img
                          src={result.avatar_url || `https://ui-avatars.com/api/?name=${result.name || result.username}&background=random`}
                          className="w-full h-full object-cover rounded-full"
                          alt=""
                          onError={(e) => { (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${result.username}&background=random`; }}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="font-black text-white text-sm truncate">
                            {result.name || result.username}
                          </p>
                          {result.role?.includes('ADMIN') && (
                            <span className="material-icons text-[#ECA413] text-[14px] shadow-glow">verified</span>
                          )}
                        </div>
                        <p className="text-[12px] font-black text-[#ECA413]/80 tracking-tight">@{result.username}</p>
                      </div>
                      <div className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center">
                        <span className="material-icons text-white/20 text-xl">chevron_right</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeSharePost && (
        <ShareSheet
          post={activeSharePost}
          user={user}
          onClose={() => setActiveSharePost(null)}
          onShareComplete={() => setActiveSharePost(null)}
        />
      )}

      {/* Spotlight Post Modal */}
      {spotlightPostId && (
        <div className="fixed inset-0 z-[500] bg-black/90 flex flex-col items-center justify-center animate-in fade-in zoom-in-95 duration-300">
          <header className="absolute top-0 left-0 right-0 p-6 flex justify-between items-center z-50">
             <h3 className="text-white font-black uppercase text-sm italic tracking-widest text-[#ECA413]">Publicação</h3>
             <button 
               onClick={() => setSpotlightPostId(null)} 
               className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-white backdrop-blur-md"
             >
               <span className="material-icons">close</span>
             </button>
          </header>
          <div className="w-full max-w-lg p-2 max-h-[90vh] overflow-y-auto mt-12">
            {posts.find(p => p.id === spotlightPostId) ? (
              <PostCard 
                post={posts.find(p => p.id === spotlightPostId)!}
                isLiked={likedPosts.has(spotlightPostId)}
                likeCount={likeCounts[spotlightPostId] || 0}
                commentCount={commentCounts[spotlightPostId] || 0}
                onLike={toggleLike}
                onComment={(p) => { 
                  setSpotlightPostId(null); 
                  setActiveCommentPostId(p.id); 
                  loadComments(p.id); 
                }}
                onShare={(p) => {
                  setSpotlightPostId(null);
                  setActiveSharePost(p);
                }}
                onNavigateToProfile={(un) => {
                  setSpotlightPostId(null);
                  navigateToProfile(un);
                }}
                onOptions={(p) => {
                   setOptionsPost(p);
                   setEditCaption(p.caption || '');
                   setEditLocation(p.location || '');
                }}
                currentUserId={user?.id}
              />
            ) : (
              <div className="text-white text-center p-20 opacity-40">
                <span className="material-icons text-5xl mb-4">image_not_supported</span>
                <p className="text-xs font-black uppercase tracking-widest">Postagem não encontrada no feed atual</p>
              </div>
            )}
          </div>
        </div>
      )}
      {/* Post Options Menu */}
      {optionsPost && (
        <div className="fixed inset-0 z-[600] flex items-end justify-center bg-black/60 animate-in fade-in duration-300 px-4 pb-8" onClick={() => !isEditing && setOptionsPost(null)}>
          <div className="bg-background-dark w-full max-w-sm rounded-[32px] overflow-hidden border border-white/5 shadow-2xl animate-in slide-in-from-bottom duration-300" onClick={e => e.stopPropagation()}>
            {!isEditing ? (
              <div className="p-2">
                <button 
                  onClick={() => setIsEditing(true)}
                  className="w-full flex items-center gap-4 px-6 py-5 text-white hover:bg-white/5 active:bg-white/10 transition-colors"
                >
                  <span className="material-icons opacity-40">edit</span>
                  <span className="font-black text-xs uppercase tracking-widest text-[#ECA413]">Editar Postagem</span>
                </button>
                <div className="h-px bg-white/5 mx-6" />
                <button 
                  onClick={handleDeletePost}
                  className="w-full flex items-center gap-4 px-6 py-5 text-red-500 hover:bg-red-500/10 active:bg-red-500/20 transition-colors"
                >
                  <span className="material-icons opacity-60">delete_outline</span>
                  <span className="font-black text-xs uppercase tracking-widest">Excluir Postagem</span>
                </button>
                <div className="h-px bg-white/5 mx-6" />
                <button 
                  onClick={() => setOptionsPost(null)}
                  className="w-full flex items-center gap-4 px-6 py-5 text-white/40 hover:bg-white/5 active:bg-white/10 transition-colors"
                >
                  <span className="material-icons opacity-40">close</span>
                  <span className="font-black text-xs uppercase tracking-widest">Cancelar</span>
                </button>
              </div>
            ) : (
              <div className="p-8">
                <div className="flex items-center justify-between mb-8">
                  <h3 className="text-xs font-black uppercase tracking-[0.2em] text-[#ECA413] italic">Editar Publicação</h3>
                  <button onClick={() => setIsEditing(false)} className="material-icons text-white/40">close</button>
                </div>
                
                <div className="space-y-6">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-widest text-white/40 ml-2">Legenda</label>
                    <textarea
                      value={editCaption}
                      onChange={e => setEditCaption(e.target.value)}
                      className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 text-sm text-white focus:border-[#ECA413] outline-none min-h-[100px] resize-none"
                      placeholder="O que está acontecendo na arena?"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-widest text-white/40 ml-2">Localização</label>
                    <div className="relative">
                      <span className="material-icons absolute left-4 top-1/2 -translate-y-1/2 text-[#ECA413] text-xl">place</span>
                      <input
                        type="text"
                        value={editLocation}
                        onChange={e => setEditLocation(e.target.value)}
                        className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 pl-12 text-sm text-white focus:border-[#ECA413] outline-none uppercase font-black"
                        placeholder="CIDADE - ESTADO"
                      />
                    </div>
                  </div>
                  
                  <button
                    disabled={savingEdit}
                    onClick={handleUpdatePost}
                    className="w-full bg-[#ECA413] text-background-dark py-4 rounded-2xl font-black text-xs uppercase tracking-[0.2em] shadow-lg shadow-[#ECA413]/20 active:scale-95 transition-all disabled:opacity-50"
                  >
                    {savingEdit ? 'Salvando...' : 'Atualizar'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default function SocialFeedScreenWrapper(props: SocialFeedScreenProps) {
  return (
    <SocialErrorBoundary>
      <SocialFeedScreen {...props} />
    </SocialErrorBoundary>
  );
}
