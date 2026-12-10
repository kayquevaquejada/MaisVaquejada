import React, { useState, useRef, useEffect } from 'react';
import { ToastBanner, ToastBannerState } from '../../../shared/components/ToastBanner';
import { getFilterPresetById } from '../config/filters.config';
import { useEditorState } from '../hooks/useEditorState';
import { useFilters } from '../hooks/useFilters';
import { useRenderFinalImage } from '../hooks/useRenderFinalImage';
import { MAX_TEXT_LAYERS, useTextLayers } from '../hooks/useTextLayers';
import { buildPreviewCssFilter, scaleFilterParams } from '../services/filterEngine';
import { formatLocationLabel } from '../services/placesService';
import {
  EditorMode,
  EditorResult,
  LocationPlace,
  LocationTag,
} from '../types/editor.types';
import { EditorToolbar } from '../components/EditorToolbar';
import { FeedCropControls } from '../components/FeedCropControls';
import { FilterStrip } from '../components/FilterStrip';
import { LocationSheet } from '../components/LocationSheet';
import { LocationSticker } from '../components/LocationSticker';
import { TextLayerItem } from '../components/TextLayerItem';
import { TextStyleBar } from '../components/TextStyleBar';
import { TrashZone } from '../components/TrashZone';

interface MediaEditorScreenProps {
  isOpen: boolean;
  imageUri: string;
  sourceBlob?: Blob;
  mode: EditorMode;
  onBack: () => void;
  onComplete: (result: EditorResult) => void;
}

export const MediaEditorScreen: React.FC<MediaEditorScreenProps> = ({
  isOpen,
  imageUri,
  sourceBlob,
  mode,
  onBack,
  onComplete,
}) => {
  const editor = useEditorState(mode);
  const { filters, thumbnails } = useFilters(imageUri, sourceBlob);
  const { rendering, renderError, renderFinal, clearRenderError } = useRenderFinalImage();
  const textCtrl = useTextLayers({
    mode,
    textLayers: editor.state.textLayers,
    commitChange: editor.commitChange,
    updateTransient: editor.updateTransient,
  });

  const frameRef = useRef<HTMLDivElement | null>(null);
  const trashZoneRef = useRef<HTMLDivElement | null>(null);
  const [frameDims, setFrameDims] = useState({ width: 360, height: 640 });
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageLoadError, setImageLoadError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [toast, setToast] = useState<ToastBannerState | null>(null);

  // Estado da lixeira ao arrastar textos/etiqueta
  const [draggingInfo, setDraggingInfo] = useState<{
    active: boolean;
    overTrash: boolean;
  }>({ active: false, overTrash: false });

  // Pan da imagem no recorte do Feed
  const panStartRef = useRef<{
    x: number;
    y: number;
    ox: number;
    oy: number;
    recorded: boolean;
  } | null>(null);

  useEffect(() => {
    setImageLoaded(false);
    setImageLoadError(null);
  }, [imageUri]);

  useEffect(() => {
    const el = frameRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setFrameDims({ width: rect.width, height: rect.height });
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [isOpen, editor.state.crop.aspect]);

  if (!isOpen) return null;

  const triggerHaptic = (ms = 12) => {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(ms);
    }
  };

  const isPointInTrash = (clientX: number, clientY: number): boolean => {
    const zone = trashZoneRef.current;
    if (!zone) return false;
    const r = zone.getBoundingClientRect();
    const pad = 20;
    return (
      clientX >= r.left - pad &&
      clientX <= r.right + pad &&
      clientY >= r.top - pad &&
      clientY <= r.bottom + pad
    );
  };

  const handleBackPress = () => {
    if (rendering) return;
    if (editor.hasChanges) {
      setConfirmDiscard(true);
      return;
    }
    onBack();
  };

  const handleAddText = () => {
    triggerHaptic();
    editor.setActiveTool('none');
    const { limitReached } = textCtrl.createTextLayer();
    if (limitReached) {
      setToast({
        message: `Limite máximo de ${MAX_TEXT_LAYERS} caixas de texto atingido.`,
        type: 'info',
      });
    }
  };

  const handleToggleLocation = async () => {
    triggerHaptic();
    if (editor.activeTool === 'location') {
      editor.setActiveTool('none');
      return;
    }
    editor.setActiveTool('location');
  };

  const handleSelectPlace = (place: LocationPlace) => {
    const tag: LocationTag = {
      id: place.id,
      label: formatLocationLabel(place),
      name: place.name,
      city: place.city,
      state: place.state,
      lat: place.lat,
      lng: place.lng,
      x: editor.state.locationTag?.x ?? 0.5,
      y: editor.state.locationTag?.y ?? (mode === 'story' ? 0.72 : 0.84),
      scale: editor.state.locationTag?.scale ?? 1,
      rotation: editor.state.locationTag?.rotation ?? 0,
    };
    editor.setLocationTag(tag);
    editor.setActiveTool('none');
    triggerHaptic();
  };

  const handleConfirmRender = async () => {
    triggerHaptic(18);
    const result = await renderFinal({
      imageUri,
      sourceBlob,
      mode,
      crop: editor.state.crop,
      filterId: editor.state.filterId,
      filterIntensity: editor.state.filterIntensity,
      textLayers: editor.state.textLayers,
      locationTag: editor.state.locationTag,
    });
    if (result) {
      onComplete(result);
    }
  };

  const activeFilterParams = scaleFilterParams(
    getFilterPresetById(editor.state.filterId).params,
    editor.state.filterIntensity
  );
  const cssFilter = buildPreviewCssFilter(
    editor.state.filterId,
    editor.state.filterIntensity
  );

  const cropAspectClass =
    mode === 'story'
      ? 'aspect-[9/16]'
      : editor.state.crop.aspect === '1:1'
        ? 'aspect-square'
        : 'aspect-[4/5]';

  return (
    <div className="fixed inset-0 h-[100dvh] z-[1180] bg-[#0F0A05] flex flex-col overflow-hidden select-none">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {/* Topo com ferramentas */}
      <EditorToolbar
        mode={mode}
        activeTool={editor.activeTool}
        hasLocation={Boolean(editor.state.locationTag)}
        hasFilter={editor.state.filterId !== 'original'}
        textCount={editor.state.textLayers.length}
        onBack={handleBackPress}
        onAddText={handleAddText}
        onToggleLocation={handleToggleLocation}
        onToggleFilters={() => {
          triggerHaptic();
          editor.setActiveTool(editor.activeTool === 'filters' ? 'none' : 'filters');
        }}
        onToggleCrop={
          mode === 'feed'
            ? () => {
                triggerHaptic();
                editor.setActiveTool(editor.activeTool === 'crop' ? 'none' : 'crop');
              }
            : undefined
        }
      />

      {/* Área Central da Imagem */}
      <div
        className="flex-1 flex items-center justify-center px-3 pt-[calc(env(safe-area-inset-top)+4rem)] pb-28 overflow-hidden relative"
        onClick={() => {
          textCtrl.setSelectedLayerId(null);
          if (editor.activeTool === 'filters' || editor.activeTool === 'crop') {
            editor.setActiveTool('none');
          }
        }}
      >
        <div
          ref={frameRef}
          onPointerDown={(e) => {
            if (mode !== 'feed' || editor.state.crop.zoom <= 1) return;
            panStartRef.current = {
              x: e.clientX,
              y: e.clientY,
              ox: editor.state.crop.offsetX,
              oy: editor.state.crop.offsetY,
              recorded: false,
            };
          }}
          onPointerMove={(e) => {
            if (!panStartRef.current || mode !== 'feed') return;
            const dx = (e.clientX - panStartRef.current.x) / (frameDims.width || 360);
            const dy = (e.clientY - panStartRef.current.y) / (frameDims.height || 450);
            if (!panStartRef.current.recorded) {
              editor.recordCheckpoint();
              panStartRef.current.recorded = true;
            }
            editor.setCropOffset(panStartRef.current.ox + dx, panStartRef.current.oy + dy);
          }}
          onPointerUp={() => {
            panStartRef.current = null;
          }}
          className={`relative w-full max-w-[420px] ${cropAspectClass} max-h-full rounded-[28px] overflow-hidden bg-black border border-white/10 shadow-2xl flex items-center justify-center`}
          style={{ touchAction: mode === 'feed' && editor.state.crop.zoom > 1 ? 'none' : 'auto' }}
        >
          {!imageLoaded && !imageLoadError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-neutral-950 z-10">
              <div className="w-8 h-8 rounded-full border-2 border-[#ECA413] border-t-transparent animate-spin mb-2" />
              <span className="text-[10px] font-black uppercase tracking-widest text-white/50">
                Carregando imagem...
              </span>
            </div>
          )}

          {imageLoadError ? (
            <div className="p-6 text-center space-y-3">
              <span className="material-icons text-4xl text-red-400">broken_image</span>
              <p className="text-xs font-bold text-red-200">{imageLoadError}</p>
            </div>
          ) : (
            <img
              src={imageUri}
              alt="Mídia em edição"
              onLoad={() => setImageLoaded(true)}
              onError={() => setImageLoadError('Não foi possível exibir a imagem selecionada.')}
              draggable={false}
              className="w-full h-full object-cover transition-[filter] duration-150 pointer-events-none"
              style={{
                filter: cssFilter,
                transform:
                  mode === 'feed'
                    ? `translate(${editor.state.crop.offsetX * 100}%, ${editor.state.crop.offsetY * 100}%) scale(${editor.state.crop.zoom})`
                    : 'none',
              }}
            />
          )}

          {/* Vinheta da pré-visualização */}
          {editor.state.filterId !== 'original' && activeFilterParams.vignette > 0 && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `radial-gradient(circle, rgba(0,0,0,0) 42%, rgba(10,7,4,${Math.min(
                  0.75,
                  activeFilterParams.vignette
                )}) 100%)`,
              }}
            />
          )}

          {/* Guias de área segura do Story ao arrastar elementos */}
          {mode === 'story' && draggingInfo.active && (
            <>
              <div className="absolute top-[13%] left-0 right-0 border-t border-dashed border-[#ECA413]/60 pointer-events-none z-30" />
              <div className="absolute bottom-[16%] left-0 right-0 border-t border-dashed border-[#ECA413]/60 pointer-events-none z-30" />
            </>
          )}

          {/* Camadas de texto */}
          {editor.state.textLayers.map((layer) => (
            <TextLayerItem
              key={layer.id}
              layer={layer}
              frameWidth={frameDims.width}
              frameHeight={frameDims.height}
              isSelected={textCtrl.selectedLayerId === layer.id}
              isEditing={textCtrl.editingLayerId === layer.id}
              onStartGesture={editor.recordCheckpoint}
              onBringToFront={() => textCtrl.bringToFront(layer.id)}
              onTransform={(patch) => textCtrl.updateLayerTransform(layer.id, patch)}
              onTapToEdit={() => {
                editor.recordCheckpoint();
                textCtrl.setEditingLayerId(layer.id);
              }}
              onDragStateChange={(dragging, cx, cy) => {
                setDraggingInfo({
                  active: dragging,
                  overTrash:
                    dragging && typeof cx === 'number' && typeof cy === 'number'
                      ? isPointInTrash(cx, cy)
                      : false,
                });
              }}
              onDragEndDeleteCheck={(cx, cy) => {
                if (isPointInTrash(cx, cy)) {
                  triggerHaptic(20);
                  textCtrl.removeTextLayer(layer.id);
                  return true;
                }
                return false;
              }}
            />
          ))}

          {/* Etiqueta única de localização */}
          {editor.state.locationTag && (
            <LocationSticker
              tag={editor.state.locationTag}
              frameWidth={frameDims.width}
              frameHeight={frameDims.height}
              onStartGesture={editor.recordCheckpoint}
              onTransform={editor.updateLocationTransform}
              onTapToChange={() => editor.setActiveTool('location')}
              onDragStateChange={(dragging, cx, cy) => {
                setDraggingInfo({
                  active: dragging,
                  overTrash:
                    dragging && typeof cx === 'number' && typeof cy === 'number'
                      ? isPointInTrash(cx, cy)
                      : false,
                });
              }}
              onDragEndDeleteCheck={(cx, cy) => {
                if (isPointInTrash(cx, cy)) {
                  triggerHaptic(20);
                  editor.setLocationTag(null);
                  return true;
                }
                return false;
              }}
            />
          )}

          {/* Processamento final */}
          {rendering && (
            <div className="absolute inset-0 bg-black/75 backdrop-blur-sm flex flex-col items-center justify-center z-50">
              <div className="w-10 h-10 rounded-full border-4 border-[#ECA413]/25 border-t-[#ECA413] animate-spin mb-3" />
              <p className="text-xs font-black uppercase tracking-widest text-white">
                Aplicando edições...
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Lixeira durante arraste */}
      <TrashZone
        visible={draggingInfo.active}
        isActive={draggingInfo.overTrash}
        zoneRef={trashZoneRef}
      />

      {/* Painel inferior: Filtros, Recorte ou Barra Principal */}
      {editor.activeTool === 'filters' ? (
        <div className="fixed bottom-0 left-0 right-0 z-40 max-w-md mx-auto">
          <FilterStrip
            filters={filters}
            thumbnails={thumbnails}
            fallbackUrl={imageUri}
            selectedFilterId={editor.state.filterId}
            intensity={editor.state.filterIntensity}
            onSelectFilter={(id) => editor.selectFilter(id)}
            onStartIntensityDrag={editor.recordCheckpoint}
            onChangeIntensity={editor.setFilterIntensity}
            onClose={() => editor.setActiveTool('none')}
          />
        </div>
      ) : editor.activeTool === 'crop' && mode === 'feed' ? (
        <div className="fixed bottom-0 left-0 right-0 z-40 max-w-md mx-auto">
          <FeedCropControls
            crop={editor.state.crop}
            onChangeAspect={editor.setCropAspect}
            onStartZoom={editor.recordCheckpoint}
            onChangeZoom={editor.setCropZoom}
            onResetPosition={() => {
              editor.recordCheckpoint();
              editor.setCropOffset(0, 0);
              editor.setCropZoom(1);
            }}
            onClose={() => editor.setActiveTool('none')}
          />
        </div>
      ) : (
        !draggingInfo.active && (
          <footer className="fixed bottom-0 left-0 right-0 z-40 p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] bg-gradient-to-t from-black via-black/90 to-transparent">
            <div className="max-w-md mx-auto space-y-2.5">
              {renderError && (
                <div
                  className="rounded-2xl bg-red-950/90 border border-red-500/40 p-3 flex items-center gap-2.5"
                  role="alert"
                >
                  <span className="material-icons text-red-400 text-base">error_outline</span>
                  <p className="flex-1 text-xs font-bold text-red-100">{renderError}</p>
                  <button
                    type="button"
                    onClick={clearRenderError}
                    className="text-white/60 hover:text-white"
                  >
                    <span className="material-icons text-sm">close</span>
                  </button>
                </div>
              )}

              <div className="flex items-center gap-3">
                {editor.canUndo && (
                  <button
                    type="button"
                    onClick={editor.undo}
                    disabled={rendering}
                    aria-label="Desfazer última edição"
                    className="min-w-[44px] min-h-[50px] px-4 rounded-2xl bg-white/10 border border-white/15 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 active:scale-95 transition-transform disabled:opacity-40"
                  >
                    <span className="material-icons text-base">undo</span>
                    <span>Desfazer</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleConfirmRender}
                  disabled={rendering || !imageLoaded || Boolean(imageLoadError)}
                  className="flex-1 min-h-[50px] rounded-2xl bg-[#ECA413] text-black font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 shadow-xl shadow-[#ECA413]/25 active:scale-[0.98] transition-transform disabled:opacity-50"
                >
                  <span>
                    {rendering
                      ? 'Processando...'
                      : mode === 'story'
                        ? 'Publicar Story'
                        : 'Avançar'}
                  </span>
                  <span className="material-icons text-lg">
                    {mode === 'story' ? 'send' : 'arrow_forward'}
                  </span>
                </button>
              </div>
            </div>
          </footer>
        )
      )}

      {/* Editor de texto inline + barra de estilo */}
      {textCtrl.editingLayer && (
        <TextStyleBar
          layer={textCtrl.editingLayer}
          onChangeText={(txt) => textCtrl.updateLayerText(textCtrl.editingLayer!.id, txt)}
          onChangeStyle={(patch) => textCtrl.updateLayerStyle(textCtrl.editingLayer!.id, patch)}
          onDone={() => textCtrl.finishEditingLayer()}
          onDelete={() => textCtrl.removeTextLayer(textCtrl.editingLayer!.id)}
        />
      )}

      {/* Painel de localização */}
      <LocationSheet
        isOpen={editor.activeTool === 'location'}
        hasCurrentLocationTag={Boolean(editor.state.locationTag)}
        onSelectPlace={handleSelectPlace}
        onRemoveTag={() => editor.setLocationTag(null)}
        onClose={() => editor.setActiveTool('none')}
      />

      {/* Confirmação ao voltar com edições */}
      {confirmDiscard && (
        <div
          className="fixed inset-0 z-[1260] bg-black/80 backdrop-blur-sm flex items-center justify-center p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Descartar edições?"
        >
          <div className="w-full max-w-xs rounded-[28px] bg-[#161009] border border-white/10 p-6 text-center shadow-2xl">
            <h3 className="text-base font-black text-white uppercase tracking-tight mb-2">
              Descartar edições?
            </h3>
            <p className="text-xs text-white/60 leading-relaxed mb-6">
              Se você voltar agora, os filtros, textos e marcações feitos nesta foto serão perdidos.
            </p>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscard(false);
                  onBack();
                }}
                className="w-full min-h-[44px] rounded-2xl bg-red-500 text-white font-black text-xs uppercase tracking-widest active:scale-95 transition-transform"
              >
                Descartar
              </button>
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="w-full min-h-[44px] rounded-2xl bg-white/10 text-white font-black text-xs uppercase tracking-widest active:scale-95 transition-transform"
              >
                Continuar editando
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
