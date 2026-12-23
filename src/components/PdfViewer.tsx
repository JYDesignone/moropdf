import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent,
} from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { pdfjsLib } from '../utils/pdfWorker';
import type {
  AnnotationsByPage,
  PageAnnotation,
  PageMetrics,
  SelectedAnnotationRef,
  ShapeSettings,
  TextSettings,
  ToolSettings,
  ToolType,
} from '../types/pdf';
import type { CaptureResult } from '../utils/capturePageRegion';
import { PdfPageCanvas } from './PdfPageCanvas';

interface PdfViewerProps {
  pdfBytes: Uint8Array;
  scale: number;
  shouldAutoFit: boolean;
  fitWidthSignal: number;
  scrollToPageRequest: { page: number; nonce: number } | null;
  activeTool: ToolType;
  selectedAnnotation: SelectedAnnotationRef;
  penSettings: ToolSettings;
  highlighterSettings: ToolSettings;
  shapeSettings: ShapeSettings;
  textSettings: TextSettings;
  stylusOnly: boolean;
  autoBeautify: boolean;
  annotations: AnnotationsByPage;
  onDocumentLoaded: (doc: PDFDocumentProxy, pages: PageMetrics[]) => void;
  onAutoFitted: () => void;
  onCurrentPageChange: (page: number) => void;
  onScaleChange: (nextScale: number) => void;
  onSelectAnnotation: (ref: SelectedAnnotationRef) => void;
  onAddAnnotation: (pageNumber: number, annotation: PageAnnotation) => void;
  onUpdateAnnotation: (pageNumber: number, annotation: PageAnnotation) => void;
  onReplacePageAnnotations: (pageNumber: number, next: PageAnnotation[]) => void;
  onStrokeBeautified?: (label: string) => void;
  onCaptured: (result: CaptureResult) => void;
  onFilesDropped: (files: File[]) => void;
}

export function PdfViewer({
  pdfBytes,
  scale,
  shouldAutoFit,
  fitWidthSignal,
  scrollToPageRequest,
  activeTool,
  selectedAnnotation,
  penSettings,
  highlighterSettings,
  shapeSettings,
  textSettings,
  stylusOnly,
  autoBeautify,
  annotations,
  onDocumentLoaded,
  onAutoFitted,
  onCurrentPageChange,
  onScaleChange,
  onSelectAnnotation,
  onAddAnnotation,
  onUpdateAnnotation,
  onReplacePageAnnotations,
  onStrokeBeautified,
  onCaptured,
  onFilesDropped,
}: PdfViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pageElementsRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const suppressObserverUntilRef = useRef<number>(0);
  const panStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pages, setPages] = useState<PageMetrics[]>([]);
  const [visiblePages, setVisiblePages] = useState<Set<number>>(new Set([1, 2]));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isPanning, setIsPanning] = useState(false);

  const registerPageElement = useCallback(
    (pageNumber: number, el: HTMLDivElement | null) => {
      if (el) {
        pageElementsRef.current.set(pageNumber, el);
      } else {
        pageElementsRef.current.delete(pageNumber);
      }
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    let loadedDoc: PDFDocumentProxy | null = null;

    setLoadError(null);
    setPages([]);

    const load = async () => {
      try {
        const loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice() });
        const doc = await loadingTask.promise;
        if (cancelled) {
          await doc.destroy();
          return;
        }
        loadedDoc = doc;

        const metricsList: PageMetrics[] = [];
        for (let i = 1; i <= doc.numPages; i++) {
          const page = await doc.getPage(i);
          if (cancelled) return;
          const viewport = page.getViewport({ scale: 1 });
          metricsList.push({
            pageNumber: i,
            baseWidth: viewport.width,
            baseHeight: viewport.height,
          });
        }

        setPdfDoc(doc);
        setPages(metricsList);
        setVisiblePages(new Set([1, 2, 3]));
        onDocumentLoaded(doc, metricsList);

        if (shouldAutoFit) {
          onCurrentPageChange(1);
          requestAnimationFrame(() => {
            const container = containerRef.current;
            if (container && metricsList.length > 0) {
              const availableWidth = Math.max(280, container.clientWidth - 48);
              const fit = Math.min(1.6, Math.max(0.45, availableWidth / metricsList[0].baseWidth));
              onScaleChange(Number(fit.toFixed(2)));
              onAutoFitted();
            }
          });
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Error al cargar el PDF:', err);
          setLoadError('No se pudo abrir este archivo PDF. Verifica que no esté dañado o protegido.');
        }
      }
    };

    load();

    return () => {
      cancelled = true;
      if (loadedDoc) {
        loadedDoc.destroy().catch(() => {});
      }
    };
  }, [pdfBytes]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (fitWidthSignal === 0 || pages.length === 0) return;
    const container = containerRef.current;
    if (!container) return;
    const availableWidth = Math.max(280, container.clientWidth - 48);
    const fit = Math.min(2.5, Math.max(0.35, availableWidth / pages[0].baseWidth));
    onScaleChange(Number(fit.toFixed(2)));
  }, [fitWidthSignal, pages, onScaleChange]);

  useEffect(() => {
    if (!scrollToPageRequest) return;
    suppressObserverUntilRef.current = performance.now() + 550;
    const el = pageElementsRef.current.get(scrollToPageRequest.page);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [scrollToPageRequest]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || pages.length === 0) return;

    const ratios = new Map<number, number>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const num = Number((entry.target as HTMLElement).dataset.pageNumber);
          if (!Number.isNaN(num)) {
            ratios.set(num, entry.isIntersecting ? entry.intersectionRatio : 0);
          }
        }

        const nextVisible = new Set<number>();
        let bestPage = 1;
        let bestRatio = -1;

        for (const [pageNum, ratio] of ratios.entries()) {
          if (ratio > 0) {
            nextVisible.add(Math.max(1, pageNum - 1));
            nextVisible.add(pageNum);
            nextVisible.add(Math.min(pages.length, pageNum + 1));
          }
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestPage = pageNum;
          }
        }

        if (nextVisible.size > 0) {
          setVisiblePages(nextVisible);
        }
        if (bestRatio > 0 && performance.now() > suppressObserverUntilRef.current) {
          onCurrentPageChange(bestPage);
        }
      },
      {
        root: container,
        rootMargin: '240px 0px',
        threshold: [0, 0.15, 0.4, 0.7],
      }
    );

    for (const page of pages) {
      const el = pageElementsRef.current.get(page.pageNumber);
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [pages, scale, onCurrentPageChange]);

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

  const handleContainerPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (activeTool !== 'hand') return;
    if (e.pointerType === 'touch') return;
    if (e.button !== 0) return;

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

  const handleContainerPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    const container = containerRef.current;
    if (!pan || !pan.active || pan.pointerId !== e.pointerId || !container) return;

    container.scrollLeft = pan.scrollLeft - (e.clientX - pan.startX);
    container.scrollTop = pan.scrollTop - (e.clientY - pan.startY);
  };

  const handleContainerPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    if (!pan || pan.pointerId !== e.pointerId) return;
    panStateRef.current = null;
    setIsPanning(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length > 0) {
      onFilesDropped(files);
    }
  };

  const containerCursor = useMemo(() => {
    if (activeTool !== 'hand') return '';
    return isPanning ? 'cursor-grabbing select-none' : 'cursor-grab';
  }, [activeTool, isPanning]);

  if (loadError) {
    return (
      <div className="surface-recessed flex flex-1 items-center justify-center p-6 text-center">
        <div className="max-w-md rounded-2xl border border-rose-500/30 bg-rose-50 p-6 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          <p className="text-sm font-semibold">{loadError}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`surface-recessed relative flex-1 overflow-auto px-4 pb-32 pt-6 sm:px-6 ${containerCursor}`}
      onPointerDown={handleContainerPointerDown}
      onPointerMove={handleContainerPointerMove}
      onPointerUp={handleContainerPointerUp}
      onPointerCancel={handleContainerPointerUp}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {isDraggingFile && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-black/25 backdrop-blur-xs">
          <div className="surface-shell rounded-2xl border-2 border-dashed border-[#68C934] px-8 py-6 text-center">
            <p className="text-base font-semibold text-neutral-900 dark:text-white">
              Suelta el PDF para abrirlo aquí
            </p>
          </div>
        </div>
      )}

      <div className="mx-auto flex w-fit min-w-full flex-col items-center gap-5">
        {pdfDoc &&
          pages.map((page) => (
            <PdfPageCanvas
              key={`${pdfDoc.fingerprints?.[0] ?? 'doc'}-${page.pageNumber}`}
              pdfDoc={pdfDoc}
              pageNumber={page.pageNumber}
              baseWidth={page.baseWidth}
              baseHeight={page.baseHeight}
              scale={scale}
              shouldRender={visiblePages.has(page.pageNumber)}
              annotations={annotations[page.pageNumber] ?? []}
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
              onCaptured={onCaptured}
              registerPageElement={registerPageElement}
            />
          ))}
      </div>
    </div>
  );
}
