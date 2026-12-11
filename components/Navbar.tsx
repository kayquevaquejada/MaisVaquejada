import React, { useState, useEffect, useRef } from 'react';
import { View } from '../types';
import { isModuleHiddenForUser } from '../lib/eventUtils';

interface NavbarProps {
  currentView: View;
  user: any;
  appSettings?: Record<string, any>;
  isSharedGuestLock?: boolean;
}

const Navbar: React.FC<NavbarProps> = ({ currentView, user, appSettings, isSharedGuestLock = false }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isMouseOver, setIsMouseOver] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const lastScrollY = useRef(0);
  const scrollThreshold = 10;

  useEffect(() => {
    let rafId: number | null = null;

    const updateVisibility = (target?: EventTarget | null) => {
      rafId = null;
      if (isMouseOver) return;

      const el = target instanceof HTMLElement && target.scrollHeight > target.clientHeight
        ? target
        : document.querySelector('.overflow-y-auto');
      const containerScrollTop = el ? el.scrollTop : 0;
      const windowScrollY = window.scrollY || document.documentElement.scrollTop;
      
      const effectiveY = windowScrollY + containerScrollTop;
      const diff = effectiveY - lastScrollY.current;

      const scrollHeight = Math.max(
        document.documentElement.scrollHeight,
        document.body.scrollHeight,
        el?.scrollHeight || 0
      );
      const clientHeight = Math.max(
        window.innerHeight,
        document.documentElement.clientHeight,
        el?.clientHeight || 0
      );
      
      const isAtBottom = (effectiveY + clientHeight >= scrollHeight - 60);

      if (Math.abs(diff) > scrollThreshold) {
        if (diff > 0) {
          if (isExpanded) {
            setIsExpanded(false);
          } else if (!isAtBottom) {
            setIsVisible(false);
          }
        } else {
          setIsVisible(true);
        }
        lastScrollY.current = effectiveY;
      }

      if (isAtBottom) {
        setIsVisible(true);
      }
    };

    const handleScroll = (e: Event) => {
      if (rafId !== null) return;
      const target = e.target;
      rafId = window.requestAnimationFrame(() => updateVisibility(target));
    };

    window.addEventListener('scroll', handleScroll, { passive: true, capture: true });
    window.addEventListener('wheel', handleScroll, { passive: true });

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', handleScroll, { capture: true });
      window.removeEventListener('wheel', handleScroll);
    };
  }, [isExpanded, isMouseOver]);

  // When mouse enters, always show
  const handleMouseEnter = () => {
    setIsMouseOver(true);
    setIsVisible(true);
  };

  const handleNav = (view: View) => {
    // Visitante em link compartilhado só pode visualizar o evento recebido até cadastrar/entrar
    if (isSharedGuestLock) {
      window.dispatchEvent(new CustomEvent('arena_show_login'));
      setIsExpanded(false);
      return;
    }

    // Áreas que exigem login
    const restrictedViews = [View.SOCIAL, View.PROFILE, View.SETTINGS, View.MEDIA_CREATION];
    
    if (!user && restrictedViews.includes(view)) {
      window.dispatchEvent(new CustomEvent('arena_show_login'));
      setIsExpanded(false);
      return;
    }

    window.dispatchEvent(new CustomEvent('arena_navigate', { detail: { view } }));
    setIsExpanded(false);
  };

  const handleCenterClick = () => {
    if (!isExpanded) {
      setIsExpanded(true); // 1º clique: expande o menu
    } else {
      handleNav(View.EVENTS); // 2º clique: vai para o Home (handleNav já fecha o menu)
    }
  };

  return (
    <>
      {/* Backdrop Cinematic para fechar ao clicar fora */}
      <div
        onClick={() => setIsExpanded(false)}
        className={`fixed inset-0 z-[90] ${isExpanded ? 'bg-black/20 pointer-events-auto opacity-100' : 'bg-transparent pointer-events-none opacity-0'
          } transition-all duration-300`}
      />

      <div 
        className={`fixed left-1/2 -translate-x-1/2 z-[100] flex items-center justify-center transition-all duration-500`}
        style={{
          bottom: isVisible ? 'calc(2rem + env(safe-area-inset-bottom))' : '-100px'
        }}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={() => setIsMouseOver(false)}
      >
        {/* Container Principal Expandível */}
        <div
          className={`relative flex items-center justify-center transition-all duration-500 cubic-bezier(0.175, 0.885, 0.32, 1.275) ${isExpanded
            ? 'w-[320px] h-[72px] rounded-[24px] bg-[#0F0A05]/95 backdrop-blur-3xl border border-white/10 shadow-[0_25px_80px_rgba(0,0,0,1)]'
            : 'w-[64px] h-[64px] rounded-full bg-[#1A1108] border border-white/20 shadow-[0_10px_40px_rgba(0,0,0,0.8)]'
            }`}
        >

          {/* Lado Esquerdo (Icons saindo da bolinha) */}
          <div className={`absolute left-6 flex items-center gap-8 transition-all duration-500 ${isExpanded ? 'opacity-100 translate-x-0 scale-100 delay-100' : 'opacity-0 translate-x-12 scale-50 pointer-events-none'
            }`}>
            {!isModuleHiddenForUser(View.MERCADO, appSettings, user) && (
              <button
                onClick={() => handleNav(View.MERCADO)}
                className={`material-icons text-2xl transition-all duration-300 ${currentView === View.MERCADO ? 'text-[#ECA413] scale-110' : 'text-white opacity-30 hover:opacity-100'}`}
              >
                storefront
              </button>
            )}
            <button
              onClick={() => handleNav(View.SOCIAL)}
              className={`material-icons text-2xl transition-all duration-300 ${currentView === View.SOCIAL ? 'text-[#ECA413] scale-110' : 'text-white opacity-30 hover:opacity-100'}`}
            >
              pets
            </button>
          </div>

          {/* Botão Leilão (Superior - Aparece quando expandido) */}
          {!isModuleHiddenForUser(View.LEILAO, appSettings, user) && (
            <button
              onClick={() => handleNav(View.LEILAO)}
              className={`absolute left-1/2 -translate-x-1/2 flex flex-col items-center justify-center transition-all duration-500 delay-200 ${
                isExpanded 
                  ? 'opacity-100 -top-20 scale-100 pointer-events-auto' 
                  : 'opacity-0 top-0 scale-50 pointer-events-none'
              }`}
            >
              <div className="w-[64px] h-[64px] rounded-full bg-[#0F0A05]/95 backdrop-blur-2xl border border-[#ECA413]/30 shadow-[0_15px_40px_rgba(0,0,0,0.8)] flex flex-col items-center justify-center group active:scale-90 transition-all hover:border-[#ECA413]">
                <span className={`material-icons text-2xl transition-all duration-300 ${currentView === View.LEILAO ? 'text-[#ECA413] scale-110' : 'text-white/40 group-hover:text-[#ECA413]'}`}>gavel</span>
                <span className="text-[7px] font-black text-white/20 uppercase tracking-widest mt-0.5 group-hover:text-white/60">Leilão</span>
              </div>
              {/* Linha conectora opcional ou brilho */}
              <div className={`w-0.5 h-4 bg-gradient-to-t from-[#ECA413]/20 to-transparent transition-opacity duration-500 ${isExpanded ? 'opacity-100' : 'opacity-0'}`}></div>
            </button>
          )}

          {(currentView !== View.LOGIN && currentView !== View.SIGNUP && currentView !== View.AUTH_CALLBACK) && (
            <button
              onClick={handleCenterClick}
              className={`relative z-10 w-[56px] h-[56px] rounded-full flex items-center justify-center transition-all duration-500 active:scale-90 ${currentView === View.EVENTS
                ? 'bg-gradient-to-br from-[#ECA413] via-[#B47B09] to-[#8B4513] text-white shadow-[#ECA413]/40 shadow-2xl'
                : 'bg-neutral-800 border border-white/5 text-white/40'
                }`}
            >
              <span className={`material-icons text-3xl transition-transform duration-500 ${isExpanded ? 'rotate-[360deg]' : ''}`}>
                home
              </span>
            </button>
          )}

          {/* Lado Direito (Icons saindo da bolinha) */}
          <div className={`absolute right-6 flex items-center gap-8 transition-all duration-500 ${isExpanded ? 'opacity-100 translate-x-0 scale-100 delay-100' : 'opacity-0 -translate-x-12 scale-50 pointer-events-none'
            }`}>
            {!isModuleHiddenForUser(View.NEWS, appSettings, user) && (
              <button
                onClick={() => handleNav(View.NEWS)}
                className={`material-icons text-2xl transition-all duration-300 ${currentView === View.NEWS ? 'text-[#ECA413] scale-110' : 'text-white opacity-30 hover:opacity-100'}`}
              >
                campaign
              </button>
            )}
            <button
              onClick={() => handleNav(View.PROFILE)}
              className={`w-8 h-8 rounded-full border-2 transition-all overflow-hidden flex items-center justify-center ${currentView === View.PROFILE ? 'border-[#ECA413]' : 'border-white/10 opacity-30 hover:opacity-100'
                }`}
            >
              <img src={user?.avatar_url || `https://ui-avatars.com/api/?name=${user?.name || 'User'}&background=random`} className="w-full h-full object-cover" alt="" />
            </button>
          </div>

        </div>
      </div>
    </>
  );
};

export default Navbar;
