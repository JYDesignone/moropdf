import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ExternalLink, Globe, MousePointerClick, PenLine } from 'lucide-react';
import type {
  PageAnnotation,
  SelectedAnnotationRef,
  ShapeSettings,
  TextSettings,
  ToolSettings,
  ToolType,
} from '../types/pdf';
import { AnnotationLayer } from './AnnotationLayer';
import { LaserOverlay } from './LaserOverlay';

interface WebPageViewerProps {
  webUrl?: string;
  htmlContent?: string;
  scale: number;
  fitWidthSignal: number;
  activeTool: ToolType;
  selectedAnnotation: SelectedAnnotationRef;
  penSettings: ToolSettings;
  highlighterSettings: ToolSettings;
  shapeSettings: ShapeSettings;
  textSettings: TextSettings;
  stylusOnly: boolean;
  autoBeautify: boolean;
  annotations: PageAnnotation[];
  onScaleChange: (nextScale: number) => void;
  onSelectAnnotation: (ref: SelectedAnnotationRef) => void;
  onAddAnnotation: (pageNumber: number, annotation: PageAnnotation) => void;
  onUpdateAnnotation: (pageNumber: number, annotation: PageAnnotation) => void;
  onReplacePageAnnotations: (pageNumber: number, next: PageAnnotation[]) => void;
  onStrokeBeautified?: (label: string) => void;
}

const BASE_W = 1200;
const BASE_H = 900;

export function WebPageViewer({
  webUrl,
  htmlContent,
  scale,
  fitWidthSignal,
  activeTool,
  selectedAnnotation,
  penSettings,
  highlighterSettings,
  shapeSettings,
  textSettings,
  stylusOnly,
  autoBeautify,
  annotations,
  onScaleChange,
  onSelectAnnotation,
  onAddAnnotation,
  onUpdateAnnotation,
  onReplacePageAnnotations,
  onStrokeBeautified,
}: WebPageViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [interactMode, setInteractMode] = useState(false);
  const panStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);

  useEffect(() => {
    if (fitWidthSignal === 0) return;
    const container = containerRef.current;
    if (!container) return;
    const available = Math.max(320, container.clientWidth - 48);
    onScaleChange(Number(Math.min(10, Math.max(0.35, available / BASE_W)).toFixed(2)));
  }, [fitWidthSignal, onScaleChange]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const step = scale >= 5 ? 0.5 : scale >= 2 ? 0.25 : 0.12;
      const delta = e.deltaY > 0 ? -step : step;
      onScaleChange(Number(Math.min(10, Math.max(0.35, scale + delta)).toFixed(2)));
    };
    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => container.removeEventListener('wheel', handleWheel);
  }, [scale, onScaleChange]);

  const displayW = Math.round(BASE_W * scale);
  const displayH = Math.round(BASE_H * scale);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (interactMode || activeTool !== 'hand' || e.pointerType === 'touch' || e.button !== 0) {
      return;
    }
    const container = containerRef.current;
    if (!container) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    panStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: container.scrollLeft,
      scrollTop: container.scrollTop,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    const container = containerRef.current;
    if (!pan || !pan.active || pan.pointerId !== e.pointerId || !container) return;
    container.scrollLeft = pan.scrollLeft - (e.clientX - pan.startX);
    container.scrollTop = pan.scrollTop - (e.clientY - pan.startY);
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    if (!pan || pan.pointerId !== e.pointerId) return;
    panStateRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Barra superior informativa del modo Web / HTML */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] bg-white/50 px-3 py-1.5 text-xs dark:border-white/[0.06] dark:bg-white/[0.03]">
        <div className="flex min-w-0 items-center gap-2 text-neutral-600 dark:text-neutral-300">
          <Globe className="h-3.5 w-3.5 shrink-0 text-[#54AD24] dark:text-[#68C934]" />
          <span className="truncate font-medium">
            {webUrl ?? 'Archivo HTML local'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setInteractMode((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
              interactMode
                ? 'bg-[#68C934] text-[#0C1F04]'
                : 'bg-[#1C1D1F] text-white'
            }`}
            title="Alterna entre anotar encima o navegar dentro de la página web"
          >
            {interactMode ? (
              <>
                <MousePointerClick className="h-3 w-3" />
                <span>Navegando web</span>
              </>
            ) : (
              <>
                <PenLine className="h-3 w-3 text-[#68C934]" />
                <span>Anotando encima</span>
              </>
            )}
          </button>

          {webUrl && (
            <a
              href={webUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-black/10 bg-white/70 px-2 py-1 text-[11px] font-medium text-neutral-700 hover:bg-white dark:border-white/10 dark:bg-white/[0.06] dark:text-neutral-200"
              title="Abrir en otra pestaña si el sitio bloquea iframe"
            >
              <ExternalLink className="h-3 w-3" />
              <span className="hidden sm:inline">Abrir externa</span>
            </a>
          )}
        </div>
      </div>

      <div
        ref={containerRef}
        className="surface-recessed relative flex-1 overflow-auto px-4 pb-32 pt-4 sm:px-6"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <div className="mx-auto flex w-fit min-w-full flex-col items-center">
          <div
            className="relative shrink-0 overflow-hidden rounded-lg bg-white shadow-[0_12px_30px_-10px_rgba(15,18,22,0.22)] ring-1 ring-black/10 dark:ring-white/10"
            style={{ width: `${displayW}px`, height: `${displayH}px` }}
          >
            {/* Contenido web o HTML escalado */}
            <iframe
              title={webUrl ?? 'Página HTML local'}
              src={webUrl}
              srcDoc={htmlContent}
              sandbox={
                htmlContent
                  ? 'allow-same-origin'
                  : 'allow-scripts allow-same-origin allow-forms allow-popups'
              }
              style={{
                width: `${BASE_W}px`,
                height: `${BASE_H}px`,
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
                pointerEvents: interactMode ? 'auto' : 'none',
              }}
              className="border-0 bg-white"
            />

            {/* Capa de anotaciones (desactivada mientras interactMode está activo) */}
            {!interactMode && (
              <>
                <AnnotationLayer
                  pageNumber={1}
                  baseWidth={BASE_W}
                  baseHeight={BASE_H}
                  scale={scale}
                  annotations={annotations}
                  activeTool={activeTool}
                  selectedAnnotation={selectedAnnotation}
                  penSettings={penSettings}
                  highlighterSettings={highlighterSettings}
                  shapeSettings={shapeSettings}
                  textSettings={textSettings}
                  stylusOnly={stylusOnly}
                  autoBeautify={autoBeautify}
                  onSelectAnnotation={onSelectAnnotation}
                  onAddAnnotation={onAddAnnotation}
                  onUpdateAnnotation={onUpdateAnnotation}
                  onReplacePageAnnotations={onReplacePageAnnotations}
                  onStrokeBeautified={onStrokeBeautified}
                />

                <LaserOverlay
                  active={activeTool === 'laser'}
                  width={displayW}
                  height={displayH}
                />
              </>
            )}
          </div>

          <p className="mt-3 max-w-md text-center text-[11px] text-neutral-500 dark:text-neutral-400">
            Si el sitio aparece en blanco, bloquea incrustación en <strong>iframe</strong>: puedes abrirlo aparte, tomar captura y pegarla aquí con <strong>Cmd/Ctrl + V</strong>.
          </p>
        </div>
      </div>
    </div>
  );
}
