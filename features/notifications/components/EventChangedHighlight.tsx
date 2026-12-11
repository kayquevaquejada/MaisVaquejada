import React from 'react';
import type { EventChangeContext } from '../types/Notification';

const FIELD_LABELS: Record<string, string> = {
  start_date: 'Data de início',
  end_date: 'Data de término',
  park: 'Parque',
  location: 'Cidade / UF',
  endereco: 'Endereço',
  status: 'Status',
  latitude: 'Localização GPS',
  longitude: 'Localização GPS',
};

interface EventChangedHighlightProps {
  context: EventChangeContext | null;
  eventId: string;
  onDismiss: () => void;
  onOpenMaps?: () => void;
}

export const EventChangedHighlight: React.FC<EventChangedHighlightProps> = ({
  context,
  eventId,
  onDismiss,
  onOpenMaps,
}) => {
  if (!context || context.vaquejadaId !== eventId) return null;

  if (context.mode === 'reminder') {
    return (
      <div className="mb-6 rounded-[26px] bg-[#ECA413]/15 border border-[#ECA413]/40 p-5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#ECA413]">
            Lembrete da sua Favorita
          </p>
          <p className="text-xs font-bold text-white mt-1">
            Confira data, endereço e rota para chegar ao parque sem atraso.
          </p>
        </div>
        {onOpenMaps && (
          <button
            type="button"
            onClick={onOpenMaps}
            className="px-4 py-2.5 rounded-xl bg-[#ECA413] text-black font-black text-[10px] uppercase tracking-widest shrink-0 active:scale-95 transition-transform"
          >
            Como chegar
          </button>
        )}
      </div>
    );
  }

  if (context.mode === 'changed' && context.changes) {
    const entries = Object.entries(context.changes) as Array<[string, { before: any; after: any }]>;
    if (entries.length === 0) return null;

    return (
      <div className="mb-6 rounded-[26px] bg-red-950/60 border border-red-400/40 p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="material-icons text-red-300 text-lg">edit_notifications</span>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-red-200">
              O que mudou neste evento
            </p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="text-white/50 hover:text-white text-xs font-bold"
          >
            Fechar
          </button>
        </div>

        <div className="space-y-2">
          {entries.map(([field, vals]) => (
            <div
              key={field}
              className="rounded-xl bg-black/30 border border-white/10 px-3 py-2 text-xs"
            >
              <span className="font-black text-[#ECA413] uppercase text-[10px] tracking-wider block">
                {FIELD_LABELS[field] || field}
              </span>
              <span className="text-white/50 line-through mr-2">
                {String(vals?.before ?? '—')}
              </span>
              <span className="text-white font-bold">→ {String(vals?.after ?? '—')}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
};
