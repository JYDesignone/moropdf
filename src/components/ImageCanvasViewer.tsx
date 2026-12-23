import { useEffect, useMemo, useRef, useState, type DragEvent, type PointerEvent } from 'react';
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

interface ImageCanvasViewerProps {
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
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
  onCaptured: (result: CaptureResult) => void;
  onFilesDropped: (files: File[]) => void;
}

export function ImageCanvasViewer({
  imageUrl,
  imageWidth,
  imageHeight,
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
  onCaptured,
  onFilesDropped,
}: ImageCanvasViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const panStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);
  const [isPanning, setIsPanning] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const img = new Image();
    img.onload = () => {
      canvas.width = img.naturalWidth || imageWidth;
      canvas.height = img.naturalHeight || imageHeight;
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      ctx?.drawImage(img, 0, 0);
    };
    img.src = imageUrl;
  }, [imageUrl, imageWidth, imageHeight]);

  useEffect(() => {
    if (fitWidthSignal === 0) return;
    const container = containerRef.current;
    if (!container || imageWidth <= 0) return;
    const available = Math.max(280, container.clientWidth - 48);
    onScaleChange(Number(Math.min(10, Math.max(0.35, available / imageWidth)).toFixed(2)));
  }, [fitWidthSignal, imageWidth, onScaleChange]);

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

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (activeTool !== 'hand' || e.pointerType === 'touch' || e.button !== 0) return;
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
    setIsPanning(true);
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
    setIsPanning(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleCaptureRegion = async (_pageNum: number, rectNorm: NormalizedRect) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const result = await capturePageRegionToPng(
        canvas,
        rectNorm,
        imageWidth,
        imageHeight,
        annotations,
        1
      );
      onCaptured(result);
    } catch (err) {
      console.error('Error al capturar imagen:', err);
    }
  };

  const displayW = Math.max(1, Math.round(imageWidth * scale));
  const displayH = Math.max(1, Math.round(imageHeight * scale));
  const cursorClass = useMemo(
    () => (activeTool === 'hand' ? (isPanning ? 'cursor-grabbing select-none' : 'cursor-grab') : ''),
    [activeTool, isPanning]
  );

  return (
    <div
      ref={containerRef}
      className={`surface-recessed relative flex-1 overflow-auto px-4 pb-32 pt-6 sm:px-6 ${cursorClass}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDragOver={(e: DragEvent<HTMLDivElement>) => e.preventDefault()}
      onDrop={(e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        const files = Array.from(e.dataTransfer.files ?? []);
        if (files.length > 0) onFilesDropped(files);
      }}
    >
      <div className="mx-auto flex w-fit min-w-full flex-col items-center">
        <div
          className="relative shrink-0 overflow-hidden rounded-lg bg-white shadow-[0_12px_30px_-10px_rgba(15,18,22,0.22)] ring-1 ring-black/10 dark:ring-white/10"
          style={{ width: `${displayW}px`, height: `${displayH}px` }}
        >
          <canvas ref={canvasRef} className="block h-full w-full" />

          <AnnotationLayer
            pageNumber={1}
            baseWidth={imageWidth}
            baseHeight={imageHeight}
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

          <LaserOverlay active={activeTool === 'laser'} width={displayW} height={displayH} />

          <CaptureOverlay
            active={activeTool === 'capture'}
            pageNumber={1}
            baseWidth={imageWidth}
            baseHeight={imageHeight}
            onCaptureRegion={handleCaptureRegion}
          />
        </div>
      </div>
    </div>
  );
}
