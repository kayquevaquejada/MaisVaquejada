-- ============================================================================
-- PARTE 1/3 — TABELAS, COLUNAS, ÍNDICES E RLS (Push + Favoritos + Logs)
-- Data: 2026-12-11
-- App: +VAQUEJADA
-- ============================================================================

-- 1. device_tokens (múltiplos aparelhos por usuário)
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

-- 2. Estender push_preferences com categorias de vaquejadas/favoritas e filtros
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

-- 4. Tabela favorites (favoritos de vaquejadas por usuário)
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

-- 5. notification_logs (métricas e histórico Admin)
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

-- 6. reminder_logs (idempotência de lembretes)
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

-- 7. notification_queue (debounce alterações e janela de silêncio)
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

-- 8. Controle de cota diária por usuário
CREATE TABLE IF NOT EXISTS public.user_daily_push_quota (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  push_date date NOT NULL,
  category text NOT NULL CHECK (category IN ('new_vaquejada', 'reminder')),
  sent_count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, push_date, category)
);

ALTER TABLE public.user_daily_push_quota ENABLE ROW LEVEL SECURITY;
