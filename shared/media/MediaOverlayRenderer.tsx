import React from 'react';
import { getFilterCss } from './constants';
import { MediaFilterId, MediaOverlayLayer } from './types';

interface MediaOverlayRendererProps {
  filterId: MediaFilterId;
  overlays: MediaOverlayLayer[];
  children: React.ReactNode;
}

export const MediaOverlayRenderer: React.FC<MediaOverlayRendererProps> = ({
  filterId,
  overlays,
  children,
}) => {
  const filterCss = getFilterCss(filterId);

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      <div
        className="w-full h-full"
        style={{ filter: filterCss === 'none' ? undefined : filterCss }}
      >
        {children}
      </div>

      {overlays.map((layer) => {
        if (layer.kind === 'location') {
          return (
            <div
              key={layer.id}
              className="absolute pointer-events-none -translate-x-1/2 -translate-y-1/2 px-3 py-1.5 rounded-full bg-[#0F0A05]/75 border border-[#ECA413]/55 backdrop-blur-sm shadow-lg whitespace-nowrap"
              style={{
                left: `${layer.x * 100}%`,
                top: `${layer.y * 100}%`,
                transform: `translate(-50%, -50%) scale(${layer.scale})`,
              }}
            >
              <span className="text-[12px] font-black text-white uppercase tracking-wide flex items-center gap-1">
                <span className="material-icons text-[14px] text-[#ECA413]">location_on</span>
                {layer.label}
              </span>
            </div>
          );
        }

        const bgClass =
          layer.backgroundStyle === 'solid'
            ? layer.color === '#0F0A05'
              ? 'bg-white/90 px-3 py-1 rounded-xl'
              : 'bg-[#0F0A05]/90 px-3 py-1 rounded-xl'
            : layer.backgroundStyle === 'translucent'
              ? 'bg-[#0F0A05]/55 px-3 py-1 rounded-xl backdrop-blur-sm'
              : '';

        return (
          <div
            key={layer.id}
            className={`absolute pointer-events-none max-w-[82%] whitespace-pre-wrap break-words font-extrabold ${bgClass}`}
            style={{
              left: `${layer.x * 100}%`,
              top: `${layer.y * 100}%`,
              color: layer.color,
              fontSize: `${layer.fontSizePx}px`,
              textAlign: layer.align,
              textShadow: '0 2px 8px rgba(0,0,0,0.7)',
              transform: `translate(-50%, -50%) scale(${layer.scale}) rotate(${layer.rotationDeg}deg)`,
            }}
          >
            {layer.text}
          </div>
        );
      })}
    </div>
  );
};
