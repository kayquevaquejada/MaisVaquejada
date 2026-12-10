import React from 'react';
import { EDITOR_FONTS } from '../config/fonts.config';
import { EDITOR_PALETTE } from '../config/palette.config';
import { MAX_TEXT_CHARS } from '../hooks/useTextLayers';
import { TextAlignMode, TextBackgroundStyle, TextLayer } from '../types/editor.types';

interface TextStyleBarProps {
  layer: TextLayer;
  onChangeText: (text: string) => void;
  onChangeStyle: (
    patch: Partial<{
      fontId: string;
      color: string;
      align: TextAlignMode;
      bgStyle: TextBackgroundStyle;
      fontSizeFactor: number;
    }>
  ) => void;
  onDone: () => void;
  onDelete: () => void;
}

export const TextStyleBar: React.FC<TextStyleBarProps> = ({
  layer,
  onChangeText,
  onChangeStyle,
  onDone,
  onDelete,
}) => {
  const activeFont = EDITOR_FONTS.find((f) => f.id === layer.fontId) || EDITOR_FONTS[0];

  const cycleAlign = () => {
    const order: TextAlignMode[] = ['center', 'left', 'right'];
    const next = order[(order.indexOf(layer.align) + 1) % order.length];
    onChangeStyle({ align: next });
  };

  const cycleBg = () => {
    const order: TextBackgroundStyle[] = ['none', 'translucent', 'solid'];
    const next = order[(order.indexOf(layer.bgStyle) + 1) % order.length];
    onChangeStyle({ bgStyle: next });
  };

  const alignIcon =
    layer.align === 'left'
      ? 'format_align_left'
      : layer.align === 'right'
        ? 'format_align_right'
        : 'format_align_center';

  const bgLabel =
    layer.bgStyle === 'none'
      ? 'Sem fundo'
      : layer.bgStyle === 'translucent'
        ? 'Translúcido'
        : 'Etiqueta';

  return (
    <div
      className="fixed inset-0 z-[1210] bg-black/75 backdrop-blur-md flex flex-col justify-between"
      onClick={onDone}
    >
      {/* Topo da edição de texto */}
      <div
        className="pt-[calc(env(safe-area-inset-top)+0.75rem)] px-4 flex items-center justify-between gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onDelete}
          aria-label="Apagar texto"
          className="min-w-[44px] min-h-[44px] px-3 rounded-full bg-red-500/20 border border-red-500/40 text-red-200 flex items-center justify-center gap-1 text-[10px] font-black uppercase tracking-wider"
        >
          <span className="material-icons text-base">delete</span>
          <span>Apagar</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={cycleAlign}
            aria-label={`Alinhamento (${layer.align})`}
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-white/10 border border-white/15 text-white flex items-center justify-center"
          >
            <span className="material-icons text-lg">{alignIcon}</span>
          </button>

          <button
            type="button"
            onClick={cycleBg}
            aria-label={`Estilo de fundo do texto: ${bgLabel}`}
            className={`min-h-[44px] px-3.5 rounded-full border text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 ${
              layer.bgStyle !== 'none'
                ? 'bg-[#ECA413] border-[#ECA413] text-black'
                : 'bg-white/10 border-white/15 text-white'
            }`}
          >
            <span className="material-icons text-sm">format_color_fill</span>
            <span>{bgLabel}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onDone}
          aria-label="Concluir edição de texto"
          className="min-h-[44px] px-4 rounded-full bg-[#ECA413] text-black font-black text-xs uppercase tracking-widest active:scale-95 transition-transform"
        >
          Concluir
        </button>
      </div>

      {/* Área central de digitação */}
      <div
        className="flex-1 flex flex-col items-center justify-center px-6"
        onClick={(e) => e.stopPropagation()}
      >
        <textarea
          autoFocus
          value={layer.text}
          maxLength={MAX_TEXT_CHARS}
          onChange={(e) => onChangeText(e.target.value)}
          placeholder="Digite seu texto..."
          rows={3}
          className="w-full max-w-md bg-transparent outline-none resize-none text-center placeholder:text-white/30"
          style={{
            fontFamily: activeFont.fontFamily,
            fontWeight: activeFont.weight,
            color: layer.color,
            textAlign: layer.align,
            fontSize: `${Math.round(26 * layer.fontSizeFactor)}px`,
            lineHeight: 1.25,
          }}
        />
        <span className="mt-2 text-[10px] font-bold text-white/45">
          {layer.text.length} / {MAX_TEXT_CHARS}
        </span>
      </div>

      {/* Barra de estilo acima do teclado */}
      <div
        className="bg-[#140E08]/95 border-t border-white/10 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+1rem)] space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Slider de tamanho */}
        <div className="flex items-center gap-3 px-1">
          <span className="text-[10px] font-black text-white/50 uppercase">A-</span>
          <input
            type="range"
            min={0.6}
            max={2.0}
            step={0.05}
            value={layer.fontSizeFactor}
            onChange={(e) => onChangeStyle({ fontSizeFactor: parseFloat(e.target.value) })}
            aria-label="Tamanho do texto"
            className="flex-1 accent-[#ECA413] h-1.5 bg-white/15 rounded-full"
          />
          <span className="text-sm font-black text-[#ECA413]">A+</span>
        </div>

        {/* Fontes */}
        <div className="flex gap-2 overflow-x-auto hide-scrollbar py-1">
          {EDITOR_FONTS.map((font) => (
            <button
              key={font.id}
              type="button"
              onClick={() => onChangeStyle({ fontId: font.id })}
              className={`min-h-[38px] px-3.5 rounded-full border text-xs whitespace-nowrap transition-all ${
                layer.fontId === font.id
                  ? 'bg-[#ECA413] border-[#ECA413] text-black'
                  : 'bg-white/5 border-white/15 text-white/80'
              }`}
              style={{ fontFamily: font.fontFamily, fontWeight: font.weight }}
            >
              {font.label}
            </button>
          ))}
        </div>

        {/* Paleta de cores + seletor livre */}
        <div className="flex items-center gap-2.5 overflow-x-auto hide-scrollbar py-1">
          {EDITOR_PALETTE.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onChangeStyle({ color: c.hex })}
              aria-label={`Cor ${c.label}`}
              className={`w-8 h-8 min-w-[32px] rounded-full border-2 transition-transform shrink-0 ${
                layer.color.toUpperCase() === c.hex.toUpperCase()
                  ? 'border-[#ECA413] scale-115 ring-2 ring-[#ECA413]/40'
                  : 'border-white/30'
              }`}
              style={{ backgroundColor: c.hex }}
            />
          ))}
          <label
            aria-label="Escolher cor personalizada"
            className="w-8 h-8 min-w-[32px] rounded-full border-2 border-dashed border-white/40 flex items-center justify-center text-white/70 shrink-0 cursor-pointer overflow-hidden relative"
          >
            <span className="material-icons text-sm">colorize</span>
            <input
              type="color"
              value={layer.color}
              onChange={(e) => onChangeStyle({ color: e.target.value })}
              className="absolute inset-0 opacity-0 cursor-pointer"
            />
          </label>
        </div>
      </div>
    </div>
  );
};
