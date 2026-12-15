# Roteiro de Testes Manuais — Módulos Story (24h) e Post no Feed (+VAQUEJADA)

> Guia passo a passo para validação em **aparelho físico iOS (iPhone)** e **aparelho físico Android** antes de liberar para produção.

---

## 0. Pré-requisitos (antes de testar no aparelho)

1. Aplicar as migrations no Supabase SQL Editor (nesta ordem):
   - `supabase/migrations/20261215_01_stories_feed_v2_schema.sql`
   - Garantir `pg_cron`, `pg_net` e `app.cron_secret` (igual à secret `CRON_SECRET`)
   - `supabase/migrations/20261215_02_stories_cleanup_cron.sql`
2. Fazer deploy das 4 Edge Functions:
   - `media-upload`
   - `stories-manage`
   - `feed-posts-manage`
   - `stories-cleanup` (com `--no-verify-jwt`)
3. Compilar e sincronizar o app nativo (sem simulador para câmera):
   - `npm run build`
   - `export CAPACITOR_HOME=$(pwd)/.capacitor && npx cap sync ios` (ou `android`)
4. Ter **2 contas** de teste logadas (Conta A e Conta B em aparelhos/sessões separadas) e preparar na galeria do aparelho:
   - 1 foto retrato + 1 foto paisagem (com EXIF)
   - 1 vídeo curto (`~8 s`)
   - 1 vídeo médio (`~22 s`, para testar bloqueio no Story e aprovação no Feed)
   - 1 vídeo longo (`> 65 s`, para testar bloqueio no Feed)
   - 1 vídeo/arquivo pesado (`> 50 MB`, se disponível)

---

## 1. Módulo STORY (botão `+` laranja sobre "Meu Status")

### 1.1 Permissões
- [ ] **1ª abertura (Conta A):** Ao tocar no `+` laranja em "Meu Status", exibe primeiro a tela explicativa *"Para postar no seu status precisamos acessar a câmera e o microfone"* e só dispara o popup nativo do iOS/Android ao tocar em **"Permitir"**.
- [ ] **2ª abertura:** Fechar a câmera e tocar novamente no `+` → deve abrir a câmera **direto**, sem exibir explicação novamente.
- [ ] **Negar microfone (apenas áudio):** Negar microfone e permitir câmera → câmera abre com aviso discreto informando que fotos funcionam normalmente e vídeos ficarão sem som.
- [ ] **Negar câmera / Restrito:** Em um aparelho sem permissão de câmera, tocar no `+` → exibe aviso claro + botão **"Abrir configurações"** levando às configurações do app no sistema.

### 1.2 Câmera interna e galeria do Story
- [ ] **Foto rápida:** Toque curto no botão central → feedback tátil leve (vibração no Android), captura e abre o Editor.
- [ ] **Vídeo segurando (15s):** Segurar o botão central → anel laranja preenche ao redor, contador marca `00:00 / 00:15`, para automaticamente aos **15 segundos** e abre o Editor.
- [ ] **Alternar câmeras:** Botão de inverter alterna frontal ↔ traseira sem congelar imagem (foto frontal não fica espelhada errada).
- [ ] **Flash:**
  - *iOS câmera traseira:* botão de flash **não aparece** (por não haver API de lanterna no WKWebView).
  - *Android câmera traseira (com lanterna):* botão de flash liga/desliga/auto.
  - *Câmera frontal (iOS e Android):* ao ligar flash, tela pisca branco no momento da foto.
- [ ] **Interrupção durante gravação:** Segurar para gravar vídeo (`~4 s`) e minimizar o app ou bloquear a tela → ao voltar, a gravação parou com segurança preservando o trecho gravado sem travar a câmera.
- [ ] **Galeria do Story — bloqueio > 15 s:** Tocar no ícone de galeria no canto inferior esquerdo e escolher o vídeo de `~22 s` → **não** deve abrir editor; deve exibir exatamente: *"O vídeo do status pode ter no máximo 15 segundos."*
- [ ] **Galeria do Story — vídeo curto/foto:** Selecionar foto paisagem ou vídeo `~8 s` → abre o Editor na orientação correta (sem imagem tombada de lado).

### 1.3 Editor do Story (Filtros + Texto `Aa` + Localização)
- [ ] **Filtros:** Trocar entre os 7 filtros (*Normal, Vívido, P&B, Sépia, Quente, Frio, Contraste*) vendo a prévia imediata.
- [ ] **Textos `Aa`:** Criar 2 textos com cores/alinhamentos/fundos diferentes, arrastar pela tela (ver guias pontilhadas da área segura), ampliar/girar com 2 dedos, e arrastar 1 deles até a lixeira na parte inferior para apagar.
- [ ] **Localização:** Tocar no pin 📍 → 1ª vez explica e pede GPS; escolher cidade/parque (ou buscar manualmente se negar GPS). Arrastar etiqueta de local na tela.
- [ ] **Descarte:** Tocar em voltar com edições → pede confirmação *"Descartar este status?"*.

### 1.4 Publicação e falha de rede
- [ ] **Duplo toque & Progresso:** Tocar duas vezes seguidas em **"Publicar no status"** → botão trava, exibe barra com `%`, cria **apenas 1 story** no banco.
- [ ] **Sem internet:** Ativar Modo Avião antes de tocar em publicar → exibe mensagem clara de falta de internet com botão **"Tentar novamente"** sem perder a mídia nem os textos editados; religar internet e tentar novamente → publica normalmente.
- [ ] **Home reativa:** Ao concluir, volta à Home com anel laranja ao redor de **"Meu Status"** imediatamente, sem recarregar o app.

### 1.5 Visualizador, ordenação e ciclo de vida (24h + exclusão)
- [ ] **Visualizar próprio story:** Tocar na foto de "Meu Status" → abre 9:16 centralizado sem cortar; foto dura 15 s; vídeo toca com som na proporção correta e filtros/textos visíveis.
- [ ] **Gestos:** Toque direita (próximo), toque esquerda (anterior), segurar dedo (pausa barra/vídeo e esconde UI), deslizar para baixo (fecha), deslizar lateralmente (muda de usuário).
- [ ] **Visualização pela Conta B:**
  - Na barra de Stories da Conta B: ordem deve ser **"Meu Status" → Conta A (anel laranja, não visto)**.
  - Conta B abre o story da Conta A, curte ❤️ e envia resposta (se chat ativo).
  - Ao fechar: na Conta B, o anel da Conta A muda para **cinza discreto (visto)** e vai para depois de eventuais contas não vistas.
- [ ] **Lista de quem viu (`👁 N`):** Na Conta A, abrir o próprio story → tocar no contador `👁 1` embaixo → aparece a Conta B na lista.
- [ ] **Exclusão física:** No menu 3 pontos ou na folha de visualizadores da Conta A, tocar em **Excluir status** → some da Home na hora e confirmar no Supabase (`stories` + bucket `vaquejadas/stories/<uid>/`) que ambos foram apagados.
- [ ] **Expiração 24h (teste acelerado no SQL Editor):** Publicar um story de teste, ajustar `UPDATE public.stories SET expires_at = now() - interval '1 minute' WHERE id = '<ID>';` → recarregar barra no app (deve sumir imediatamente via RLS/consulta); chamar Edge Function `stories-cleanup` → confirmar no bucket que o arquivo foi removido e aparece registro em `public.story_cleanup_logs`.

---

## 2. Módulo POST NO FEED (botão `+` entre a lupa e o coração)

### 2.1 Permissões e Seletor ("Nova publicação")
- [ ] **1ª abertura:** Tocar no `+` do cabeçalho → mostra explicação para acessar fotos/vídeos; na 2ª vez abre direto.
- [ ] **iOS Acesso Limitado:** Selecionar *"Selecionar Fotos..."* no iOS → barra interna exibe opção **"Gerenciar seleção"** e trabalha normalmente com as fotos liberadas.
- [ ] **Carrossel e limites:**
  - Selecionar 3 itens misturando foto + vídeo `~8 s` + foto → grade mostra numeração `1, 2, 3` e duração no vídeo (`0:08`).
  - Tentar adicionar mais de `10 itens` → avisa limite de 10 mídias.
  - Selecionar vídeo `> 60 s` → bloqueia com *"Cada vídeo da publicação pode ter no máximo 60 segundos."*
  - Testar botão **Câmera** dentro do seletor no aparelho físico.

### 2.2 Editor de carrossel e tela final
- [ ] **Edição por item:** Em "Avançar", editar o item 1 (`1:1`, filtro *Quente*, texto `Aa`), avançar para o item 2 (vídeo com filtro *Contraste* e etiqueta) e item 3 (`4:5`).
- [ ] **Tela final ("Nova publicação"):**
  - Prévia em carrossel permite conferir slides e voltar para editar qualquer item.
  - Digitar legenda com `@perfil` e `#vaquejada` → contador até `2.200` e destaque laranja visível.
  - Escolher localização opcional via pin 📍.
  - Tocar em **"Descartar"** → solicita confirmação *"Descartar publicação?"*.

### 2.3 Publicação em segundo plano e exibição no Feed
- [ ] **Publicação em background:** Tocar em **"Compartilhar"** → composer fecha na hora, usuário volta para a Home Feed vendo a barra **"Publicando… XX%"** no topo.
- [ ] **Conclusão sem reload:** Ao chegar a 100%, a barra some e o novo post aparece no **topo do Feed** com o cabeçalho (`avatar + username + 📍 local`), carrossel paginado com bolinhas e `#hashtags` em laranja.
- [ ] **Falha de rede no Feed:** Testar com Modo Avião → barra muda para *"Falha ao publicar"* com botão **"Tentar novamente"** sem perder legenda/mídias.
- [ ] **Reprodução de vídeo no Feed:** Rolar até um post com vídeo → inicia mudo automaticamente quando visível na tela, pausa ao sair da tela ao rolar, e toque alterna som ligado/desligado.
- [ ] **Editar e Excluir post:** Abrir menu `⋮` no próprio post → editar legenda/local e salvar; depois testar **"Excluir Postagem"** → confirma remoção da lista, da tabela `posts` e de todos os arquivos (mídias + thumbnail) no bucket `vaquejadas/posts/<uid>/`.

---

## 3. Verificações finais de sanidade
- [ ] Botão voltar físico do **Android** fecha câmera, editor, composer e visualizador sem fechar o app inteiro.
- [ ] Entalhe / Dynamic Island e barra home do **iPhone** não cobrem nenhum botão nem o contador do visualizador/editor.
- [ ] Nenhuma regressão em Vaquejadas, Notificações, Chat/DM, Comentários, Curtidas, Anúncios, Mercado, Leilão ou Perfil.
