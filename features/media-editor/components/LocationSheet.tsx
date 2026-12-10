import React, { useEffect } from 'react';
import { checkMediaPermission, PermissionPromptModal } from '../../../shared/permissions';
import { useLocationPicker } from '../hooks/useLocationPicker';
import { buildManualPlace, formatLocationLabel } from '../services/placesService';
import { LocationPlace } from '../types/editor.types';

interface LocationSheetProps {
  isOpen: boolean;
  hasCurrentLocationTag: boolean;
  onSelectPlace: (place: LocationPlace) => void;
  onRemoveTag: () => void;
  onClose: () => void;
}

export const LocationSheet: React.FC<LocationSheetProps> = ({
  isOpen,
  hasCurrentLocationTag,
  onSelectPlace,
  onRemoveTag,
  onClose,
}) => {
  const picker = useLocationPicker(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    checkMediaPermission('location').then((status) => {
      if (!cancelled && status === 'undecided') {
        picker.setPermissionPromptStatus('undecided');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleUseCurrentGps = async () => {
    const place = await picker.requestCurrentLocationWithPermission();
    if (place) {
      onSelectPlace(place);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1210] bg-black/75 backdrop-blur-sm flex items-end justify-center animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md h-[78vh] bg-[#161009] border-t border-white/10 rounded-t-[32px] flex flex-col overflow-hidden shadow-2xl animate-in slide-in-from-bottom-6 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mt-3 mb-2" />

        {/* Header */}
        <div className="px-5 py-3 border-b border-white/10 flex items-center justify-between">
          <div>
            <p className="text-[9px] font-black uppercase tracking-[0.2em] text-[#ECA413]">
              Localização (Opcional)
            </p>
            <h3 className="text-sm font-black text-white uppercase tracking-tight">
              Marcar Local da Foto
            </h3>
          </div>
          <div className="flex items-center gap-2">
            {hasCurrentLocationTag && (
              <button
                type="button"
                onClick={() => {
                  onRemoveTag();
                  onClose();
                }}
                className="min-h-[36px] px-3 rounded-full bg-red-500/15 border border-red-500/30 text-red-300 text-[10px] font-black uppercase tracking-wider"
              >
                Remover
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar busca de localização"
              className="w-10 h-10 min-w-[44px] min-h-[44px] rounded-full bg-white/5 text-white/70 flex items-center justify-center"
            >
              <span className="material-icons">close</span>
            </button>
          </div>
        </div>

        {/* Busca + Botão GPS */}
        <div className="p-4 space-y-3 border-b border-white/5">
          <div className="flex items-center gap-2.5 bg-white/5 border border-white/10 rounded-2xl px-4 py-2.5 focus-within:border-[#ECA413]">
            <span className="material-icons text-[#ECA413] text-lg">search</span>
            <input
              type="text"
              autoFocus
              value={picker.query}
              onChange={(e) => picker.setQuery(e.target.value)}
              placeholder="Buscar parque, arena, cidade..."
              className="flex-1 bg-transparent text-sm text-white placeholder:text-white/30 outline-none"
            />
            {picker.query && (
              <button
                type="button"
                onClick={() => picker.setQuery('')}
                aria-label="Limpar busca"
                className="text-white/40 hover:text-white"
              >
                <span className="material-icons text-base">close</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleUseCurrentGps}
            disabled={picker.detectingGps}
            className="w-full min-h-[46px] rounded-2xl bg-[#ECA413]/15 border border-[#ECA413]/35 text-[#ECA413] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-50"
          >
            <span className="material-icons text-lg">
              {picker.detectingGps ? 'gps_not_fixed' : 'my_location'}
            </span>
            <span>
              {picker.detectingGps ? 'Buscando sua localização...' : 'Usar minha localização atual'}
            </span>
          </button>

          <p className="text-[10px] text-white/45 text-center leading-snug">
            A marcação é opcional. Os dados GPS originais da foto são removidos por privacidade.
          </p>
        </div>

        {/* Lista de lugares */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
          {picker.loading && (
            <div className="py-10 text-center space-y-2">
              <div className="w-7 h-7 mx-auto rounded-full border-2 border-[#ECA413] border-t-transparent animate-spin" />
              <p className="text-[11px] font-bold text-white/50 uppercase tracking-widest">
                Buscando locais...
              </p>
            </div>
          )}

          {!picker.loading && picker.error && (
            <div className="rounded-2xl bg-red-950/70 border border-red-500/30 p-4 text-xs text-red-100">
              {picker.error}
            </div>
          )}

          {!picker.loading && picker.query.trim().length >= 2 && (
            <button
              type="button"
              onClick={() => onSelectPlace(buildManualPlace(picker.query))}
              className="w-full text-left p-3.5 rounded-2xl bg-[#ECA413]/10 border border-[#ECA413]/30 flex items-center gap-3 active:scale-[0.99] transition-transform"
            >
              <span className="material-icons text-[#ECA413]">add_location_alt</span>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-black text-white truncate">
                  Usar "{picker.query.trim()}"
                </p>
                <p className="text-[10px] text-white/55">Marcar local personalizado</p>
              </div>
            </button>
          )}

          {!picker.loading && picker.places.length === 0 && !picker.error && (
            <div className="py-10 text-center">
              <span className="material-icons text-4xl text-white/20 mb-2">location_off</span>
              <p className="text-xs font-bold text-white/45">
                Nenhum local encontrado. Digite acima para marcar manualmente.
              </p>
            </div>
          )}

          {!picker.loading &&
            picker.places.map((place) => (
              <button
                key={place.id}
                type="button"
                onClick={() => onSelectPlace(place)}
                className="w-full text-left p-3.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center gap-3 active:scale-[0.99] transition-all"
              >
                <div className="w-10 h-10 rounded-xl bg-[#ECA413]/15 flex items-center justify-center shrink-0">
                  <span className="material-icons text-[#ECA413] text-lg">
                    {place.source === 'vaquejada_park' ? 'stadium' : 'place'}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-black text-white truncate">{place.name}</p>
                  <p className="text-[10px] font-semibold text-white/50 truncate">
                    {formatLocationLabel(place)}
                  </p>
                </div>
                {typeof place.distanceKm === 'number' && (
                  <span className="text-[10px] font-black text-[#ECA413] shrink-0">
                    {place.distanceKm} km
                  </span>
                )}
              </button>
            ))}
        </div>
      </div>

      <PermissionPromptModal
        isOpen={Boolean(picker.permissionPromptStatus)}
        kind="location"
        status={picker.permissionPromptStatus || 'undecided'}
        onAllow={async () => {
          const place = await picker.handleAllowLocationPermission();
          if (place) {
            onSelectPlace(place);
          }
        }}
        onDismiss={() => picker.setPermissionPromptStatus(null)}
        onFallbackManualLocation={() => picker.setPermissionPromptStatus(null)}
      />
    </div>
  );
};
