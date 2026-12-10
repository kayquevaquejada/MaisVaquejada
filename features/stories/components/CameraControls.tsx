import React from 'react';
import { FlashMode } from '../hooks/useStoryCamera';

interface CameraTopControlsProps {
  flashMode: FlashMode;
  onClose: () => void;
  onCycleFlash: () => void;
}

export const CameraTopControls: React.FC<CameraTopControlsProps> = ({
  flashMode,
  onClose,
  onCycleFlash,
}) => {
  const flashIcon =
    flashMode === 'on' ? 'flash_on' : flashMode === 'off' ? 'flash_off' : 'flash_auto';

  return (
    <div className="absolute top-0 left-0 right-0 pt-[calc(env(safe-area-inset-top)+1rem)] px-5 flex justify-between items-center z-30">
      <button
        type="button"
        onClick={onClose}
        aria-label="Fechar câmera do Story"
        className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-black/45 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-90 transition-transform"
      >
        <span className="material-icons">close</span>
      </button>

      <span className="px-3 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/10 text-[10px] font-black uppercase tracking-widest text-[#ECA413]">
        Story 24h
      </span>

      <button
        type="button"
        onClick={onCycleFlash}
        aria-label={`Alternar flash (atual: ${flashMode})`}
        className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-full backdrop-blur-md border flex items-center justify-center active:scale-90 transition-all ${
          flashMode === 'on'
            ? 'bg-[#ECA413] border-[#ECA413] text-black'
            : 'bg-black/45 border-white/15 text-white'
        }`}
      >
        <span className="material-icons">{flashIcon}</span>
      </button>
    </div>
  );
};
