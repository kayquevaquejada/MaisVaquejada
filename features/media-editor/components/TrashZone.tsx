import React from 'react';

interface TrashZoneProps {
  visible: boolean;
  isActive: boolean;
  zoneRef: React.RefObject<HTMLDivElement | null>;
}

export const TrashZone: React.FC<TrashZoneProps> = ({ visible, isActive, zoneRef }) => {
  if (!visible) return null;

  return (
    <div
      ref={zoneRef}
      className="fixed bottom-[calc(env(safe-area-inset-bottom)+1.5rem)] left-1/2 -translate-x-1/2 z-[1220] pointer-events-none transition-all duration-150"
    >
      <div
        className={`w-16 h-16 rounded-full border-2 flex flex-col items-center justify-center shadow-2xl transition-all duration-150 ${
          isActive
            ? 'bg-red-600 border-red-300 text-white scale-125'
            : 'bg-black/75 border-white/30 text-white/80 scale-100'
        }`}
      >
        <span className="material-icons text-2xl">{isActive ? 'delete_forever' : 'delete'}</span>
      </div>
      <p className="text-center text-[9px] font-black uppercase tracking-widest text-white/80 mt-1.5 drop-shadow">
        {isActive ? 'Solte para apagar' : 'Arraste para apagar'}
      </p>
    </div>
  );
};
