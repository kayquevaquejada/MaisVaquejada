# QUALITY_BASELINE — Padrão Mínimo de Qualidade (+Vaquejada)

Este documento define o padrão mínimo de qualidade, arquitetura real, integrações e testes obrigatórios do aplicativo **MaisVaquejada** para prevenir regressões.

---

## 1. Arquitetura Real do Projeto

- **Entrada Web / Capacitor:** `index.html` → `index.tsx` → `App.tsx`
- **Telas (`views/`):** `EventsView`, `EventDetailView`, `SocialFeedView`, `MediaCreationView`, `MarketView`, `NewsView`, `ProfileView`, `StoreDetailView`, `ResultDetailView`, `SettingsView`, `AdminView`, `AdminUsersView`, `LoginView`, `SignUpView`, `CompleteProfileView`, `LegalConsentView`, `ForgotPasswordView`, `RecoveryAssistedView`, `BlockedAccountView`, `EULAView`
- **Módulo Social (`social/`):** `SocialFeedScreen`, `InternalAdManager`, `StoryBar`, `StoryViewer`, `PostCard`, `SponsoredFeedCard`, `CommentSheet`, `ShareSheet`, `DMInbox`, `ChatThread`, `NotificationsPanel`, `SocialService`, `useFeed`, `useMediaUpload`
- **Módulo de Leilão (`AuctionModule/`):** carregado via `React.lazy` em `App.tsx`
- **Utilitários (`lib/` e `modules/`):** `lib/supabase.ts`, `lib/imageUtils.ts`, `lib/persistence.ts`, `lib/push/*`, `modules/share/share-vaquejada.ts`

---

## 2. Regras de Funcionamento e Comportamentos Esperados

### Imagens e Supabase Storage
- **Bucket centralizado:** Todo upload de mídia (posts, stories, avatares, eventos, mercado, leilões) deve usar o bucket **`vaquejadas`** (exceto documentos privados de vendedores do leilão em `auction-seller-documents` com URLs assinadas).
- **API Supabase v2:** `getPublicUrl` retorna `{ data: { publicUrl } }` (nunca `publicURL`).
- **Atualização após upload:** Avatares sobrescritos (`upsert: true`) devem usar `cacheControl: '0'` e cache-buster `?t=${Date.now()}`.
- **WebView Capacitor:** Uploads de imagem devem ser comprimidos via `compressImage` (`lib/imageUtils.ts`) e convertidos em `ArrayBuffer` antes de enviar ao Storage.
- **Tratamento de erro de imagem:** Nunca mascarar erros com URLs de placeholder externas (`via.placeholder.com`). Sempre logar a URL que falhou com `console.error` e exibir um estado visual limpo de "Mídia/Cartaz indisponível".

### Navegação e Abas
- A navegação é centralizada pelo evento `arena_navigate` em `App.tsx` + `components/Navbar.tsx` + `window.history.pushState`/`popstate`.
- Rotas privadas (`SOCIAL`, `PROFILE`, `SETTINGS`, `MEDIA_CREATION`) exigem usuário autenticado e abrem `LoginRequiredModal` para visitantes.
- O botão voltar físico do Android (`CapApp.addListener('backButton')`) deve navegar pelo histórico ou retornar para `View.EVENTS` antes de encerrar o app.

### Scroll e Performance
- `App.tsx` usa frame `h-[100dvh] overflow-hidden`; cada view deve possuir container rolável próprio (`flex-1 overflow-y-auto min-h-0`).
- `PullToRefresh` deve manter `overflow-y-auto flex-1 min-h-0` também no desktop web.
- `Navbar` deve usar `requestAnimationFrame` no evento `scroll` em fase de captura (sem `touchmove` síncrono causando reflow).
- Previews locais com `URL.createObjectURL` devem ser memoizados e revogados com `URL.revokeObjectURL` no cleanup.

### iOS / Android / Capacitor (Consulte também `AGENTS.md`)
- Manter `xcode: latest` no `codemagic.yaml` (não alterar para `"27.0"` sem adoção de `UIScene`).
- Manter as 6 chaves `NS*UsageDescription` em `ios/App/App/Info.plist`.
- Manter `export CAPACITOR_HOME=$(pwd)/.capacitor` antes de `npx cap sync ios`.

---

## 3. Testes Obrigatórios Antes de Qualquer Alteração ou Push

1. **Build de produção:** `npm run build` (deve concluir sem erros de resolução de módulos ou Rollup).
2. **Suíte de regressão:** `npm test` (`node --test tests/*.test.mjs`, todos os testes devem passar).
3. **Verificação TypeScript do app:** `npx tsc --noEmit` sem novos erros nos arquivos do app (`App.tsx`, `views/`, `components/`, `social/`, `lib/`, `modules/`, `AuctionModule/`).
4. **Atualização de Memória:** Qualquer bug encontrado ou corrigido deve ser registrado em `docs/BUG_LEDGER.md`.
