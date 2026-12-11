import React from 'react';
import { computeProximityBadge, sortFavoritesForList } from '../services/favoritesService';

interface FavoritesSectionProps {
  events: any[];
  favoriteIds: string[];
  onOpenEvent: (event: any) => void;
  onRemoveFavorite: (vaquejadaId: string, e: React.MouseEvent) => void;
}

export const FavoritesSection: React.FC<FavoritesSectionProps> = ({
  events,
  favoriteIds,
  onOpenEvent,
  onRemoveFavorite,
}) => {
  const favEvents = (events || []).filter((ev) => ev && favoriteIds.includes(ev.id));
  const { upcoming, past } = sortFavoritesForList(favEvents);

  if (favEvents.length === 0) {
    return (
      <div className="rounded-[28px] bg-[#1A1108] border border-white/10 p-8 text-center space-y-2">
        <div className="w-14 h-14 mx-auto rounded-full bg-[#ECA413]/15 border border-[#ECA413]/30 flex items-center justify-center">
          <span className="material-icons text-[#ECA413] text-2xl">bookmark_border</span>
        </div>
        <h3 className="text-sm font-black uppercase text-white tracking-tight">
          Nenhuma vaquejada favoritada
        </h3>
        <p className="text-xs text-white/55 leading-relaxed">
          Toque no ícone de marcador em qualquer vaquejada para salvar aqui e receber lembretes automáticos.
        </p>
      </div>
    );
  }

  const renderCard = (ev: any, isPastCard: boolean) => {
    const badge = computeProximityBadge(ev);
    return (
      <div
        key={ev.id}
        onClick={() => onOpenEvent(ev)}
        className={`rounded-[24px] border p-4 flex items-center gap-3.5 cursor-pointer transition-all active:scale-[0.99] ${
          isPastCard
            ? 'bg-[#2A2A2D]/70 border-white/10 opacity-75'
            : 'bg-[#1A1108] border-white/10 hover:border-[#ECA413]/35'
        }`}
      >
        <div className="w-16 h-20 rounded-2xl overflow-hidden bg-neutral-900 shrink-0 border border-white/10">
          {ev.imageUrl || ev.image_url ? (
            <img
              src={ev.imageUrl || ev.image_url}
              alt={ev.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-white/25">
              <span className="material-icons">event</span>
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span
              className={`text-[9px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full ${
                badge.label === 'Hoje'
                  ? 'bg-emerald-500 text-black'
                  : badge.label === 'Amanhã'
                    ? 'bg-[#ECA413] text-black'
                    : badge.isPast
                      ? 'bg-white/10 text-white/65'
                      : 'bg-[#ECA413]/20 text-[#ECA413] border border-[#ECA413]/35'
              }`}
            >
              {badge.label}
            </span>
            <span className="text-[10px] font-bold text-white/50">
              {ev.date?.day || ev.date_day} {ev.date?.month || ev.date_month}
            </span>
          </div>

          <h4 className="text-sm font-black uppercase tracking-tight text-white truncate">
            {ev.title}
          </h4>
          <p className="text-[11px] text-white/60 truncate mt-0.5">
            {ev.park} • {ev.location}
          </p>
        </div>

        <button
          type="button"
          onClick={(e) => onRemoveFavorite(ev.id, e)}
          title="Remover dos favoritos"
          aria-label="Remover dos favoritos"
          className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-[#ECA413] shrink-0 active:scale-90 transition-transform"
        >
          <span className="material-icons text-lg">
            {isPastCard ? 'delete_outline' : 'bookmark'}
          </span>
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {upcoming.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-[#ECA413]">
            Próximas Favoritas ({upcoming.length})
          </h3>
          <div className="space-y-3">{upcoming.map((ev) => renderCard(ev, false))}</div>
        </div>
      )}

      {past.length > 0 && (
        <div className="space-y-3 pt-2">
          <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40">
            Encerradas ({past.length})
          </h3>
          <div className="space-y-3">{past.map((ev) => renderCard(ev, true))}</div>
        </div>
      )}
    </div>
  );
};
