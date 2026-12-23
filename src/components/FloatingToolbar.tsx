import { useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  Ban,
  Bold,
  Circle,
  Crop,
  Eraser,
  GripVertical,
  Hand,
  Hexagon,
  Highlighter,
  MousePointer2,
  PaintBucket,
  Pen,
  PenLine,
  Pointer,
  RectangleHorizontal,
  Redo2,
  RotateCcw,
  Shapes,
  Square,
  Trash2,
  Triangle,
  Type,
  Undo2,
  Wand2,
} from 'lucide-react';
import type {
  PageAnnotation,
  ShapeKind,
  ShapeSettings,
  TextSettings,
  ToolSettings,
  ToolType,
} from '../types/pdf';

interface FloatingToolbarProps {
  activeTool: ToolType;
  selectedAnnotation: PageAnnotation | null;
  penSettings: ToolSettings;
  highlighterSettings: ToolSettings;
  shapeSettings: ShapeSettings;
  textSettings: TextSettings;
  stylusOnly: boolean;
  autoBeautify: boolean;
  canUndo: boolean;
  canRedo: boolean;
  hasAnnotationsOnCurrentPage: boolean;
  onSelectTool: (tool: ToolType) => void;
  onUpdatePenSettings: (next: Partial<ToolSettings>) => void;
  onUpdateHighlighterSettings: (next: Partial<ToolSettings>) => void;
  onUpdateShapeSettings: (next: Partial<ShapeSettings>) => void;
  onUpdateTextSettings: (next: Partial<TextSettings>) => void;
  onToggleStylusOnly: () => void;
  onToggleAutoBeautify: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearPage: () => void;
}

const PEN_COLORS = [
  { hex: '#141619', label: 'Carbón' },
  { hex: '#ef4444', label: 'Rojo' },
  { hex: '#2563eb', label: 'Azul' },
  { hex: '#68C934', label: 'Verde manzana' },
  { hex: '#f97316', label: 'Naranja' },
  { hex: '#7c3aed', label: 'Morado' },
];

const HIGHLIGHTER_COLORS = [
  { hex: '#fff000', label: 'Amarillo flúor' },
  { hex: '#39ff14', label: 'Verde flúor' },
  { hex: '#ff2a85', label: 'Rosa flúor' },
  { hex: '#00e5ff', label: 'Celeste flúor' },
  { hex: '#ff6b00', label: 'Naranja flúor' },
];

const PEN_PRESETS = [
  { label: 'Fino', size: 2.5 },
  { label: 'Medio', size: 5 },
  { label: 'Grueso', size: 10 },
];

const HIGHLIGHTER_PRESETS = [
  { label: 'Fino', size: 14 },
  { label: 'Medio', size: 24 },
  { label: 'Grueso', size: 36 },
];

const TEXT_SIZES = [12, 16, 22, 30, 42];

export function FloatingToolbar({
  activeTool,
  selectedAnnotation,
  penSettings,
  highlighterSettings,
  shapeSettings,
  textSettings,
  stylusOnly,
  autoBeautify,
  canUndo,
  canRedo,
  hasAnnotationsOnCurrentPage,
  onSelectTool,
  onUpdatePenSettings,
  onUpdateHighlighterSettings,
  onUpdateShapeSettings,
  onUpdateTextSettings,
  onToggleStylusOnly,
  onToggleAutoBeautify,
  onUndo,
  onRedo,
  onClearPage,
}: FloatingToolbarProps) {
  const dockRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!position) return;
    const clampToViewport = () => {
      const el = dockRef.current;
      const w = el?.offsetWidth ?? 360;
      const h = el?.offsetHeight ?? 60;
      setPosition((prev) => {
        if (!prev) return null;
        return {
          x: Math.max(8, Math.min(window.innerWidth - w - 8, prev.x)),
          y: Math.max(8, Math.min(window.innerHeight - h - 8, prev.y)),
        };
      });
    };
    window.addEventListener('resize', clampToViewport);
    return () => window.removeEventListener('resize', clampToViewport);
  }, [position]);

  const handleGripPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const dock = dockRef.current;
    if (!dock) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);

    const rect = dock.getBoundingClientRect();
    dragRef.current = {
      pointerId: e.pointerId,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
    };
    setIsDragging(true);
    if (!position) {
      setPosition({ x: rect.left, y: rect.top });
    }
  };

  const handleGripPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    const dock = dockRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !dock) return;

    const w = dock.offsetWidth;
    const h = dock.offsetHeight;
    const nextX = Math.max(8, Math.min(window.innerWidth - w - 8, e.clientX - drag.offsetX));
    const nextY = Math.max(8, Math.min(window.innerHeight - h - 8, e.clientY - drag.offsetY));
    setPosition({ x: nextX, y: nextY });
  };

  const handleGripPointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const selectedShape =
    selectedAnnotation?.kind === 'shape' ? selectedAnnotation : null;
  const selectedText =
    selectedAnnotation?.kind === 'text' ? selectedAnnotation : null;

  const showStrokeOptions = activeTool === 'pen' || activeTool === 'highlighter';
  const showShapeOptions =
    activeTool === 'shape' || Boolean(selectedShape && activeTool === 'select');
  const showTextOptions =
    activeTool === 'text' || Boolean(selectedText && activeTool === 'select');
  const hasSubBar = showStrokeOptions || showShapeOptions || showTextOptions;

  const flipSubBarBelow = position !== null && position.y < 165;

  // Valores efectivos para mostrar en la sub-barra (si hay elemento seleccionado, refleja los suyos)
  const effectiveShape: ShapeSettings = selectedShape
    ? {
        shapeType: selectedShape.shapeType,
        polygonSides: selectedShape.polygonSides ?? shapeSettings.polygonSides,
        strokeEnabled: selectedShape.strokeWidth > 0,
        strokeColor: selectedShape.strokeColor,
        strokeWidth:
          selectedShape.strokeWidth > 0
            ? selectedShape.strokeWidth
            : shapeSettings.strokeWidth,
        fillEnabled: selectedShape.fillColor !== null,
        fillColor: selectedShape.fillColor ?? shapeSettings.fillColor,
        fillOpacity: selectedShape.fillOpacity,
      }
    : shapeSettings;

  const effectiveText: TextSettings = selectedText
    ? {
        color: selectedText.color,
        fontSize: selectedText.fontSize,
        bold: selectedText.bold,
        backgroundColor: selectedText.backgroundColor,
      }
    : textSettings;

  const currentStrokeSettings =
    activeTool === 'highlighter' ? highlighterSettings : penSettings;
  const presets = activeTool === 'highlighter' ? HIGHLIGHTER_PRESETS : PEN_PRESETS;
  const colors = activeTool === 'highlighter' ? HIGHLIGHTER_COLORS : PEN_COLORS;
  const minSize = activeTool === 'highlighter' ? 10 : 1.5;
  const maxSize = activeTool === 'highlighter' ? 48 : 20;

  const handleStrokeColorChange = (color: string) => {
    if (activeTool === 'highlighter') {
      onUpdateHighlighterSettings({ color });
    } else {
      onUpdatePenSettings({ color });
    }
  };

  const handleStrokeSizeChange = (size: number) => {
    if (activeTool === 'highlighter') {
      onUpdateHighlighterSettings({ size });
    } else {
      onUpdatePenSettings({ size });
    }
  };

  const toggleShapeBorder = () => {
    const nextStroke = !effectiveShape.strokeEnabled;
    if (!nextStroke && !effectiveShape.fillEnabled) {
      // Evita crear una figura invisible activando relleno automáticamente
      onUpdateShapeSettings({ strokeEnabled: false, fillEnabled: true });
    } else {
      onUpdateShapeSettings({ strokeEnabled: nextStroke });
    }
  };

  const toggleShapeFill = () => {
    const nextFill = !effectiveShape.fillEnabled;
    if (!nextFill && !effectiveShape.strokeEnabled) {
      onUpdateShapeSettings({ fillEnabled: false, strokeEnabled: true });
    } else {
      onUpdateShapeSettings({ fillEnabled: nextFill });
    }
  };

  const toolItems: {
    id: ToolType;
    label: string;
    shortLabel: string;
    shortcut: string;
    icon: typeof Hand;
  }[] = [
    { id: 'select', label: 'Seleccionar y editar', shortLabel: 'Editar', shortcut: 'V', icon: MousePointer2 },
    { id: 'hand', label: 'Mano / Mover página', shortLabel: 'Mano', shortcut: 'H', icon: Hand },
    { id: 'pen', label: 'Lápiz', shortLabel: 'Lápiz', shortcut: 'P', icon: Pen },
    { id: 'highlighter', label: 'Resaltador', shortLabel: 'Resaltar', shortcut: 'M', icon: Highlighter },
    { id: 'shape', label: 'Figuras', shortLabel: 'Figuras', shortcut: 'S', icon: Shapes },
    { id: 'text', label: 'Texto', shortLabel: 'Texto', shortcut: 'T', icon: Type },
    { id: 'eraser', label: 'Borrador', shortLabel: 'Borrar', shortcut: 'E', icon: Eraser },
    { id: 'laser', label: 'Puntero Láser', shortLabel: 'Láser', shortcut: 'L', icon: Pointer },
    { id: 'capture', label: 'Captura', shortLabel: 'Captura', shortcut: 'C', icon: Crop },
  ];

  const subBarContent = hasSubBar ? (
    <div className="pointer-events-auto flex max-w-[calc(100vw-24px)] flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/60 bg-[#E6E8EA]/95 px-3 py-2 shadow-xl backdrop-blur-xl dark:border-white/10 dark:bg-[#1B1D21]/95">
      {showStrokeOptions && (
        <>
          <div className="flex items-center gap-1.5">
            {colors.map((c) => {
              const isSelected =
                currentStrokeSettings.color.toLowerCase() === c.hex.toLowerCase();
              return (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => handleStrokeColorChange(c.hex)}
                  className={`h-5 w-5 rounded-full border transition-transform hover:scale-110 ${
                    isSelected
                      ? 'scale-110 border-neutral-900 ring-2 ring-[#68C934] ring-offset-1 dark:border-white dark:ring-offset-[#1B1D21]'
                      : 'border-black/20 dark:border-white/20'
                  }`}
                  style={{ backgroundColor: c.hex }}
                  title={c.label}
                  aria-label={`Color ${c.label}`}
                />
              );
            })}

            <label
              className="relative flex h-5 w-5 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-black/20 bg-gradient-to-tr from-rose-500 via-amber-400 to-emerald-500 transition hover:scale-110 dark:border-white/20"
              title="Elegir color personalizado"
            >
              <input
                type="color"
                value={currentStrokeSettings.color}
                onChange={(e) => handleStrokeColorChange(e.target.value)}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                aria-label="Selector de color personalizado"
              />
            </label>
          </div>

          <div className="h-4 w-px bg-black/10 dark:bg-white/10" />

          <div className="flex items-center gap-1.5">
            {presets.map((preset) => {
              const isSelected = Math.abs(currentStrokeSettings.size - preset.size) < 0.6;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handleStrokeSizeChange(preset.size)}
                  className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold transition ${
                    isSelected
                      ? 'bg-[#68C934] text-[#0C1F04]'
                      : 'bg-black/[0.05] text-neutral-700 hover:bg-black/10 dark:bg-white/[0.08] dark:text-neutral-300 dark:hover:bg-white/15'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}

            <input
              type="range"
              min={minSize}
              max={maxSize}
              step={0.5}
              value={currentStrokeSettings.size}
              onChange={(e) => handleStrokeSizeChange(Number(e.target.value))}
              className="h-1.5 w-20 cursor-pointer accent-[#68C934]"
              aria-label="Grosor del trazo"
            />
          </div>

          {activeTool === 'pen' && (
            <>
              <div className="h-4 w-px bg-black/10 dark:bg-white/10" />
              <button
                type="button"
                onClick={onToggleAutoBeautify}
                aria-pressed={autoBeautify}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                  autoBeautify
                    ? 'bg-[#68C934] text-[#0C1F04] shadow-xs'
                    : 'bg-black/[0.06] text-neutral-600 hover:bg-black/10 dark:bg-white/[0.08] dark:text-neutral-300'
                }`}
                title="Mejora automáticamente curvas y reconoce formas (corazón, estrella, círculo, triángulo, rectángulo, línea)"
              >
                <Wand2 className="h-3 w-3" />
                <span>Mejorar trazo</span>
              </button>
            </>
          )}
        </>
      )}

      {showShapeOptions && (
        <>
          {selectedShape && (
            <span className="rounded-md bg-[#68C934]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#2E6E0B] dark:text-[#8BE65A]">
              Editando figura
            </span>
          )}

          {/* Tipo de figura */}
          <div className="flex items-center gap-0.5 rounded-xl bg-black/[0.05] p-0.5 dark:bg-white/[0.06]">
            {(
              [
                { id: 'rect', label: 'Rectángulo', icon: RectangleHorizontal },
                { id: 'square', label: 'Cuadro', icon: Square },
                { id: 'circle', label: 'Círculo', icon: Circle },
                { id: 'triangle', label: 'Triángulo', icon: Triangle },
                { id: 'polygon', label: 'Polígono', icon: Hexagon },
              ] as { id: ShapeKind; label: string; icon: typeof Square }[]
            ).map((item) => {
              const Icon = item.icon;
              const active = effectiveShape.shapeType === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onUpdateShapeSettings({ shapeType: item.id })}
                  className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                    active
                      ? 'bg-[#1C1D1F] text-[#68C934] shadow-xs'
                      : 'text-neutral-700 hover:bg-black/5 dark:text-neutral-300 dark:hover:bg-white/10'
                  }`}
                  title={item.label}
                  aria-label={item.label}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">{item.label}</span>
                </button>
              );
            })}
          </div>

          {effectiveShape.shapeType === 'polygon' && (
            <div className="flex items-center gap-0.5 rounded-xl bg-black/[0.05] p-0.5 dark:bg-white/[0.06]">
              {[5, 6, 8].map((sides) => (
                <button
                  key={sides}
                  type="button"
                  onClick={() => onUpdateShapeSettings({ polygonSides: sides })}
                  className={`rounded-lg px-1.5 py-0.5 text-[11px] font-semibold transition ${
                    effectiveShape.polygonSides === sides
                      ? 'bg-[#68C934] text-[#0C1F04]'
                      : 'text-neutral-600 hover:bg-black/5 dark:text-neutral-300'
                  }`}
                  title={`Polígono de ${sides} lados`}
                >
                  {sides}L
                </button>
              ))}
            </div>
          )}

          <div className="h-4 w-px bg-black/10 dark:bg-white/10" />

          {/* Borde (con opción Sin borde) */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleShapeBorder}
              aria-pressed={effectiveShape.strokeEnabled}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                effectiveShape.strokeEnabled
                  ? 'bg-[#1C1D1F] text-white'
                  : 'bg-black/[0.06] text-neutral-600 dark:bg-white/[0.08] dark:text-neutral-300'
              }`}
              title={effectiveShape.strokeEnabled ? 'Clic para quitar borde (Sin borde)' : 'Clic para activar borde'}
            >
              {!effectiveShape.strokeEnabled && <Ban className="h-3 w-3 text-rose-500" />}
              <span>{effectiveShape.strokeEnabled ? 'Borde' : 'Sin borde'}</span>
            </button>

            {effectiveShape.strokeEnabled && (
              <>
                {PEN_COLORS.slice(0, 5).map((c) => {
                  const isSelected =
                    effectiveShape.strokeColor.toLowerCase() === c.hex.toLowerCase();
                  return (
                    <button
                      key={`border-${c.hex}`}
                      type="button"
                      onClick={() => onUpdateShapeSettings({ strokeColor: c.hex })}
                      className={`h-4 w-4 rounded-full border transition ${
                        isSelected
                          ? 'scale-110 ring-2 ring-[#68C934] ring-offset-1 dark:ring-offset-[#1B1D21]'
                          : 'border-black/20 dark:border-white/20'
                      }`}
                      style={{ backgroundColor: c.hex }}
                      title={`Borde ${c.label}`}
                    />
                  );
                })}
                <label
                  className="relative h-4 w-4 cursor-pointer overflow-hidden rounded-full border border-black/20 bg-gradient-to-tr from-rose-500 via-amber-400 to-emerald-500"
                  title="Otro color de borde"
                >
                  <input
                    type="color"
                    value={effectiveShape.strokeColor}
                    onChange={(e) => onUpdateShapeSettings({ strokeColor: e.target.value })}
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                </label>

                <input
                  type="range"
                  min={1}
                  max={10}
                  step={0.5}
                  value={effectiveShape.strokeWidth}
                  onChange={(e) =>
                    onUpdateShapeSettings({ strokeWidth: Number(e.target.value) })
                  }
                  className="h-1.5 w-12 cursor-pointer accent-[#68C934]"
                  title={`Grosor del borde: ${effectiveShape.strokeWidth} pt`}
                  aria-label="Grosor del borde"
                />
              </>
            )}
          </div>

          <div className="h-4 w-px bg-black/10 dark:bg-white/10" />

          {/* Relleno de color */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleShapeFill}
              aria-pressed={effectiveShape.fillEnabled}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                effectiveShape.fillEnabled
                  ? 'bg-[#68C934] text-[#0C1F04]'
                  : 'bg-black/[0.06] text-neutral-600 dark:bg-white/[0.08] dark:text-neutral-300'
              }`}
              title="Activar o desactivar relleno de color"
            >
              <PaintBucket className="h-3 w-3" />
              <span>Relleno</span>
            </button>

            {effectiveShape.fillEnabled && (
              <>
                {['#68C934', '#facc15', '#38bdf8', '#f87171', '#ffffff'].map((hex) => {
                  const selected =
                    effectiveShape.fillColor.toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={`fill-${hex}`}
                      type="button"
                      onClick={() => onUpdateShapeSettings({ fillColor: hex })}
                      className={`h-4 w-4 rounded-full border transition ${
                        selected
                          ? 'scale-110 ring-2 ring-[#68C934] ring-offset-1 dark:ring-offset-[#1B1D21]'
                          : 'border-black/20 dark:border-white/20'
                      }`}
                      style={{ backgroundColor: hex }}
                      title={`Relleno ${hex}`}
                    />
                  );
                })}
                <label
                  className="relative h-4 w-4 cursor-pointer overflow-hidden rounded-full border border-black/20 bg-gradient-to-tr from-rose-500 via-amber-400 to-emerald-500"
                  title="Otro color de relleno"
                >
                  <input
                    type="color"
                    value={effectiveShape.fillColor}
                    onChange={(e) => onUpdateShapeSettings({ fillColor: e.target.value })}
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                </label>

                <input
                  type="range"
                  min={0.15}
                  max={1}
                  step={0.05}
                  value={effectiveShape.fillOpacity}
                  onChange={(e) =>
                    onUpdateShapeSettings({ fillOpacity: Number(e.target.value) })
                  }
                  className="h-1.5 w-14 cursor-pointer accent-[#68C934]"
                  title={`Opacidad del relleno: ${Math.round(effectiveShape.fillOpacity * 100)}%`}
                  aria-label="Opacidad del relleno"
                />
              </>
            )}
          </div>
        </>
      )}

      {showTextOptions && (
        <>
          {selectedText && (
            <span className="rounded-md bg-[#68C934]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#2E6E0B] dark:text-[#8BE65A]">
              Editando texto
            </span>
          )}

          {/* Color de texto */}
          <div className="flex items-center gap-1.5">
            {PEN_COLORS.map((c) => {
              const isSelected = effectiveText.color.toLowerCase() === c.hex.toLowerCase();
              return (
                <button
                  key={`text-${c.hex}`}
                  type="button"
                  onClick={() => onUpdateTextSettings({ color: c.hex })}
                  className={`h-5 w-5 rounded-full border transition hover:scale-110 ${
                    isSelected
                      ? 'scale-110 ring-2 ring-[#68C934] ring-offset-1 dark:ring-offset-[#1B1D21]'
                      : 'border-black/20 dark:border-white/20'
                  }`}
                  style={{ backgroundColor: c.hex }}
                  title={`Texto ${c.label}`}
                />
              );
            })}
            <label
              className="relative h-5 w-5 cursor-pointer overflow-hidden rounded-full border border-black/20 bg-gradient-to-tr from-rose-500 via-amber-400 to-emerald-500"
              title="Color de texto personalizado"
            >
              <input
                type="color"
                value={effectiveText.color}
                onChange={(e) => onUpdateTextSettings({ color: e.target.value })}
                className="absolute inset-0 cursor-pointer opacity-0"
                aria-label="Color de texto personalizado"
              />
            </label>
          </div>

          <div className="h-4 w-px bg-black/10 dark:bg-white/10" />

          {/* Tamaño + Slider + Negrita */}
          <div className="flex items-center gap-1">
            {TEXT_SIZES.map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => onUpdateTextSettings({ fontSize: sz })}
                className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold transition ${
                  Math.round(effectiveText.fontSize) === sz
                    ? 'bg-[#68C934] text-[#0C1F04]'
                    : 'bg-black/[0.05] text-neutral-700 hover:bg-black/10 dark:bg-white/[0.08] dark:text-neutral-300'
                }`}
              >
                {sz}
              </button>
            ))}

            <input
              type="range"
              min={8}
              max={72}
              step={1}
              value={Math.round(effectiveText.fontSize)}
              onChange={(e) => onUpdateTextSettings({ fontSize: Number(e.target.value) })}
              className="mx-1 h-1.5 w-14 cursor-pointer accent-[#68C934]"
              title={`Tamaño: ${Math.round(effectiveText.fontSize)} pt`}
              aria-label="Tamaño del texto"
            />

            <button
              type="button"
              onClick={() => onUpdateTextSettings({ bold: !effectiveText.bold })}
              aria-pressed={effectiveText.bold}
              className={`flex h-6 w-6 items-center justify-center rounded-lg transition ${
                effectiveText.bold
                  ? 'bg-[#1C1D1F] text-[#68C934]'
                  : 'bg-black/[0.05] text-neutral-700 dark:bg-white/[0.08] dark:text-neutral-300'
              }`}
              title="Negrita"
              aria-label="Negrita"
            >
              <Bold className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="h-4 w-px bg-black/10 dark:bg-white/10" />

          {/* Fondo de etiqueta */}
          <div className="flex items-center gap-1">
            {[
              { label: 'Sin fondo', val: null },
              { label: 'Blanco', val: '#ffffff' },
              { label: 'Nota', val: '#fef08a' },
            ].map((bg) => {
              const active = effectiveText.backgroundColor === bg.val;
              return (
                <button
                  key={bg.label}
                  type="button"
                  onClick={() => onUpdateTextSettings({ backgroundColor: bg.val })}
                  className={`rounded-lg px-2 py-0.5 text-[11px] font-medium transition ${
                    active
                      ? 'bg-[#1C1D1F] text-white'
                      : 'bg-black/[0.05] text-neutral-600 dark:bg-white/[0.08] dark:text-neutral-300'
                  }`}
                >
                  {bg.label}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  ) : null;

  return (
    <div
      ref={dockRef}
      style={
        position
          ? { left: `${position.x}px`, top: `${position.y}px` }
          : undefined
      }
      className={`pointer-events-none fixed z-30 flex flex-col items-center gap-2 ${
        position
          ? ''
          : 'bottom-3 left-1/2 -translate-x-1/2 pb-[env(safe-area-inset-bottom)]'
      }`}
    >
      {!flipSubBarBelow && subBarContent}

      {/* Barra principal movible */}
      <div
        className={`pointer-events-auto flex max-w-[calc(100vw-16px)] items-center gap-1 overflow-x-auto no-scrollbar rounded-2xl border border-white/60 bg-[#E6E8EA]/92 p-1.5 shadow-[0_14px_34px_-10px_rgba(15,18,22,0.3)] backdrop-blur-xl dark:border-white/10 dark:bg-[#1B1D21]/92 dark:shadow-[0_18px_40px_-10px_rgba(0,0,0,0.7)] ${
          isDragging ? 'ring-2 ring-[#68C934]' : ''
        }`}
      >
        <button
          type="button"
          onPointerDown={handleGripPointerDown}
          onPointerMove={handleGripPointerMove}
          onPointerUp={handleGripPointerUp}
          onPointerCancel={handleGripPointerUp}
          onDoubleClick={() => setPosition(null)}
          className="flex h-9 w-6 shrink-0 cursor-grab items-center justify-center rounded-xl text-neutral-500 transition hover:bg-black/[0.06] hover:text-neutral-800 active:cursor-grabbing dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-white"
          title="Arrastra para mover la barra (doble clic para centrar)"
          aria-label="Mover barra de herramientas"
        >
          <GripVertical className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-0.5">
          {toolItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTool(item.id)}
                className={`flex h-9 items-center gap-1.5 rounded-xl px-2 text-xs font-semibold transition active:scale-95 xl:px-2.5 ${
                  isActive
                    ? 'bg-[#1C1D1F] text-[#68C934] shadow-sm dark:bg-[#68C934] dark:text-[#0C1F04]'
                    : 'text-neutral-700 hover:bg-black/[0.06] dark:text-neutral-300 dark:hover:bg-white/[0.08]'
                }`}
                title={`${item.label} (${item.shortcut})`}
                aria-label={item.label}
                aria-pressed={isActive}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="hidden xl:inline">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>

        <div className="mx-0.5 h-5 w-px shrink-0 bg-black/10 dark:bg-white/10" />

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className="flex h-9 w-8 items-center justify-center rounded-xl text-neutral-700 transition hover:bg-black/[0.06] disabled:opacity-35 dark:text-neutral-300 dark:hover:bg-white/[0.08]"
            title="Deshacer (Cmd/Ctrl + Z)"
            aria-label="Deshacer"
          >
            <Undo2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            className="flex h-9 w-8 items-center justify-center rounded-xl text-neutral-700 transition hover:bg-black/[0.06] disabled:opacity-35 dark:text-neutral-300 dark:hover:bg-white/[0.08]"
            title="Rehacer (Cmd/Ctrl + Shift + Z)"
            aria-label="Rehacer"
          >
            <Redo2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onClearPage}
            disabled={!hasAnnotationsOnCurrentPage}
            className="flex h-9 w-8 items-center justify-center rounded-xl text-neutral-700 transition hover:bg-rose-500/15 hover:text-rose-600 disabled:opacity-35 dark:text-neutral-300 dark:hover:text-rose-400"
            title="Limpiar anotaciones de la página actual"
            aria-label="Limpiar página actual"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        <div className="mx-0.5 h-5 w-px shrink-0 bg-black/10 dark:bg-white/10" />

        <button
          type="button"
          onClick={onToggleStylusOnly}
          className={`flex h-9 shrink-0 items-center gap-1 rounded-xl px-2 text-xs font-semibold transition ${
            stylusOnly
              ? 'bg-[#68C934] text-[#0C1F04] shadow-xs'
              : 'text-neutral-700 hover:bg-black/[0.06] dark:text-neutral-300 dark:hover:bg-white/[0.08]'
          }`}
          title="Modo Solo Pencil: en iPad solo dibuja el stylus y el dedo desplaza la página"
          aria-pressed={stylusOnly}
        >
          <PenLine className="h-4 w-4 shrink-0" />
          <span className="hidden 2xl:inline">Pencil</span>
        </button>

        {position && (
          <button
            type="button"
            onClick={() => setPosition(null)}
            className="flex h-9 w-8 shrink-0 items-center justify-center rounded-xl text-neutral-500 transition hover:bg-black/[0.06] hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
            title="Centrar barra abajo"
            aria-label="Restablecer posición de la barra"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {flipSubBarBelow && subBarContent}
    </div>
  );
}
