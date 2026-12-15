import React from 'react';
import { MediaPermissionKind, MediaPermissionStatus } from './types';

interface PermissionExplainerModalProps {
  isOpen: boolean;
  kind: MediaPermissionKind;
  status: MediaPermissionStatus;
  title: string;
  description: string;
  requesting?: boolean;
  onAllow: () => void;
  onOpenSettings: () => void;
  onClose: () => void;
  onSkipOptional?: () => void;
  skipOptionalLabel?: string;
}

const ICONS: Record<MediaPermissionKind, string> = {
  camera: 'photo_camera',
  microphone: 'mic',
  photos: 'photo_library',
  location: 'location_on',
};

export const PermissionExplainerModal: React.FC<PermissionExplainerModalProps> = ({
  isOpen,
  kind,
  status,
  title,
  description,
  requesting = false,
  onAllow,
  onOpenSettings,
  onClose,
  onSkipOptional,
  skipOptionalLabel,
}) => {
  if (!isOpen) return null;

  const isBlocked = status === 'denied' || status === 'restricted';

  return (
    <div
      className="fixed inset-0 z-[1500] bg-black/85 backdrop-blur-md flex items-center justify-center p-6 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mv-perm-title"
    >
      <div className="w-full max-w-sm rounded-[28px] bg-[#161009] border border-white/10 p-6 shadow-2xl space-y-5 text-center">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-[#ECA413]/15 border border-[#ECA413]/35 flex items-center justify-center">
          <span className="material-icons text-3xl text-[#ECA413]">{ICONS[kind]}</span>
        </div>

        <div className="space-y-2">
          <h3 id="mv-perm-title" className="text-base font-black uppercase tracking-tight text-white">
            {isBlocked
              ? status === 'restricted'
                ? 'Acesso restrito no aparelho'
                : 'Permissão necessária'
              : title}
          </h3>
          <p className="text-xs text-white/70 leading-relaxed">
            {isBlocked
              ? status === 'restricted'
                ? 'O acesso está bloqueado por restrições do aparelho (controle parental/MDM). Verifique os Ajustes do sistema.'
                : `${description} Como a permissão foi negada anteriormente, ative nas configurações do aparelho.`
              : description}
          </p>
        </div>

        <div className="space-y-2.5 pt-1">
          {isBlocked ? (
            <button
              type="button"
              onClick={onOpenSettings}
              className="w-full min-h-[48px] rounded-2xl bg-[#ECA413] text-black font-black text-xs uppercase tracking-widest active:scale-95 transition-transform"
            >
              Abrir configurações
            </button>
          ) : (
            <button
              type="button"
              disabled={requesting}
              onClick={onAllow}
              className="w-full min-h-[48px] rounded-2xl bg-[#ECA413] text-black font-black text-xs uppercase tracking-widest active:scale-95 transition-transform disabled:opacity-50"
            >
              {requesting ? 'Solicitando...' : 'Permitir'}
            </button>
          )}

          {onSkipOptional && skipOptionalLabel && (
            <button
              type="button"
              onClick={onSkipOptional}
              className="w-full min-h-[44px] rounded-2xl bg-white/10 text-white font-bold text-xs uppercase tracking-wider active:scale-95 transition-transform"
            >
              {skipOptionalLabel}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-2xl bg-white/5 text-white/60 font-bold text-xs uppercase tracking-widest active:scale-95 transition-transform"
          >
            Agora não
          </button>
        </div>
      </div>
    </div>
  );
};
