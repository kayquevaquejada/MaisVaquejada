import React, { useState, useEffect, useRef } from 'react';
import { supabase } from './lib/supabase';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Browser } from '@capacitor/browser';
import { View, User } from './types';
import Navbar from './components/Navbar';
import LoginView from './views/LoginView';
import SignUpView from './views/SignUpView';
import SocialFeedView from './views/SocialFeedView';
import EventsView from './views/EventsView';
import EventDetailView from './views/EventDetailView';
import MarketplaceView from './views/MarketView';
import NewsView from './views/NewsView';
import ProfileView from './views/ProfileView';
import StoreDetailView from './views/StoreDetailView';
import MediaCreationView from './views/MediaCreationView';
import SettingsView from './views/SettingsView';
import AdminView from './views/AdminView';
import AdminUsersView from './views/AdminUsersView';
import InternalAdManager from './components/AdminAdsManager';
import EULAView from './views/EULAView';
import ForgotPasswordView from './views/ForgotPasswordView';
import CompleteProfileView from './views/CompleteProfileView';
import BlockedAccountView from './views/BlockedAccountView';
import RecoveryAssistedView from './views/RecoveryAssistedView';
import UpdateManager from './components/UpdateManager';
import { CallProvider } from './context/CallContext';
import { CallBar } from './components/CallBar';
import { CallScreen } from './components/CallScreen';
import LegalConsentView from './views/LegalConsentView';
import { TERMS_VERSION, PRIVACY_VERSION } from './lib/constants';
import { PushOnboardingModal } from './components/PushOnboardingModal';
import ErrorBoundary from './ErrorBoundary';
import ResultDetailView from './views/ResultDetailView';
import LoginRequiredModal from './components/LoginRequiredModal';
import { persistence, PersistenceKey } from './lib/persistence';
import { getNotifText } from './lib/notifications';
import ShareEventModal from './components/ShareEventModal';
import { extractSharedEventId, isModuleHiddenForUser } from './lib/eventUtils';
import {
  EventChangeContext,
  InAppBanner,
  PermissionExplainerModal,
  unregisterDeviceOnLogout,
  useNotificationRouting,
  usePushPermission,
  useRegisterDevice,
} from './features/notifications';

// Usar Lazy para o Módulo de Leilão para evitar loops de inicialização e melhorar performance no Web
const AuctionModule = React.lazy(() => import('./AuctionModule'));

const MASTER_EMAILS = ["kayquegusmao@icloud.com", "kayquegusmao276@gmail.com", "Kayquegusmao1@gmail.com", "maisvaquejada1@gmail.com", "contato@maisvaquejada.com.br"];

const GlobalToast: React.FC<{ message: string, onClose: () => void }> = ({ message, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 5000);
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div className="fixed top-12 left-6 right-6 z-[2000] animate-in slide-in-from-top duration-500">
      <div className="bg-[#1A1108]/95 backdrop-blur-xl border border-[#D4AF37]/30 p-4 rounded-2xl shadow-2xl flex items-center gap-4">
        <div className="w-10 h-10 rounded-full bg-[#D4AF37]/20 flex items-center justify-center text-[#D4AF37]">
          <span className="material-icons">notifications_active</span>
        </div>
        <div className="flex-1">
          <p className="text-[9px] font-black text-[#D4AF37] uppercase tracking-widest mb-0.5">Nova Notificação</p>
          <p className="text-white text-xs font-bold leading-tight">{message}</p>
        </div>
        <button onClick={onClose} className="text-white/20 hover:text-white p-2">
          <span className="material-icons text-sm">close</span>
        </button>
      </div>
    </div>
  );
};

// ─── Componente de Callback de Autenticação ───
const AuthCallback: React.FC<{ onComplete: (userId: string, authUser: any) => void, onFail: () => void }> = ({ onComplete, onFail }) => {
  const [logs, setLogs] = useState<string[]>(['[1] Iniciando processamento...']);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const addLog = (msg: string) => {
    console.log(`[AuthCallback] ${msg}`);
    setLogs(prev => [...prev.slice(-6), msg]);
  };

  const isProcessingCallback = React.useRef(false);

  const handleAuth = async () => {
    if (isProcessingCallback.current) return;
    isProcessingCallback.current = true;

    const isNative = Capacitor.isNativePlatform();
    addLog(`Plataforma detectada: ${isNative ? 'Native' : 'Web'}`);

    if (isNative) {
      addLog('Aguardando sincronização nativa via Deep Link...');
      // No Mobile, o App.tsx handleDeepLink cuida disso
      return;
    }

    try {
      addLog('Processando callback WEB...');
      const url = window.location.href;
      addLog(`URL: ${url}`);

      const queryParams = new URLSearchParams(window.location.search);
      const code = queryParams.get('code');

      // 1. Verificar se já existe uma sessão ANTES de tentar trocar o código
      const { data: { session: existingSession } } = await supabase.auth.getSession();
      if (existingSession?.user) {
        addLog('Sessão ativa detectada antes da troca de código.');
        onComplete(existingSession.user.id, existingSession.user);
        return;
      }

      if (code) {
        addLog('Código PKCE encontrado. Trocando por sessão...');
        try {
          const { data, error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            // Se falhar por PKCE verifier mas já tiver sessão, ignoramos o erro
            const { data: { session: retrySession } } = await supabase.auth.getSession();
            if (retrySession?.user) {
              addLog('Erro na troca, mas sessão já está ativa. Prosseguindo...');
              onComplete(retrySession.user.id, retrySession.user);
              return;
            }
            throw error;
          }
          
          if (data?.session?.user) {
            addLog('Troca PKCE concluída com sucesso!');
            onComplete(data.session.user.id, data.session.user);
            return;
          }
        } catch (exchangeError: any) {
          addLog(`Erro na troca de código: ${exchangeError.message}`);
          // Fallback: Verificar se a sessão apareceu mesmo com erro
          const { data: { session: finalSession } } = await supabase.auth.getSession();
          if (finalSession?.user) {
            addLog('Sessão recuperada após erro de troca.');
            onComplete(finalSession.user.id, finalSession.user);
            return;
          }
          throw exchangeError;
        }
      }

      // Loop de aguardo de sessão (fallback)
      addLog('Aguardando sincronização de sessão...');
      for (let i = 0; i < 15; i++) {
        await new Promise(r => setTimeout(r, 400));
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          addLog('Sessão sincronizada!');
          onComplete(session.user.id, session.user);
          return;
        }
      }

      throw new Error('Não foi possível identificar sua sessão. Por favor, tente logar novamente.');
    } catch (err: any) {
      console.error('[AuthCallback] Erro fatal:', err);
      setErrorMsg(err.message || 'Erro ao processar login');
      setTimeout(() => onFail(), 5000);
    }
  };

    useEffect(() => {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
      handleAuth();
    }, []);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#0F0A05] px-8 text-center">
      {!errorMsg ? (
        <div className="w-full max-w-xs">
          <div className="w-12 h-12 border-4 border-[#ECA413]/30 border-t-[#ECA413] rounded-full animate-spin mb-6 mx-auto" />
          <h1 className="text-white font-black italic uppercase tracking-widest text-sm animate-pulse">Finalizando login...</h1>
          <p className="text-white/20 text-[10px] uppercase mt-2">Autenticando com a Arena</p>
        </div>
      ) : (
        <div className="animate-in fade-in zoom-in duration-500">
          <div className="w-20 h-20 bg-red-500/10 rounded-full flex items-center justify-center mb-6 mx-auto">
            <span className="material-icons text-red-500 text-4xl">error_outline</span>
          </div>
          <h2 className="text-[#ECA413] text-xl font-black uppercase tracking-tighter mb-4">Ops! Algo deu errado</h2>
          <p className="text-white/60 text-sm mb-8 leading-relaxed max-w-xs mx-auto">{errorMsg}</p>
          <button onClick={onFail} className="bg-[#ECA413] text-black px-10 py-4 rounded-full font-black text-xs uppercase tracking-[0.2em] shadow-xl active:scale-95 transition-all">VOLTAR E TENTAR NOVAMENTE</button>
        </div>
      )}
    </div>
  );
};

interface ViewRendererProps {
  currentView: View;
  user: User | null;
  selectedEvent: any;
  selectedStore: any;
  selectedResultId: string | null;
  profileUsername: string | null;
  mediaCreationMode: 'FEED' | 'STORY';
  appSettings?: Record<string, any>;
  notificationContext?: EventChangeContext | null;
  onClearNotificationContext?: () => void;
  isSharedGuestLock: boolean;
  onRequireLogin: () => void;
  fetchProfile: (userId: string, authUser?: any) => Promise<void>;
  setCurrentView: (view: View) => void;
  handleLogout: () => Promise<void>;
  setMediaCreationMode: (mode: 'FEED' | 'STORY') => void;
}

const ViewRenderer: React.FC<ViewRendererProps> = ({
  currentView,
  user,
  selectedEvent,
  selectedStore,
  selectedResultId,
  profileUsername,
  mediaCreationMode,
  appSettings,
  notificationContext,
  onClearNotificationContext,
  isSharedGuestLock,
  onRequireLogin,
  fetchProfile,
  setCurrentView,
  handleLogout,
  setMediaCreationMode
}) => {
  if (isModuleHiddenForUser(currentView, appSettings, user)) {
    return <EventsView user={user} onLoginPrompt={() => setCurrentView(View.LOGIN)} />;
  }

  switch (currentView) {
    case View.LOGIN:
      return <LoginView onLogin={(u) => fetchProfile(u.id, u)} onSignUp={() => setCurrentView(View.SIGNUP)} onForgotPassword={() => setCurrentView(View.FORGOT_PASSWORD)} onRecoveryAssisted={() => setCurrentView(View.RECOVERY_ASSISTED)} onTerms={() => setCurrentView(View.TERMS)} />;
    case View.SIGNUP:
      return <SignUpView onBack={() => setCurrentView(View.LOGIN)} onSuccess={(u) => fetchProfile(u.id, u)} />;
    case View.COMPLETE_PROFILE:
      return <CompleteProfileView user={user} onComplete={() => user && fetchProfile(user.id)} onLogout={handleLogout} />;
    case View.SOCIAL:
      return <SocialFeedView user={user} onMediaCreation={(mode) => {
        if (!user) {
          window.dispatchEvent(new CustomEvent('arena_show_login'));
          return;
        }
        setMediaCreationMode(mode);
        setCurrentView(View.MEDIA_CREATION);
      }} />;
    case View.EVENTS:
      return <EventsView user={user} onLoginPrompt={() => setCurrentView(View.LOGIN)} />;
    case View.NEWS:
      return <NewsView user={user} />;
    case View.MERCADO:
      return <MarketplaceView user={user} onViewChange={setCurrentView} selectedStore={selectedStore} />;
    case View.PROFILE:
      return <ProfileView user={user} targetUsername={profileUsername} onLogout={handleLogout} onAdminView={() => setCurrentView(View.ADMIN)} onSettingsView={() => setCurrentView(View.SETTINGS)} onProfileUpdate={() => user && fetchProfile(user.id)} />;
    case View.MEDIA_CREATION:
      return <MediaCreationView user={user} onClose={() => setCurrentView(View.SOCIAL)} onSuccess={() => setCurrentView(View.SOCIAL)} initialMode={mediaCreationMode} />;
    case View.SETTINGS:
      return <SettingsView user={user} onBack={() => setCurrentView(View.PROFILE)} onLogout={handleLogout} onAdminView={() => setCurrentView(View.ADMIN)} onProfileUpdate={() => user && fetchProfile(user.id)} />;
    case View.ADMIN:
      return <AdminView user={user} />;
    case View.ADMIN_USERS:
      return <AdminUsersView user={user} />;
    case View.INTERNAL_ADS:
      return <InternalAdManager user={user} onBack={() => setCurrentView(View.ADMIN)} />;
    case View.AD_CREATION:
      return <MarketplaceView user={user} forceShowWizard={true} onWizardClose={() => setCurrentView(View.MERCADO)} onViewChange={setCurrentView} selectedStore={selectedStore} />;
    case View.TERMS:
      return <EULAView onBack={() => setCurrentView(View.LOGIN)} />;
    case View.FORGOT_PASSWORD:
      return <ForgotPasswordView onBack={() => setCurrentView(View.LOGIN)} />;
    case View.BLOCKED_ACCOUNT:
      return <BlockedAccountView onLogout={handleLogout} />;
    case View.RECOVERY_ASSISTED:
      return <RecoveryAssistedView onBack={() => setCurrentView(View.LOGIN)} />;
    case View.EVENT_DETAILS:
      return (
        <EventDetailView
          event={selectedEvent}
          user={user}
          isSharedGuest={isSharedGuestLock}
          notificationContext={notificationContext}
          onClearNotificationContext={onClearNotificationContext}
          onBack={() => {
            onClearNotificationContext?.();
            if (isSharedGuestLock) {
              onRequireLogin();
              return;
            }
            setCurrentView(View.EVENTS);
          }}
        />
      );
    case View.LEGAL_CONSENT:
      return <LegalConsentView user={user} onAccept={() => fetchProfile(user?.id || '')} />;
    case View.STORE_DETAILS:
      return <StoreDetailView store={selectedStore} user={user} onBack={() => setCurrentView(View.MERCADO)} />;
    case View.RESULT_DETAIL:
      return <ResultDetailView resultId={selectedResultId || ''} user={user} onBack={() => setCurrentView(selectedEvent ? View.EVENT_DETAILS : View.NEWS)} />;
    case View.LEILAO:
      return (
        <React.Suspense fallback={
          <div className="min-h-screen bg-[#0F0A05] flex items-center justify-center">
            <div className="w-12 h-12 border-4 border-[#ECA413]/20 border-t-[#ECA413] rounded-full animate-spin" />
          </div>
        }>
          <AuctionModule user={user} onBack={() => setCurrentView(View.EVENTS)} />
        </React.Suspense>
      );
    case View.AUTH_CALLBACK:
      return <AuthCallback onComplete={(userId, authUser) => fetchProfile(userId, authUser)} onFail={() => setCurrentView(View.LOGIN)} />;
    default:
      if (user) {
        if (!user.profile_completed) return <CompleteProfileView user={user} onComplete={() => fetchProfile(user.id)} onLogout={handleLogout} />;
        return <EventsView user={user} onLoginPrompt={() => setCurrentView(View.LOGIN)} />;
      }
      return <LoginView onLogin={(u) => fetchProfile(u.id, u)} onSignUp={() => setCurrentView(View.SIGNUP)} onForgotPassword={() => setCurrentView(View.FORGOT_PASSWORD)} onRecoveryAssisted={() => setCurrentView(View.RECOVERY_ASSISTED)} onTerms={() => setCurrentView(View.TERMS)} />;
  }
};

const App: React.FC = () => {
  const [currentView, setCurrentView] = useState<View>(View.LOGIN);
  const [navKey, setNavKey] = useState(Date.now());
  const [profileUsername, setProfileUsername] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<any>(null);
  const [selectedStore, setSelectedStore] = useState<any>(null);
  const [selectedResultId, setSelectedResultId] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [mediaCreationMode, setMediaCreationMode] = useState<'FEED' | 'STORY'>('FEED');
  const [initializing, setInitializing] = useState(true);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [debugSplash, setDebugSplash] = useState<boolean>(false);
  const [appSettings, setAppSettings] = useState<Record<string, any>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [isSharedEntry, setIsSharedEntry] = useState(false);
  const [shareModalEvent, setShareModalEvent] = useState<any | null>(null);
  const isFetchingProfile = useRef(false);

  const isProcessingDeepLink = useRef(false);
  const isSharedGuestLock = !user && isSharedEntry;

  useRegisterDevice(user?.id);
  const {
    banner: inAppBanner,
    eventContext,
    openBannerTarget,
    dismissBanner,
    clearEventContext,
  } = useNotificationRouting(user?.id);
  const pushPermission = usePushPermission(user?.id);

  const handleNav = (view: View, { username, eventData, resultId, mode, e }: { username?: string, eventData?: any, resultId?: string, mode?: 'FEED' | 'STORY', e?: any } = {}) => {
    setCurrentView(view);
    setProfileUsername(username || null);
    if (eventData !== undefined) setSelectedEvent(eventData || null);
    setSelectedResultId(resultId || null);
    setMediaCreationMode(mode || 'FEED');
    setNavKey(Date.now());

    // Persistir estado imediatamente para robustez em multitarefa
    if (!isSharedGuestLockRef.current) {
      persistence.save(PersistenceKey.LAST_VIEW, view);
      if (eventData) persistence.save(PersistenceKey.LAST_EVENT, eventData);
      if (e?.detail?.store) persistence.save(PersistenceKey.LAST_STORE, e.detail.store);
    }
  };



  useEffect(() => {
    fetchSettings();

    const handleSettingsUpdated = (e: any) => {
      const detail = e?.detail;
      if (detail?.key) {
        setAppSettings((prev) => ({ ...prev, [detail.key]: detail.value }));
      } else {
        fetchSettings();
      }
    };
    window.addEventListener('arena_settings_updated', handleSettingsUpdated);

    // Realtime subscription for settings
    const channel = supabase
      .channel('app_settings_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, () => {
        fetchSettings();
      })
      .subscribe();

    return () => {
      window.removeEventListener('arena_settings_updated', handleSettingsUpdated);
      supabase.removeChannel(channel);
    };
  }, []);

  const fetchSettings = async () => {
    try {
      const { data } = await supabase.from('app_settings').select('key, value');
      if (data) {
        const settings: Record<string, any> = {};
        data.forEach(s => settings[s.key] = s.value);
        setAppSettings(settings);
      }
    } catch (e) {
      console.warn('Erro ao carregar configurações:', e);
    }
  };
  const currentViewRef = useRef(currentView);
  const userRef = useRef<User | null>(user);
  const isSharedGuestLockRef = useRef(isSharedGuestLock);
  const appSettingsRef = useRef<Record<string, any>>(appSettings);

  useEffect(() => {
    appSettingsRef.current = appSettings;
  }, [appSettings]);
  const isMountedRef = useRef(true);
  // Initialize the consent flag as true by default to avoid blocking existing users
  const hasValidConsentRef = useRef<boolean | null>(true);
  const isInitializedRef = useRef(false);

  // Helper para persistir o perfil localmente (cache para boot rápido)
  const saveCachedProfile = async (profileData: any) => {
    try {
      await Preferences.set({
        key: 'cached_profile_data',
        value: JSON.stringify(profileData)
      });
    } catch (e) {
      console.warn('Erro ao salvar cache de perfil:', e);
    }
  };

  const getCachedProfile = async () => {
    try {
      const { value } = await Preferences.get({ key: 'cached_profile_data' });
      return value ? JSON.parse(value) : null;
    } catch (e) {
      return null;
    }
  };

  const getCachedNavData = async () => {
    try {
      const { value: store } = await Preferences.get({ key: 'arena_last_store' });
      const { value: event } = await Preferences.get({ key: 'arena_last_event' });
      return {
        store: store ? JSON.parse(store) : null,
        event: event ? JSON.parse(event) : null
      };
    } catch (e) {
      return { store: null, event: null };
    }
  };

  useEffect(() => {
    currentViewRef.current = currentView;
  }, [currentView]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    isSharedGuestLockRef.current = isSharedGuestLock;
  }, [isSharedGuestLock]);

  const openSharedEventById = async (sharedId: string): Promise<boolean> => {
    try {
      const { data, error } = await supabase
        .from('events')
        .select('*')
        .eq('id', sharedId)
        .maybeSingle();

      if (error || !data) return false;

      const mapped = {
        ...data,
        imageUrl: data.image_url,
        date: { month: data.date_month, day: data.date_day },
      };

      setSelectedEvent(mapped);
      setIsSharedEntry(true);
      setCurrentView(View.EVENT_DETAILS);
      currentViewRef.current = View.EVENT_DETAILS;
      return true;
    } catch (err) {
      console.error('[App] Erro ao abrir evento compartilhado:', err);
      return false;
    }
  };

  const handleLogout = async () => {
    try {
      // Remove token push do aparelho antes de encerrar sessão
      await unregisterDeviceOnLogout(user?.id);
      // Logout do Supabase (limpa o storage nativo)
      await supabase.auth.signOut();
      

      setUser(null);
      setCurrentView(View.LOGIN);
      hasValidConsentRef.current = false;
      
      // Limpar caches
      await Preferences.remove({ key: 'cached_profile_data' });
      await Preferences.remove({ key: 'vaquejada_auth_session' });
      localStorage.removeItem('arena_last_view');
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  const fetchProfile = async (userId: string, authUser?: any) => {
    if (isFetchingProfile.current) {
      return;
    }
    isFetchingProfile.current = true;
    
    if (!user && initializing && currentViewRef.current !== View.AUTH_CALLBACK) {
      setInitializing(true);
    }
    
    try {
      console.log('[App] Buscando perfil no banco...');
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('*, user_legal_acceptances(*)')
        .eq('id', userId)
        .maybeSingle();

      if (error) throw error;

      if (profile) {
        console.log('[App] Perfil encontrado:', profile.username);
        const mappedUser: User = {
          id: profile.id,
          name: profile.full_name || profile.name || 'Vaqueiro',
          email: profile.email || authUser?.email || '',
          role: profile.role,
          status: profile.status,
          profile_completed: profile.profile_completed,
          username: profile.username || '',
          avatar_url: profile.avatar_url,
          admin_mercado: profile.admin_mercado || false,
          admin_social: profile.admin_social || false,
          admin_eventos: profile.admin_eventos || false,
          admin_noticias: profile.admin_noticias || false,
          isMaster: MASTER_EMAILS.includes(profile.email?.toLowerCase() || ''),
          bio: profile.bio
        } as any;
        
        setUser(mappedUser);
        await saveCachedProfile(mappedUser);

        const lastAcceptance = profile.user_legal_acceptances?.[0];
        const hasValidConsent = !!(lastAcceptance && 
                                 lastAcceptance.terms_version === TERMS_VERSION && 
                                 lastAcceptance.privacy_version === PRIVACY_VERSION);
        
        hasValidConsentRef.current = hasValidConsent;

        if (!profile.profile_completed) {
          setCurrentView(View.COMPLETE_PROFILE);
        } else if (!hasValidConsent) {
          setCurrentView(View.LEGAL_CONSENT);
        } else {
          // Só muda para EVENTS se estivermos vindo de uma tela de "entrada" ou carregamento
          const transitionViews = [View.LOGIN, View.SIGNUP, View.AUTH_CALLBACK, View.COMPLETE_PROFILE, View.LEGAL_CONSENT];
          if (transitionViews.includes(currentViewRef.current)) {
            setCurrentView(View.EVENTS);
          }
        }
      } else if (authUser) {
        console.log('[App] Perfil não existe, criando temporário...');
        const tempUser: User = {
          id: authUser.id,
          name: authUser.user_metadata?.full_name || authUser.user_metadata?.name || 'Vaqueiro',
          email: authUser.email || '',
          role: 'USER',
          status: 'PENDING_PROFILE',
          profile_completed: false,
          username: '',
          isMaster: authUser.email ? MASTER_EMAILS.includes(authUser.email.toLowerCase()) : false
        } as any;
        setUser(tempUser);
        setCurrentView(View.COMPLETE_PROFILE);
      }
    } catch (err: any) {
      console.error('Erro ao carregar perfil do usuário');
      setFatalError(`Erro ao carregar perfil: ${err.message || 'Erro de conexão'}`);
    } finally {
      if (isMountedRef.current) {
        isFetchingProfile.current = false;
        setInitializing(false);
      }
    }
  };

  useEffect(() => {
    isMountedRef.current = true;

    // debug splash handling moved to render layer


    const startup = async () => {
      if (isInitializedRef.current) {
        return;
      }
      
      try {
        
        

        // DETECÇÃO UNIVERSAL DE CALLBACK (Apple/Google)
        const launchUrl = await Promise.race([
          CapApp.getLaunchUrl(),
          new Promise<null>(r => setTimeout(() => r(null), 1000))
        ]);
        const currentUrl = window.location.href;
        const currentPathname = window.location.pathname;
        
        const hasAuthParams = currentUrl.includes('access_token') || 
                            currentUrl.includes('code=') ||
                            currentPathname?.startsWith('/auth/callback') ||
                            launchUrl?.url.includes('auth/callback');

        if (hasAuthParams || launchUrl?.url) {
          const finalUrl = launchUrl?.url || currentUrl;
          if (finalUrl.includes('auth/callback') || finalUrl.includes('code=')) {
            console.log('[App] Startup: Deep Link detectado na inicialização:', finalUrl);
            setCurrentView(View.AUTH_CALLBACK);
            setInitializing(false);
            isInitializedRef.current = true;
            
            // Simular o evento de appUrlOpen para reaproveitar a lógica
            window.dispatchEvent(new CustomEvent('arena_handle_deeplink', { detail: { url: finalUrl } }));
            return;
          }
        }

        const cached = await getCachedProfile();
        if (cached && isMountedRef.current) {
          setUser(cached);
        }

        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        
        if (sessionError) {
          console.error('Erro na sincronização de sessão');
        }

        const sharedEventId =
          extractSharedEventId(launchUrl?.url) ||
          extractSharedEventId(currentPathname) ||
          extractSharedEventId(currentUrl);

        if (sharedEventId) {
          const opened = await openSharedEventById(sharedEventId);
          if (session?.user) {
            await fetchProfile(session.user.id, session.user);
          } else if (!opened) {
            setToast('Evento compartilhado não encontrado.');
            setCurrentView(View.EVENTS);
          }
          setInitializing(false);
          return;
        }
        
        if (session?.user) {
          const { value: lastView } = await Preferences.get({ key: 'arena_last_view' });
          const { store, event } = await getCachedNavData();
          
          if (lastView && ![View.LOGIN, View.SIGNUP, View.COMPLETE_PROFILE].includes(lastView as any)) {
            setCurrentView(lastView as View);
            if (store) setSelectedStore(store);
            if (event) setSelectedEvent(event);
            setInitializing(false);
          }
          
          await fetchProfile(session.user.id, session.user);
        } else {
          // MODO VISITANTE
          setCurrentView(View.EVENTS);
          setInitializing(false);
        }
      } catch (err: any) {
        console.error('Erro crítico na inicialização');
        setFatalError(err.message || 'Erro desconhecido na inicialização');
        setInitializing(false);
      } finally {
        isInitializedRef.current = true;
      }
    };

    const urlOpenListener = CapApp.addListener('appUrlOpen', ({ url }) => handleDeepLink(url));
    
    const customLinkListener = (e: any) => {
      if (e.detail?.url) handleDeepLink(e.detail.url);
    };
    window.addEventListener('arena_handle_deeplink', customLinkListener);

    startup();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!isMountedRef.current) return;
      // Log simplificado sem dados sensíveis
      console.log(`[App] Auth event: ${event}`);

      if (session?.user) {
        if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') {
          fetchProfile(session.user.id, session.user);
        }
      } else if (event === 'SIGNED_OUT') {
        setUser(null);
        setCurrentView(View.LOGIN);
        setInitializing(false);
        hasValidConsentRef.current = false;
        Preferences.remove({ key: 'cached_profile_data' });
      }
    });

    const stateListener = CapApp.addListener('appStateChange', async ({ isActive }) => {
      if (isActive && isMountedRef.current) {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user && userRef.current) {
           console.log('[App] Sessão expirada em background. Deslogando...');
           handleLogout();
        }
      } else if (!isActive && isMountedRef.current) {
        // Persistir view e dados de navegação ao sair para segundo plano
        if (currentViewRef.current) {
          persistence.save('arena_last_view', currentViewRef.current);
        }
      }
    });

    const backButtonListener = CapApp.addListener('backButton', ({ canGoBack }) => {
      if (isSharedGuestLockRef.current && currentViewRef.current === View.EVENT_DETAILS) {
        setShowLoginModal(true);
        return;
      }
      if (canGoBack) {
        window.history.back();
        return;
      }
      if (currentViewRef.current !== View.EVENTS && currentViewRef.current !== View.LOGIN) {
        setCurrentView(View.EVENTS);
        return;
      }
      CapApp.exitApp();
    });

    const handleDeepLink = async (url: string) => {
      const isNative = Capacitor.isNativePlatform();
      console.log(`[DeepLink] Recebido: ${url} (Native: ${isNative})`);

      if (isProcessingDeepLink.current) {
        console.log('[DeepLink] Já está sendo processado, ignorando...');
        return;
      }

      // NO MOBILE, ignoramos URLs que começam com https:// se forem destinadas ao web callback
      if (isNative && url.startsWith('https://')) {
        console.log('[DeepLink] Ignorando URL HTTPS no ambiente nativo.');
        return;
      }

      // NO MOBILE, processamos apenas o nosso esquema nativo
      if (isNative && !url.includes('com.maisvaquejada.app://')) {
        console.log('[DeepLink] URL não pertence ao esquema do app, ignorando.');
        return;
      }

      isProcessingDeepLink.current = true;
      
      try {
        const deepLinkSharedId = extractSharedEventId(url);
        if (deepLinkSharedId) {
          await openSharedEventById(deepLinkSharedId);
          if (isNative) {
            try { await Browser.close(); } catch {}
          }
          setInitializing(false);
          return;
        }

        const processedUrl = url.replace('#', '?');
        console.log(`[DeepLink] Processando URL: ${processedUrl}`);
        
        if (processedUrl.includes('login-callback') || processedUrl.includes('access_token=') || processedUrl.includes('code=')) {
          console.log('[DeepLink] Match detectado. Mudando para AUTH_CALLBACK...');
          setCurrentView(View.AUTH_CALLBACK);
          setInitializing(false);
          
          try {
            await Browser.close();
          } catch (e) {
            console.warn('[DeepLink] Erro ao fechar Browser:', e);
          }
          
          // No iOS, aguardamos um pouco mais para o storage sincronizar
          await new Promise(r => setTimeout(r, Capacitor.getPlatform() === 'ios' ? 1500 : 800));

          // Verificação imediata: Se já houver sessão, não precisamos trocar o código
          const { data: { session: preCheckSession } } = await supabase.auth.getSession();
          if (preCheckSession?.user) {
            console.log('[DeepLink] Sessão já identificada antes da troca. Prosseguindo...');
            await fetchProfile(preCheckSession.user.id, preCheckSession.user);
            return;
          }

          let code = null;
          let accessToken = null;
          let refreshToken = null;
          try {
            const urlObj = new URL(processedUrl);
            code = urlObj.searchParams.get('code');
            accessToken = urlObj.searchParams.get('access_token');
            refreshToken = urlObj.searchParams.get('refresh_token');
          } catch (e) {
            const codeMatch = processedUrl.match(/[?&]code=([^&#]+)/);
            code = codeMatch ? codeMatch[1] : null;
            const tokenMatch = processedUrl.match(/[?&]access_token=([^&#]+)/);
            accessToken = tokenMatch ? tokenMatch[1] : null;
            const refreshMatch = processedUrl.match(/[?&]refresh_token=([^&#]+)/);
            refreshToken = refreshMatch ? refreshMatch[1] : null;
          }

          if (accessToken) {
            console.log('[App] Deep Link: Processando tokens (Implicit Flow)...');
            const { error } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken || ''
            });
            if (error) {
              console.error('[DeepLink] Erro ao definir sessão via token:', error);
              setToast(`Erro de sessão: ${error.message}`);
              setCurrentView(View.LOGIN);
              return;
            }
          } else if (code) {
            console.log('[App] Deep Link: Processando código PKCE...');
            
            let exchangeSuccessful = false;
            let lastError = null;
            
            for (let attempt = 0; attempt < 3; attempt++) {
              try {
                const { error } = await supabase.auth.exchangeCodeForSession(code);
                if (!error) {
                  exchangeSuccessful = true;
                  break;
                }
                lastError = error;
                const { data: { session: checkSession } } = await supabase.auth.getSession();
                if (checkSession?.user) {
                  exchangeSuccessful = true;
                  break;
                }
                await new Promise(r => setTimeout(r, 800)); 
              } catch (err: any) {
                lastError = err;
                await new Promise(r => setTimeout(r, 800));
              }
            }

            if (!exchangeSuccessful) {
               console.error('[DeepLink] Falha total na troca PKCE:', lastError);
               setToast(`Erro de autenticação: ${lastError?.message || 'Falha no login'}`);
               setCurrentView(View.LOGIN);
               return;
            }
          }
          
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.user) {
            await fetchProfile(session.user.id, session.user);
          } else {
            setCurrentView(View.LOGIN);
          }
        }
      } finally {
        isProcessingDeepLink.current = false;
      }
    };


    return () => {
      isMountedRef.current = false;
      subscription.unsubscribe();
      stateListener.then(l => l.remove());
      backButtonListener.then(l => l.remove());
      urlOpenListener.then(l => l.remove());
      window.removeEventListener('arena_handle_deeplink', customLinkListener);
    };

  }, []);

  // Gatilho contextual de permissão push (2ª visita na Home ou 1º favorito) + toast global
  useEffect(() => {
    if (user?.id && user?.profile_completed && currentView === View.EVENTS) {
      void pushPermission.maybePromptFromHome();
    }
  }, [user?.id, user?.profile_completed, currentView]);

  useEffect(() => {
    const onFavPrompt = () => void pushPermission.maybePromptFromFavorite();
    const onGlobalToast = (e: Event) => {
      const msg = (e as CustomEvent<string>).detail;
      if (msg) setToast(msg);
    };
    window.addEventListener('arena_favorites_prompt_push', onFavPrompt);
    window.addEventListener('arena_toast', onGlobalToast);
    return () => {
      window.removeEventListener('arena_favorites_prompt_push', onFavPrompt);
      window.removeEventListener('arena_toast', onGlobalToast);
    };
  }, [pushPermission.maybePromptFromFavorite]);

  // Notificações em Tempo Real (Global) com cleanup adequado por usuário
  useEffect(() => {
    if (!user?.id) return;
    const notifChannel = supabase
      .channel(`app_global_notifications_${user.id}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${user.id}`
      }, (payload) => {
        const notif = payload.new as any;
        const text = getNotifText({
          ...notif,
          actor_username: 'Alguém'
        });
        setToast(text);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(notifChannel);
    };
  }, [user?.id]);

  useEffect(() => {
    const handleShowLogin = () => setShowLoginModal(true);
    const handleShareEvent = (e: any) => {
      if (e.detail?.event) {
        setShareModalEvent(e.detail.event);
      }
    };

    window.addEventListener('arena_show_login', handleShowLogin);
    window.addEventListener('arena_share_event', handleShareEvent);

    const handleNavEvent = (e: any) => {
      const view = e.detail?.view || currentView;
      const username = e.detail?.username ?? null;
      const eventData = e.detail?.event;
      const resultId = e.detail?.resultId ?? null;
      const mode = e.detail?.mode ?? 'FEED';

      const allowedWhenSharedGuest = [
        View.EVENT_DETAILS,
        View.LOGIN,
        View.SIGNUP,
        View.FORGOT_PASSWORD,
        View.RECOVERY_ASSISTED,
        View.TERMS,
        View.AUTH_CALLBACK
      ];

      if (isSharedGuestLockRef.current && !allowedWhenSharedGuest.includes(view)) {
        setShowLoginModal(true);
        return;
      }

      const publicViews = [
        View.EVENTS, 
        View.NEWS, 
        View.MERCADO, 
        View.EVENT_DETAILS, 
        View.STORE_DETAILS, 
        View.RESULT_DETAIL,
        View.LOGIN,
        View.SIGNUP,
        View.FORGOT_PASSWORD,
        View.RECOVERY_ASSISTED,
        View.TERMS,
        View.AUTH_CALLBACK
      ];

      if (!user && !publicViews.includes(view)) {
        setShowLoginModal(true);
        return;
      }

      // Bloqueia módulos ocultados nos bastidores para usuários não-master
      if (isModuleHiddenForUser(view, appSettingsRef.current, userRef.current)) {
        setToast('Módulo temporariamente oculto para ajustes.');
        return;
      }

      // NOVO: Bloqueio agressivo de navegação se não houver aceite legal
      if (user && hasValidConsentRef.current === false && ![View.LOGIN, View.SIGNUP, View.LEGAL_CONSENT].includes(view)) {
        setCurrentView(View.LEGAL_CONSENT);
        return;
      }

      // Chama a função centralizada de navegação com persistência
      handleNav(view, { username, eventData, resultId, mode, e });
      
      try {
        const stateObj = { view, username, event: eventData ?? selectedEvent, store: e.detail?.store ?? null, resultId };
        if (username) window.history.pushState(stateObj, '', `/perfil/${username}`);
        else if (view === View.PROFILE) window.history.pushState(stateObj, '', `/perfil`);
        else if (view === View.SOCIAL) window.history.pushState(stateObj, '', `/arena`);
        else if (view === View.EVENT_DETAILS) window.history.pushState(stateObj, '', (eventData?.id || selectedEvent?.id) ? `/v/${eventData?.id || selectedEvent?.id}` : `/evento`);
        else if (view === View.EVENTS) window.history.pushState(stateObj, '', `/`);
        else if (view === View.NEWS) window.history.pushState(stateObj, '', `/noticias`);
        else if (view === View.MERCADO) window.history.pushState(stateObj, '', `/mercado`);
        else window.history.pushState(stateObj, '', window.location.pathname);
      } catch (err) {}
    };

    window.addEventListener('arena_navigate', handleNavEvent);

    const handlePopState = (e: PopStateEvent) => {
      if (e.state?.view) {
        const allowedWhenSharedGuest = [
          View.EVENT_DETAILS,
          View.LOGIN,
          View.SIGNUP,
          View.FORGOT_PASSWORD,
          View.RECOVERY_ASSISTED,
          View.TERMS,
          View.AUTH_CALLBACK
        ];
        if (isSharedGuestLockRef.current && !allowedWhenSharedGuest.includes(e.state.view)) {
          setCurrentView(View.EVENT_DETAILS);
          setShowLoginModal(true);
          return;
        }
        setCurrentView(e.state.view);
        setProfileUsername(e.state.username ?? null);
        if (e.state.event !== undefined) setSelectedEvent(e.state.event ?? null);
        if (e.state.store !== undefined) setSelectedStore(e.state.store);
        setSelectedResultId(e.state.resultId ?? null);
        setNavKey(Date.now());
      } else if (isSharedGuestLockRef.current) {
        setCurrentView(View.EVENT_DETAILS);
        setShowLoginModal(true);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('arena_show_login', handleShowLogin);
      window.removeEventListener('arena_share_event', handleShareEvent);
      window.removeEventListener('arena_navigate', handleNavEvent);
      window.removeEventListener('popstate', handlePopState);
    };
  }, [user, currentView, selectedEvent]);

  // ViewRenderer agora é um componente de módulo (definido acima do App)
  // Passamos as props necessárias para evitar remontagem a cada render

  const showNavbar = ![
    View.LOGIN, 
    View.SIGNUP, 
    View.FORGOT_PASSWORD, 
    View.COMPLETE_PROFILE, 
    View.BLOCKED_ACCOUNT, 
    View.RECOVERY_ASSISTED, 
    View.AD_CREATION, 
    View.LEGAL_CONSENT,
    View.AUTH_CALLBACK
  ].includes(currentView);

  if (debugSplash) {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#0F0A05', color: 'white' }}>
      <div style={{ textAlign: 'center' }}>
        <h1 style={{ fontSize: '24px', fontWeight: 'bold', marginBottom: '20px' }}>App iniciou com sucesso</h1>
        <button
          onClick={() => setDebugSplash(false)}
          style={{ padding: '10px 20px', backgroundColor: '#ECA413', color: 'black', borderRadius: '20px', fontWeight: 'bold', border: 'none' }}
        >
          Continuar
        </button>
      </div>
    </div>
  );
}

if (initializing) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#0F0A05' }}>
        <div style={{ color: 'white', textAlign: 'center' }}>
           <div style={{ width: '40px', height: '40px', border: '4px solid rgba(236,164,19,0.2)', borderTop: '4px solid #ECA413', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto 20px' }} />
           <h2 style={{ fontWeight: 'bold', color: '#ECA413' }}>CARREGANDO...</h2>
           <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
        </div>
      </div>
    );
  }

  if (fatalError) {
    return (
      <div className="min-h-screen bg-[#0F0A05] flex flex-col items-center justify-center p-8 text-center">
        <div className="w-20 h-20 bg-red-500/10 rounded-full flex items-center justify-center mb-6">
          <span className="material-icons text-red-500 text-4xl">error_outline</span>
        </div>
        <h1 className="text-[#ECA413] text-xl font-black uppercase tracking-widest mb-4">Erro de Inicialização</h1>
        <p className="text-white/60 text-sm mb-8 leading-relaxed">
          Ocorreu um problema ao iniciar o +Vaquejada. Isso pode ser devido a uma conexão instável ou erro de configuração.
        </p>
        <div className="bg-white/5 border border-white/10 rounded-2xl p-4 mb-8 w-full max-w-sm">
          <p className="text-red-400 text-[10px] font-mono break-all">{fatalError}</p>
        </div>
        <button 
          onClick={() => window.location.reload()}
          className="bg-[#ECA413] text-black px-8 py-3 rounded-full font-black text-xs uppercase tracking-widest active:scale-95 transition-all"
        >
          Tentar Novamente
        </button>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <CallProvider userId={user?.id}>
        <div className="h-[100dvh] w-screen flex flex-col bg-background-dark overflow-hidden">
          <UpdateManager />
          <div className="flex-1 relative flex flex-col overflow-hidden">
            {/* Mobile-style Frame for Web */}
            <div 
              className="flex-1 w-full max-w-md mx-auto relative flex flex-col bg-[#0F0A05] shadow-2xl overflow-hidden lg:h-[90vh] lg:flex-none lg:my-auto lg:rounded-[40px] lg:border lg:border-white/5"
            >
              <ErrorBoundary>
                <ViewRenderer 
                  currentView={currentView}
                  user={user}
                  selectedEvent={selectedEvent}
                  selectedStore={selectedStore}
                  selectedResultId={selectedResultId}
                  profileUsername={profileUsername}
                  mediaCreationMode={mediaCreationMode}
                  appSettings={appSettings}
                  notificationContext={eventContext}
                  onClearNotificationContext={clearEventContext}
                  isSharedGuestLock={isSharedGuestLock}
                  onRequireLogin={() => setShowLoginModal(true)}
                  fetchProfile={fetchProfile}
                  setCurrentView={setCurrentView}
                  handleLogout={handleLogout}
                  setMediaCreationMode={setMediaCreationMode}
                />
              </ErrorBoundary>
            </div>

            {currentView !== View.LOGIN && currentView !== View.SIGNUP && currentView !== View.AUTH_CALLBACK && (
              <div className="max-w-md mx-auto w-full">
                <Navbar currentView={currentView} user={user} appSettings={appSettings} isSharedGuestLock={isSharedGuestLock} />
              </div>
            )}
          </div>
          <CallBar />
          <CallScreen />
          <InAppBanner
            banner={inAppBanner}
            onOpen={() => void openBannerTarget()}
            onDismiss={dismissBanner}
          />
          <PermissionExplainerModal
            isOpen={pushPermission.explainerOpen}
            origin={pushPermission.explainerOrigin}
            status={pushPermission.status}
            requesting={pushPermission.requesting}
            onAllow={() => void pushPermission.confirmAllow()}
            onDismiss={() => void pushPermission.dismissExplainer()}
            onOpenSettings={pushPermission.openSettings}
          />
          
          <ShareEventModal
            event={shareModalEvent}
            onClose={() => setShareModalEvent(null)}
          />
          <LoginRequiredModal 
            isOpen={showLoginModal} 
            onClose={() => setShowLoginModal(false)}
            isSharedLock={isSharedGuestLock}
          />
          {toast && <GlobalToast message={toast} onClose={() => setToast(null)} />}
        </div>
      </CallProvider>
    </ErrorBoundary>
  );
};



export default App;
