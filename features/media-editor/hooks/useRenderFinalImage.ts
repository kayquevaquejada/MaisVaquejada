import { useState, useCallback, useRef } from 'react';
import { renderFinalEditedImage, RenderFinalImageInput } from '../services/renderService';
import { EditorResult } from '../types/editor.types';

export function useRenderFinalImage() {
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const lockRef = useRef(false);

  const renderFinal = useCallback(
    async (input: RenderFinalImageInput): Promise<EditorResult | null> => {
      if (lockRef.current) return null;
      lockRef.current = true;
      setRendering(true);
      setRenderError(null);

      try {
        const result = await renderFinalEditedImage(input);
        return result;
      } catch (err: any) {
        console.error('[useRenderFinalImage] Erro ao renderizar imagem final:', err);
        setRenderError(err?.message || 'Não foi possível finalizar as edições da foto.');
        return null;
      } finally {
        lockRef.current = false;
        setRendering(false);
      }
    },
    []
  );

  const clearRenderError = useCallback(() => {
    setRenderError(null);
  }, []);

  return {
    rendering,
    renderError,
    renderFinal,
    clearRenderError,
  };
}
