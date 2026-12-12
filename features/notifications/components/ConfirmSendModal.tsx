import React from 'react';
import { NotificationPreview } from './NotificationPreview';

interface ConfirmSendModalProps {
  isOpen: boolean;
  loadingCount: boolean;
  submitting: boolean;
  recipientCount: number;
  quietHours?: boolean;
  eventTitle: string;
  eventLocation: string;
  eventDateLabel: string;
  customMessage?: string;
  imageUrl?: string | null;
  onPublishAndNotify: () => void;
  onPublishTestForSelf?: () => void;
  onPublishWithoutNotify: () => void;
  onCancel: () => void;
}

export const ConfirmSendModal: React.FC<ConfirmSendModalProps> = ({
  isOpen,
  loadingCount,
  submitting,
  recipientCount,
  quietHours,
  eventTitle,
  eventLocation,
  eventDateLabel,
  customMessage,
  imageUrl,
  onPublishAndNotify,
  onPublishTestForSelf,
  onPublishWithoutNotify,
  onCancel,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[1250] bg-black/80 backdrop-blur-md flex items-center justify-center p-5 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label="Confirmar envio de notificação"
    >
      <div className="w-full max-w-md rounded-[30px] bg-[#161009] border border-white/10 p-6 shadow-2xl space-y-5">
        <div className="text-center space-y-1">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#ECA413]">
            Prévia da Notificação
          </p>
          <h3 className="text-lg font-black text-white uppercase tracking-tight">
            Confirmar Disparo
          </h3>
        </div>

        <NotificationPreview
          eventTitle={eventTitle}
          eventLocation={eventLocation}
          eventDateLabel={eventDateLabel}
          customMessage={customMessage}
          imageUrl={imageUrl}
        />

        <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 text-center space-y-1">
          {loadingCount ? (
            <p className="text-xs font-bold text-white/60">Calculando destinatários...</p>
          ) : (
            <p className="text-xs font-bold text-white">
              Será enviada para aproximadamente{' '}
              <span className="text-[#ECA413] font-black">{recipientCount}</span> usuários. Confirmar?
            </p>
          )}
          {quietHours && (
            <p className="text-[11px] text-[#ECA413]/90 font-medium">
              Horário de silêncio (22h–07h): o envio será agendado automaticamente para as 08h.
            </p>
          )}
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={submitting || loadingCount}
            onClick={onPublishAndNotify}
            className="w-full min-h-[48px] rounded-2xl bg-[#ECA413] text-black font-black text-xs uppercase tracking-widest active:scale-95 transition-transform disabled:opacity-50"
          >
            {submitting ? 'Publicando e enviando...' : 'Publicar e notificar'}
          </button>

          {onPublishTestForSelf && (
            <button
              type="button"
              disabled={submitting || loadingCount}
              onClick={onPublishTestForSelf}
              className="w-full min-h-[46px] rounded-2xl bg-[#ECA413]/15 border border-[#ECA413]/40 text-[#ECA413] font-black text-xs uppercase tracking-widest active:scale-95 transition-transform disabled:opacity-50"
            >
              Publicar e testar só no meu aparelho
            </button>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={onPublishWithoutNotify}
            className="w-full min-h-[46px] rounded-2xl bg-white/10 border border-white/15 text-white font-black text-xs uppercase tracking-widest active:scale-95 transition-transform disabled:opacity-50"
          >
            Publicar sem notificar
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="w-full min-h-[40px] rounded-xl text-white/50 font-black text-[11px] uppercase tracking-widest"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
};
