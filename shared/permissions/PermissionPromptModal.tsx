import React, { useState } from 'react';
import { MediaPermissionKind, MediaPermissionStatus, openAppSettings } from './permissionService';

interface PermissionPromptModalProps {
  isOpen: boolean;
  kind: MediaPermissionKind;
  status: MediaPermissionStatus;
  title?: string;
  description?: string;
  onAllow: () => void;
  onDismiss: () => void;
  onFallbackGallery?: () => void;
  onFallbackManualLocation?: () => void;
}

export const PermissionPromptModal: React.FC<PermissionPromptModalProps> = ({
  isOpen,
  kind,
  status,
  title,
  description,
  onAllow,
  onDismiss,
  onFallbackGallery,
  onFallbackManualLocation,
}) => {
  const [settingsHint, setSettingsHint] = useState(false);

  if (!isOpen) return null;

  const isDeniedOrRestricted = status === 'denied' || status === 'restricted';
  const defaultTitle = isDeniedOrRestricted
    ? kind === 'camera'
      ? 'Acesso à câmera bloqueado'
      : kind === 'location'
        ? 'Acesso à localização bloqueado'
        : 'Acesso à galeria bloqueado'
    : kind === 'camera'
      ? 'Permitir uso da câmera'
      : kind === 'location'
        ? 'Marcar local da foto'
        : 'Permitir acesso à galeria';

  const defaultDescription = isDeniedOrRestricted
    ? kind === 'camera'
      ? 'Você negou o acesso à câmera. Abra as configurações do aplicativo para ativar a câmera e publicar seus momentos no +VAQUEJADA.'
      : kind === 'location'
        ? 'Você negou o acesso ao GPS. Você pode abrir as configurações ou buscar o local manualmente sem usar o GPS.'
        : 'Você negou o acesso às fotos. Abra as configurações do aplicativo para selecionar imagens da galeria.'
    : kind === 'camera'
      ? 'Precisamos da câmera para você publicar seus Stories.'
      : kind === 'location'
        ? 'Usamos sua localização apenas para marcar o local da foto'
        : 'Precisamos acessar sua galeria para você escolher fotos e vídeos.';

  const handleOpenSettings = () => {
    const opened = openAppSettings();
    if (!opened) {
      setSettingsHint(true);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1200] bg-black/85 backdrop-blur-md flex items-center justify-center p-6 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label={title || defaultTitle}
    >
      <div className="w-full max-w-sm rounded-[32px] bg-[#161009] border border-white/10 p-7 text-center shadow-2xl">
        <div className="w-16 h-16 mx-auto mb-5 rounded-full bg-[#ECA413]/15 border border-[#ECA413]/30 flex items-center justify-center">
          <span className="material-icons text-3xl text-[#ECA413]">
            {isDeniedOrRestricted
              ? kind === 'location'
                ? 'location_off'
                : 'no_photography'
              : kind === 'camera'
                ? 'photo_camera'
                : kind === 'location'
                  ? 'location_on'
                  : 'photo_library'}
          </span>
        </div>

        <h3 className="text-lg font-black text-white uppercase tracking-tight mb-2">
          {title || defaultTitle}
        </h3>
        <p className="text-xs text-white/65 leading-relaxed mb-6">
          {description || defaultDescription}
        </p>

        {settingsHint && (
          <div className="mb-5 p-3 rounded-2xl bg-white/5 border border-white/10 text-[11px] text-white/75 leading-relaxed">
            Vá em <strong>Ajustes / Configurações &gt; +Vaquejada</strong> e habilite a permissão de{' '}
            <strong>{kind === 'camera' ? 'Câmera' : kind === 'location' ? 'Localização' : 'Fotos'}</strong>.
          </div>
        )}

        <div className="space-y-2.5">
          {isDeniedOrRestricted ? (
            <button
              type="button"
              onClick={handleOpenSettings}
              aria-label="Abrir configurações do aplicativo"
              className="w-full min-h-[48px] rounded-2xl bg-[#ECA413] text-black font-black text-xs uppercase tracking-widest active:scale-95 transition-transform"
            >
              Abrir configurações
            </button>
          ) : (
            <button
              type="button"
              onClick={onAllow}
              aria-label="Permitir acesso"
              className="w-full min-h-[48px] rounded-2xl bg-[#ECA413] text-black font-black text-xs uppercase tracking-widest active:scale-95 transition-transform"
            >
              Permitir
            </button>
          )}

          {isDeniedOrRestricted && onFallbackGallery && (
            <button
              type="button"
              onClick={onFallbackGallery}
              aria-label="Escolher foto da galeria"
              className="w-full min-h-[44px] rounded-2xl bg-white/10 border border-white/15 text-white font-black text-[11px] uppercase tracking-widest active:scale-95 transition-transform"
            >
              Escolher da galeria
            </button>
          )}

          {isDeniedOrRestricted && onFallbackManualLocation && (
            <button
              type="button"
              onClick={onFallbackManualLocation}
              aria-label="Buscar local manualmente"
              className="w-full min-h-[44px] rounded-2xl bg-white/10 border border-white/15 text-white font-black text-[11px] uppercase tracking-widest active:scale-95 transition-transform"
            >
              Buscar local manualmente
            </button>
          )}

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Agora não"
            className="w-full min-h-[44px] rounded-2xl text-white/50 font-black text-[11px] uppercase tracking-widest hover:text-white transition-colors"
          >
            Agora não
          </button>
        </div>
      </div>
    </div>
  );
};
