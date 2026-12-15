export interface ScopedLogger {
  info: (message: string, details?: unknown) => void;
  warn: (message: string, details?: unknown) => void;
  error: (message: string, error?: unknown) => void;
}

export function createLogger(scope: string): ScopedLogger {
  const prefix = `[${scope}]`;
  return {
    info: (_message: string, _details?: unknown) => {
      // Intencionalmente silencioso em produção para evitar logs soltos no console.
    },
    warn: (message: string, details?: unknown) => {
      console.warn(prefix, message, details ?? '');
    },
    error: (message: string, error?: unknown) => {
      console.error(prefix, message, error ?? '');
    },
  };
}
