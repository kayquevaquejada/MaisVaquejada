-- ============================================================================
-- MIGRATION: Módulo Isolado de Stories (24h) + Postagens de Feed (+VAQUEJADA)
-- Data: 2026-12-10
-- Descrição:
--   1. Garante colunas de controle (views_count, is_active) em public.stories.
--   2. Gera created_at e expires_at (created_at + 24h) no SERVIDOR via trigger UTC.
--   3. Restringe leitura de Stories exclusivamente a registros ativos não expirados.
--   4. Exige autoria (auth.uid() = user_id) com WITH CHECK em stories e posts.
--   5. Restringe upload/edição/remoção no bucket 'vaquejadas' (stories/{uid}/ e posts/{uid}/)
--      com limite de 10 MB e apenas imagens/vídeos válidos.
--   6. Cria função de limpeza automática de expirados (e agenda via pg_cron se disponível).
-- ============================================================================

-- 1. Colunas complementares em public.stories
ALTER TABLE public.stories
  ADD COLUMN IF NOT EXISTS views_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_stories_active_expires
  ON public.stories (is_active, expires_at DESC, created_at DESC);

-- 2. Timestamps do servidor (nunca confiar no relógio do dispositivo)
CREATE OR REPLACE FUNCTION public.enforce_story_server_timestamps()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  NEW.created_at := timezone('utc'::text, now());
  NEW.expires_at := NEW.created_at + interval '24 hours';
  NEW.is_active := COALESCE(NEW.is_active, true);
  NEW.views_count := COALESCE(NEW.views_count, 0);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_stories_server_timestamps ON public.stories;
CREATE TRIGGER trg_stories_server_timestamps
  BEFORE INSERT ON public.stories
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_story_server_timestamps();

CREATE OR REPLACE FUNCTION public.enforce_post_server_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  NEW.created_at := timezone('utc'::text, now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_posts_server_timestamp ON public.posts;
CREATE TRIGGER trg_posts_server_timestamp
  BEFORE INSERT ON public.posts
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_post_server_timestamp();

-- 3. RLS de public.stories (substitui políticas permissivas anteriores)
ALTER TABLE public.stories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Todos podem ver stories" ON public.stories;
DROP POLICY IF EXISTS "Dono pode gerenciar story" ON public.stories;
DROP POLICY IF EXISTS "stories_select_active_only" ON public.stories;
DROP POLICY IF EXISTS "stories_insert_own" ON public.stories;
DROP POLICY IF EXISTS "stories_update_own" ON public.stories;
DROP POLICY IF EXISTS "stories_delete_own" ON public.stories;

CREATE POLICY "stories_select_active_only"
  ON public.stories
  FOR SELECT
  USING (
    is_active = true
    AND expires_at > timezone('utc'::text, now())
  );

CREATE POLICY "stories_insert_own"
  ON public.stories
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "stories_update_own"
  ON public.stories
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "stories_delete_own"
  ON public.stories
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- 4. RLS de public.posts
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Todos podem ver posts" ON public.posts;
DROP POLICY IF EXISTS "Dono pode gerenciar proprio post" ON public.posts;
DROP POLICY IF EXISTS "posts_select_public" ON public.posts;
DROP POLICY IF EXISTS "posts_insert_own" ON public.posts;
DROP POLICY IF EXISTS "posts_update_own" ON public.posts;
DROP POLICY IF EXISTS "posts_delete_own" ON public.posts;

CREATE POLICY "posts_select_public"
  ON public.posts
  FOR SELECT
  USING (expires_at IS NULL OR expires_at > timezone('utc'::text, now()));

CREATE POLICY "posts_insert_own"
  ON public.posts
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "posts_update_own"
  ON public.posts
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "posts_delete_own"
  ON public.posts
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- 5. Segurança do Storage (bucket 'vaquejadas' — limite 10 MB e escopo por user_id)
UPDATE storage.buckets
SET
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'video/mp4']
WHERE id = 'vaquejadas';

DROP POLICY IF EXISTS "vaquejadas_social_insert_own" ON storage.objects;
DROP POLICY IF EXISTS "vaquejadas_social_delete_own" ON storage.objects;
DROP POLICY IF EXISTS "vaquejadas_social_update_own" ON storage.objects;

CREATE POLICY "vaquejadas_social_insert_own"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'vaquejadas'
    AND (storage.foldername(name))[1] IN ('stories', 'posts')
    AND (storage.foldername(name))[2] = auth.uid()::text
  );

CREATE POLICY "vaquejadas_social_update_own"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'vaquejadas'
    AND (storage.foldername(name))[1] IN ('stories', 'posts')
    AND (storage.foldername(name))[2] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'vaquejadas'
    AND (storage.foldername(name))[1] IN ('stories', 'posts')
    AND (storage.foldername(name))[2] = auth.uid()::text
  );

CREATE POLICY "vaquejadas_social_delete_own"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'vaquejadas'
    AND (storage.foldername(name))[1] IN ('stories', 'posts')
    AND (storage.foldername(name))[2] = auth.uid()::text
  );

-- 6. Limpeza automática de Stories expirados após 24h
CREATE OR REPLACE FUNCTION public.cleanup_expired_stories()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM public.stories
  WHERE expires_at <= timezone('utc'::text, now())
     OR is_active = false;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'cleanup-expired-vaquejada-stories',
      '*/30 * * * *',
      'SELECT public.cleanup_expired_stories();'
    );
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron indisponível neste projeto; expiração garantida por RLS e consulta.';
END;
$$;
