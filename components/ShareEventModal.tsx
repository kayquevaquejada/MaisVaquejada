import React, { useState, useEffect, useMemo } from 'react';
import {
  APP_NAME,
  buildVaquejadaShareData,
  copyTextReliably,
  shareVaquejadaWithSystem,
} from '../modules/share/share-vaquejada';

interface ShareEventModalProps {
  event: any | null;
  onClose: () => void;
}

const ShareEventModal: React.FC<ShareEventModalProps> = ({ event, onClose }) => {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [sharingNative, setSharingNative] = useState(false);

  const shareData = useMemo(() => (event ? buildVaquejadaShareData(event) : null), [event]);

  useEffect(() => {
    setFeedback(null);
    setSharingNative(false);
  }, [event?.id]);

  if (!event || !shareData) return null;

  const showTempFeedback = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => {
      setFeedback((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const handleSystemShare = async () => {
    setSharingNative(true);
    try {
      const result = await shareVaquejadaWithSystem(event);
      if (result === 'shared') {
        showTempFeedback('Compartilhado com sucesso!');
        return;
      }
      if (result === 'cancelled') {
        return;
      }
      const copied = await copyTextReliably(shareData.fullMessage);
      showTempFeedback(
        copied
          ? 'Convite e link copiados! Cole em qualquer aplicativo.'
          : 'Copie o link abaixo para compartilhar.'
      );
    } finally {
      setSharingNative(false);
    }
  };

  const handleWhatsApp = () => {
    window.open(shareData.whatsappUrl, '_blank', 'noopener,noreferrer');
  };

  const handleSocialCopyOrShare = async (platformLabel: string) => {
    const copied = await copyTextReliably(shareData.fullMessage);
    const sysResult = await shareVaquejadaWithSystem(event);
    if (sysResult === 'shared') {
      showTempFeedback(`Compartilhado no ${platformLabel}!`);
      return;
    }
    if (copied) {
      showTempFeedback(`Link do ${APP_NAME} copiado! Cole nos Stories ou DM do ${platformLabel}.`);
    } else {
      showTempFeedback(`Use o link do ${APP_NAME} acima para colar no ${platformLabel}.`);
    }
  };

  const handleCopyLink = async () => {
    const copied = await copyTextReliably(shareData.url);
    showTempFeedback(
      copied
        ? `Link do ${APP_NAME} copiado!`
        : 'Selecione e copie o link exibido acima.'
    );
  };

  return (
    <div className="fixed inset-0 z-[1100] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in duration-200">
      <div className="absolute inset-0" onClick={onClose} />

      <div className="relative z-10 w-full max-w-md bg-[#161009] border border-white/10 rounded-t-[36px] sm:rounded-[36px] p-6 pb-8 shadow-2xl animate-in slide-in-from-bottom-8 duration-300">
        <div className="w-10 h-1 rounded-full bg-white/15 mx-auto mb-5 sm:hidden" />

        {/* Header com marca +Vaquejada */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center text-[#D4AF37]">
              <span className="material-icons text-lg">share</span>
            </div>
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.22em] text-[#D4AF37]">{APP_NAME}</p>
              <h3 className="text-base font-black text-white uppercase tracking-tight italic">Compartilhar Vaquejada</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/5 border border-white/10 text-white/60 hover:text-white flex items-center justify-center active:scale-90 transition-all"
          >
            <span className="material-icons text-lg">close</span>
          </button>
        </div>

        {/* Preview do Evento */}
        <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-white/5 border border-white/10 mb-5">
          <div className="w-16 h-20 rounded-xl overflow-hidden bg-neutral-900 shrink-0 border border-white/10">
            {shareData.imageUrl ? (
              <img src={shareData.imageUrl} alt={shareData.eventTitle} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-white/25">
                <span className="material-icons">event</span>
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <span className="inline-block text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] mb-1">
              Convite {APP_NAME}
            </span>
            <h4 className="text-sm font-black text-white uppercase tracking-tight truncate">{shareData.eventTitle}</h4>
            {shareData.park && <p className="text-xs font-semibold text-white/70 truncate">{shareData.park}</p>}
            <p className="text-[10px] font-bold text-white/45 uppercase tracking-wider truncate mt-0.5">
              {[shareData.dateLabel, shareData.location].filter(Boolean).join(' • ') || APP_NAME}
            </p>
          </div>
        </div>

        {/* Link público HTTPS */}
        <div className="flex items-center gap-2 p-2.5 pl-3.5 rounded-2xl bg-black/40 border border-white/10 mb-5">
          <span className="material-icons text-sm text-[#D4AF37]">link</span>
          <input
            type="text"
            readOnly
            value={shareData.url}
            onFocus={(e) => e.currentTarget.select()}
            className="flex-1 bg-transparent text-[11px] font-mono text-white/75 outline-none truncate"
          />
          <button
            type="button"
            onClick={handleCopyLink}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-[10px] font-black uppercase tracking-wider active:scale-95 transition-all shrink-0"
          >
            Copiar
          </button>
        </div>

        {/* Ação Principal: Compartilhar via Sistema (iOS/Android/Web Share Sheet) */}
        <button
          type="button"
          onClick={handleSystemShare}
          disabled={sharingNative}
          className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#ECA413] text-black font-black text-xs uppercase tracking-[0.16em] flex items-center justify-center gap-2 shadow-xl shadow-[#D4AF37]/20 active:scale-[0.98] transition-all mb-4 disabled:opacity-60"
        >
          <span className="material-icons text-lg">ios_share</span>
          <span>{sharingNative ? 'Abrindo opções...' : 'Compartilhar com qualquer app'}</span>
        </button>

        {/* Atalhos diretos: WhatsApp, Instagram, TikTok */}
        <div className="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={handleWhatsApp}
            className="flex flex-col items-center justify-center gap-1.5 py-3.5 px-2 rounded-2xl bg-[#25D366]/10 border border-[#25D366]/25 text-[#25D366] hover:bg-[#25D366]/15 active:scale-95 transition-all"
          >
            <span className="material-icons text-xl">chat</span>
            <span className="text-[10px] font-black uppercase tracking-wider">WhatsApp</span>
          </button>

          <button
            type="button"
            onClick={() => handleSocialCopyOrShare('Instagram')}
            className="flex flex-col items-center justify-center gap-1.5 py-3.5 px-2 rounded-2xl bg-[#E1306C]/10 border border-[#E1306C]/25 text-[#E1306C] hover:bg-[#E1306C]/15 active:scale-95 transition-all"
          >
            <span className="material-icons text-xl">photo_camera</span>
            <span className="text-[10px] font-black uppercase tracking-wider">Instagram</span>
          </button>

          <button
            type="button"
            onClick={() => handleSocialCopyOrShare('TikTok')}
            className="flex flex-col items-center justify-center gap-1.5 py-3.5 px-2 rounded-2xl bg-white/5 border border-white/15 text-white hover:bg-white/10 active:scale-95 transition-all"
          >
            <span className="material-icons text-xl">music_note</span>
            <span className="text-[10px] font-black uppercase tracking-wider">TikTok</span>
          </button>
        </div>

        {feedback && (
          <div className="mt-4 px-4 py-2.5 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#D4AF37] text-xs font-bold text-center animate-in fade-in duration-200">
            {feedback}
          </div>
        )}
      </div>
    </div>
  );
};

export default ShareEventModal;
