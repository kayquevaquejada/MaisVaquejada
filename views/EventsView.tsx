import React, { useState, useEffect, useMemo } from 'react';
import { EventItem, Circuito, View } from '../types';
import { supabase } from '../lib/supabase';
import AdsCarousel from '../components/AdsCarousel';
import EventModal from '../components/EventModal';
import CircuitPanel from '../components/CircuitPanel';
import GuestCTA from '../components/GuestCTA';
import { VaquejadaCalendar } from '../components/VaquejadaCalendar';
import { shareVaquejada } from '@/modules/share/share-vaquejada';
import { CalendarEventsSheet } from '../components/CalendarEventsSheet';
import {
  getEventYear,
  isEventPast,
  isAdminMasterUser,
  getAvailableEventYears,
  getDefaultSelectedYear,
} from '../lib/eventUtils';
import { FavoriteButton, FavoritesSection, useFavorites } from '../features/favorites';

const MOCK_CIRCUITS: Circuito[] = [
  { id: 'todos', nome: 'Todos os circuitos', slug: 'todos', ativo: true, destaque: true, ordem: 0 },
  { id: 'alqm', nome: 'ALQM', slug: 'alqm', ativo: true, destaque: true, ordem: 1 },
  { id: 'pe-pb', nome: 'PE-PB', slug: 'pe-pb', ativo: true, destaque: true, ordem: 2 },
  { id: 'nacional-byd', nome: 'Nacional BYD', slug: 'nacional-byd', ativo: true, destaque: true, ordem: 3 },
  { id: 'portal', nome: 'Portal', slug: 'portal', ativo: true, destaque: false, ordem: 4 },
  { id: 'apqm', nome: 'APQM', slug: 'apqm', ativo: true, destaque: false, ordem: 5 },
  { id: 'derby', nome: 'Derby', slug: 'derby', ativo: true, destaque: false, ordem: 6 },
  { id: 'xaramego', nome: 'Xaramego', slug: 'xaramego', ativo: true, destaque: false, ordem: 7 },
  { id: 'circuito-dos-campeoes', nome: 'Circuito dos Campeões', slug: 'circuito-dos-campeoes', ativo: true, destaque: false, ordem: 8 },
  { id: 'regional-nordeste', nome: 'Regional Nordeste', slug: 'regional-nordeste', ativo: true, destaque: false, ordem: 9 }
];

const INITIAL_EVENTS: EventItem[] = [
  {
    id: '1',
    title: 'Grande Vaquejada de Surubim',
    location: 'Surubim, PE',
    park: 'Parque J. Galdino',
    price: 'R$ 450,00',
    category: 'Inicial',
    date: { month: 'SET', day: '15' },
    imageUrl: 'https://picsum.photos/seed/event1/800/600',
    site: 'www.vaquejadasurubim.com.br',
    instagram: '@vaquejadasurubim',
    phone: '(81) 99999-9999',
    prizes: 'R$ 200.000,00 em prêmios + 2 Motos 0km',
    description: 'A maior vaquejada do Brasil está de volta! Venha viver a emoção de derrubar o boi na faixa e curtir grandes shows.',
    circuitoId: 'pe-pb'
  },
  {
    id: '2',
    title: 'Circuito Portal Vaquejada',
    location: 'Bezerros, PE',
    park: 'Parque Rufina Borba',
    price: 'R$ 800,00',
    category: 'Profissional',
    date: { month: 'OUT', day: '02' },
    imageUrl: 'https://picsum.photos/seed/event2/800/600',
    site: 'www.portalvaquejada.com.br',
    instagram: '@portalvaquejada',
    phone: '(81) 98888-8888',
    prizes: 'R$ 300.000,00 em prêmios',
    description: 'Etapa decisiva do campeonato portal. Os melhores vaqueiros do Brasil reunidos em um só lugar.',
    circuitoId: 'portal'
  }
];

const STATES = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
  'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO',
  'RR', 'RS', 'SC', 'SE', 'SP', 'TO'
];

interface EventsViewProps {
  publicEventId?: string;
  onLoginPrompt?: () => void;
  user: any;
}

const EventsView: React.FC<EventsViewProps> = ({ publicEventId, onLoginPrompt, user }) => {
  const [events, setEvents] = useState<any[]>([]);
  const [isReordering, setIsReordering] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [hasOrderChanges, setHasOrderChanges] = useState(false);
  const [loading, setLoading] = useState(true);
  const longPressTimer = React.useRef<any>(null);
  const isAdminMaster = isAdminMasterUser(user);
  const [selectedYear, setSelectedYear] = useState<number | 'ALL'>(new Date().getFullYear());
  const [showFavoritesTab, setShowFavoritesTab] = useState(false);
  const [togglingHideId, setTogglingHideId] = useState<string | null>(null);
  const [togglingYearHide, setTogglingYearHide] = useState(false);
  const savedFavorites = useFavorites({
    userId: user?.id,
    onFirstFavoritePushPrompt: () => {
      window.dispatchEvent(new CustomEvent('arena_favorites_prompt_push'));
    },
  });

  const [selectedState, setSelectedState] = useState('');
  const [selectedCircuit, setSelectedCircuit] = useState('todos');
  const [isCircuitPanelOpen, setIsCircuitPanelOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('arena_favorites');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [likesCount, setLikesCount] = useState<Record<string, number>>({});
  
  // Calendar States
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<Date | null>(new Date());
  const [eventsOnSelectedDate, setEventsOnSelectedDate] = useState<any[]>([]);
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  // Layout State
  const [layoutOrder, setLayoutOrder] = useState<string[]>(['banners', 'calendar', 'highlights', 'list']);

  useEffect(() => {
    if (publicEventId && events.length > 0) {
      const publicEv = events.find(e => String(e.id) === String(publicEventId));
      if (publicEv) {
        window.dispatchEvent(new CustomEvent('arena_navigate', { 
          detail: { view: View.EVENT_DETAILS, event: publicEv } 
        }));
      }
    }
  }, [publicEventId, events]);

  useEffect(() => {
    localStorage.setItem('arena_favorites', JSON.stringify(favorites));
  }, [favorites]);

  const fetchData = async () => {
    setLoading(true);
    const timeoutId = setTimeout(() => {
        if (loading) setLoading(false);
    }, 8000);

    try {
      let eventsQuery = supabase
        .from('events')
        .select('*');

      if (!isAdminMaster) {
        eventsQuery = eventsQuery.eq('is_paused', false);
      }

      const { data: eventsData, error: eventsError } = await eventsQuery
        .order('display_order', { ascending: true });

      if (eventsError) throw eventsError;

      let mapped: any[] = [];
      if (eventsData) {
          mapped = eventsData.map(ev => ({
              ...ev,
              imageUrl: ev.image_url,
              date: { month: ev.date_month, day: ev.date_day }
          }));
          setEvents(mapped);

          const { data: likesData } = await supabase.from('event_likes').select('event_id');
          const counts: Record<string, number> = {};
          likesData?.forEach(lk => {
              counts[lk.event_id] = (counts[lk.event_id] || 0) + 1;
          });
          setLikesCount(counts);
      } else {
          setEvents(INITIAL_EVENTS);
          mapped = INITIAL_EVENTS;
      }

      // Populate events for selected date (default: today)
      if (selectedCalendarDate) {
        // Função auxiliar temporária para filtrar (seria melhor extrair de VaquejadaCalendar)
        const day = selectedCalendarDate;
        const dayEvents = mapped.filter(ev => {
            if (ev.start_date) {
                const evStart = new Date(ev.start_date + 'T00:00:00');
                const evEnd = ev.end_date ? new Date(ev.end_date + 'T23:59:59') : evStart;
                const checkDate = new Date(day.getFullYear(), day.getMonth(), day.getDate());
                return checkDate >= new Date(evStart.getFullYear(), evStart.getMonth(), evStart.getDate()) && 
                       checkDate <= new Date(evEnd.getFullYear(), evEnd.getMonth(), evEnd.getDate());
            }
            return false;
        });
        setEventsOnSelectedDate(dayEvents);
      }

      // Fetch Layout Order
      const { data: settingsData } = await supabase.from('app_settings').select('value').eq('key', 'events_layout_order').maybeSingle();
      if (settingsData && settingsData.value && Array.isArray(settingsData.value)) {
          setLayoutOrder(settingsData.value);
      }
    } catch (err) {
      console.error('Error fetching events:', err);
      setEvents(INITIAL_EVENTS);
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [isAdminMaster]);

  const availableYears = useMemo(
    () => getAvailableEventYears(events, isAdminMaster),
    [events, isAdminMaster]
  );

  useEffect(() => {
    if (availableYears.length === 0) return;
    if (selectedYear !== 'ALL' && !availableYears.includes(selectedYear)) {
      setSelectedYear(getDefaultSelectedYear(availableYears));
    }
  }, [availableYears, selectedYear]);

  const toggleHideEvent = async (eventItem: any, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (!isAdminMaster || togglingHideId) return;

    const nextPaused = !Boolean(eventItem.is_paused);
    setTogglingHideId(eventItem.id);
    setEvents(prev => prev.map(ev => ev.id === eventItem.id ? { ...ev, is_paused: nextPaused } : ev));
    setEventsOnSelectedDate(prev => prev.map(ev => ev.id === eventItem.id ? { ...ev, is_paused: nextPaused } : ev));

    try {
      const { error } = await supabase
        .from('events')
        .update({ is_paused: nextPaused })
        .eq('id', eventItem.id);
      if (error) throw error;
    } catch (err: any) {
      setEvents(prev => prev.map(ev => ev.id === eventItem.id ? { ...ev, is_paused: !nextPaused } : ev));
      setEventsOnSelectedDate(prev => prev.map(ev => ev.id === eventItem.id ? { ...ev, is_paused: !nextPaused } : ev));
      alert('Erro ao atualizar visibilidade: ' + (err?.message || 'tente novamente.'));
    } finally {
      setTogglingHideId(null);
    }
  };

  const toggleHideYear = async (year: number, hideAll: boolean) => {
    if (!isAdminMaster || togglingYearHide) return;
    const targetIds = events
      .filter(ev => getEventYear(ev) === year && Boolean(ev.is_paused) !== hideAll)
      .map(ev => ev.id);
    if (targetIds.length === 0) return;

    setTogglingYearHide(true);
    const prevEvents = events;
    const prevAgenda = eventsOnSelectedDate;
    setEvents(prev => prev.map(ev => targetIds.includes(ev.id) ? { ...ev, is_paused: hideAll } : ev));
    setEventsOnSelectedDate(prev => prev.map(ev => targetIds.includes(ev.id) ? { ...ev, is_paused: hideAll } : ev));

    try {
      const { error } = await supabase
        .from('events')
        .update({ is_paused: hideAll })
        .in('id', targetIds);
      if (error) throw error;
    } catch (err: any) {
      setEvents(prevEvents);
      setEventsOnSelectedDate(prevAgenda);
      alert('Erro ao atualizar visibilidade do ano ' + year + ': ' + (err?.message || 'tente novamente.'));
    } finally {
      setTogglingYearHide(false);
    }
  };

  const toggleFavorite = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    
    // Verificar se o usuário está logado
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
        window.dispatchEvent(new CustomEvent('arena_show_login'));
        return;
    }

    setFavorites(prev => prev.includes(id) ? prev.filter(fid => fid !== id) : [...prev, id]);
    try {
        if (!favorites.includes(id)) {
            await supabase.from('event_likes').insert({ event_id: id, user_id: user.id });
            setLikesCount(prev => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
        } else {
            await supabase.from('event_likes').delete().eq('event_id', id).eq('user_id', user.id);
            setLikesCount(prev => ({ ...prev, [id]: Math.max(0, (prev[id] || 0) - 1) }));
        }
    } catch (err) {}
  };

  const handleShare = async (event: EventItem, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    // Use centralized sharing utility for consistent behavior across platforms
    await import('@/modules/share').then(mod => mod.shareVaquejada(event));
  };

  const filteredEvents = (events || []).filter(e => {
    if (!e) return false;
    if (!isAdminMaster && e.is_paused) return false;
    const location = (e.location || '').toUpperCase();
    const title = (e.title || '').toLowerCase();
    const matchesState = !selectedState || new RegExp(`\\b${selectedState}\\b`).test(location);
    const matchesSearch = searchQuery === '' || location.toLowerCase().includes(searchQuery.toLowerCase()) || title.includes(searchQuery.toLowerCase());
    const matchesCircuit = selectedCircuit === 'todos' || e.circuitoId === selectedCircuit;
    const matchesYear =
      selectedYear === 'ALL' ||
      availableYears.length === 0 ||
      getEventYear(e) === selectedYear;
    return matchesState && matchesSearch && matchesCircuit && matchesYear;
  });

  const handleCardClick = (event: EventItem) => {
    if (isReordering) return;
    window.dispatchEvent(new CustomEvent('arena_navigate', { 
      detail: { view: View.EVENT_DETAILS, event: event } 
    }));
  };

  const handleDragStart = (id: string) => {
    if (!user?.isMaster) return;
    setDraggedId(id);
    setIsReordering(true);
  };

  const handleDragOver = (e: React.DragEvent | React.TouchEvent, targetId: string) => {
    if ('preventDefault' in e) e.preventDefault();
    if (!draggedId || draggedId === targetId) return;

    const draggedIdx = events.findIndex(ev => ev.id === draggedId);
    const targetIdx = events.findIndex(ev => ev.id === targetId);
    
    if (draggedIdx === -1 || targetIdx === -1) return;

    const newEvents = [...events];
    const [removed] = newEvents.splice(draggedIdx, 1);
    newEvents.splice(targetIdx, 0, removed);
    
    setEvents(newEvents);
    setHasOrderChanges(true);
  };

  const handleTouchStart = (id: string) => {
    if (!user?.isMaster) return;
    longPressTimer.current = setTimeout(() => {
        setDraggedId(id);
        setIsReordering(true);
        if (navigator.vibrate) navigator.vibrate(50);
    }, 600);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isReordering) {
        clearTimeout(longPressTimer.current);
        return;
    }
    
    e.preventDefault();
    const touch = e.touches[0];
    const target = document.elementFromPoint(touch.clientX, touch.clientY);
    const card = target?.closest('[data-event-id]');
    if (card) {
        const targetId = card.getAttribute('data-event-id');
        if (targetId && targetId !== draggedId) {
            handleDragOver(e, targetId);
        }
    }
  };

  const handleTouchEnd = () => {
    clearTimeout(longPressTimer.current);
    // Don't reset isReordering here so they can see the "Save" button
  };

  const saveNewOrder = async () => {
    try {
      const updates = events.map((ev, index) => ({
        id: ev.id,
        display_order: index
      }));

      for (const update of updates) {
        await supabase.from('events').update({ display_order: update.display_order }).eq('id', update.id);
      }
      
      setHasOrderChanges(false);
      setIsReordering(false);
      setDraggedId(null);
      alert('Ordem salva com sucesso!');
    } catch (err) {
      alert('Erro ao salvar nova ordem');
    }
  };

  return (
    <div className="flex-1 bg-background-dark overflow-y-auto">
      <div className="px-6 pt-[max(1.5rem,env(safe-area-inset-top,0px))] pb-40 min-h-screen bg-background-dark">
      <header className="mb-6 -mx-6 px-6">
        <div className="flex justify-between items-center mb-6">
          {!isSearchOpen ? (
            <div className="flex flex-col">
              <h1 className="text-2xl font-black uppercase text-[#D4AF37] tracking-tighter italic">VAQUEJADAS</h1>
              <p className="text-white/40 text-[10px] font-bold uppercase tracking-widest mt-1">Eventos e Circuitos</p>
            </div>
          ) : (
            <div className="flex-1 mr-4 relative animate-in slide-in-from-right-2 duration-300">
              <input
                type="text" autoFocus placeholder="Buscar cidade..." value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white/10 border border-[#D4AF37]/30 rounded-full py-2 px-4 text-sm text-white outline-none"
              />
              <button onClick={() => { setIsSearchOpen(false); setSearchQuery(''); }} className="absolute right-3 top-1/2 -translate-y-1/2 material-icons text-white/40 text-sm">close</button>
            </div>
          )}
          <button onClick={() => setIsSearchOpen(!isSearchOpen)} className={`w-10 h-10 rounded-full flex items-center justify-center border transition-all ${isSearchOpen ? 'bg-[#D4AF37] border-[#D4AF37] text-background-dark' : 'bg-white/5 border-white/10 text-[#D4AF37]'}`}>
            <span className="material-icons text-xl">{isSearchOpen ? 'search_off' : 'search'}</span>
          </button>
        </div>

        {user?.isMaster && hasOrderChanges && (
          <div className="mb-4 animate-in fade-in slide-in-from-top-4">
            <button 
              onClick={saveNewOrder}
              className="w-full bg-[#ECA413] text-black font-black uppercase tracking-widest py-4 rounded-2xl shadow-xl shadow-[#ECA413]/20 flex items-center justify-center gap-2 active:scale-95 transition-all"
            >
              <span className="material-icons">save</span>
              Salvar Nova Ordem dos Eventos
            </button>
          </div>
        )}

        <GuestCTA user={user} />

        <div className="flex gap-2 overflow-x-auto hide-scrollbar pb-2 pt-4">
          {STATES.map((uf, idx) => (
             <React.Fragment key={uf}>
               <button 
                 onClick={() => setSelectedState(selectedState === uf ? '' : uf)} 
                 className={`px-6 py-2.5 rounded-full font-black text-[11px] uppercase tracking-widest whitespace-nowrap transition-all border ${selectedState === uf ? 'bg-[#D4AF37] border-[#D4AF37] text-background-dark' : 'bg-white/5 border-white/10 text-white/40'}`}
               >
                 {uf}
               </button>
             </React.Fragment>
          ))}
        </div>
      </header>

      {/* Renderização Dinâmica Baseada no LayoutOrder */}
      <div className="space-y-10">
        {layoutOrder.map(blockId => {
          if (blockId === 'banners') {
            return (
              <div key="banners" className="-mx-6 border-b border-white/5 pb-4 mb-2">
                <AdsCarousel key="vaquejada_top_ads" targetPosition="vaquejada_top_carousel" />
              </div>
            );
          }

          if (blockId === 'calendar') {
            return (
              <div key="calendar" className="relative z-10 space-y-6">
                <VaquejadaCalendar 
                  events={events} 
                  selectedDate={selectedCalendarDate}
                  onSelectDate={(date, evs) => {
                    setSelectedCalendarDate(date);
                    setEventsOnSelectedDate(evs);
                    // Não abrimos mais o sheet automaticamente se houver agenda na tela
                    // Mas podemos deixar aberto se o usuário preferir. 
                    // Por agora, vamos garantir que a agenda abaixo atualize.
                  }}
                />

                {/* AGENDA DO DIA SELECIONADO */}
                <div className="bg-white/5 rounded-[32px] p-6 border border-white/10 animate-in fade-in slide-in-from-bottom-4 duration-500">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <span className="material-icons text-[#D4AF37]">event_note</span>
                      <h2 className="text-lg font-black text-white uppercase tracking-tighter italic">
                        {selectedCalendarDate?.toDateString() === new Date().toDateString() ? 'Agenda de Hoje' : 'Programação do Dia'}
                      </h2>
                    </div>
                    {selectedCalendarDate && (
                      <span className="text-[10px] font-black text-white/40 uppercase tracking-widest">
                        {selectedCalendarDate.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')}
                      </span>
                    )}
                  </div>

                  {eventsOnSelectedDate.length > 0 ? (
                    <div className="space-y-3">
                      {eventsOnSelectedDate.map(ev => {
                        const isPastAgenda = isEventPast(ev);
                        const isHiddenAgenda = Boolean(ev.is_paused);
                        const isMutedAgenda = isPastAgenda || isHiddenAgenda;
                        return (
                          <div 
                            key={`agenda-${ev.id}`}
                            onClick={() => handleCardClick(ev)}
                            className={`flex items-center gap-4 p-3 rounded-2xl border active:scale-[0.98] transition-transform ${
                              isMutedAgenda
                                ? 'bg-neutral-400/15 border-neutral-300/25 opacity-80'
                                : 'bg-white/5 border-white/5'
                            }`}
                          >
                            <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0">
                              <img
                                src={ev.imageUrl || ev.image_url}
                                className={`w-full h-full object-cover ${isMutedAgenda ? 'grayscale opacity-60' : ''}`}
                                alt=""
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <h4 className={`font-black text-sm uppercase truncate ${isMutedAgenda ? 'text-neutral-200' : 'text-white'}`}>{ev.title}</h4>
                                {isHiddenAgenda && isAdminMaster && (
                                  <span className="shrink-0 px-1.5 py-0.5 rounded bg-neutral-200 text-neutral-900 text-[8px] font-black uppercase tracking-wider">Oculto</span>
                                )}
                                {!isHiddenAgenda && isPastAgenda && (
                                  <span className="shrink-0 px-1.5 py-0.5 rounded bg-neutral-300/20 text-neutral-200 text-[8px] font-black uppercase tracking-wider">Já passou</span>
                                )}
                              </div>
                              <p className="text-white/40 text-[10px] font-bold truncate">{ev.park} • {ev.location}</p>
                            </div>
                            <span className={`material-icons text-sm ${isMutedAgenda ? 'text-neutral-300' : 'text-[#D4AF37]'}`}>chevron_right</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="py-8 text-center border border-dashed border-white/10 rounded-2xl">
                      <p className="text-white/20 text-[10px] font-black uppercase tracking-widest">Nenhum evento para esta data</p>
                    </div>
                  )}
                </div>
              </div>
            );
          }

          if (blockId === 'highlights') {
             // Futuramente, destaques oficiais
             return null;
          }

          if (blockId === 'list') {
            const activeYearNumber = typeof selectedYear === 'number' ? selectedYear : null;
            const selectedYearEvents = activeYearNumber
              ? events.filter(ev => getEventYear(ev) === activeYearNumber)
              : [];
            const allSelectedYearHidden =
              activeYearNumber !== null &&
              selectedYearEvents.length > 0 &&
              selectedYearEvents.every(ev => Boolean(ev.is_paused));

            return (
              <div key="list" className="space-y-5 relative z-0">
                {/* Abas de Ano das Vaquejadas */}
                {(availableYears.length > 0 || isAdminMaster) && (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar py-1">
                        {availableYears.map((year) => {
                          const yearEvents = events.filter(ev => getEventYear(ev) === year && (isAdminMaster || !ev.is_paused));
                          const yearAllHidden = isAdminMaster && yearEvents.length > 0 && yearEvents.every(ev => Boolean(ev.is_paused));
                          const isSelectedYear = selectedYear === year;

                          return (
                            <button
                              key={`year-tab-${year}`}
                              type="button"
                              onClick={() => { setShowFavoritesTab(false); setSelectedYear(year); }}
                              className={`h-9 px-4 rounded-full font-black text-[11px] uppercase tracking-widest whitespace-nowrap transition-all border flex items-center gap-1.5 ${
                                !showFavoritesTab && isSelectedYear
                                  ? yearAllHidden
                                    ? 'bg-neutral-300 border-neutral-200 text-neutral-900 shadow-lg'
                                    : 'bg-[#D4AF37] border-[#D4AF37] text-background-dark shadow-lg shadow-[#D4AF37]/20'
                                  : yearAllHidden
                                    ? 'bg-neutral-400/15 border-neutral-300/30 text-neutral-300'
                                    : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                              }`}
                            >
                              <span className="material-icons text-[14px] leading-none">calendar_today</span>
                              <span>{year}</span>
                              {yearAllHidden && (
                                <span className="text-[8px] px-1.5 py-0.5 rounded-full bg-neutral-900/20 font-black">
                                  OCULTO
                                </span>
                              )}
                            </button>
                          );
                        })}

                        {availableYears.length > 1 && (
                          <button
                            type="button"
                            onClick={() => { setShowFavoritesTab(false); setSelectedYear('ALL'); }}
                            className={`h-9 px-4 rounded-full font-black text-[11px] uppercase tracking-widest whitespace-nowrap transition-all border flex items-center ${
                              !showFavoritesTab && selectedYear === 'ALL'
                                ? 'bg-[#D4AF37] border-[#D4AF37] text-background-dark'
                                : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                            }`}
                          >
                            Todas
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setShowFavoritesTab((prev) => !prev)}
                          className={`h-9 px-4 rounded-full font-black text-[11px] uppercase tracking-widest whitespace-nowrap transition-all border flex items-center gap-1.5 ${
                            showFavoritesTab
                              ? 'bg-[#ECA413] border-[#ECA413] text-black shadow-lg shadow-[#ECA413]/25'
                              : 'bg-white/5 border-white/10 text-white/70 hover:text-white'
                          }`}
                        >
                          <span className="material-icons text-[14px] leading-none">
                            {showFavoritesTab ? 'bookmark' : 'bookmark_border'}
                          </span>
                          <span>Meus favoritos</span>
                          {savedFavorites.favoriteIds.length > 0 && (
                            <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black ${showFavoritesTab ? 'bg-black/20 text-black' : 'bg-[#ECA413]/20 text-[#ECA413]'}`}>
                              {savedFavorites.favoriteIds.length}
                            </span>
                          )}
                        </button>
                      </div>

                      {isAdminMaster && activeYearNumber !== null && selectedYearEvents.length > 0 && (
                        <button
                          type="button"
                          disabled={togglingYearHide}
                          onClick={() => toggleHideYear(activeYearNumber, !allSelectedYearHidden)}
                          className={`px-3.5 py-2 rounded-full text-[10px] font-black uppercase tracking-widest border flex items-center gap-1.5 transition-all active:scale-95 ${
                            allSelectedYearHidden
                              ? 'bg-neutral-200 text-neutral-900 border-neutral-100 shadow-lg'
                              : 'bg-white/5 border-white/15 text-neutral-200 hover:bg-white/10'
                          }`}
                        >
                          <span className="material-icons text-sm">
                            {allSelectedYearHidden ? 'visibility' : 'visibility_off'}
                          </span>
                          <span>
                            {allSelectedYearHidden
                              ? `Mostrar ${activeYearNumber}`
                              : `Ocultar ${activeYearNumber}`}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {showFavoritesTab ? (
                  <FavoritesSection
                    events={events}
                    favoriteIds={savedFavorites.favoriteIds}
                    onOpenEvent={handleCardClick}
                    onRemoveFavorite={(id, e) => void savedFavorites.toggleFavorite(id, e)}
                  />
                ) : filteredEvents.length === 0 ? (
                  <div className="py-14 px-6 text-center rounded-[32px] bg-white/5 border border-dashed border-white/10">
                    <span className="material-icons text-3xl text-white/20 mb-2">event_busy</span>
                    <p className="text-white/50 text-xs font-black uppercase tracking-widest">
                      Nenhuma vaquejada disponível nesta aba
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 relative z-0">
                    {filteredEvents.map((event) => {
                      const isFav = favorites.includes(event.id);
                      const isDragging = draggedId === event.id;
                      const isPast = isEventPast(event);
                      const isHidden = Boolean(event.is_paused);
                      const isMuted = isPast || isHidden;
                      
                      return (
                        <div 
                          key={event.id} 
                          data-event-id={event.id}
                          onClick={() => handleCardClick(event)} 
                          draggable={isAdminMaster}
                          onDragStart={() => handleDragStart(event.id)}
                          onDragOver={(e) => handleDragOver(e, event.id)}
                          onDragEnd={() => setDraggedId(null)}
                          className={`group relative rounded-[32px] overflow-hidden shadow-2xl border transition-all duration-300 ${
                            isDragging
                              ? 'opacity-40 scale-95 border-[#ECA413] z-50'
                              : isMuted
                                ? 'bg-[#2A2A2D] border-neutral-300/30 opacity-85 hover:-translate-y-1'
                                : 'bg-[#1A1108] border-white/5 hover:-translate-y-1'
                          }`}
                        >
                          <div className="absolute top-5 left-5 z-30 flex items-center gap-1.5 flex-wrap max-w-[58%]">
                            {isAdminMaster && (
                              <>
                                <div className={`w-8 h-8 rounded-full flex items-center justify-center border shadow-lg transition-all ${isReordering ? 'bg-[#ECA413] border-[#ECA413] text-black animate-pulse' : 'bg-black/60 backdrop-blur-md border-white/20 text-white/60'}`}>
                                  <span className="material-icons text-sm">{isReordering ? 'touch_app' : 'reorder'}</span>
                                </div>
                                <button
                                  type="button"
                                  disabled={togglingHideId === event.id}
                                  title={isHidden ? 'Reexibir vaquejada para usuários' : 'Ocultar vaquejada dos usuários'}
                                  onClick={(e) => toggleHideEvent(event, e)}
                                  className={`w-8 h-8 rounded-full flex items-center justify-center border shadow-lg transition-all active:scale-90 ${
                                    isHidden
                                      ? 'bg-neutral-200 border-neutral-100 text-neutral-900'
                                      : 'bg-black/60 backdrop-blur-md border-white/20 text-white/80 hover:border-[#ECA413] hover:text-[#ECA413]'
                                  }`}
                                >
                                  <span className="material-icons text-sm">{isHidden ? 'visibility' : 'visibility_off'}</span>
                                </button>
                              </>
                            )}
                            {event.is_highlight && (
                              <div className={`px-2.5 py-1 rounded-lg text-[9px] font-black shadow-lg transition-all ${
                                isMuted
                                  ? 'bg-neutral-300/80 text-neutral-900'
                                  : 'bg-[#D4AF37]/90 text-background-dark'
                              }`}>
                                OFFICIAL
                              </div>
                            )}
                          </div>
                          
                          <div className="relative h-[280px] w-full overflow-hidden bg-neutral-900">
                            <img
                              src={event.imageUrl}
                              loading="lazy"
                              className={`w-full h-full object-cover transition-transform duration-700 group-hover:scale-110 ${
                                isMuted ? 'grayscale opacity-55 brightness-95' : ''
                              }`}
                              alt={event.title}
                              onError={(e) => {
                                console.error('[EventsView] Falha ao carregar cartaz:', event.title, event.imageUrl);
                                const el = e.currentTarget;
                                el.style.display = 'none';
                              }}
                            />
                            <div className={`absolute inset-0 ${
                              isMuted
                                ? 'bg-gradient-to-b from-neutral-300/15 via-neutral-700/35 to-[#2A2A2D]'
                                : 'bg-gradient-to-b from-black/10 via-black/30 to-[#1A1108]'
                            }`}></div>

                            <div className={`absolute top-5 right-5 rounded-2xl px-4 py-2 text-center border ${
                              isMuted
                                ? 'bg-neutral-300/20 backdrop-blur-md border-neutral-200/30'
                                : 'bg-black/60 border-white/10'
                            }`}>
                              <p className={`text-[8px] font-black uppercase mb-1 ${isMuted ? 'text-neutral-200/80' : 'text-white/50'}`}>{event.date.month || event.date_month}</p>
                              <p className={`text-lg font-black ${isMuted ? 'text-neutral-100' : 'text-white'}`}>{event.date.day || event.date_day}</p>
                            </div>
                            <div className="absolute top-[160px] right-5 flex flex-col gap-3 z-20">
                              <div className="flex flex-col items-center gap-0.5">
                                <button onClick={(e) => toggleFavorite(event.id, e)} className={`w-11 h-11 rounded-2xl flex items-center justify-center backdrop-blur-xl border border-white/20 ${isFav ? 'bg-[#D4AF37] text-black' : 'bg-black/40 text-white'}`}><span className="material-icons text-xl">{isFav ? 'favorite' : 'favorite_border'}</span></button>
                                {(likesCount[event.id] || 0) > 0 && (
                                  <span className="text-[10px] font-black text-white drop-shadow-lg">{likesCount[event.id]}</span>
                                )}
                              </div>
                              <FavoriteButton
                                isFavorite={savedFavorites.isFavorited(event.id)}
                                disabled={savedFavorites.isToggling(event.id)}
                                onToggle={(e) => void savedFavorites.toggleFavorite(event.id, e)}
                              />
                              <button onClick={(e) => handleShare(event, e)} className="w-11 h-11 rounded-2xl bg-black/40 backdrop-blur-xl border border-white/20 text-white"><span className="material-icons text-xl">share</span></button>
                            </div>
                          </div>
                          <div className="px-4 sm:px-6 pb-6 -mt-6 relative z-10">
                            <h3 className={`text-lg font-black uppercase tracking-tighter italic truncate ${isMuted ? 'text-neutral-200' : 'text-white'}`}>{event.title}</h3>
                            <p className={`text-xs font-bold truncate mt-1 ${isMuted ? 'text-neutral-300/80' : 'text-white/80'}`}>{event.park}</p>
                            <div className="flex items-center justify-between pt-1">
                              <div className={`flex items-center gap-1.5 min-w-0 ${isMuted ? 'text-neutral-300/70' : 'text-white/60'}`}>
                                <span className={`material-icons text-xs shrink-0 ${isMuted ? 'text-neutral-300' : 'text-[#D4AF37]'}`}>place</span>
                                <span className="text-[10px] font-black uppercase tracking-widest truncate">{event.location}</span>
                              </div>
                              <div className={`flex items-center gap-1 shrink-0 ${isMuted ? 'text-neutral-300/60' : 'text-white/50'}`}>
                                <span className={`material-icons text-sm ${isMuted ? 'text-neutral-300' : 'text-[#D4AF37]'}`}>favorite</span>
                                <span className="text-[10px] font-black">{likesCount[event.id] || 0}</span>
                              </div>
                            </div>
                            {(isHidden || isPast) && (
                              <div className="flex items-center gap-1.5 flex-wrap mt-2.5">
                                {isHidden && isAdminMaster && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-neutral-200 text-neutral-900 text-[8px] font-black uppercase tracking-widest shadow">
                                    <span className="material-icons text-[10px]">visibility_off</span>
                                    OCULTO
                                  </span>
                                )}
                                {isPast && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-neutral-300/20 border border-neutral-200/35 text-neutral-100 text-[8px] font-black uppercase tracking-widest">
                                    <span className="material-icons text-[10px]">history</span>
                                    JÁ PASSOU
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          return null;
        })}
      </div>

      <CircuitPanel isOpen={isCircuitPanelOpen} onClose={() => setIsCircuitPanelOpen(false)} circuits={MOCK_CIRCUITS} selectedId={selectedCircuit} onSelect={setSelectedCircuit} />
      
      {isSheetOpen && selectedCalendarDate && (
        <CalendarEventsSheet 
          date={selectedCalendarDate} 
          events={eventsOnSelectedDate} 
          onClose={() => setIsSheetOpen(false)} 
          onEventClick={handleCardClick} 
        />
      )}
      </div>
    </div>
  );
};

export default EventsView;
