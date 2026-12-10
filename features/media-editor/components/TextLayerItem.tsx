import React, { useRef } from 'react';
import { getFontOptionById } from '../config/fonts.config';
import { TextLayer } from '../types/editor.types';

interface TextLayerItemProps {
  layer: TextLayer;
  frameWidth: number;
  frameHeight: number;
  isSelected: boolean;
  isEditing: boolean;
  onStartGesture: () => void;
  onBringToFront: () => void;
  onTransform: (patch: Partial<Pick<TextLayer, 'x' | 'y' | 'scale' | 'rotation'>>) => void;
  onTapToEdit: () => void;
  onDragStateChange: (dragging: boolean, clientX?: number, clientY?: number) => void;
  onDragEndDeleteCheck: (clientX: number, clientY: number) => boolean;
}

export const TextLayerItem: React.FC<TextLayerItemProps> = ({
  layer,
  frameWidth,
  frameHeight,
  isSelected,
  isEditing,
  onStartGesture,
  onBringToFront,
  onTransform,
  onTapToEdit,
  onDragStateChange,
  onDragEndDeleteCheck,
}) => {
  const font = getFontOptionById(layer.fontId);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    moved: boolean;
    startCenterX: number;
    startCenterY: number;
    startLayerX: number;
    startLayerY: number;
    startScale: number;
    startRotation: number;
    startPinchDist: number;
    startPinchAngle: number;
    checkpointRecorded: boolean;
  } | null>(null);
  const lastTapRef = useRef<number>(0);

  if (isEditing) return null;

  const baseFontPx = Math.max(240, frameWidth) * 0.068;
  const computedFontPx = Math.max(14, Math.round(baseFontPx * layer.fontSizeFactor * layer.scale));

  const isLightText =
    layer.color.toUpperCase() === '#FFFFFF' ||
    layer.color.toUpperCase() === '#FACC15' ||
    layer.color.toUpperCase() === '#ECA413';

  const bgClass =
    layer.bgStyle === 'solid'
      ? isLightText
        ? 'bg-[#0F0A05]/92 px-3.5 py-2 rounded-2xl'
        : 'bg-white/95 px-3.5 py-2 rounded-2xl'
      : layer.bgStyle === 'translucent'
        ? 'bg-[#0F0A05]/55 backdrop-blur-sm px-3.5 py-2 rounded-2xl'
        : 'px-2 py-1';

  const getPinchMetrics = (pts: { x: number; y: number }[]) => {
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    return {
      dist: Math.hypot(dx, dy) || 1,
      angle: (Math.atan2(dy, dx) * 180) / Math.PI,
      cx: (pts[0].x + pts[1].x) / 2,
      cy: (pts[0].y + pts[1].y) / 2,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    onBringToFront();

    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts: { x: number; y: number }[] = Array.from(pointersRef.current.values());

    if (pts.length === 1) {
      gestureRef.current = {
        moved: false,
        startCenterX: pts[0].x,
        startCenterY: pts[0].y,
        startLayerX: layer.x,
        startLayerY: layer.y,
        startScale: layer.scale,
        startRotation: layer.rotation,
        startPinchDist: 0,
        startPinchAngle: 0,
        checkpointRecorded: false,
      };
    } else if (pts.length === 2) {
      const m = getPinchMetrics(pts);
      gestureRef.current = {
        moved: true,
        startCenterX: m.cx,
        startCenterY: m.cy,
        startLayerX: layer.x,
        startLayerY: layer.y,
        startScale: layer.scale,
        startRotation: layer.rotation,
        startPinchDist: m.dist,
        startPinchAngle: m.angle,
        checkpointRecorded: gestureRef.current?.checkpointRecorded ?? false,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId) || !gestureRef.current) return;
    e.stopPropagation();

    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts: { x: number; y: number }[] = Array.from(pointersRef.current.values());
    const g = gestureRef.current;

    if (pts.length === 1) {
      const dx = pts[0].x - g.startCenterX;
      const dy = pts[0].y - g.startCenterY;
      if (!g.moved && Math.hypot(dx, dy) < 4) return;

      if (!g.checkpointRecorded) {
        onStartGesture();
        g.checkpointRecorded = true;
      }
      g.moved = true;

      const w = frameWidth || 360;
      const h = frameHeight || 640;
      onTransform({
        x: g.startLayerX + dx / w,
        y: g.startLayerY + dy / h,
      });
      onDragStateChange(true, pts[0].x, pts[0].y);
    } else if (pts.length >= 2 && g.startPinchDist > 0) {
      if (!g.checkpointRecorded) {
        onStartGesture();
        g.checkpointRecorded = true;
      }
      const m = getPinchMetrics(pts);
      const w = frameWidth || 360;
      const h = frameHeight || 640;
      const scaleFactor = m.dist / g.startPinchDist;
      let deltaAngle = m.angle - g.startPinchAngle;
      if (deltaAngle > 180) deltaAngle -= 360;
      if (deltaAngle < -180) deltaAngle += 360;

      onTransform({
        x: g.startLayerX + (m.cx - g.startCenterX) / w,
        y: g.startLayerY + (m.cy - g.startCenterY) / h,
        scale: g.startScale * scaleFactor,
        rotation: g.startRotation + deltaAngle,
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const g = gestureRef.current;
    pointersRef.current.delete(e.pointerId);

    if (pointersRef.current.size === 0) {
      if (g?.moved) {
        onDragStateChange(false);
        onDragEndDeleteCheck(e.clientX, e.clientY);
      } else {
        const now = Date.now();
        if (isSelected || now - lastTapRef.current < 350) {
          onTapToEdit();
        }
        lastTapRef.current = now;
      }
      gestureRef.current = null;
    } else if (pointersRef.current.size === 1 && gestureRef.current) {
      const remaining = Array.from(pointersRef.current.values())[0] as { x: number; y: number };
      gestureRef.current.startCenterX = remaining.x;
      gestureRef.current.startCenterY = remaining.y;
      gestureRef.current.startLayerX = layer.x;
      gestureRef.current.startLayerY = layer.y;
    }
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      role="button"
      tabIndex={0}
      aria-label={`Texto: ${layer.text || 'vazio'}. Arraste para mover ou toque para editar`}
      style={{
        left: `${layer.x * 100}%`,
        top: `${layer.y * 100}%`,
        zIndex: 20 + layer.zIndex,
        transform: `translate(-50%, -50%) rotate(${layer.rotation}deg)`,
        touchAction: 'none',
        maxWidth: '84%',
      }}
      className={`absolute select-none cursor-grab active:cursor-grabbing ${
        isSelected ? 'ring-1 ring-[#ECA413]/70 rounded-2xl' : ''
      }`}
    >
      <div
        className={`whitespace-pre-wrap break-words ${bgClass}`}
        style={{
          fontFamily: font.fontFamily,
          fontWeight: font.weight,
          letterSpacing: font.letterSpacing || 'normal',
          fontSize: `${computedFontPx}px`,
          lineHeight: 1.24,
          color: layer.color,
          textAlign: layer.align,
          textShadow:
            layer.bgStyle === 'none'
              ? '0 2px 8px rgba(0,0,0,0.85), 0 0 2px rgba(0,0,0,0.65)'
              : 'none',
        }}
      >
        {layer.text}
      </div>
    </div>
  );
};
