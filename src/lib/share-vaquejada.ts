// Centralized sharing utility for Vaquejada events
// Generates a canonical URL and share text, then tries sharing via:
//   1️⃣ Capacitor Share plugin (native)
//   2️⃣ Web Share API
//   3️⃣ Clipboard fallback with a visual cue (alert)

import { Capacitor } from '@capacitor/core';

// Simple toast helper – uses the browser's alert as a fallback when a UI library is not present.
function showToast(message: string) {
  // In a full app you would replace this with your toast component.
  alert(message);
}

/**
 * Share a Vaquejada event across platforms.
 * @param event Event object – must contain at least id, slug?, title, date, location.
 */
export async function shareVaquejada(event: any): Promise<void> {
  // Build the public URL. In a native environment window.location.origin may be undefined.
  const baseUrl = typeof window !== 'undefined' && window.location?.origin
    ? window.location.origin
    : 'https://mais-vaquejada.vercel.app';
  const url = `${baseUrl}/v/${event.slug ?? event.id}`;

  // Build a friendly share message.
  const title = event.title ?? 'Evento de Vaquejada';
  const date = event.date?.month ? `${event.date.month} ${event.date.day ?? ''}` : '';
  const location = event.location ?? '';
  const text = `🐎 ${title}\n📅 ${date}\n📍 ${location}\n\nConfira o cartaz e os detalhes no +Vaquejada:`;

  // 1️⃣ Native Capacitor Share (if running on device)
  if (Capacitor.isNativePlatform()) {
    try {
      // Dynamic import to avoid bundling the plugin for pure web builds.
      const { Share } = await import('@capacitor/share');
      await Share.share({
        title,
        text,
        url,
        dialogTitle: 'Compartilhar Vaquejada',
      });
      return;
    } catch (e) {
      console.warn('Capacitor Share failed or not available:', e);
      // fall through to next method
    }
  }

  // 2️⃣ Web Share API (mobile browsers, supported desktops)
  if (typeof navigator !== 'undefined' && 'share' in navigator) {
    try {
      await (navigator as any).share({ title, text, url });
      return;
    } catch (e) {
      // User may have cancelled the share dialog – we treat it as handled.
      console.warn('Web Share API error or cancelled:', e);
    }
  }

  // 3️⃣ Clipboard fallback
  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    showToast('Link da vaquejada copiado!');
  } catch (e) {
    console.error('Clipboard copy failed:', e);
    // As a last resort, just alert the link.
    showToast(`Link: ${url}`);
  }
}
