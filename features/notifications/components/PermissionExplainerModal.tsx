import React, { useState } from 'react';
import { NOTIFICATION_TEXTS } from '../config/notificationTexts.config';
import type { ExplainerOrigin } from '../hooks/usePushPermission';
import type { PushPermissionState } from '../types/Notification';

interface PermissionExplainerModalProps {
  isOpen: boolean;
  origin: ExplainerOrigin;
  status: PushPermissionState;
  requesting: boolean;
  onAllow: () => void;
  onDismiss: () => void;
  onOpenSettings: () => boolean;
}

export const PermissionExplainerModal: React.FC<PermissionExplainerModalProps> = ({
  isOpen,
  origin,
  status,
  requesting,
  onAllow,
  onDismiss,
  onOpenSettings,
}) => {
  const [settingsFallback, setSettingsFallback] = useState(false);

  if (!isOpen) return null;

  const isDenied = status === 'denied';
  const texts = NOTIFICATION_TEXTS.permissionExplainer;
  const title = isDenied
    ? texts.deniedTitle
    : origin === 'favorite'
      ? texts.favoriteTitle
      : texts.homeTitle;
  const description = isDenied
    ? texts.deniedDescription
    : origin === 'favorite'
      ? texts.favoriteDescription
      : texts.homeDescription;

  const handleOpenSettings = () => {
    const opened = onOpenSettings();
    if (!opened) setSettingsFallback(true);
  };

  return (
    <div
      className="fixed inset-0 z-[1300] bg-black/80 backdrop-blur-md flex items-center justify-center p-6 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-sm rounded-[32px] bg-[#161009] border border-white/10 p-7 text-center shadow-2xl space-y-5">
        <div className="w-16 h-16 mx-auto rounded-full bg-[#ECA413]/15 border border-[#ECA413]/30 flex items-center justify-center">
          <span className="material-icons text-[#ECA413] text-3xl">
            {isDenied ? 'notifications_off' : 'notifications_active'}
          </span>
        </div>

        <div className="space-y-2">
          <h3 className="text-lg font-black text-white uppercase tracking-tight">{title}</h3>
          <p className="text-xs text-white/70 leading-relaxed">{description}</p>
        </div>

        {settingsFallback && (
          <p className="text-[11px] text-[#ECA413] bg-[#ECA413]/10 border border-[#ECA413]/25 rounded-xl p-3">
            Abra Ajustes / Configurações do aparelho → +VAQUEJADA → Notificações para ativar.
          </p>
        )}

        <div className="space-y-2.5">
          {isDenied ? (
            <button
              type="button"
              onClick={handleOpenSettings}
              className="w-full min-h-[48px] rounded-2xl bg-[#ECA413] text-black font-black text-xs uppercase tracking-widest active:scale-95 transition-transform"
            >
              {texts.openSettingsButton}
            </button>
          ) : (
            <button
              type="button"
              disabled={requesting}
              onClick={onAllow}
              className="w-full min-h-[48px] rounded-2xl bg-[#ECA413] text-black font-black text-xs uppercase tracking-widest active:scale-95 transition-transform disabled:opacity-50"
            >
              {requesting ? 'Solicitando...' : texts.allowButton}
            </button>
          )}

          <button
            type="button"
            disabled={requesting}
            onClick={onDismiss}
            className="w-full min-h-[42px] rounded-xl text-white/50 font-black text-[11px] uppercase tracking-widest"
          >
            {texts.laterButton}
          </button>
        </div>
      </div>
    </div>
  );
};
