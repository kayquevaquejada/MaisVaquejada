import React from 'react';

interface ConfirmChangeNotifyModalProps {
  isOpen: boolean;
  recipientCount: number;
  loadingCount: boolean;
  submitting: boolean;
  onSaveAndNotify: () => void;
  onSaveAndTestForSelf?: () => void;
  onSaveWithoutNotify: () => void;
  onCancel: () => void;
}

export const ConfirmChangeNotifyModal: React.FC<ConfirmChangeNotifyModalProps> = ({
  isOpen,
  recipientCount,
  loadingCount,
  submitting,
  onSaveAndNotify,
  onSaveAndTestForSelf,
  onSaveWithoutNotify,
  onCancel,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[1250] bg-black/80 backdrop-blur-md flex items-center justify-center p-5 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label="Notificar alteração em vaquejada"
    >
      <div className="w-full max-w-md rounded-[30px] bg-[#161009] border border-white/10 p-6 shadow-2xl space-y-5 text-center">
        <div className="w-14 h-14 mx-auto rounded-full bg-[#ECA413]/15 border border-[#ECA413]/30 flex items-center justify-center">
          <span className="material-icons text-[#ECA413] text-2xl">edit_notifications</span>
        </div>

        <div>
          <h3 className="text-lg font-black text-white uppercase tracking-tight">
            Alteração Relevante Detectada
          </h3>
          <p className="text-xs text-white/70 mt-2 leading-relaxed">
            {loadingCount
              ? 'Verificando quantos usuários favoritaram esta vaquejada...'
              : `Esta alteração notificará ${recipientCount} usuário(s) que favoritaram esta vaquejada. Confirmar?`}
          </p>
          <p className="text-[11px] text-white/45 mt-1">
            Múltiplas edições em sequência são agrupadas em um único aviso após alguns minutos.
          </p>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={submitting || loadingCount}
            onClick={onSaveAndNotify}
            className="w-full min-h-[48px] rounded-2xl bg-[#ECA413] text-black font-black text-xs uppercase tracking-widest active:scale-95 transition-transform disabled:opacity-50"
          >
            {submitting ? 'Salvando...' : 'Salvar e notificar'}
          </button>

          {onSaveAndTestForSelf && (
            <button
              type="button"
              disabled={submitting || loadingCount}
              onClick={onSaveAndTestForSelf}
              className="w-full min-h-[46px] rounded-2xl bg-[#ECA413]/15 border border-[#ECA413]/40 text-[#ECA413] font-black text-xs uppercase tracking-widest active:scale-95 transition-transform disabled:opacity-50"
            >
              Salvar e testar só no meu aparelho
            </button>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={onSaveWithoutNotify}
            className="w-full min-h-[46px] rounded-2xl bg-white/10 border border-white/15 text-white font-black text-xs uppercase tracking-widest active:scale-95 transition-transform disabled:opacity-50"
          >
            Salvar sem notificar
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="w-full min-h-[40px] rounded-xl text-white/50 font-black text-[11px] uppercase tracking-widest"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
};
