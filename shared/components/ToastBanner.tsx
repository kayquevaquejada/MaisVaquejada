import React, { useEffect } from 'react';

export interface ToastBannerState {
  message: string;
  type: 'success' | 'error' | 'info';
  onRetry?: () => void;
}

interface ToastBannerProps {
  toast: ToastBannerState | null;
  onDismiss: () => void;
}

export const ToastBanner: React.FC<ToastBannerProps> = ({ toast, onDismiss }) => {
  useEffect(() => {
    if (!toast || toast.onRetry) return;
    const timer = setTimeout(onDismiss, 4000);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const isError = toast.type === 'error';
  const isSuccess = toast.type === 'success';

  return (
    <div
      className="fixed top-4 left-4 right-4 z-[1300] max-w-md mx-auto animate-in slide-in-from-top-4 duration-200"
      role="status"
      aria-live="polite"
    >
      <div
        className={`rounded-2xl px-4 py-3.5 shadow-2xl border backdrop-blur-xl flex items-center gap-3 ${
          isError
            ? 'bg-red-950/95 border-red-500/40 text-red-100'
            : isSuccess
              ? 'bg-[#1A1108]/95 border-[#ECA413]/50 text-white'
              : 'bg-[#161009]/95 border-white/15 text-white'
        }`}
      >
        <span
          className={`material-icons text-xl shrink-0 ${
            isError ? 'text-red-400' : 'text-[#ECA413]'
          }`}
        >
          {isError ? 'error_outline' : isSuccess ? 'check_circle' : 'info'}
        </span>

        <p className="flex-1 text-xs font-bold leading-snug">{toast.message}</p>

        {toast.onRetry && (
          <button
            type="button"
            onClick={() => {
              const fn = toast.onRetry;
              onDismiss();
              fn?.();
            }}
            className="min-h-[36px] px-3 rounded-xl bg-[#ECA413] text-black text-[10px] font-black uppercase tracking-wider shrink-0 active:scale-95 transition-transform"
          >
            Tentar novamente
          </button>
        )}

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Fechar aviso"
          className="w-8 h-8 rounded-full flex items-center justify-center text-white/50 hover:text-white shrink-0"
        >
          <span className="material-icons text-base">close</span>
        </button>
      </div>
    </div>
  );
};
