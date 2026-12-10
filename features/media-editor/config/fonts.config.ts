import '@fontsource/outfit/700.css';
import '@fontsource/outfit/900.css';
import '@fontsource/anton/400.css';
import '@fontsource/rye/400.css';
import '@fontsource/caveat/700.css';
import '@fontsource/playfair-display/700.css';
import '@fontsource/special-elite/400.css';

import { FontOption } from '../types/editor.types';

export const EDITOR_FONTS: FontOption[] = [
  {
    id: 'moderna',
    label: 'Moderna',
    fontFamily: '"Outfit", sans-serif',
    weight: '700',
    letterSpacing: '-0.02em',
  },
  {
    id: 'cartaz',
    label: 'Cartaz',
    fontFamily: '"Anton", sans-serif',
    weight: '400',
    letterSpacing: '0.03em',
  },
  {
    id: 'rodeio',
    label: 'Rodeio',
    fontFamily: '"Rye", serif',
    weight: '400',
    letterSpacing: '0.02em',
  },
  {
    id: 'manuscrita',
    label: 'Manuscrita',
    fontFamily: '"Caveat", cursive',
    weight: '700',
    letterSpacing: '0em',
  },
  {
    id: 'serifada',
    label: 'Serifada',
    fontFamily: '"Playfair Display", serif',
    weight: '700',
    letterSpacing: '0em',
  },
  {
    id: 'maquina',
    label: 'Máquina',
    fontFamily: '"Special Elite", monospace',
    weight: '400',
    letterSpacing: '0.01em',
  },
];

export function getFontOptionById(id: string): FontOption {
  return EDITOR_FONTS.find((f) => f.id === id) || EDITOR_FONTS[0];
}
