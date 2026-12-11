import React from 'react';

interface NotifyToggleProps {
  notifyUsers: boolean;
  customMessage: string;
  onToggleNotify: (checked: boolean) => void;
  onChangeCustomMessage: (val: string) => void;
}

export const NotifyToggle: React.FC<NotifyToggleProps> = ({
  notifyUsers,
  customMessage,
  onToggleNotify,
  onChangeCustomMessage,
}) => {
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3 bg-[#1A1108] p-4 rounded-xl border border-white/5 shadow-sm">
        <input
          type="checkbox"
          id="notify_all_users_event"
          checked={notifyUsers}
          onChange={(e) => onToggleNotify(e.target.checked)}
          className="w-6 h-6 mt-0.5 accent-[#D4AF37] cursor-pointer shrink-0"
        />
        <label
          htmlFor="notify_all_users_event"
          className="flex-1 cursor-pointer select-none"
        >
          <span className="text-xs font-black text-white block uppercase tracking-tight">
            Notificar todos os usuários
          </span>
          <span className="text-[11px] text-white/50 font-medium block mt-0.5 leading-snug">
            Envia um aviso para os usuários que ativaram as notificações.
          </span>
        </label>
      </div>

      {notifyUsers && (
        <div className="bg-[#1A1108] p-4 rounded-xl border border-[#ECA413]/30 space-y-2 animate-in fade-in duration-200">
          <div className="flex items-center justify-between">
            <label
              htmlFor="notify_custom_msg"
              className="text-[10px] font-black uppercase tracking-widest text-[#ECA413]"
            >
              Mensagem personalizada (opcional)
            </label>
            <span className="text-[10px] font-bold text-white/40">
              {customMessage.length}/100
            </span>
          </div>
          <input
            id="notify_custom_msg"
            type="text"
            maxLength={100}
            value={customMessage}
            onChange={(e) => onChangeCustomMessage(e.target.value.slice(0, 100))}
            placeholder="Deixe vazio para usar o texto automático com data e cidade..."
            className="w-full bg-[#0F0A05] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#ECA413]"
          />
        </div>
      )}
    </div>
  );
};
