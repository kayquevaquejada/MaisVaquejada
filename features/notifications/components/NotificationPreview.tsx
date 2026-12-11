import React from 'react';
import { NOTIFICATION_TEXTS } from '../config/notificationTexts.config';

interface NotificationPreviewProps {
  eventTitle: string;
  eventLocation: string;
  eventDateLabel: string;
  customMessage?: string;
  imageUrl?: string | null;
}

export const NotificationPreview: React.FC<NotificationPreviewProps> = ({
  eventTitle,
  eventLocation,
  eventDateLabel,
  customMessage,
  imageUrl,
}) => {
  const body =
    customMessage && customMessage.trim().length > 0
      ? customMessage.trim()
      : NOTIFICATION_TEXTS.formatNewVaquejadaBody(
          eventTitle || 'Nova Vaquejada',
          eventLocation || 'Parque',
          eventDateLabel || 'Em breve'
        );

  return (
    <div className="rounded-2xl bg-[#0F0A05] border border-white/10 p-3.5 flex items-center gap-3 text-left">
      <div className="w-11 h-11 rounded-xl bg-[#ECA413]/15 border border-[#ECA413]/30 flex items-center justify-center shrink-0">
        <span className="material-icons text-[#ECA413] text-xl">notifications_active</span>
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-black text-white leading-tight truncate">
          {NOTIFICATION_TEXTS.newVaquejadaTitle}
        </p>
        <p className="text-[11px] text-white/75 leading-snug mt-0.5 line-clamp-2">{body}</p>
      </div>
      {imageUrl && (
        <img
          src={imageUrl}
          alt="Prévia banner"
          className="w-11 h-11 rounded-xl object-cover border border-white/10 shrink-0"
        />
      )}
    </div>
  );
};
