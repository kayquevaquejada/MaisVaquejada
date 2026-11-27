// Centralized sharing utility for Vaquejada events
// Generates a canonical URL and share text, then tries sharing via:
//   1️⃣ Capacitor Share plugin (native)
//   2️⃣ Web Share API
//   3️⃣ Clipboard fallback with a visual cue (alert)

import { Capacitor } from '@capacitor/core';

function showToast(message: string) {
  alert(message);
}

/**
 * Share a Vaquejada event across platforms.
 * @param event Event object – must contain at least id, slug?, title, date, location.
 */
export async function shareVaquejada(event: any): Promise<void> {
  const baseUrl = typeof window !== 'undefined' && window.location?.origin
    ? window.location.origin
    : 'https://mais-vaquejada.vercel.app';
  const url = `${baseUrl}/v/${event.slug ?? event.id}`;
  const title = event.title ?? 'Evento de Vaquejada';
  const date = event.date?.month ? `${event.date.month} ${event.date.day ?? ''}` : '';
  const location = event.location ?? '';
  const text = `🐎 ${title}\n📅 ${date}\n📍 ${location}\n\nConfira o cartaz e os detalhes no +Vaquejada:`;

  if (Capacitor.isNativePlatform()) {
    try {
      const { Share } = await import('@capacitor/share');
      await Share.share({ title, text, url, dialogTitle: 'Compartilhar Vaquejada' });
      return;
    } catch (e) {
      console.warn('Capacitor Share failed or not available:', e);
    }
  }

  if (typeof navigator !== 'undefined' && 'share' in navigator) {
    try {
      await (navigator as any).share({ title, text, url });
      return;
    } catch (e) {
      console.warn('Web Share API error or cancelled:', e);
    }
  }

  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    showToast('Link da vaquejada copiado!');
  } catch (e) {
    console.error('Clipboard copy failed:', e);
    showToast(`Link: ${url}`);
  }
}
