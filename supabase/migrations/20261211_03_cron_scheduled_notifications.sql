-- ============================================================================
-- PARTE 3/3 — AGENDADOR CRON (pg_cron + pg_net a cada 15 minutos)
-- Depende das Partes 1 e 2 e da Edge Function process-scheduled-notifications
-- ============================================================================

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
