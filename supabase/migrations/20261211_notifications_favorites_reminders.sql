-- ============================================================================
-- MIGRATION: Sistema de Push Notifications + Favoritos + Lembretes + Alterações
-- Data: 2026-12-11
-- App: +VAQUEJADA
-- ============================================================================

-- 1. Tabela device_tokens (múltiplos aparelhos por usuário)
CREATE TABLE IF NOT EXISTS public.device_tokens (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token text NOT NULL,
  platform text NOT NULL CHECK (platform IN ('ios', 'android', 'web')),
  app_version text,
  notifications_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  last_seen_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (token, user_id)
);

CREATE INDEX IF NOT EXISTS idx_device_tokens_user ON public.device_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_device_tokens_enabled ON public.device_tokens (notifications_enabled, platform);

ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "device_tokens_select_own" ON public.device_tokens;
DROP POLICY IF EXISTS "device_tokens_insert_own" ON public.device_tokens;
DROP POLICY IF EXISTS "device_tokens_update_own" ON public.device_tokens;
DROP POLICY IF EXISTS "device_tokens_delete_own" ON public.device_tokens;

CREATE POLICY "device_tokens_select_own"
  ON public.device_tokens FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "device_tokens_insert_own"
  ON public.device_tokens FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "device_tokens_update_own"
  ON public.device_tokens FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "device_tokens_delete_own"
  ON public.device_tokens FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- 2. Estender push_preferences com novas categorias e filtros por interesse
ALTER TABLE public.push_preferences
  ADD COLUMN IF NOT EXISTS new_vaquejadas boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS favorite_reminders boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS favorite_changes boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS reminder_windows jsonb NOT NULL DEFAULT '["7d","1d","same_day"]'::jsonb,
  ADD COLUMN IF NOT EXISTS preferred_states text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS preferred_categories text[] NOT NULL DEFAULT '{}'::text[];

-- 3. Colunas de notificação e favoritos em public.events
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS notify_users boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS notification_message text,
  ADD COLUMN IF NOT EXISTS notification_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS notification_last_resent_at timestamptz,
  ADD COLUMN IF NOT EXISTS notification_stats jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS favorites_count integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_events_start_date ON public.events (start_date);

-- Impede que usuário comum ou cliente altere campos gerenciados pelo backend
CREATE OR REPLACE FUNCTION public.protect_event_system_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF auth.role() <> 'service_role' THEN
    IF TG_OP = 'INSERT' THEN
      NEW.notification_sent_at := NULL;
      NEW.notification_last_resent_at := NULL;
      NEW.notification_stats := '{}'::jsonb;
      NEW.favorites_count := 0;
    ELSIF TG_OP = 'UPDATE' THEN
      NEW.notification_sent_at := OLD.notification_sent_at;
      NEW.notification_last_resent_at := OLD.notification_last_resent_at;
      NEW.notification_stats := OLD.notification_stats;
      NEW.favorites_count := OLD.favorites_count;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_event_system_fields ON public.events;
CREATE TRIGGER trg_protect_event_system_fields
  BEFORE INSERT OR UPDATE ON public.events
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_event_system_fields();

-- 4. Tabela favorites + trigger de favorites_count em events
CREATE TABLE IF NOT EXISTS public.favorites (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  vaquejada_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (user_id, vaquejada_id)
);

CREATE INDEX IF NOT EXISTS idx_favorites_user ON public.favorites (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_favorites_vaquejada ON public.favorites (vaquejada_id);

ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "favorites_select_own" ON public.favorites;
DROP POLICY IF EXISTS "favorites_insert_own" ON public.favorites;
DROP POLICY IF EXISTS "favorites_delete_own" ON public.favorites;

CREATE POLICY "favorites_select_own"
  ON public.favorites FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "favorites_insert_own"
  ON public.favorites FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "favorites_delete_own"
  ON public.favorites FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.sync_event_favorites_count()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.events
    SET favorites_count = COALESCE(favorites_count, 0) + 1
    WHERE id = NEW.vaquejada_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.events
    SET favorites_count = GREATEST(0, COALESCE(favorites_count, 0) - 1)
    WHERE id = OLD.vaquejada_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_event_favorites_count ON public.favorites;
CREATE TRIGGER trg_sync_event_favorites_count
  AFTER INSERT OR DELETE ON public.favorites
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_event_favorites_count();

-- 5. notification_logs (métricas + histórico para Admin)
CREATE TABLE IF NOT EXISTS public.notification_logs (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  vaquejada_id uuid REFERENCES public.events(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('new_vaquejada', 'resend_vaquejada', 'event_changed', 'reminder')),
  sent_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  sent_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  total_targets integer NOT NULL DEFAULT 0,
  delivered integer NOT NULL DEFAULT 0,
  failed integer NOT NULL DEFAULT 0,
  tokens_removed integer NOT NULL DEFAULT 0,
  opened integer NOT NULL DEFAULT 0,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_notification_logs_event ON public.notification_logs (vaquejada_id, sent_at DESC);

ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notification_logs_admin_select" ON public.notification_logs;
CREATE POLICY "notification_logs_admin_select"
  ON public.notification_logs FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (p.role IN ('ADMIN', 'ADMIN_MASTER') OR p.admin_eventos = true)
    )
  );

-- 6. reminder_logs (idempotência por evento + usuário + janela)
CREATE TABLE IF NOT EXISTS public.reminder_logs (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  dedupe_key text NOT NULL UNIQUE,
  vaquejada_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  window_key text NOT NULL CHECK (window_key IN ('7d', '1d', 'same_day')),
  sent_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  status text NOT NULL DEFAULT 'sent'
);

CREATE INDEX IF NOT EXISTS idx_reminder_logs_user_day ON public.reminder_logs (user_id, sent_at DESC);
ALTER TABLE public.reminder_logs ENABLE ROW LEVEL SECURITY;

-- 7. notification_queue (debounce alterações + janela silêncio 22h-07h -> 08h + agrupamento diário)
CREATE TABLE IF NOT EXISTS public.notification_queue (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  queue_type text NOT NULL CHECK (queue_type IN ('new_vaquejada_delayed', 'event_changed_debounced')),
  vaquejada_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  triggered_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  scheduled_for timestamptz NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'done', 'cancelled')),
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_notification_queue_due
  ON public.notification_queue (status, scheduled_for);

ALTER TABLE public.notification_queue ENABLE ROW LEVEL SECURITY;

-- 8. Controle de limite diário por usuário (para respeitar max 3 novas vaquejadas/dia e 2 lembretes/dia)
CREATE TABLE IF NOT EXISTS public.user_daily_push_quota (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  push_date date NOT NULL,
  category text NOT NULL CHECK (category IN ('new_vaquejada', 'reminder')),
  sent_count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, push_date, category)
);

ALTER TABLE public.user_daily_push_quota ENABLE ROW LEVEL SECURITY;

-- 9. Cron a cada 15 min chamando process-scheduled-notifications (requer app.cron_secret configurado ou Edge Function secret)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
     AND EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
    PERFORM cron.schedule(
      'process-vaquejada-scheduled-notifications',
      '*/15 * * * *',
      $cron$
      SELECT net.http_post(
        url := 'https://oisrjnhsrhnhwhcmyutq.supabase.co/functions/v1/process-scheduled-notifications',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-cron-secret', coalesce(current_setting('app.cron_secret', true), '')
        ),
        body := '{}'::jsonb
      );
      $cron$
    );
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron/pg_net não agendado automaticamente: %', SQLERRM;
END;
$$;
