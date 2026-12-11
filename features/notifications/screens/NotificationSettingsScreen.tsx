import React from 'react';
import { REMINDER_WINDOWS_CONFIG } from '../config/reminderWindows.config';
import { useNotificationPreferences } from '../hooks/useNotificationPreferences';
import { openNotificationSystemSettings } from '../services/pushTokenService';
import type { NotificationPrefs, ReminderWindowKey } from '../types/Notification';

const NORDESTE_AND_MAIN_STATES = [
  'PE', 'PB', 'BA', 'CE', 'RN', 'AL', 'SE', 'PI', 'MA', 'GO', 'MG', 'SP', 'MT', 'MS', 'PA', 'TO',
];

const EVENT_CATEGORIES = ['Profissional', 'Amador', 'Aspirante', 'Feminino', 'Jovem', 'Derby'];

interface NotificationSettingsScreenProps {
  userId?: string;
}

export const NotificationSettingsScreen: React.FC<NotificationSettingsScreenProps> = ({ userId }) => {
  const { prefs, osStatus, loading, saving, error, updatePatch } = useNotificationPreferences(userId);

  const toggleBool = (key: keyof NotificationPrefs) => {
    void updatePatch({ [key]: !prefs[key] } as Partial<NotificationPrefs>);
  };

  const toggleWindow = (win: ReminderWindowKey) => {
    const exists = prefs.reminder_windows.includes(win);
    const next = exists
      ? prefs.reminder_windows.filter((w) => w !== win)
      : [...prefs.reminder_windows, win];
    void updatePatch({ reminder_windows: next });
  };

  const toggleState = (uf: string) => {
    const exists = prefs.preferred_states.includes(uf);
    const next = exists
      ? prefs.preferred_states.filter((s) => s !== uf)
      : [...prefs.preferred_states, uf];
    void updatePatch({ preferred_states: next });
  };

  const toggleCategory = (cat: string) => {
    const exists = prefs.preferred_categories.includes(cat);
    const next = exists
      ? prefs.preferred_categories.filter((c) => c !== cat)
      : [...prefs.preferred_categories, cat];
    void updatePatch({ preferred_categories: next });
  };

  const renderSwitch = (checked: boolean, onClick: () => void, label: string) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={saving || loading}
      onClick={onClick}
      className={`w-12 h-7 rounded-full transition-all relative shrink-0 ${
        checked ? 'bg-[#D4AF37]' : 'bg-black/15'
      } ${saving ? 'opacity-60' : ''}`}
    >
      <div
        className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow-sm transition-all ${
          checked ? 'left-6' : 'left-1'
        }`}
      />
    </button>
  );

  return (
    <div className="space-y-4">
      {osStatus === 'denied' && (
        <div className="mx-5 mt-2 rounded-2xl bg-amber-50 border border-amber-300 p-4 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <span className="material-icons text-amber-600 text-xl shrink-0">notifications_off</span>
            <div>
              <p className="text-xs font-black uppercase text-amber-900">
                Notificações desligadas no aparelho
              </p>
              <p className="text-xs text-amber-800/80 mt-0.5 leading-snug">
                Você desligou os avisos nas configurações do sistema. Reative para receber novas vaquejadas e lembretes.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => openNotificationSystemSettings()}
            className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-white text-xs font-black uppercase tracking-widest active:scale-95 transition-transform"
          >
            Abrir configurações do aparelho
          </button>
        </div>
      )}

      {error && (
        <div className="mx-5 rounded-2xl bg-red-50 border border-red-200 p-3 text-xs font-bold text-red-700">
          {error}
        </div>
      )}

      <div className="px-6 py-4 bg-neutral-50 text-[10px] font-black text-black/40 uppercase tracking-[0.25em] border-b border-black/5">
        Vaquejadas & Favoritas
      </div>

      <div className="w-full flex items-center justify-between p-5 bg-white border-b border-black/5 gap-3">
        <div className="flex-1 flex flex-col">
          <span className="text-[15px] font-bold text-[#1A1108]">Novas vaquejadas</span>
          <span className="text-xs text-black/50 font-medium">
            Avise-me quando uma nova vaquejada oficial for cadastrada
          </span>
        </div>
        {renderSwitch(prefs.new_vaquejadas, () => toggleBool('new_vaquejadas'), 'Novas vaquejadas')}
      </div>

      <div className="w-full flex items-center justify-between p-5 bg-white border-b border-black/5 gap-3">
        <div className="flex-1 flex flex-col">
          <span className="text-[15px] font-bold text-[#1A1108]">Lembretes das minhas favoritas</span>
          <span className="text-xs text-black/50 font-medium">
            Avisos automáticos antes das vaquejadas que você favoritou
          </span>
        </div>
        {renderSwitch(prefs.favorite_reminders, () => toggleBool('favorite_reminders'), 'Lembretes favoritas')}
      </div>

      {prefs.favorite_reminders && (
        <div className="px-5 py-4 bg-white border-b border-black/5 space-y-2.5">
          <p className="text-[10px] font-black uppercase tracking-widest text-black/40">
            Quando lembrar (horário de Brasília, 09h)
          </p>
          <div className="flex flex-wrap gap-2">
            {REMINDER_WINDOWS_CONFIG.map((w) => {
              const active = prefs.reminder_windows.includes(w.key);
              return (
                <button
                  key={w.key}
                  type="button"
                  onClick={() => toggleWindow(w.key)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black border transition-all ${
                    active
                      ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#1A1108]'
                      : 'bg-neutral-50 border-black/10 text-black/50'
                  }`}
                >
                  {active ? '✓ ' : ''}
                  {w.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="w-full flex items-center justify-between p-5 bg-white border-b border-black/5 gap-3">
        <div className="flex-1 flex flex-col">
          <span className="text-[15px] font-bold text-[#1A1108]">Alterações em favoritas</span>
          <span className="text-xs text-black/50 font-medium">
            Recomendado manter ligado: avisa se houver mudança de data, local ou cancelamento
          </span>
        </div>
        {renderSwitch(prefs.favorite_changes, () => toggleBool('favorite_changes'), 'Alterações em favoritas')}
      </div>

      {/* Filtro opcional por Região/Categoria */}
      {prefs.new_vaquejadas && (
        <div className="px-5 py-4 bg-white border-b border-black/5 space-y-4">
          <div className="space-y-2">
            <p className="text-[10px] font-black uppercase tracking-widest text-black/40">
              Filtrar novas vaquejadas por Estado (opcional — vazio = todos)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {NORDESTE_AND_MAIN_STATES.map((uf) => {
                const active = prefs.preferred_states.includes(uf);
                return (
                  <button
                    key={uf}
                    type="button"
                    onClick={() => toggleState(uf)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-black border transition-all ${
                      active
                        ? 'bg-[#1A1108] border-[#1A1108] text-[#ECA413]'
                        : 'bg-neutral-50 border-black/10 text-black/55'
                    }`}
                  >
                    {uf}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[10px] font-black uppercase tracking-widest text-black/40">
              Filtrar por Categoria (opcional — vazio = todas)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {EVENT_CATEGORIES.map((cat) => {
                const active = prefs.preferred_categories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition-all ${
                      active
                        ? 'bg-[#1A1108] border-[#1A1108] text-[#ECA413]'
                        : 'bg-neutral-50 border-black/10 text-black/55'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="px-6 py-4 bg-neutral-50 text-[10px] font-black text-black/40 uppercase tracking-[0.25em] border-b border-black/5">
        Notícias, Social e Mensagens
      </div>

      <div className="w-full flex items-center justify-between p-5 bg-white border-b border-black/5 gap-3">
        <div className="flex-1 flex flex-col">
          <span className="text-[15px] font-bold text-[#1A1108]">TV e Lives</span>
          <span className="text-xs text-black/50 font-medium">Avisos quando uma transmissão começar</span>
        </div>
        {renderSwitch(prefs.lives, () => toggleBool('lives'), 'TV e Lives')}
      </div>

      <div className="w-full flex items-center justify-between p-5 bg-white border-b border-black/5 gap-3">
        <div className="flex-1 flex flex-col">
          <span className="text-[15px] font-bold text-[#1A1108]">Notícias</span>
          <span className="text-xs text-black/50 font-medium">Fatos e matérias urgentes</span>
        </div>
        {renderSwitch(prefs.news, () => toggleBool('news'), 'Notícias')}
      </div>

      <div className="w-full flex items-center justify-between p-5 bg-white border-b border-black/5 gap-3">
        <div className="flex-1 flex flex-col">
          <span className="text-[15px] font-bold text-[#1A1108]">Social</span>
          <span className="text-xs text-black/50 font-medium">Curtidas, comentários e seguidores</span>
        </div>
        {renderSwitch(prefs.social, () => toggleBool('social'), 'Social')}
      </div>

      <div className="w-full flex items-center justify-between p-5 bg-white border-b border-black/5 gap-3">
        <div className="flex-1 flex flex-col">
          <span className="text-[15px] font-bold text-[#1A1108]">Mensagens</span>
          <span className="text-xs text-black/50 font-medium">Mensagens diretas no chat</span>
        </div>
        {renderSwitch(prefs.messages, () => toggleBool('messages'), 'Mensagens')}
      </div>

      <div className="w-full flex items-center justify-between p-5 bg-white border-b border-black/5 gap-3">
        <div className="flex-1 flex flex-col">
          <span className="text-[15px] font-bold text-[#1A1108]">Campanhas e Ingressos</span>
          <span className="text-xs text-black/50 font-medium">Promoções e ofertas do mercado</span>
        </div>
        {renderSwitch(prefs.campaigns, () => toggleBool('campaigns'), 'Campanhas e Ingressos')}
      </div>
    </div>
  );
};
