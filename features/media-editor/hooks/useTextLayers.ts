import { useState, useCallback } from 'react';
import { EDITOR_FONTS } from '../config/fonts.config';
import { EDITOR_PALETTE } from '../config/palette.config';
import {
  EditorMode,
  EditorSnapshot,
  TextAlignMode,
  TextBackgroundStyle,
  TextLayer,
} from '../types/editor.types';

export const MAX_TEXT_CHARS = 150;
export const MAX_TEXT_LAYERS = 10;

export function clampTextCoordinates(
  x: number,
  y: number,
  mode: EditorMode
): { x: number; y: number } {
  // No Story, preserva margens seguras superior e inferior (cobertas pelo player 24h)
  const minY = mode === 'story' ? 0.14 : 0.08;
  const maxY = mode === 'story' ? 0.82 : 0.92;
  return {
    x: Math.max(0.08, Math.min(0.92, x)),
    y: Math.max(minY, Math.min(maxY, y)),
  };
}

interface UseTextLayersParams {
  mode: EditorMode;
  textLayers: TextLayer[];
  commitChange: (updater: (prev: EditorSnapshot) => EditorSnapshot) => void;
  updateTransient: (updater: (prev: EditorSnapshot) => EditorSnapshot) => void;
}

export function useTextLayers({
  mode,
  textLayers,
  commitChange,
  updateTransient,
}: UseTextLayersParams) {
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);

  const editingLayer = textLayers.find((l) => l.id === editingLayerId) || null;
  const selectedLayer = textLayers.find((l) => l.id === selectedLayerId) || null;

  const createTextLayer = useCallback((): { created: TextLayer | null; limitReached: boolean } => {
    if (textLayers.length >= MAX_TEXT_LAYERS) {
      return { created: null, limitReached: true };
    }

    const maxZ = textLayers.reduce((m, l) => Math.max(m, l.zIndex), 0);
    const id = `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newLayer: TextLayer = {
      id,
      text: '',
      fontId: EDITOR_FONTS[0].id,
      color: EDITOR_PALETTE[1].hex, // Branco por padrão
      align: 'center',
      bgStyle: 'translucent',
      x: 0.5,
      y: mode === 'story' ? 0.45 : 0.5,
      scale: 1,
      rotation: 0,
      fontSizeFactor: 1,
      zIndex: maxZ + 1,
    };

    commitChange((prev) => ({
      ...prev,
      textLayers: [...prev.textLayers, newLayer],
    }));

    setSelectedLayerId(id);
    setEditingLayerId(id);
    return { created: newLayer, limitReached: false };
  }, [commitChange, mode, textLayers]);

  const bringToFront = useCallback(
    (id: string) => {
      setSelectedLayerId(id);
      updateTransient((prev) => {
        const maxZ = prev.textLayers.reduce((m, l) => Math.max(m, l.zIndex), 0);
        const target = prev.textLayers.find((l) => l.id === id);
        if (!target || target.zIndex === maxZ) return prev;
        return {
          ...prev,
          textLayers: prev.textLayers.map((l) =>
            l.id === id ? { ...l, zIndex: maxZ + 1 } : l
          ),
        };
      });
    },
    [updateTransient]
  );

  const updateLayerText = useCallback(
    (id: string, rawText: string) => {
      const limited = rawText.slice(0, MAX_TEXT_CHARS);
      updateTransient((prev) => ({
        ...prev,
        textLayers: prev.textLayers.map((l) =>
          l.id === id ? { ...l, text: limited } : l
        ),
      }));
    },
    [updateTransient]
  );

  const updateLayerStyle = useCallback(
    (
      id: string,
      patch: Partial<{
        fontId: string;
        color: string;
        align: TextAlignMode;
        bgStyle: TextBackgroundStyle;
        fontSizeFactor: number;
      }>
    ) => {
      updateTransient((prev) => ({
        ...prev,
        textLayers: prev.textLayers.map((l) =>
          l.id === id ? { ...l, ...patch } : l
        ),
      }));
    },
    [updateTransient]
  );

  const updateLayerTransform = useCallback(
    (
      id: string,
      patch: Partial<Pick<TextLayer, 'x' | 'y' | 'scale' | 'rotation'>>
    ) => {
      updateTransient((prev) => ({
        ...prev,
        textLayers: prev.textLayers.map((l) => {
          if (l.id !== id) return l;
          const clamped = clampTextCoordinates(
            patch.x ?? l.x,
            patch.y ?? l.y,
            mode
          );
          return {
            ...l,
            ...patch,
            x: clamped.x,
            y: clamped.y,
            scale: Math.max(0.45, Math.min(3, patch.scale ?? l.scale)),
          };
        }),
      }));
    },
    [mode, updateTransient]
  );

  const finishEditingLayer = useCallback(
    (id?: string | null) => {
      const targetId = id ?? editingLayerId;
      if (!targetId) return;

      const target = textLayers.find((l) => l.id === targetId);
      if (target && target.text.trim() === '') {
        commitChange((prev) => ({
          ...prev,
          textLayers: prev.textLayers.filter((l) => l.id !== targetId),
        }));
      }
      setEditingLayerId(null);
    },
    [commitChange, editingLayerId, textLayers]
  );

  const removeTextLayer = useCallback(
    (id: string) => {
      commitChange((prev) => ({
        ...prev,
        textLayers: prev.textLayers.filter((l) => l.id !== id),
      }));
      if (editingLayerId === id) setEditingLayerId(null);
      if (selectedLayerId === id) setSelectedLayerId(null);
    },
    [commitChange, editingLayerId, selectedLayerId]
  );

  return {
    editingLayerId,
    editingLayer,
    selectedLayerId,
    selectedLayer,
    setEditingLayerId,
    setSelectedLayerId,
    createTextLayer,
    bringToFront,
    updateLayerText,
    updateLayerStyle,
    updateLayerTransform,
    finishEditingLayer,
    removeTextLayer,
  };
}
