import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('BUG-008: modules/share, social/components/StoryBar e novos módulos features/stories + features/feed-post existem', () => {
  assert.equal(fs.existsSync(path.join(root, 'modules/share/index.ts')), true);
  assert.equal(fs.existsSync(path.join(root, 'modules/share/share-vaquejada.ts')), true);
  assert.equal(fs.existsSync(path.join(root, 'social/components/StoryBar.tsx')), true);
  assert.equal(fs.existsSync(path.join(root, 'social/components/StoryViewer.tsx')), true);
  assert.equal(fs.existsSync(path.join(root, 'features/stories/index.ts')), true);
  assert.equal(fs.existsSync(path.join(root, 'features/feed-post/index.ts')), true);
  assert.equal(fs.existsSync(path.join(root, 'views/MediaCreationView.tsx')), false);

  const appTsx = read('App.tsx');
  assert.doesNotMatch(appTsx, /MediaCreationView/);
});

test('BUG-009: ResultDetailView recebe user via props e App.tsx repassa user', () => {
  const resultView = read('views/ResultDetailView.tsx');
  assert.match(resultView, /user\?:\s*User \| null/);
  assert.match(resultView, /user = null/);
  assert.match(resultView, /<GuestCTA user=\{user\} \/>/);

  const appTsx = read('App.tsx');
  assert.match(appTsx, /<ResultDetailView resultId=\{selectedResultId \|\| ''\} user=\{user\}/);
});

test('BUG-010: SettingsView importa PushPermissionManager antes de utilizá-lo', () => {
  const settings = read('views/SettingsView.tsx');
  assert.match(settings, /import \{ PushPermissionManager \} from '\.\.\/lib\/push\/PushPermissionManager'/);
  assert.match(settings, /PushPermissionManager\.requestPermission\(user\.id\)/);
});

test('BUG-011: módulos Story/Post e Edge Functions usam bucket vaquejadas (50 MB) e URL assinada gerada no servidor', () => {
  const mediaVal = read('supabase/functions/_shared/mediaValidation.ts');
  assert.match(mediaVal, /export const VAQUEJADAS_BUCKET = 'vaquejadas'/);
  assert.match(mediaVal, /50 \* 1024 \* 1024/);

  const mediaUploadFn = read('supabase/functions/media-upload/index.ts');
  assert.match(mediaUploadFn, /createSignedUploadUrl/);
  assert.match(mediaUploadFn, /getPublicUrl/);
  assert.doesNotMatch(mediaUploadFn, /publicURL/);
});

test('BUG-012: SettingsView upload de avatar usa bucket vaquejadas, compressImage, ArrayBuffer e cache-buster', () => {
  const settings = read('views/SettingsView.tsx');
  assert.doesNotMatch(settings, /\.from\('avatars'\)/);
  assert.match(settings, /\.from\('vaquejadas'\)/);
  assert.match(settings, /compressImage/);
  assert.match(settings, /arrayBuffer\(\)/);
  assert.match(settings, /\?t=\$\{Date\.now\(\)\}/);
});

test('BUG-013: EventModal, PostCard e StoryViewers não mascaram erros de imagem com via.placeholder.com', () => {
  const eventModal = read('components/EventModal.tsx');
  const storyViewerAd = read('social/components/StoryViewer.tsx');
  const storyViewerV2 = read('features/stories/components/StoryViewer.tsx');
  const postCard = read('social/components/PostCard.tsx');
  assert.doesNotMatch(eventModal, /via\.placeholder\.com/);
  assert.doesNotMatch(storyViewerAd, /via\.placeholder\.com/);
  assert.doesNotMatch(storyViewerV2, /via\.placeholder\.com/);
  assert.doesNotMatch(postCard, /via\.placeholder\.com/);
  assert.match(eventModal, /imgError/);
  assert.match(postCard, /imgError/);
});

test('BUG-014: StoryViewer mantém stopPropagation no footer para não fechar/avançar story ao digitar', () => {
  const storyViewer = read('social/components/StoryViewer.tsx');
  assert.match(storyViewer, /Story Footer[\s\S]*?onClick=\{\(e\) => e\.stopPropagation\(\)\}/);
});

test('BUG-015: App.tsx limpa canal Realtime, usa userRef, restaura estado no popstate e trata backButton Android', () => {
  const appTsx = read('App.tsx');
  assert.match(appTsx, /userRef\.current = user/);
  assert.match(appTsx, /supabase\.removeChannel\(notifChannel\)/);
  assert.match(appTsx, /CapApp\.addListener\('backButton'/);
  assert.match(appTsx, /setSelectedEvent\(e\.state\.event \?\? null\)/);
});

test('BUG-016: Navbar usa requestAnimationFrame e PullToRefresh permite scroll no desktop', () => {
  const navbar = read('components/Navbar.tsx');
  const ptr = read('components/PullToRefresh.tsx');
  assert.match(navbar, /requestAnimationFrame/);
  assert.doesNotMatch(navbar, /window\.addEventListener\('touchmove', handleScroll/);
  assert.match(ptr, /if \(!isTouch\) \{\s*return \(\s*<div className=\{`w-full flex-1 overflow-y-auto min-h-0/);
});

test('BUG-017: MarketView reporta erros de upload e CreateAuctionFlow revoga ObjectURLs', () => {
  const market = read('views/MarketView.tsx');
  const auctionFlow = read('AuctionModule/components/CreateAuctionFlow.tsx');
  assert.match(market, /failedFiles\.push/);
  assert.match(auctionFlow, /URL\.revokeObjectURL/);
});

test('BUG-018: LoginView e SignUpView passam redirectURI obrigatório no SignInWithApple.authorize', () => {
  const login = read('views/LoginView.tsx');
  const signup = read('views/SignUpView.tsx');
  assert.match(login, /SignInWithApple\.authorize\(\{[\s\S]*?redirectURI:/);
  assert.match(signup, /SignInWithApple\.authorize\(\{[\s\S]*?redirectURI:/);
});

test('BUG-019: fallback do Supabase em lib/supabase.ts implementa removeChannel e removeAllChannels', () => {
  const supa = read('lib/supabase.ts');
  assert.match(supa, /removeChannel:\s*async\s*\(\)\s*=>/);
  assert.match(supa, /removeAllChannels:\s*async\s*\(\)\s*=>/);
  assert.match(supa, /unsubscribe:\s*async\s*\(\)\s*=>/);
});

test('BUG-020: EventsView e AdminView exibem eventos passados acinzentados, abas por ano e ocultação para Admin Master', () => {
  const eventUtils = read('lib/eventUtils.ts');
  assert.match(eventUtils, /export function getEventYear/);
  assert.match(eventUtils, /export function isEventPast/);
  assert.match(eventUtils, /export function getAvailableEventYears/);
  assert.match(eventUtils, /export function getDefaultSelectedYear/);

  const eventsView = read('views/EventsView.tsx');
  assert.match(eventsView, /isEventPast\(event\)/);
  assert.match(eventsView, /JÁ PASSOU/);
  assert.match(eventsView, /OCULTO/);
  assert.match(eventsView, /toggleHideEvent/);
  assert.match(eventsView, /toggleHideYear/);
  assert.match(eventsView, /if \(!isAdminMaster\)\s*\{\s*eventsQuery = eventsQuery\.eq\('is_paused', false\);\s*\}/);

  const adminView = read('views/AdminView.tsx');
  assert.match(adminView, /toggleHideEvent\(ev\.id, isHiddenEv\)/);
  assert.match(adminView, /OCULTO/);
});

test('BUG-021: compartilhamento profissional +Vaquejada sem capacitor://localhost e trava de visitante em /v/:id', () => {
  const viteCfg = read('vite.config.ts');
  assert.doesNotMatch(viteCfg, /external:\s*\[['"]@capacitor\/share['"]\]/);

  const shareUtil = read('modules/share/share-vaquejada.ts');
  assert.match(shareUtil, /import \{ Share \} from '@capacitor\/share'/);
  assert.match(shareUtil, /https:\/\/mais-vaquejada\.vercel\.app/);
  assert.match(shareUtil, /\+Vaquejada/);
  assert.doesNotMatch(shareUtil, /window\.alert|alert\(/);

  const shareModal = read('components/ShareEventModal.tsx');
  assert.match(shareModal, /WhatsApp/);
  assert.match(shareModal, /Instagram/);
  assert.match(shareModal, /TikTok/);
  assert.match(shareModal, /Compartilhar com qualquer app/);

  const appTsx = read('App.tsx');
  assert.match(appTsx, /extractSharedEventId/);
  assert.match(appTsx, /isSharedGuestLock/);
  assert.match(appTsx, /window\.addEventListener\('arena_show_login'/);
  assert.match(appTsx, /window\.addEventListener\('arena_share_event'/);
  assert.match(appTsx, /<ShareEventModal/);

  const loginModal = read('components/LoginRequiredModal.tsx');
  assert.match(loginModal, /isSharedLock/);
});

test('BUG-022: módulos reconstruídos features/stories, features/feed-post e shared/media ligados sem useToast ilegal no StoryBar', () => {
  const storyBar = read('social/components/StoryBar.tsx');
  assert.doesNotMatch(storyBar, /useToast\(/);
  assert.doesNotMatch(storyBar, /captureAndPostStory/);
  assert.match(storyBar, /import \{ StoryGroup, StoryRing \} from '\.\.\/\.\.\/features\/stories'/);

  const feedScreen = read('social/screens/SocialFeedScreen.tsx');
  assert.match(feedScreen, /StoryCamera/);
  assert.match(feedScreen, /StoryViewer as FeatureStoryViewer/);
  assert.match(feedScreen, /PostComposer/);
  assert.match(feedScreen, /UploadProgress/);
  assert.match(feedScreen, /handleOpenStoryFlow/);
  assert.match(feedScreen, /handleOpenFeedPostFlow/);

  const manifest = read('android/app/src/main/AndroidManifest.xml');
  assert.match(manifest, /android\.permission\.READ_MEDIA_IMAGES/);
  assert.match(manifest, /android\.permission\.READ_EXTERNAL_STORAGE/);

  assert.equal(fs.existsSync(path.join(root, 'features/stories/index.ts')), true);
  assert.equal(fs.existsSync(path.join(root, 'features/feed-post/index.ts')), true);
  assert.equal(fs.existsSync(path.join(root, 'shared/permissions/index.ts')), true);
  assert.equal(fs.existsSync(path.join(root, 'shared/media/index.ts')), true);
  assert.equal(fs.existsSync(path.join(root, 'supabase/migrations/20261215_01_stories_feed_v2_schema.sql')), true);
  assert.equal(fs.existsSync(path.join(root, 'supabase/migrations/20261215_02_stories_cleanup_cron.sql')), true);
});

test('BUG-023: editor compartilhado shared/media integrado ao Story e Feed com filtros, texto, localização e remoção EXIF', () => {
  assert.equal(fs.existsSync(path.join(root, 'shared/media/MediaEditor.tsx')), true);

  const constants = read('shared/media/constants.ts');
  for (const name of ['Normal', 'Vívido', 'P\\&B', 'Sépia', 'Quente', 'Frio', 'Contraste']) {
    assert.match(constants, new RegExp(name));
  }

  const storyEditor = read('features/stories/components/StoryEditor.tsx');
  assert.match(storyEditor, /<MediaEditor/);
  assert.match(storyEditor, /mode="story"/);

  const postEditor = read('features/feed-post/components/PostEditor.tsx');
  assert.match(postEditor, /<MediaEditor/);
  assert.match(postEditor, /mode="feed"/);

  const perms = read('shared/media/permissions.ts');
  assert.match(perms, /'location'/);
  assert.match(perms, /Geolocation/);

  const twCfg = read('tailwind.config.js');
  assert.match(twCfg, /\.\/features\/\*\*\//);
  assert.match(twCfg, /\.\/shared\/\*\*\//);
});

test('iOS Info.plist mantém todas as 6 chaves de privacidade obrigatórias (AGENTS.md)', () => {
  const plist = read('ios/App/App/Info.plist');
  for (const key of [
    'NSMicrophoneUsageDescription',
    'NSCameraUsageDescription',
    'NSPhotoLibraryUsageDescription',
    'NSPhotoLibraryAddUsageDescription',
    'NSLocationWhenInUseUsageDescription',
    'NSLocationAlwaysAndWhenInUseUsageDescription',
  ]) {
    assert.match(plist, new RegExp(key));
  }
});

test('BUG-024: iOS adota ciclo de vida UIScene (SceneDelegate + UIApplicationSceneManifest + pbxproj) para Xcode 27+', () => {
  const sceneDelegate = read('ios/App/App/SceneDelegate.swift');
  assert.match(sceneDelegate, /class SceneDelegate: UIResponder, UIWindowSceneDelegate/);
  assert.match(sceneDelegate, /ApplicationDelegateProxy\.shared/);

  const plist = read('ios/App/App/Info.plist');
  assert.match(plist, /<key>UIApplicationSceneManifest<\/key>/);
  assert.match(plist, /\$\(PRODUCT_MODULE_NAME\)\.SceneDelegate/);
  assert.match(plist, /<key>UISceneStoryboardFile<\/key>/);

  const pbxproj = read('ios/App/App.xcodeproj/project.pbxproj');
  assert.match(pbxproj, /SceneDelegate\.swift in Sources/);
  assert.match(pbxproj, /path = SceneDelegate\.swift;/);
});

test('BUG-025: safe-area iOS ajustada e chaves de visibilidade de módulos exclusivas do Admin Master', async () => {
  const appTsx = read('App.tsx');
  assert.doesNotMatch(appTsx, /style=\{\{\s*paddingBottom:\s*'env\(safe-area-inset-bottom\)'\s*\}\}/);
  assert.match(appTsx, /isModuleHiddenForUser/);

  const detail = read('views/EventDetailView.tsx');
  assert.match(detail, /pt-\[env\(safe-area-inset-top,0px\)\]/);

  const eventsView = read('views/EventsView.tsx');
  assert.match(eventsView, /env\(safe-area-inset-top/);

  const adminView = read('views/AdminView.tsx');
  assert.match(adminView, /Visibilidade de Módulos/);
  assert.match(adminView, /market_module_hidden/);
  assert.match(adminView, /auction_module_hidden/);
  assert.match(adminView, /news_module_hidden/);

  const navbar = read('components/Navbar.tsx');
  assert.match(navbar, /isModuleHiddenForUser\(View\.MERCADO/);
  assert.match(navbar, /isModuleHiddenForUser\(View\.LEILAO/);
  assert.match(navbar, /isModuleHiddenForUser\(View\.NEWS/);

  const eventUtils = read('lib/eventUtils.ts');
  assert.match(eventUtils, /export function isModuleHiddenForUser/);
  assert.match(eventUtils, /if \(isAdminMasterUser\(user\)\) return false/);
  assert.match(eventUtils, /market_module_hidden/);
  assert.match(eventUtils, /auction_module_hidden/);
  assert.match(eventUtils, /news_module_hidden/);
});

test('BUG-026: módulos isolados features/notifications, features/favorites, backend seguro e Info.plist UIBackgroundModes', () => {
  assert.equal(fs.existsSync(path.join(root, 'features/notifications/index.ts')), true);
  assert.equal(fs.existsSync(path.join(root, 'features/favorites/index.ts')), true);
  assert.equal(fs.existsSync(path.join(root, 'supabase/migrations/20261211_01_tables_rls_notifications_favorites.sql')), true);
  assert.equal(fs.existsSync(path.join(root, 'supabase/migrations/20261211_02_triggers_notifications_favorites.sql')), true);
  assert.equal(fs.existsSync(path.join(root, 'supabase/migrations/20261211_03_cron_scheduled_notifications.sql')), true);
  assert.equal(fs.existsSync(path.join(root, 'supabase/functions/notify-new-vaquejada/index.ts')), true);
  assert.equal(fs.existsSync(path.join(root, 'supabase/functions/resend-vaquejada-notification/index.ts')), true);
  assert.equal(fs.existsSync(path.join(root, 'supabase/functions/notify-vaquejada-change/index.ts')), true);
  assert.equal(fs.existsSync(path.join(root, 'supabase/functions/process-scheduled-notifications/index.ts')), true);
  assert.equal(fs.existsSync(path.join(root, 'supabase/functions/track-notification-open/index.ts')), true);

  const notifyFn = read('supabase/functions/notify-new-vaquejada/index.ts');
  assert.match(notifyFn, /testMode/);
  assert.match(notifyFn, /\[TESTE\]/);

  const plist = read('ios/App/App/Info.plist');
  assert.match(plist, /<key>UIBackgroundModes<\/key>/);
  assert.match(plist, /<string>remote-notification<\/string>/);

  const adminView = read('views/AdminView.tsx');
  assert.match(adminView, /<NotifyToggle/);
  assert.match(adminView, /<ConfirmSendModal/);
  assert.match(adminView, /<ConfirmChangeNotifyModal/);
  assert.match(adminView, /Reenviar notificação/);

  const appTsx = read('App.tsx');
  assert.match(appTsx, /unregisterDeviceOnLogout/);
  assert.match(appTsx, /useNotificationRouting/);
  assert.match(appTsx, /<InAppBanner/);
  assert.match(appTsx, /<PermissionExplainerModal/);

  const eventsView = read('views/EventsView.tsx');
  assert.match(eventsView, /Meus favoritos/);
  assert.match(eventsView, /<FavoriteButton/);

  const detailView = read('views/EventDetailView.tsx');
  assert.match(detailView, /<FavoriteButton/);
  assert.match(detailView, /<EventChangedHighlight/);

  const settingsView = read('views/SettingsView.tsx');
  assert.match(settingsView, /<NotificationSettingsScreen/);

  const privacy = read('privacy-policy.html');
  assert.match(privacy, /Notificações Push e Favoritos/);
});
