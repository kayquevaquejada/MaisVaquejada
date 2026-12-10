import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';

export const APP_NAME = '+Vaquejada';
export const PUBLIC_APP_URL = 'https://mais-vaquejada.vercel.app';

export interface VaquejadaSharePayload {
  id: string;
  eventTitle: string;
  title: string;
  park: string;
  location: string;
  dateLabel: string;
  imageUrl: string;
  url: string;
  text: string;
  fullMessage: string;
  whatsappUrl: string;
}

export function buildVaquejadaShareData(event: any): VaquejadaSharePayload {
  const id = String(event?.id || '');
  const eventTitle = event?.title || 'Evento de Vaquejada';
  const park = event?.park || '';
  const location = event?.location || '';
  const month = event?.date?.month || event?.date_month || '';
  const day = event?.date?.day || event?.date_day || '';
  const dateLabel = month ? `${day ? `${day} de ` : ''}${month}` : (event?.start_date || '');
  const imageUrl = event?.imageUrl || event?.image_url || '';
  const url = `${PUBLIC_APP_URL}/v/${encodeURIComponent(id)}`;

  const lines = [
    `🐎 ${eventTitle}`,
    park ? `🏟️ ${park}` : '',
    dateLabel ? `📅 ${dateLabel}` : '',
    location ? `📍 ${location}` : '',
    '',
    `Confira o cartaz, detalhes e localização no app ${APP_NAME}:`,
  ].filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''));

  const text = lines.join('\n');
  const fullMessage = `${text}\n${url}`;

  return {
    id,
    eventTitle,
    title: `${APP_NAME} — ${eventTitle}`,
    park,
    location,
    dateLabel,
    imageUrl,
    url,
    text,
    fullMessage,
    whatsappUrl: `https://wa.me/?text=${encodeURIComponent(fullMessage)}`,
  };
}

export async function copyTextReliably(value: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // Fall through to execCommand fallback (common inside WKWebView after async calls)
    }
  }

  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '-9999px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      textarea.setSelectionRange(0, value.length);
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (copied) return true;
    } catch {
      // Ignore
    }
  }

  return false;
}

export async function shareVaquejadaWithSystem(
  event: any
): Promise<'shared' | 'cancelled' | 'unsupported'> {
  const payload = buildVaquejadaShareData(event);

  if (Capacitor.isNativePlatform()) {
    try {
      await Share.share({
        title: payload.title,
        text: payload.text,
        url: payload.url,
        dialogTitle: `Compartilhar ${APP_NAME}`,
      });
      return 'shared';
    } catch (e: any) {
      const msg = String(e?.message || e || '').toLowerCase();
      if (msg.includes('cancel') || msg.includes('dismiss')) {
        return 'cancelled';
      }
      console.warn('[Share] Capacitor Share unavailable:', e);
    }
  }

  if (typeof navigator !== 'undefined' && typeof (navigator as any).share === 'function') {
    try {
      await (navigator as any).share({
        title: payload.title,
        text: payload.text,
        url: payload.url,
      });
      return 'shared';
    } catch (e: any) {
      if (e?.name === 'AbortError') {
        return 'cancelled';
      }
      console.warn('[Share] Web Share API failed:', e);
    }
  }

  return 'unsupported';
}

/**
 * Opens the professional +Vaquejada share modal when running in the UI,
 * or triggers native/web share directly as fallback.
 */
export async function shareVaquejada(event: any): Promise<void> {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('arena_share_event', { detail: { event } }));
    return;
  }
  await shareVaquejadaWithSystem(event);
}
