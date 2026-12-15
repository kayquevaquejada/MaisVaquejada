import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  EDITOR_TEXT_PALETTE,
  getFilterCss,
  MAX_TEXT_CHARS,
  MAX_TEXT_LAYERS,
  MEDIA_FILTERS,
  SAFE_TEXT_BOUNDS,
  triggerHaptic,
} from './constants';
import { processAndBurnPhoto } from './imageProcessor';
import { fetchNearbyPlaces, getCurrentCoordinates, searchPlacesByQuery } from './locationService';
import { createLogger } from './logger';
import { PermissionExplainerModal } from './PermissionExplainerModal';
import {
  checkMediaPermission,
  openAppSettings,
  requestMediaPermission,
} from './permissions';
import {
  CropAspectRatio,
  EditedMediaResult,
  LocationOverlayLayer,
  MediaFilterId,
  MediaKind,
  MediaOverlayLayer,
  MediaPermissionStatus,
  SelectedLocation,
  TextAlignment,
  TextOverlayLayer,
} from './types';

const logger = createLogger('MediaEditor');

export interface MediaEditorProps {
  mode: 'story' | 'feed';
  sourceBlob: Blob;
  sourcePreviewUrl: string;
  mediaType: MediaKind;
  width: number;
  height: number;
  durationSeconds: number;
  initialAspectRatio?: CropAspectRatio;
  initialFilterId?: MediaFilterId;
  initialOverlays?: MediaOverlayLayer[];
  initialLocation?: SelectedLocation | null;
  primaryButtonLabel: string;
  confirmDiscardMessage?: string;
  onCancel: () => void;
  onComplete: (result: EditedMediaResult) => void;
}

interface ActiveDragState {
  layerId: string;
  startX: number;
  startY: number;
  origX: number;
  origY: number;
  initialDist?: number;
  initialAngle?: number;
  origScale: number;
  origRotation: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function touchDistance(a: React.Touch, b: React.Touch): number {
  return Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
}

function touchAngleDeg(a: React.Touch, b: React.Touch): number {
  return (Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX) * 180) / Math.PI;
}

export const MediaEditor: React.FC<MediaEditorProps> = ({
  mode,
  sourceBlob,
  sourcePreviewUrl,
  mediaType,
  width,
  height,
  durationSeconds,
  initialAspectRatio,
  initialFilterId = 'normal',
  initialOverlays = [],
  initialLocation = null,
  primaryButtonLabel,
  confirmDiscardMessage = 'Descartar as edições feitas?',
  onCancel,
  onComplete,
}) => {
  const defaultAspect: CropAspectRatio = mode === 'story' ? '9:16' : initialAspectRatio || '4:5';
  const [aspectRatio, setAspectRatio] = useState<CropAspectRatio>(defaultAspect);
  const [cropZoom, setCropZoom] = useState(1);
  const [cropOffsetX, setCropOffsetX] = useState(0);
  const [cropOffsetY, setCropOffsetY] = useState(0);

  const [filterId, setFilterId] = useState<MediaFilterId>(initialFilterId);
  const [overlays, setOverlays] = useState<MediaOverlayLayer[]>(initialOverlays);
  const [selectedLocation, setSelectedLocation] = useState<SelectedLocation | null>(initialLocation);

  const [activeSheet, setActiveSheet] = useState<'none' | 'filters' | 'location' | 'crop'>('none');
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [textInput, setTextInput] = useState('');
  const [textColor, setTextColor] = useState<string>('#FFFFFF');
  const [textAlign, setTextAlign] = useState<TextAlignment>('center');
  const [textBgStyle, setTextBgStyle] = useState<'none' | 'translucent' | 'solid'>('translucent');
  const [textFontSize, setTextFontSize] = useState<number>(26);

  const [locationQuery, setLocationQuery] = useState('');
  const [locationResults, setLocationResults] = useState<SelectedLocation[]>([]);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [locationPermModal, setLocationPermModal] = useState<MediaPermissionStatus | null>(null);

  const [isOverTrash, setIsOverTrash] = useState(false);
  const [isDraggingLayer, setIsDraggingLayer] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [processError, setProcessError] = useState<string | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<ActiveDragState | null>(null);
  const panRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);

  const hasChanges =
    filterId !== 'normal' ||
    overlays.length > 0 ||
    selectedLocation !== null ||
    cropZoom !== 1 ||
    aspectRatio !== defaultAspect;

  const textCount = useMemo(
    () => overlays.filter((item) => item.kind === 'text').length,
    [overlays]
  );

  // Busca debounce de localização quando modal de local está aberto
  useEffect(() => {
    if (activeSheet !== 'location') return;
    if (locationQuery.trim().length < 2) return;
    const timer = window.setTimeout(async () => {
      setLocationLoading(true);
      setLocationError(null);
      try {
        const res = await searchPlacesByQuery(locationQuery);
        setLocationResults(res);
      } catch (err) {
        setLocationError(err instanceof Error ? err.message : 'Erro ao buscar local.');
      } finally {
        setLocationLoading(false);
      }
    }, 380);
    return () => window.clearTimeout(timer);
  }, [locationQuery, activeSheet]);

  const loadGpsPlaces = async () => {
    setLocationLoading(true);
    setLocationError(null);
    try {
      const coords = await getCurrentCoordinates();
      const nearby = await fetchNearbyPlaces(coords.latitude, coords.longitude);
      setLocationResults(nearby);
      if (nearby.length === 0) {
        setLocationError('Nenhum local próximo sugerido. Digite uma cidade ou parque acima.');
      }
    } catch (err) {
      logger.warn('GPS falhou no editor', err);
      setLocationError('Não foi possível obter GPS. Digite manualmente o local acima.');
    } finally {
      setLocationLoading(false);
    }
  };

  const handleOpenLocationTool = async () => {
    const status = await checkMediaPermission('location');
    if (status === 'granted') {
      setActiveSheet('location');
      void loadGpsPlaces();
      return;
    }
    setLocationPermModal(status);
  };

  const handleConfirmLocationPermission = async () => {
    const next = await requestMediaPermission('location');
    setLocationPermModal(null);
    setActiveSheet('location');
    if (next === 'granted') {
      void loadGpsPlaces();
    } else {
      setLocationError(
        'Localização não autorizada. Você ainda pode buscar um local manualmente acima.'
      );
    }
  };

  const handleOpenNewText = () => {
    if (textCount >= MAX_TEXT_LAYERS) {
      setProcessError(`Limite de ${MAX_TEXT_LAYERS} textos atingido.`);
      return;
    }
    setActiveSheet('none');
    setEditingTextId('__new__');
    setTextInput('');
    setTextColor('#FFFFFF');
    setTextAlign('center');
    setTextBgStyle('translucent');
    setTextFontSize(26);
  };

  const handleOpenExistingText = (layer: TextOverlayLayer) => {
    setActiveSheet('none');
    setEditingTextId(layer.id);
    setTextInput(layer.text);
    setTextColor(layer.color);
    setTextAlign(layer.align);
    setTextBgStyle(layer.backgroundStyle);
    setTextFontSize(layer.fontSizePx);
  };

  const handleSaveTextOverlay = () => {
    const clean = textInput.trim().slice(0, MAX_TEXT_CHARS);
    if (!clean) {
      if (editingTextId && editingTextId !== '__new__') {
        setOverlays((prev) => prev.filter((item) => item.id !== editingTextId));
      }
      setEditingTextId(null);
      return;
    }

    if (editingTextId === '__new__') {
      const nextLayer: TextOverlayLayer = {
        id: `txt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'text',
        text: clean,
        color: textColor,
        backgroundStyle: textBgStyle,
        fontSizePx: textFontSize,
        align: textAlign,
        x: 0.5,
        y: 0.45,
        scale: 1,
        rotationDeg: 0,
      };
      setOverlays((prev) => [...prev, nextLayer]);
    } else if (editingTextId) {
      setOverlays((prev) =>
        prev.map((item) =>
          item.id === editingTextId && item.kind === 'text'
            ? {
                ...item,
                text: clean,
                color: textColor,
                backgroundStyle: textBgStyle,
                fontSizePx: textFontSize,
                align: textAlign,
              }
            : item
        )
      );
    }
    setEditingTextId(null);
  };

  const handleSelectLocationTag = (loc: SelectedLocation) => {
    setSelectedLocation(loc);
    const sticker: LocationOverlayLayer = {
      id: 'loc_sticker',
      kind: 'location',
      label: loc.label,
      city: loc.city,
      state: loc.state,
      latitude: loc.latitude,
      longitude: loc.longitude,
      x: 0.5,
      y: 0.72,
      scale: 1,
    };
    setOverlays((prev) => [...prev.filter((item) => item.kind !== 'location'), sticker]);
    setActiveSheet('none');
  };

  const handleLayerTouchStart = (
    e: React.TouchEvent,
    layer: MediaOverlayLayer
  ) => {
    e.stopPropagation();
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    setIsDraggingLayer(true);

    const rot = layer.kind === 'text' ? layer.rotationDeg : 0;
    if (e.touches.length === 2) {
      dragRef.current = {
        layerId: layer.id,
        startX: (e.touches[0].clientX + e.touches[1].clientX) / 2,
        startY: (e.touches[0].clientY + e.touches[1].clientY) / 2,
        origX: layer.x,
        origY: layer.y,
        initialDist: touchDistance(e.touches[0], e.touches[1]),
        initialAngle: touchAngleDeg(e.touches[0], e.touches[1]),
        origScale: layer.scale,
        origRotation: rot,
      };
    } else {
      dragRef.current = {
        layerId: layer.id,
        startX: e.touches[0].clientX,
        startY: e.touches[0].clientY,
        origX: layer.x,
        origY: layer.y,
        origScale: layer.scale,
        origRotation: rot,
      };
    }
  };

  const handleLayerTouchMove = (e: React.TouchEvent) => {
    const drag = dragRef.current;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!drag || !rect) return;

    if (e.touches.length === 2 && drag.initialDist !== undefined && drag.initialAngle !== undefined) {
      const dist = touchDistance(e.touches[0], e.touches[1]);
      const angle = touchAngleDeg(e.touches[0], e.touches[1]);
      const nextScale = clamp(drag.origScale * (dist / Math.max(1, drag.initialDist)), 0.5, 2.8);
      const nextRot = drag.origRotation + (angle - drag.initialAngle);
      setOverlays((prev) =>
        prev.map((item) => {
          if (item.id !== drag.layerId) return item;
          if (item.kind === 'text') {
            return { ...item, scale: nextScale, rotationDeg: nextRot };
          }
          return { ...item, scale: nextScale };
        })
      );
      return;
    }

    const touch = e.touches[0];
    const dx = (touch.clientX - drag.startX) / Math.max(1, rect.width);
    const dy = (touch.clientY - drag.startY) / Math.max(1, rect.height);
    const nextX = clamp(drag.origX + dx, SAFE_TEXT_BOUNDS.minX, SAFE_TEXT_BOUNDS.maxX);
    const nextY = clamp(drag.origY + dy, SAFE_TEXT_BOUNDS.minY, 0.92);
    const trashHit = touch.clientY > rect.bottom - 90;
    setIsOverTrash(trashHit);

    setOverlays((prev) =>
      prev.map((item) => (item.id === drag.layerId ? { ...item, x: nextX, y: nextY } : item))
    );
  };

  const handleLayerTouchEnd = () => {
    const drag = dragRef.current;
    if (drag && isOverTrash) {
      setOverlays((prev) => {
        const target = prev.find((i) => i.id === drag.layerId);
        if (target?.kind === 'location') {
          setSelectedLocation(null);
        }
        return prev.filter((item) => item.id !== drag.layerId);
      });
    } else if (drag) {
      // Garante retorno dentro dos limites seguros após soltar
      setOverlays((prev) =>
        prev.map((item) =>
          item.id === drag.layerId
            ? {
                ...item,
                y: clamp(item.y, SAFE_TEXT_BOUNDS.minY, SAFE_TEXT_BOUNDS.maxY),
              }
            : item
        )
      );
    }
    dragRef.current = null;
    setIsDraggingLayer(false);
    setIsOverTrash(false);
  };

  const handleMouseDragStart = (e: React.MouseEvent, layer: MediaOverlayLayer) => {
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = layer.x;
    const origY = layer.y;
    setIsDraggingLayer(true);

    const onMove = (ev: MouseEvent) => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return;
      const dx = (ev.clientX - startX) / Math.max(1, rect.width);
      const dy = (ev.clientY - startY) / Math.max(1, rect.height);
      const nextX = clamp(origX + dx, SAFE_TEXT_BOUNDS.minX, SAFE_TEXT_BOUNDS.maxX);
      const nextY = clamp(origY + dy, SAFE_TEXT_BOUNDS.minY, 0.92);
      setIsOverTrash(ev.clientY > rect.bottom - 90);
      setOverlays((prev) =>
        prev.map((item) => (item.id === layer.id ? { ...item, x: nextX, y: nextY } : item))
      );
    };

    const onUp = (ev: MouseEvent) => {
      const rect = stageRef.current?.getBoundingClientRect();
      const trashHit = rect ? ev.clientY > rect.bottom - 90 : false;
      if (trashHit) {
        if (layer.kind === 'location') setSelectedLocation(null);
        setOverlays((prev) => prev.filter((item) => item.id !== layer.id));
      }
      setIsDraggingLayer(false);
      setIsOverTrash(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleConfirmMedia = async () => {
    if (processing) return;
    setProcessing(true);
    setProcessError(null);
    triggerHaptic('publish');

    try {
      if (mediaType === 'image') {
        const processed = await processAndBurnPhoto({
          sourceBlob,
          aspectRatio,
          maxLongEdgePx: mode === 'story' ? 1920 : 1440,
          quality: 0.85,
          cropZoom,
          cropOffsetX,
          cropOffsetY,
          filterId,
          overlays,
        });
        const previewUrl = URL.createObjectURL(processed.blob);
        onComplete({
          blob: processed.blob,
          previewUrl,
          mediaType: 'image',
          width: processed.width,
          height: processed.height,
          durationSeconds: 15,
          aspectRatio,
          filterId,
          overlays,
          location: selectedLocation,
        });
      } else {
        // Vídeo: mantém o arquivo validado e envia camadas sincronizadas para reprodução idêntica
        onComplete({
          blob: sourceBlob,
          previewUrl: sourcePreviewUrl,
          mediaType: 'video',
          width,
          height,
          durationSeconds,
          aspectRatio,
          filterId,
          overlays,
          location: selectedLocation,
        });
      }
    } catch (err) {
      logger.error('Falha ao finalizar mídia no editor', err);
      setProcessError(
        err instanceof Error ? err.message : 'Erro ao processar mídia. Tente novamente.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const cssFilter = getFilterCss(filterId);

  const stageAspectStyle: React.CSSProperties =
    mode === 'story'
      ? { aspectRatio: '9 / 16' }
      : aspectRatio === '1:1'
        ? { aspectRatio: '1 / 1' }
        : aspectRatio === '4:5'
          ? { aspectRatio: '4 / 5' }
          : { aspectRatio: `${Math.max(1, width)} / ${Math.max(1, height)}` };

  return (
    <div className="fixed inset-0 z-[1300] bg-[#0F0A05] flex flex-col select-none">
      {/* Barra superior */}
      <header
        className="px-4 pb-3 flex items-center justify-between bg-[#0F0A05]/90 border-b border-white/10 z-20"
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))' }}
      >
        <button
          type="button"
          aria-label="Voltar ou descartar"
          onClick={() => {
            if (hasChanges) setConfirmDiscardOpen(true);
            else onCancel();
          }}
          className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 text-white flex items-center justify-center active:scale-90 transition-transform"
        >
          <span className="material-icons">arrow_back</span>
        </button>

        <div className="flex items-center gap-2">
          {mode === 'feed' && mediaType === 'image' && (
            <button
              type="button"
              aria-label="Ajustar corte e proporção"
              onClick={() => setActiveSheet((s) => (s === 'crop' ? 'none' : 'crop'))}
              className={`min-w-[44px] min-h-[44px] px-3 rounded-full flex items-center justify-center gap-1 font-black text-xs transition-colors ${
                activeSheet === 'crop' ? 'bg-[#ECA413] text-black' : 'bg-white/10 text-white'
              }`}
            >
              <span className="material-icons text-[18px]">crop</span>
            </button>
          )}
          <button
            type="button"
            aria-label="Adicionar texto sobre a mídia"
            onClick={handleOpenNewText}
            className="min-w-[44px] min-h-[44px] px-3 rounded-full bg-white/10 text-white font-black text-sm flex items-center justify-center active:scale-90 transition-transform"
          >
            Aa
          </button>
          <button
            type="button"
            aria-label="Marcar localização"
            onClick={() => void handleOpenLocationTool()}
            className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-colors ${
              selectedLocation ? 'bg-[#ECA413] text-black' : 'bg-white/10 text-white'
            }`}
          >
            <span className="material-icons text-[20px]">location_on</span>
          </button>
          <button
            type="button"
            aria-label="Aplicar filtros"
            onClick={() => setActiveSheet((s) => (s === 'filters' ? 'none' : 'filters'))}
            className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-colors ${
              activeSheet === 'filters' || filterId !== 'normal'
                ? 'bg-[#ECA413] text-black'
                : 'bg-white/10 text-white'
            }`}
          >
            <span className="material-icons text-[20px]">auto_fix_high</span>
          </button>
        </div>
      </header>

      {/* Palco central */}
      <div className="flex-1 flex items-center justify-center p-3 overflow-hidden relative">
        <div
          ref={stageRef}
          style={stageAspectStyle}
          className="relative max-w-full max-h-full w-auto h-auto min-w-[260px] rounded-[24px] overflow-hidden bg-black border border-white/10 shadow-2xl flex items-center justify-center"
          onTouchStart={(e) => {
            if (mode !== 'feed' || mediaType !== 'image' || e.touches.length !== 1) return;
            panRef.current = {
              x: e.touches[0].clientX,
              y: e.touches[0].clientY,
              origX: cropOffsetX,
              origY: cropOffsetY,
            };
          }}
          onTouchMove={(e) => {
            if (dragRef.current) {
              handleLayerTouchMove(e);
              return;
            }
            if (panRef.current && e.touches.length === 1 && cropZoom > 1) {
              const rect = stageRef.current?.getBoundingClientRect();
              if (!rect) return;
              const dx = (e.touches[0].clientX - panRef.current.x) / Math.max(1, rect.width);
              const dy = (e.touches[0].clientY - panRef.current.y) / Math.max(1, rect.height);
              setCropOffsetX(clamp(panRef.current.origX + dx * 2, -1, 1));
              setCropOffsetY(clamp(panRef.current.origY + dy * 2, -1, 1));
            }
          }}
          onTouchEnd={() => {
            panRef.current = null;
            if (dragRef.current) handleLayerTouchEnd();
          }}
        >
          {mediaType === 'video' ? (
            <video
              src={sourcePreviewUrl}
              autoPlay
              loop
              muted
              playsInline
              className="w-full h-full object-contain"
              style={{ filter: cssFilter === 'none' ? undefined : cssFilter }}
            />
          ) : (
            <img
              src={sourcePreviewUrl}
              alt="Prévia da mídia"
              className="w-full h-full object-cover pointer-events-none"
              style={{
                filter: cssFilter === 'none' ? undefined : cssFilter,
                transform: `translate(${cropOffsetX * 15}%, ${cropOffsetY * 15}%) scale(${cropZoom})`,
              }}
            />
          )}

          {/* Guias visuais sutis de área segura durante arraste */}
          {isDraggingLayer && (
            <div className="absolute inset-x-4 top-[14%] bottom-[16%] border border-dashed border-[#ECA413]/40 rounded-2xl pointer-events-none" />
          )}

          {/* Camadas interativas */}
          {overlays.map((layer) => {
            if (layer.kind === 'location') {
              return (
                <button
                  key={layer.id}
                  type="button"
                  onTouchStart={(e) => handleLayerTouchStart(e, layer)}
                  onMouseDown={(e) => handleMouseDragStart(e, layer)}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleOpenLocationTool();
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 px-3.5 py-1.5 rounded-full bg-[#0F0A05]/75 border border-[#ECA413]/60 backdrop-blur-md shadow-xl cursor-move"
                  style={{
                    left: `${layer.x * 100}%`,
                    top: `${layer.y * 100}%`,
                    transform: `translate(-50%, -50%) scale(${layer.scale})`,
                  }}
                >
                  <span className="text-xs font-black text-white uppercase tracking-wide flex items-center gap-1 whitespace-nowrap">
                    <span className="material-icons text-[14px] text-[#ECA413]">location_on</span>
                    {layer.label}
                  </span>
                </button>
              );
            }

            const bgClass =
              layer.backgroundStyle === 'solid'
                ? layer.color === '#0F0A05'
                  ? 'bg-white/95 px-3 py-1 rounded-xl'
                  : 'bg-[#0F0A05]/90 px-3 py-1 rounded-xl'
                : layer.backgroundStyle === 'translucent'
                  ? 'bg-[#0F0A05]/55 px-3 py-1 rounded-xl backdrop-blur-sm'
                  : '';

            return (
              <div
                key={layer.id}
                onTouchStart={(e) => handleLayerTouchStart(e, layer)}
                onMouseDown={(e) => handleMouseDragStart(e, layer)}
                onDoubleClick={() => handleOpenExistingText(layer)}
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenExistingText(layer);
                }}
                className={`absolute max-w-[82%] whitespace-pre-wrap break-words font-extrabold cursor-move ${bgClass}`}
                style={{
                  left: `${layer.x * 100}%`,
                  top: `${layer.y * 100}%`,
                  color: layer.color,
                  fontSize: `${layer.fontSizePx}px`,
                  textAlign: layer.align,
                  textShadow: '0 2px 8px rgba(0,0,0,0.75)',
                  transform: `translate(-50%, -50%) scale(${layer.scale}) rotate(${layer.rotationDeg}deg)`,
                }}
              >
                {layer.text}
              </div>
            );
          })}

          {/* Lixeira ao arrastar camada */}
          {isDraggingLayer && (
            <div
              className={`absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full flex items-center gap-1.5 border transition-all ${
                isOverTrash
                  ? 'bg-red-600 border-red-400 text-white scale-110'
                  : 'bg-black/70 border-white/20 text-white/80'
              }`}
            >
              <span className="material-icons text-base">delete</span>
              <span className="text-[10px] font-black uppercase tracking-widest">
                Solte para apagar
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Painel de Filtros */}
      {activeSheet === 'filters' && (
        <div className="bg-[#161009] border-t border-white/10 px-4 py-3 space-y-2 z-20">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-widest text-[#ECA413]">
              Filtros
            </span>
            <button
              type="button"
              onClick={() => setActiveSheet('none')}
              className="text-[11px] font-black uppercase text-white/70 px-3 py-1.5"
            >
              Concluir
            </button>
          </div>
          <div className="flex gap-3 overflow-x-auto hide-scrollbar pb-1">
            {MEDIA_FILTERS.map((f) => {
              const active = f.id === filterId;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterId(f.id)}
                  className="flex flex-col items-center gap-1.5 shrink-0"
                >
                  <div
                    className={`w-16 h-16 rounded-2xl overflow-hidden border-2 transition-all ${
                      active ? 'border-[#ECA413] scale-105' : 'border-white/15 opacity-75'
                    }`}
                  >
                    {mediaType === 'video' ? (
                      <video
                        src={sourcePreviewUrl}
                        muted
                        playsInline
                        className="w-full h-full object-cover"
                        style={{ filter: f.cssFilter === 'none' ? undefined : f.cssFilter }}
                      />
                    ) : (
                      <img
                        src={sourcePreviewUrl}
                        alt={f.name}
                        className="w-full h-full object-cover"
                        style={{ filter: f.cssFilter === 'none' ? undefined : f.cssFilter }}
                      />
                    )}
                  </div>
                  <span
                    className={`text-[10px] font-black uppercase ${
                      active ? 'text-[#ECA413]' : 'text-white/60'
                    }`}
                  >
                    {f.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Painel de Corte (Feed) */}
      {activeSheet === 'crop' && mode === 'feed' && (
        <div className="bg-[#161009] border-t border-white/10 px-4 py-3 space-y-3 z-20">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-widest text-[#ECA413]">
              Enquadramento
            </span>
            <button
              type="button"
              onClick={() => setActiveSheet('none')}
              className="text-[11px] font-black uppercase text-white/70 px-3 py-1"
            >
              Concluir
            </button>
          </div>
          <div className="flex gap-2">
            {(['1:1', '4:5', 'original'] as CropAspectRatio[]).map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => {
                  setAspectRatio(ratio);
                  setCropZoom(1);
                  setCropOffsetX(0);
                  setCropOffsetY(0);
                }}
                className={`flex-1 min-h-[44px] rounded-xl font-black text-xs uppercase border ${
                  aspectRatio === ratio
                    ? 'bg-[#ECA413] text-black border-[#ECA413]'
                    : 'bg-white/5 text-white/70 border-white/10'
                }`}
              >
                {ratio === 'original' ? 'Original' : ratio}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[10px] font-bold uppercase text-white/60">Zoom</span>
            <input
              type="range"
              min={1}
              max={2.6}
              step={0.05}
              value={cropZoom}
              onChange={(e) => setCropZoom(Number(e.target.value))}
              className="flex-1 accent-[#ECA413]"
              aria-label="Zoom da imagem"
            />
          </div>
        </div>
      )}

      {/* Painel de Localização */}
      {activeSheet === 'location' && (
        <div className="fixed inset-x-0 bottom-0 z-[1400] bg-[#161009] border-t border-white/15 rounded-t-[28px] p-5 space-y-3 max-h-[65vh] flex flex-col">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-widest text-[#ECA413]">
              Escolher Localização
            </h3>
            <button
              type="button"
              onClick={() => setActiveSheet('none')}
              className="min-w-[44px] min-h-[44px] text-white/60 flex items-center justify-center"
              aria-label="Fechar seleção de local"
            >
              <span className="material-icons">close</span>
            </button>
          </div>

          <input
            type="text"
            value={locationQuery}
            onChange={(e) => setLocationQuery(e.target.value)}
            placeholder="Buscar cidade, parque ou arena..."
            className="w-full min-h-[44px] rounded-xl bg-white/5 border border-white/10 px-4 text-sm text-white outline-none focus:border-[#ECA413]"
          />

          {locationLoading && (
            <p className="text-xs text-[#ECA413] font-bold">Buscando locais...</p>
          )}
          {locationError && <p className="text-xs text-white/65">{locationError}</p>}

          <div className="flex-1 overflow-y-auto space-y-2">
            {selectedLocation && (
              <button
                type="button"
                onClick={() => {
                  setSelectedLocation(null);
                  setOverlays((prev) => prev.filter((item) => item.kind !== 'location'));
                  setActiveSheet('none');
                }}
                className="w-full min-h-[44px] px-4 rounded-xl bg-red-500/15 border border-red-500/30 text-red-200 text-xs font-bold text-left"
              >
                Remover local selecionado ({selectedLocation.label})
              </button>
            )}
            {locationResults.map((loc) => (
              <button
                key={loc.label}
                type="button"
                onClick={() => handleSelectLocationTag(loc)}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-left flex items-center gap-2.5 active:scale-[0.99]"
              >
                <span className="material-icons text-[#ECA413] text-base">location_on</span>
                <span className="text-xs font-bold text-white truncate">{loc.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Modal de digitação de texto (Aa) */}
      {editingTextId !== null && (
        <div className="fixed inset-0 z-[1450] bg-black/85 backdrop-blur-md flex flex-col justify-between p-4">
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setEditingTextId(null)}
              className="min-h-[44px] px-3 text-xs font-black uppercase text-white/70"
            >
              Cancelar
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Alternar alinhamento do texto"
                onClick={() =>
                  setTextAlign((a) =>
                    a === 'center' ? 'left' : a === 'left' ? 'right' : 'center'
                  )
                }
                className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 text-white flex items-center justify-center"
              >
                <span className="material-icons text-lg">
                  {textAlign === 'left'
                    ? 'format_align_left'
                    : textAlign === 'right'
                      ? 'format_align_right'
                      : 'format_align_center'}
                </span>
              </button>
              <button
                type="button"
                aria-label="Alternar fundo do texto"
                onClick={() =>
                  setTextBgStyle((b) =>
                    b === 'none' ? 'translucent' : b === 'translucent' ? 'solid' : 'none'
                  )
                }
                className="min-w-[44px] min-h-[44px] px-3 rounded-full bg-white/10 text-white text-xs font-black"
              >
                {textBgStyle === 'none' ? 'A' : textBgStyle === 'translucent' ? 'A░' : 'A■'}
              </button>
            </div>
            <button
              type="button"
              onClick={handleSaveTextOverlay}
              className="min-h-[44px] px-5 rounded-full bg-[#ECA413] text-black text-xs font-black uppercase tracking-widest"
            >
              Concluir
            </button>
          </div>

          <div className="flex-1 flex flex-col items-center justify-center px-3">
            <textarea
              autoFocus
              maxLength={MAX_TEXT_CHARS}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Digite seu texto..."
              rows={3}
              className="w-full max-w-sm bg-transparent outline-none font-extrabold resize-none placeholder:text-white/30"
              style={{
                color: textColor,
                fontSize: `${textFontSize}px`,
                textAlign,
              }}
            />
            <span className="text-[10px] text-white/40 mt-2">
              {textInput.length}/{MAX_TEXT_CHARS}
            </span>
          </div>

          <div className="space-y-3 pb-2">
            <div className="flex items-center gap-3 px-2">
              <span className="text-[10px] text-white/60 font-bold uppercase">Tamanho</span>
              <input
                type="range"
                min={18}
                max={44}
                value={textFontSize}
                onChange={(e) => setTextFontSize(Number(e.target.value))}
                className="flex-1 accent-[#ECA413]"
                aria-label="Tamanho da fonte"
              />
            </div>
            <div className="flex items-center justify-center gap-2.5 overflow-x-auto py-1">
              {EDITOR_TEXT_PALETTE.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Selecionar cor ${hex}`}
                  onClick={() => setTextColor(hex)}
                  className={`w-9 h-9 rounded-full border-2 shrink-0 ${
                    textColor === hex ? 'border-[#ECA413] scale-110' : 'border-white/40'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Erro de processamento */}
      {processError && (
        <div className="mx-4 mb-2 rounded-2xl bg-red-950/90 border border-red-400/40 px-4 py-3 text-xs text-red-100 flex items-center justify-between gap-3">
          <span>{processError}</span>
          <button
            type="button"
            onClick={() => setProcessError(null)}
            className="font-black uppercase text-[10px] text-[#ECA413]"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Barra de ação inferior */}
      <footer
        className="px-4 pt-3 bg-[#0F0A05]/95 border-t border-white/10 flex items-center gap-3 z-20"
        style={{ paddingBottom: 'max(0.9rem, env(safe-area-inset-bottom, 0px))' }}
      >
        {hasChanges && (
          <button
            type="button"
            onClick={() => {
              setFilterId('normal');
              setOverlays([]);
              setSelectedLocation(null);
              setCropZoom(1);
              setCropOffsetX(0);
              setCropOffsetY(0);
              setAspectRatio(defaultAspect);
            }}
            className="min-h-[48px] px-4 rounded-2xl bg-white/10 text-white text-xs font-black uppercase tracking-wider"
          >
            Desfazer
          </button>
        )}
        <button
          type="button"
          disabled={processing}
          onClick={() => void handleConfirmMedia()}
          className="flex-1 min-h-[48px] rounded-2xl bg-[#ECA413] text-black font-black text-xs uppercase tracking-widest shadow-xl active:scale-[0.99] transition-transform disabled:opacity-50"
        >
          {processing ? 'Preparando mídia...' : primaryButtonLabel}
        </button>
      </footer>

      {/* Confirmação de descarte */}
      {confirmDiscardOpen && (
        <div className="fixed inset-0 z-[1500] bg-black/80 backdrop-blur-sm flex items-center justify-center p-6">
          <div className="w-full max-w-xs rounded-[28px] bg-[#161009] border border-white/15 p-6 space-y-4 text-center">
            <h4 className="text-sm font-black uppercase text-white">{confirmDiscardMessage}</h4>
            <div className="space-y-2">
              <button
                type="button"
                onClick={onCancel}
                className="w-full min-h-[46px] rounded-2xl bg-red-600 text-white font-black text-xs uppercase tracking-widest"
              >
                Descartar
              </button>
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                className="w-full min-h-[46px] rounded-2xl bg-white/10 text-white font-bold text-xs uppercase tracking-widest"
              >
                Continuar editando
              </button>
            </div>
          </div>
        </div>
      )}

      <PermissionExplainerModal
        isOpen={locationPermModal !== null}
        kind="location"
        status={locationPermModal ?? 'undecided'}
        title="Marcar localização"
        description="Usamos sua localização apenas quando você escolhe adicionar um local na foto ou vídeo."
        onAllow={() => void handleConfirmLocationPermission()}
        onOpenSettings={openAppSettings}
        onClose={() => {
          setLocationPermModal(null);
          setActiveSheet('location');
          setLocationError('Você pode buscar manualmente uma cidade ou parque acima.');
        }}
        onSkipOptional={() => {
          setLocationPermModal(null);
          setActiveSheet('location');
          setLocationError('Digite manualmente uma cidade ou parque acima.');
        }}
        skipOptionalLabel="Buscar manualmente"
      />
    </div>
  );
};
