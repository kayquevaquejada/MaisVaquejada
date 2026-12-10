export interface PaletteColor {
  id: string;
  label: string;
  hex: string;
}

export const EDITOR_PALETTE: PaletteColor[] = [
  { id: 'gold', label: '+Vaquejada', hex: '#ECA413' },
  { id: 'white', label: 'Branco', hex: '#FFFFFF' },
  { id: 'black', label: 'Preto', hex: '#111111' },
  { id: 'orange', label: 'Brasa', hex: '#FF5A36' },
  { id: 'yellow', label: 'Ouro', hex: '#FACC15' },
  { id: 'green', label: 'Campo', hex: '#22C55E' },
  { id: 'sky', label: 'Céu', hex: '#38BDF8' },
  { id: 'pink', label: 'Rosa', hex: '#EC4899' },
  { id: 'purple', label: 'Roxo', hex: '#A855F7' },
  { id: 'sand', label: 'Areia', hex: '#E5D3B3' },
];
