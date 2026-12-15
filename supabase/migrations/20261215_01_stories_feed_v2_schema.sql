-- ============================================================================
-- MIGRATION: Stories (24h) + Postagens de Feed v2 (+VAQUEJADA)
-- Data: 2026-12-15
-- Descrição:
--   1. Estende public.stories (duration_seconds, dimensões, storage_path, filtro,
--      camadas JSON e localização) mantendo compatibilidade com expires_at.
--   2. Cria public.story_views (visto 1x por usuário/story + trigger views_count)
--      e public.story_likes.
--   3. Estende public.posts com suporte a carrossel (media_items jsonb até 10 itens),
--      filtro, camadas JSON, coordenadas e updated_at.
--   4. Cria public.story_cleanup_logs para auditoria da rotina cron de 24h.
--   5. Atualiza bucket 'vaquejadas' para 50 MB e tipos mp4/mov/webm + imagens.
--      OBSERVAÇÃO PLANO SUPABASE: 50 MB (52428800 bytes) é o teto do plano Free.
-- ============================================================================

-- 1. Colunas complementares em public.stories
ALTER TABLE public.stories
  ADD COLUMN IF NOT EXISTS duration_seconds NUMERIC(5,2) NOT NULL DEFAULT 15,
  ADD COLUMN IF NOT EXISTS width INTEGER,
  ADD COLUMN IF NOT EXISTS height INTEGER,
  ADD COLUMN IF NOT EXISTS storage_path TEXT,
  ADD COLUMN IF NOT EXISTS location_name TEXT,
  ADD COLUMN IF NOT EXISTS location_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS location_lng DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS filter_id TEXT NOT NULL DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS overlays_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS media_metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.stories
  DROP CONSTRAINT IF EXISTS chk_stories_max_duration,
  ADD CONSTRAINT chk_stories_max_duration CHECK (duration_seconds > 0 AND duration_seconds <= 15);

ALTER TABLE public.stories
  DROP CONSTRAINT IF EXISTS chk_stories_overlays_size,
  ADD CONSTRAINT chk_stories_overlays_size CHECK (octet_length(overlays_json::text) <= 32768);

-- 2. Tabela public.story_views (visualizações únicas)
CREATE TABLE IF NOT EXISTS public.story_views (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  story_id UUID NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  viewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (story_id, viewer_id)
);

CREATE INDEX IF NOT EXISTS idx_story_views_story ON public.story_views (story_id, viewed_at DESC);
CREATE INDEX IF NOT EXISTS idx_story_views_viewer ON public.story_views (viewer_id, story_id);

ALTER TABLE public.story_views ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "story_views_select_own_or_author" ON public.story_views;
DROP POLICY IF EXISTS "story_views_insert_own" ON public.story_views;

CREATE POLICY "story_views_select_own_or_author"
  ON public.story_views FOR SELECT TO authenticated
  USING (
    auth.uid() = viewer_id
    OR EXISTS (
      SELECT 1 FROM public.stories s
      WHERE s.id = story_views.story_id
        AND s.user_id = auth.uid()
    )
  );

CREATE POLICY "story_views_insert_own"
  ON public.story_views FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = viewer_id
    AND EXISTS (
      SELECT 1 FROM public.stories s
      WHERE s.id = story_views.story_id
        AND s.is_active = true
        AND s.expires_at > timezone('utc'::text, now())
    )
  );

CREATE OR REPLACE FUNCTION public.sync_story_views_count()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.stories
  SET views_count = COALESCE(views_count, 0) + 1
  WHERE id = NEW.story_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_story_views_count ON public.story_views;
CREATE TRIGGER trg_sync_story_views_count
  AFTER INSERT ON public.story_views
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_story_views_count();

-- 3. Tabela public.story_likes (curtidas em stories)
CREATE TABLE IF NOT EXISTS public.story_likes (
  story_id UUID NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  PRIMARY KEY (story_id, user_id)
);

ALTER TABLE public.story_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "story_likes_select_all" ON public.story_likes;
DROP POLICY IF EXISTS "story_likes_insert_own" ON public.story_likes;
DROP POLICY IF EXISTS "story_likes_delete_own" ON public.story_likes;

CREATE POLICY "story_likes_select_all"
  ON public.story_likes FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "story_likes_insert_own"
  ON public.story_likes FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "story_likes_delete_own"
  ON public.story_likes FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- 4. Estender public.posts para carrossel e metadados de mídia
ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS media_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS location_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS location_lng DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS filter_id TEXT NOT NULL DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS overlays_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now());

ALTER TABLE public.posts
  DROP CONSTRAINT IF EXISTS chk_posts_media_items_limit,
  ADD CONSTRAINT chk_posts_media_items_limit CHECK (
    jsonb_typeof(media_items) = 'array'
    AND jsonb_array_length(media_items) <= 10
    AND octet_length(media_items::text) <= 65536
  );

ALTER TABLE public.posts
  DROP CONSTRAINT IF EXISTS chk_posts_caption_limit,
  ADD CONSTRAINT chk_posts_caption_limit CHECK (caption IS NULL OR char_length(caption) <= 2200) NOT VALID;

CREATE INDEX IF NOT EXISTS idx_posts_created_at_desc ON public.posts (created_at DESC);

-- 5. Auditoria de limpeza automática dos stories expirados
CREATE TABLE IF NOT EXISTS public.story_cleanup_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  ran_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  deleted_stories_count INTEGER NOT NULL DEFAULT 0,
  deleted_files_count INTEGER NOT NULL DEFAULT 0,
  failed_files_count INTEGER NOT NULL DEFAULT 0,
  deleted_story_ids UUID[] NOT NULL DEFAULT '{}'::uuid[],
  notes TEXT
);

ALTER TABLE public.story_cleanup_logs ENABLE ROW LEVEL SECURITY;

-- 6. Storage: bucket 'vaquejadas' com teto de 50 MB e formatos de imagem/vídeo
UPDATE storage.buckets
SET
  file_size_limit = 52428800,
  allowed_mime_types = ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'video/mp4',
    'video/quicktime',
    'video/webm'
  ]
WHERE id = 'vaquejadas';

-- ============================================================================
-- ROLLBACK (reversível com segurança)
-- ============================================================================
-- DROP TRIGGER IF EXISTS trg_sync_story_views_count ON public.story_views;
-- DROP FUNCTION IF EXISTS public.sync_story_views_count();
-- DROP TABLE IF EXISTS public.story_cleanup_logs;
-- DROP TABLE IF EXISTS public.story_likes;
-- DROP TABLE IF EXISTS public.story_views;
-- ALTER TABLE public.stories
--   DROP CONSTRAINT IF EXISTS chk_stories_max_duration,
--   DROP CONSTRAINT IF EXISTS chk_stories_overlays_size,
--   DROP COLUMN IF EXISTS duration_seconds,
--   DROP COLUMN IF EXISTS width,
--   DROP COLUMN IF EXISTS height,
--   DROP COLUMN IF EXISTS storage_path,
--   DROP COLUMN IF EXISTS location_name,
--   DROP COLUMN IF EXISTS location_lat,
--   DROP COLUMN IF EXISTS location_lng,
--   DROP COLUMN IF EXISTS filter_id,
--   DROP COLUMN IF EXISTS overlays_json,
--   DROP COLUMN IF EXISTS media_metadata;
-- ALTER TABLE public.posts
--   DROP CONSTRAINT IF EXISTS chk_posts_media_items_limit,
--   DROP CONSTRAINT IF EXISTS chk_posts_caption_limit,
--   DROP COLUMN IF EXISTS media_items,
--   DROP COLUMN IF EXISTS location_lat,
--   DROP COLUMN IF EXISTS location_lng,
--   DROP COLUMN IF EXISTS filter_id,
--   DROP COLUMN IF EXISTS overlays_json,
--   DROP COLUMN IF EXISTS updated_at;
-- UPDATE storage.buckets SET file_size_limit = 10485760 WHERE id = 'vaquejadas';
