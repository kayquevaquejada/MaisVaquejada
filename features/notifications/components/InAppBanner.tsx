import React, { useEffect } from 'react';
import type { InAppNotificationBanner } from '../types/Notification';

interface InAppBannerProps {
  banner: InAppNotificationBanner | null;
  onOpen: () => void;
  onDismiss: () => void;
}

export const InAppBanner: React.FC<InAppBannerProps> = ({ banner, onOpen, onDismiss }) => {
  useEffect(() => {
    if (!banner) return;
    const t = window.setTimeout(() => onDismiss(), 6500);
    return () => window.clearTimeout(t);
  }, [banner, onDismiss]);

  if (!banner) return null;

  return (
    <div
      className="fixed top-[max(0.75rem,env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-[1400] w-[calc(100%-1.5rem)] max-w-md rounded-2xl bg-[#1A1108]/95 backdrop-blur-xl border border-[#ECA413]/40 shadow-2xl p-3.5 flex items-center gap-3 animate-in slide-in-from-top-4 duration-300"
      role="status"
    >
      <div className="w-10 h-10 rounded-xl bg-[#ECA413]/15 border border-[#ECA413]/30 flex items-center justify-center shrink-0">
        <span className="material-icons text-[#ECA413] text-lg">notifications_active</span>
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-xs font-black text-white truncate">{banner.title}</p>
        {banner.body && <p className="text-[11px] text-white/70 truncate mt-0.5">{banner.body}</p>}
      </div>

      <button
        type="button"
        onClick={onOpen}
        className="px-3.5 py-2 rounded-xl bg-[#ECA413] text-black text-[10px] font-black uppercase tracking-widest shrink-0 active:scale-95 transition-transform"
      >
        Ver
      </button>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Fechar notificação"
        className="w-8 h-8 flex items-center justify-center text-white/40 hover:text-white shrink-0"
      >
        <span className="material-icons text-base">close</span>
      </button>
    </div>
  );
};
