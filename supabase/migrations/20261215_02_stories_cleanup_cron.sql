-- ============================================================================
-- MIGRATION: Cron de Limpeza Física de Stories Expirados (24h)
-- Data: 2026-12-15
-- Depende da Migration 20261215_01 e da Edge Function stories-cleanup
-- (com CRON_SECRET e app.cron_secret configurados no Supabase)
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('cleanup-expired-vaquejada-stories')
    WHERE EXISTS (
      SELECT 1 FROM cron.job WHERE jobname = 'cleanup-expired-vaquejada-stories'
    );

    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
      PERFORM cron.schedule(
        'cleanup-expired-vaquejada-stories',
        '*/15 * * * *',
        $cron$
        SELECT net.http_post(
          url := 'https://oisrjnhsrhnhwhcmyutq.supabase.co/functions/v1/stories-cleanup',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'x-cron-secret', coalesce(current_setting('app.cron_secret', true), '')
          ),
          body := '{}'::jsonb
        );
        $cron$
      );
    ELSE
      RAISE NOTICE 'pg_net indisponível: execute cleanup-expired-vaquejada-stories via cron HTTP externo para apagar Storage + DB.';
    END IF;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Não foi possível agendar cron de limpeza física: %', SQLERRM;
END;
$$;

-- ============================================================================
-- ROLLBACK
-- ============================================================================
-- SELECT cron.unschedule('cleanup-expired-vaquejada-stories');
