import React from 'react';

interface FavoriteButtonProps {
  isFavorite: boolean;
  disabled?: boolean;
  onToggle: (e: React.MouseEvent) => void;
  size?: 'sm' | 'md';
  label?: string;
}

export const FavoriteButton: React.FC<FavoriteButtonProps> = ({
  isFavorite,
  disabled = false,
  onToggle,
  size = 'md',
  label,
}) => {
  const dims = size === 'sm' ? 'w-10 h-10 rounded-xl' : 'w-11 h-11 rounded-2xl';
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      aria-label={label || (isFavorite ? 'Remover dos favoritos' : 'Salvar nos favoritos')}
      title={isFavorite ? 'Nos seus favoritos' : 'Favoritar vaquejada'}
      className={`${dims} flex items-center justify-center backdrop-blur-xl border transition-all active:scale-90 ${
        isFavorite
          ? 'bg-[#ECA413] border-[#ECA413] text-black shadow-lg shadow-[#ECA413]/30'
          : 'bg-black/45 border-white/20 text-white hover:border-[#ECA413]/60'
      } ${disabled ? 'opacity-60' : ''}`}
    >
      <span className="material-icons text-xl transition-transform duration-200">
        {isFavorite ? 'bookmark' : 'bookmark_border'}
      </span>
    </button>
  );
};
