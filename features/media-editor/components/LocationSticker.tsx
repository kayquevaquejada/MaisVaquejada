import React, { useRef } from 'react';
import { LocationTag } from '../types/editor.types';

interface LocationStickerProps {
  tag: LocationTag;
  frameWidth: number;
  frameHeight: number;
  onStartGesture: () => void;
  onTransform: (patch: Partial<Pick<LocationTag, 'x' | 'y' | 'scale' | 'rotation'>>) => void;
  onTapToChange: () => void;
  onDragStateChange: (dragging: boolean, clientX?: number, clientY?: number) => void;
  onDragEndDeleteCheck: (clientX: number, clientY: number) => boolean;
}

export const LocationSticker: React.FC<LocationStickerProps> = ({
  tag,
  frameWidth,
  frameHeight,
  onStartGesture,
  onTransform,
  onTapToChange,
  onDragStateChange,
  onDragEndDeleteCheck,
}) => {
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    moved: boolean;
    startCenterX: number;
    startCenterY: number;
    startX: number;
    startY: number;
    startScale: number;
    startRotation: number;
    startPinchDist: number;
    startPinchAngle: number;
    checkpointRecorded: boolean;
  } | null>(null);

  const fontSizePx = Math.max(10, Math.round(Math.max(240, frameWidth) * 0.036 * tag.scale));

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
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts: { x: number; y: number }[] = Array.from(pointersRef.current.values());

    if (pts.length === 1) {
      gestureRef.current = {
        moved: false,
        startCenterX: pts[0].x,
        startCenterY: pts[0].y,
        startX: tag.x,
        startY: tag.y,
        startScale: tag.scale,
        startRotation: tag.rotation,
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
        startX: tag.x,
        startY: tag.y,
        startScale: tag.scale,
        startRotation: tag.rotation,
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
        x: Math.max(0.12, Math.min(0.88, g.startX + dx / w)),
        y: Math.max(0.14, Math.min(0.85, g.startY + dy / h)),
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
      let deltaAngle = m.angle - g.startPinchAngle;
      if (deltaAngle > 180) deltaAngle -= 360;
      if (deltaAngle < -180) deltaAngle += 360;

      onTransform({
        x: Math.max(0.12, Math.min(0.88, g.startX + (m.cx - g.startCenterX) / w)),
        y: Math.max(0.14, Math.min(0.85, g.startY + (m.cy - g.startCenterY) / h)),
        scale: Math.max(0.55, Math.min(2.2, g.startScale * (m.dist / g.startPinchDist))),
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
        onTapToChange();
      }
      gestureRef.current = null;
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
      aria-label={`Localização marcada: ${tag.label}. Toque para trocar ou arraste para mover`}
      style={{
        left: `${tag.x * 100}%`,
        top: `${tag.y * 100}%`,
        zIndex: 35,
        transform: `translate(-50%, -50%) rotate(${tag.rotation}deg)`,
        touchAction: 'none',
        maxWidth: '84%',
      }}
      className="absolute select-none cursor-grab active:cursor-grabbing"
    >
      <div
        className="inline-flex items-center gap-1.5 rounded-full bg-[#120D08]/85 backdrop-blur-md border border-[#ECA413]/75 shadow-xl px-3.5 py-1.5"
        style={{ fontSize: `${fontSizePx}px` }}
      >
        <span
          className="material-icons text-[#ECA413] shrink-0"
          style={{ fontSize: `${Math.round(fontSizePx * 1.25)}px` }}
        >
          location_on
        </span>
        <span className="font-black uppercase tracking-wider text-white truncate">
          {tag.label}
        </span>
      </div>
    </div>
  );
};
