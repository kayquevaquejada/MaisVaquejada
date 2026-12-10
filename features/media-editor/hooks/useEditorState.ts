import { useState, useCallback, useMemo } from 'react';
import {
  EditorCropState,
  EditorMode,
  EditorSnapshot,
  EditorTool,
  FeedCropAspect,
  LocationTag,
  TextLayer,
} from '../types/editor.types';

const MAX_UNDO_STEPS = 25;

const INITIAL_CROP: EditorCropState = {
  aspect: '4:5',
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
};

function cloneSnapshot(s: EditorSnapshot): EditorSnapshot {
  return {
    filterId: s.filterId,
    filterIntensity: s.filterIntensity,
    textLayers: s.textLayers.map((t) => ({ ...t })),
    locationTag: s.locationTag ? { ...s.locationTag } : null,
    crop: { ...s.crop },
  };
}

export function useEditorState(mode: EditorMode) {
  const [present, setPresent] = useState<EditorSnapshot>({
    filterId: 'original',
    filterIntensity: 100,
    textLayers: [],
    locationTag: null,
    crop: { ...INITIAL_CROP },
  });
  const [history, setHistory] = useState<EditorSnapshot[]>([]);
  const [activeTool, setActiveTool] = useState<EditorTool>('none');

  const commitChange = useCallback((updater: (prev: EditorSnapshot) => EditorSnapshot) => {
    setPresent((prev) => {
      const next = updater(prev);
      setHistory((hist) => [...hist.slice(-(MAX_UNDO_STEPS - 1)), cloneSnapshot(prev)]);
      return next;
    });
  }, []);

  // Atualização contínua (durante arraste/slider) sem inundar a pilha de Undo;
  // o snapshot inicial deve ser gravado com recordCheckpoint() antes do gesto.
  const updateTransient = useCallback((updater: (prev: EditorSnapshot) => EditorSnapshot) => {
    setPresent((prev) => updater(prev));
  }, []);

  const recordCheckpoint = useCallback(() => {
    setPresent((prev) => {
      setHistory((hist) => [...hist.slice(-(MAX_UNDO_STEPS - 1)), cloneSnapshot(prev)]);
      return prev;
    });
  }, []);

  const undo = useCallback(() => {
    setHistory((hist) => {
      if (hist.length === 0) return hist;
      const previous = hist[hist.length - 1];
      setPresent(cloneSnapshot(previous));
      return hist.slice(0, -1);
    });
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(10);
    }
  }, []);

  const selectFilter = useCallback(
    (filterId: string) => {
      commitChange((prev) => ({
        ...prev,
        filterId,
        filterIntensity: filterId === 'original' ? 100 : prev.filterId === filterId ? prev.filterIntensity : 100,
      }));
    },
    [commitChange]
  );

  const setFilterIntensity = useCallback(
    (intensity: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(intensity)));
      updateTransient((prev) => ({ ...prev, filterIntensity: clamped }));
    },
    [updateTransient]
  );

  const setCropAspect = useCallback(
    (aspect: FeedCropAspect) => {
      commitChange((prev) => ({
        ...prev,
        crop: { aspect, zoom: 1, offsetX: 0, offsetY: 0 },
      }));
    },
    [commitChange]
  );

  const setCropZoom = useCallback(
    (zoom: number) => {
      const clamped = Math.max(1, Math.min(3, zoom));
      updateTransient((prev) => ({
        ...prev,
        crop: { ...prev.crop, zoom: clamped },
      }));
    },
    [updateTransient]
  );

  const setCropOffset = useCallback(
    (offsetX: number, offsetY: number) => {
      const clamp = (v: number) => Math.max(-0.45, Math.min(0.45, v));
      updateTransient((prev) => ({
        ...prev,
        crop: { ...prev.crop, offsetX: clamp(offsetX), offsetY: clamp(offsetY) },
      }));
    },
    [updateTransient]
  );

  const setLocationTag = useCallback(
    (tag: LocationTag | null) => {
      commitChange((prev) => ({ ...prev, locationTag: tag }));
    },
    [commitChange]
  );

  const updateLocationTransform = useCallback(
    (patch: Partial<Pick<LocationTag, 'x' | 'y' | 'scale' | 'rotation'>>) => {
      updateTransient((prev) => {
        if (!prev.locationTag) return prev;
        return {
          ...prev,
          locationTag: { ...prev.locationTag, ...patch },
        };
      });
    },
    [updateTransient]
  );

  const canUndo = history.length > 0;

  const hasChanges = useMemo(() => {
    const cropChanged =
      mode === 'feed' &&
      (present.crop.aspect !== '4:5' ||
        present.crop.zoom !== 1 ||
        present.crop.offsetX !== 0 ||
        present.crop.offsetY !== 0);
    return (
      present.filterId !== 'original' ||
      present.textLayers.length > 0 ||
      present.locationTag !== null ||
      cropChanged
    );
  }, [mode, present]);

  return {
    state: present,
    activeTool,
    setActiveTool,
    canUndo,
    hasChanges,
    commitChange,
    updateTransient,
    recordCheckpoint,
    undo,
    selectFilter,
    setFilterIntensity,
    setCropAspect,
    setCropZoom,
    setCropOffset,
    setLocationTag,
    updateLocationTransform,
  };
}
