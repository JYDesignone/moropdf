import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type {
  NormalizedRect,
  PageAnnotation,
  SelectedAnnotationRef,
  ShapeSettings,
  TextSettings,
  ToolSettings,
  ToolType,
} from '../types/pdf';
import { capturePageRegionToPng, type CaptureResult } from '../utils/capturePageRegion';
import { AnnotationLayer } from './AnnotationLayer';
import { CaptureOverlay } from './CaptureOverlay';
import { LaserOverlay } from './LaserOverlay';

interface PdfPageCanvasProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  baseWidth: number;
  baseHeight: number;
  scale: number;
  shouldRender: boolean;
  annotations: PageAnnotation[];
  activeTool: ToolType;
  selectedAnnotation: SelectedAnnotationRef;
  penSettings: ToolSettings;
  highlighterSettings: ToolSettings;
  shapeSettings: ShapeSettings;
  textSettings: TextSettings;
  stylusOnly: boolean;
  autoBeautify: boolean;
  onSelectAnnotation: (ref: SelectedAnnotationRef) => void;
  onAddAnnotation: (pageNumber: number, annotation: PageAnnotation) => void;
  onUpdateAnnotation: (pageNumber: number, annotation: PageAnnotation) => void;
  onReplacePageAnnotations: (pageNumber: number, next: PageAnnotation[]) => void;
  onStrokeBeautified?: (label: string) => void;
  onCaptured: (result: CaptureResult) => void;
  registerPageElement: (pageNumber: number, el: HTMLDivElement | null) => void;
}

const MAX_CANVAS_DIM = 4096;
const MAX_CANVAS_PIXELS = 12_000_000;

export function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  baseWidth,
  baseHeight,
  scale,
  shouldRender,
  annotations,
  activeTool,
  selectedAnnotation,
  penSettings,
  highlighterSettings,
  shapeSettings,
  textSettings,
  stylusOnly,
  autoBeautify,
  onSelectAnnotation,
  onAddAnnotation,
  onUpdateAnnotation,
  onReplacePageAnnotations,
  onStrokeBeautified,
  onCaptured,
  registerPageElement,
}: PdfPageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isRendered, setIsRendered] = useState(false);

  const displayWidth = Math.max(1, Math.round(baseWidth * scale));
  const displayHeight = Math.max(1, Math.round(baseHeight * scale));

  useEffect(() => {
    if (!shouldRender) {
      setIsRendered(false);
      return;
    }

    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    const renderPage = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const canvas = canvasRef.current;
        if (!canvas) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const idealW = Math.max(1, baseWidth * scale * dpr);
        const idealH = Math.max(1, baseHeight * scale * dpr);
        const dimFactor = Math.min(1, MAX_CANVAS_DIM / Math.max(idealW, idealH));
        const areaFactor = Math.min(
          1,
          Math.sqrt(MAX_CANVAS_PIXELS / Math.max(1, idealW * idealH))
        );
        const renderScale = scale * dpr * Math.min(dimFactor, areaFactor);
        const viewport = page.getViewport({ scale: renderScale });

        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));

        renderTask = page.render({
          canvas,
          viewport,
        });

        await renderTask.promise;
        if (!cancelled) {
          setIsRendered(true);
        }
      } catch (err) {
        const errorName = (err as { name?: string })?.name;
        if (errorName !== 'RenderingCancelledException' && !cancelled) {
          console.error(`Error al renderizar página ${pageNumber}:`, err);
        }
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // Ignorar
        }
      }
    };
  }, [pdfDoc, pageNumber, scale, shouldRender]);

  const handleCaptureRegion = async (_pageNum: number, rectNorm: NormalizedRect) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const result = await capturePageRegionToPng(
        canvas,
        rectNorm,
        baseWidth,
        baseHeight,
        annotations,
        pageNumber
      );
      onCaptured(result);
    } catch (err) {
      console.error('Error al capturar región:', err);
    }
  };

  return (
    <div
      ref={(el) => registerPageElement(pageNumber, el)}
      data-page-number={pageNumber}
      className="relative shrink-0 overflow-hidden rounded-lg bg-white shadow-[0_12px_30px_-10px_rgba(15,18,22,0.22)] ring-1 ring-black/10 dark:ring-white/10"
      style={{
        width: `${displayWidth}px`,
        height: `${displayHeight}px`,
      }}
    >
      {!isRendered && (
        <div className="absolute inset-0 flex items-center justify-center bg-white text-xs font-medium text-neutral-400">
          Cargando página {pageNumber}...
        </div>
      )}

      <canvas ref={canvasRef} className="block h-full w-full" />

      <AnnotationLayer
        pageNumber={pageNumber}
        baseWidth={baseWidth}
        baseHeight={baseHeight}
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
        width={displayWidth}
        height={displayHeight}
      />

      <CaptureOverlay
        active={activeTool === 'capture'}
        pageNumber={pageNumber}
        baseWidth={baseWidth}
        baseHeight={baseHeight}
        onCaptureRegion={handleCaptureRegion}
      />
    </div>
  );
}
