import React, { useEffect, useState } from 'react';
import {
  checkMediaPermission,
  fetchNearbyPlaces,
  getCurrentCoordinates,
  MediaPermissionStatus,
  openAppSettings,
  PermissionExplainerModal,
  requestMediaPermission,
  searchPlacesByQuery,
  SelectedLocation,
} from '../../../shared/media';

interface LocationPickerProps {
  value: SelectedLocation | null;
  onChange: (next: SelectedLocation | null) => void;
}

export const LocationPicker: React.FC<LocationPickerProps> = ({ value, onChange }) => {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SelectedLocation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [permModalStatus, setPermModalStatus] = useState<MediaPermissionStatus | null>(null);

  useEffect(() => {
    if (!sheetOpen || query.trim().length < 2) return;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        setResults(await searchPlacesByQuery(query));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao buscar local.');
      } finally {
        setLoading(false);
      }
    }, 380);
    return () => window.clearTimeout(timer);
  }, [query, sheetOpen]);

  const loadGps = async () => {
    setLoading(true);
    setError(null);
    try {
      const coords = await getCurrentCoordinates();
      const places = await fetchNearbyPlaces(coords.latitude, coords.longitude);
      setResults(places);
    } catch {
      setError('Digite o nome da cidade ou parque manualmente acima.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpen = async () => {
    const status = await checkMediaPermission('location');
    if (status === 'granted') {
      setSheetOpen(true);
      void loadGps();
      return;
    }
    setPermModalStatus(status);
  };

  const handleConfirmAllow = async () => {
    const next = await requestMediaPermission('location');
    setPermModalStatus(null);
    setSheetOpen(true);
    if (next === 'granted') {
      void loadGps();
    } else {
      setError('Sem acesso ao GPS. Você pode pesquisar ou digitar manualmente o local.');
    }
  };

  return (
    <>
      <div className="rounded-2xl bg-[#1A1108] border border-white/10 p-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => void handleOpen()}
          className="flex-1 min-h-[44px] flex items-center gap-2.5 text-left"
        >
          <span className="material-icons text-[#ECA413]">location_on</span>
          <span className="text-xs font-bold text-white truncate">
            {value ? value.label : 'Adicionar localização'}
          </span>
        </button>

        {value && (
          <button
            type="button"
            aria-label="Remover localização"
            onClick={() => onChange(null)}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-white/50"
          >
            <span className="material-icons text-lg">close</span>
          </button>
        )}
      </div>

      {sheetOpen && (
        <div className="fixed inset-0 z-[1480] bg-black/80 backdrop-blur-sm flex items-end justify-center">
          <div
            className="w-full max-w-md bg-[#161009] border-t border-white/15 rounded-t-[28px] p-5 space-y-3 max-h-[70vh] flex flex-col"
            style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom, 0px))' }}
          >
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black uppercase tracking-widest text-[#ECA413]">
                Localização da Publicação
              </h4>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setSheetOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-white/70"
              >
                <span className="material-icons">close</span>
              </button>
            </div>

            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ex.: Bom Conselho, Parque..."
              className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/10 px-4 text-sm text-white outline-none focus:border-[#ECA413]"
            />

            {query.trim().length >= 2 && (
              <button
                type="button"
                onClick={() => {
                  onChange({
                    label: query.trim().slice(0, 80),
                    latitude: null,
                    longitude: null,
                  });
                  setSheetOpen(false);
                }}
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#ECA413]/15 border border-[#ECA413]/40 text-[#ECA413] text-xs font-black text-left"
              >
                Usar "{query.trim()}"
              </button>
            )}

            {loading && <p className="text-xs text-[#ECA413]">Buscando locais...</p>}
            {error && <p className="text-xs text-white/60">{error}</p>}

            <div className="flex-1 overflow-y-auto space-y-2">
              {results.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    onChange(item);
                    setSheetOpen(false);
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-left flex items-center gap-2"
                >
                  <span className="material-icons text-[#ECA413] text-base">location_on</span>
                  <span className="text-xs font-bold text-white truncate">{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <PermissionExplainerModal
        isOpen={permModalStatus !== null}
        kind="location"
        status={permModalStatus ?? 'undecided'}
        title="Adicionar localização"
        description="Permita acesso à localização para sugerirmos cidades e parques próximos à sua publicação."
        onAllow={() => void handleConfirmAllow()}
        onOpenSettings={openAppSettings}
        onClose={() => {
          setPermModalStatus(null);
          setSheetOpen(true);
        }}
        onSkipOptional={() => {
          setPermModalStatus(null);
          setSheetOpen(true);
        }}
        skipOptionalLabel="Digitar manualmente"
      />
    </>
  );
};
