-- ============================================================================
-- PARTE 2/3 — GATILHOS E FUNÇÕES DE INTEGRIDADE
-- Depende da Parte 1 (20261211_01_tables_rls_notifications_favorites.sql)
-- ============================================================================

-- 1. Protege campos de auditoria/sistema em public.events contra escrita direta do cliente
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

-- 2. Sincroniza events.favorites_count automaticamente a partir de public.favorites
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
