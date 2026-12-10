import React from 'react';

interface ShutterButtonProps {
  onPress: () => void;
  disabled?: boolean;
}

export const ShutterButton: React.FC<ShutterButtonProps> = ({ onPress, disabled = false }) => (
  <button
    type="button"
    onClick={onPress}
    disabled={disabled}
    aria-label="Capturar foto para Story"
    className="relative w-[84px] h-[84px] min-w-[44px] min-h-[44px] rounded-full border-[4px] border-white/50 p-1.5 flex items-center justify-center active:scale-90 transition-transform duration-150 shadow-2xl disabled:opacity-40"
  >
    <span className="w-full h-full rounded-full bg-gradient-to-tr from-[#ECA413] to-[#FF6A00] shadow-inner" />
  </button>
);
