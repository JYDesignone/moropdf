import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { CaptureModal } from './components/CaptureModal';
import { EmptyState } from './components/EmptyState';
import { FloatingToolbar } from './components/FloatingToolbar';
import { LeftRail } from './components/LeftRail';
import { PageSidebar } from './components/PageSidebar';
import { PdfViewer } from './components/PdfViewer';
import { SavePdfModal } from './components/SavePdfModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { TopBar } from './components/TopBar';
import { useHistory } from './hooks/useHistory';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useTheme } from './hooks/useTheme';
import type {
  AnnotationsByPage,
  PageAnnotation,
  PageMetrics,
  SelectedAnnotationRef,
  ShapeSettings,
  TextSettings,
  ToolSettings,
  ToolType,
} from './types/pdf';
import type { CaptureResult } from './utils/capturePageRegion';
import {
  downloadBlobFile,
  saveBytesToDirectory,
  saveBytesWithPicker,
} from './utils/fileSystem';
import { downloadPdfBytes, exportAnnotatedPdf } from './utils/pdfExport';
import { createSamplePdf } from './utils/samplePdf';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error';
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { theme, toggleTheme } = useTheme();

  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pagesMetrics, setPagesMetrics] = useState<PageMetrics[]>([]);
  const [fileName, setFileName] = useState<string>('documento.pdf');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [scale, setScale] = useState<number>(1);
  const [fitWidthSignal, setFitWidthSignal] = useState<number>(0);
  const [scrollToPageRequest, setScrollToPageRequest] = useState<{
    page: number;
    nonce: number;
  } | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [activeTool, setActiveTool] = useState<ToolType>('pen');
  const [selectedAnnotation, setSelectedAnnotation] =
    useState<SelectedAnnotationRef>(null);
  const [spacePanActive, setSpacePanActive] = useState<boolean>(false);
  const [stylusOnly, setStylusOnly] = useState<boolean>(false);

  const [penSettings, setPenSettings] = useState<ToolSettings>({
    color: '#141619',
    size: 4,
  });

  const [highlighterSettings, setHighlighterSettings] = useState<ToolSettings>({
    color: '#facc15',
    size: 24,
  });

  const [shapeSettings, setShapeSettings] = useState<ShapeSettings>({
    shapeType: 'rect',
    polygonSides: 6,
    strokeEnabled: true,
    strokeColor: '#141619',
    strokeWidth: 2.5,
    fillEnabled: true,
    fillColor: '#68C934',
    fillOpacity: 0.3,
  });

  const [textSettings, setTextSettings] = useState<TextSettings>({
    color: '#141619',
    fontSize: 16,
    bold: false,
    backgroundColor: null,
  });

  const {
    present: annotations,
    canUndo,
    canRedo,
    pushState,
    undo,
    redo,
    reset: resetHistory,
  } = useHistory<AnnotationsByPage>({});

  const [isLoadingSample, setIsLoadingSample] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [lastSavedAnnotations, setLastSavedAnnotations] =
    useState<AnnotationsByPage | null>(null);
  const [savedDirectory, setSavedDirectory] =
    useState<FileSystemDirectoryHandle | null>(null);

  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [captureResult, setCaptureResult] = useState<CaptureResult | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const totalPages = pagesMetrics.length || 1;

  const showToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'info') => {
      const id = Date.now();
      setToast({ id, text, tone });
      window.setTimeout(() => {
        setToast((curr) => (curr?.id === id ? null : curr));
      }, 3200);
    },
    []
  );

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const loadPdfFromFile = useCallback(
    async (file: File) => {
      try {
        const buffer = await file.arrayBuffer();
        setPdfBytes(new Uint8Array(buffer));
        setFileName(file.name);
        setCurrentPage(1);
        resetHistory({});
        setSelectedAnnotation(null);
        setLastSavedAnnotations(null);
        setSidebarOpen(true);
        showToast(`Abierto: ${file.name}`, 'success');
      } catch (err) {
        console.error('No se pudo leer el archivo:', err);
        showToast('No se pudo leer el archivo PDF seleccionado.', 'error');
      }
    },
    [resetHistory, showToast]
  );

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      loadPdfFromFile(file);
    }
    e.target.value = '';
  };

  const handleOpenFileClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleLoadSample = useCallback(async () => {
    setIsLoadingSample(true);
    try {
      const bytes = await createSamplePdf();
      setPdfBytes(bytes);
      setFileName('MoroPDF_Demo.pdf');
      setCurrentPage(1);
      resetHistory({});
      setSelectedAnnotation(null);
      setLastSavedAnnotations(null);
      setSidebarOpen(true);
      showToast('Documento de ejemplo listo para probar', 'success');
    } catch (err) {
      console.error('Error al generar PDF de ejemplo:', err);
      showToast('No se pudo generar el PDF de ejemplo.', 'error');
    } finally {
      setIsLoadingSample(false);
    }
  }, [resetHistory, showToast]);

  const handleDocumentLoaded = useCallback(
    (doc: PDFDocumentProxy, metrics: PageMetrics[]) => {
      setPdfDoc(doc);
      setPagesMetrics(metrics);
    },
    []
  );

  const handleAddAnnotation = useCallback(
    (pageNumber: number, annotation: PageAnnotation) => {
      pushState((prev) => ({
        ...prev,
        [pageNumber]: [...(prev[pageNumber] ?? []), annotation],
      }));
    },
    [pushState]
  );

  const handleUpdateAnnotation = useCallback(
    (pageNumber: number, updated: PageAnnotation) => {
      pushState((prev) => ({
        ...prev,
        [pageNumber]: (prev[pageNumber] ?? []).map((item) =>
          item.id === updated.id ? updated : item
        ),
      }));
    },
    [pushState]
  );

  const handleReplacePageAnnotations = useCallback(
    (pageNumber: number, next: PageAnnotation[]) => {
      pushState((prev) => ({
        ...prev,
        [pageNumber]: next,
      }));
    },
    [pushState]
  );

  const selectedItem = useMemo<PageAnnotation | null>(() => {
    if (!selectedAnnotation) return null;
    const list = annotations[selectedAnnotation.pageNumber] ?? [];
    return list.find((item) => item.id === selectedAnnotation.id) ?? null;
  }, [annotations, selectedAnnotation]);

  const handleSelectTool = useCallback((tool: ToolType) => {
    setActiveTool(tool);
    if (tool !== 'select' && tool !== 'shape' && tool !== 'text') {
      setSelectedAnnotation(null);
    }
  }, []);

  const handleUpdateShapeSettingsAndSelection = useCallback(
    (next: Partial<ShapeSettings>) => {
      setShapeSettings((prev) => ({ ...prev, ...next }));

      if (selectedAnnotation && selectedItem?.kind === 'shape') {
        const currentStrokeEnabled = selectedItem.strokeWidth > 0;
        const nextStrokeEnabled =
          next.strokeEnabled !== undefined ? next.strokeEnabled : currentStrokeEnabled;
        const nextStrokeWidth =
          next.strokeWidth !== undefined
            ? next.strokeWidth
            : selectedItem.strokeWidth > 0
              ? selectedItem.strokeWidth
              : shapeSettings.strokeWidth;

        const currentFillEnabled = selectedItem.fillColor !== null;
        const nextFillEnabled =
          next.fillEnabled !== undefined ? next.fillEnabled : currentFillEnabled;
        const nextFillColor =
          next.fillColor !== undefined
            ? next.fillColor
            : selectedItem.fillColor ?? shapeSettings.fillColor;

        const nextShapeType = next.shapeType ?? selectedItem.shapeType;
        const nextPolygonSides =
          nextShapeType === 'polygon'
            ? next.polygonSides ?? selectedItem.polygonSides ?? shapeSettings.polygonSides
            : undefined;

        handleUpdateAnnotation(selectedAnnotation.pageNumber, {
          ...selectedItem,
          shapeType: nextShapeType,
          polygonSides: nextPolygonSides,
          strokeColor: next.strokeColor ?? selectedItem.strokeColor,
          strokeWidth: nextStrokeEnabled ? nextStrokeWidth : 0,
          fillColor: nextFillEnabled ? nextFillColor : null,
          fillOpacity: next.fillOpacity ?? selectedItem.fillOpacity,
        });
      }
    },
    [
      selectedAnnotation,
      selectedItem,
      shapeSettings.strokeWidth,
      shapeSettings.fillColor,
      shapeSettings.polygonSides,
      handleUpdateAnnotation,
    ]
  );

  const handleUpdateTextSettingsAndSelection = useCallback(
    (next: Partial<TextSettings>) => {
      setTextSettings((prev) => ({ ...prev, ...next }));

      if (selectedAnnotation && selectedItem?.kind === 'text') {
        handleUpdateAnnotation(selectedAnnotation.pageNumber, {
          ...selectedItem,
          color: next.color ?? selectedItem.color,
          fontSize: next.fontSize ?? selectedItem.fontSize,
          bold: next.bold ?? selectedItem.bold,
          backgroundColor:
            next.backgroundColor !== undefined
              ? next.backgroundColor
              : selectedItem.backgroundColor,
        });
      }
    },
    [selectedAnnotation, selectedItem, handleUpdateAnnotation]
  );

  const handleDeleteSelected = useCallback(() => {
    if (!selectedAnnotation) return;
    const { pageNumber, id } = selectedAnnotation;
    const list = annotations[pageNumber] ?? [];
    if (!list.some((item) => item.id === id)) return;
    handleReplacePageAnnotations(
      pageNumber,
      list.filter((item) => item.id !== id)
    );
    setSelectedAnnotation(null);
  }, [selectedAnnotation, annotations, handleReplacePageAnnotations]);

  const handleClearCurrentPage = useCallback(() => {
    const items = annotations[currentPage] ?? [];
    if (items.length === 0) return;
    pushState((prev) => ({
      ...prev,
      [currentPage]: [],
    }));
    if (selectedAnnotation?.pageNumber === currentPage) {
      setSelectedAnnotation(null);
    }
    showToast(`Página ${currentPage} limpiada (Cmd/Ctrl + Z para deshacer)`, 'info');
  }, [annotations, currentPage, pushState, selectedAnnotation, showToast]);

  const handleGoToPage = useCallback(
    (page: number) => {
      const clamped = Math.max(1, Math.min(totalPages, page));
      setCurrentPage(clamped);
      setScrollToPageRequest({ page: clamped, nonce: Date.now() });
    },
    [totalPages]
  );

  const handleZoomIn = useCallback(() => {
    setScale((prev) => Number(Math.min(3, prev + 0.15).toFixed(2)));
  }, []);

  const handleZoomOut = useCallback(() => {
    setScale((prev) => Number(Math.max(0.35, prev - 0.15).toFixed(2)));
  }, []);

  const handleFitWidth = useCallback(() => {
    setFitWidthSignal((n) => n + 1);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      showToast('Pantalla completa no disponible en este navegador.', 'info');
    }
  }, [showToast]);

  const handleConfirmSavePdf = useCallback(
    async ({
      fileName: targetName,
      selectedPages,
      destination,
    }: {
      fileName: string;
      selectedPages: number[];
      destination: 'picker' | 'directory' | 'download';
    }) => {
      if (!pdfBytes) return;
      const normalizedName = targetName.toLowerCase().endsWith('.pdf')
        ? targetName
        : `${targetName}.pdf`;

      setIsExporting(true);
      try {
        const exported = await exportAnnotatedPdf(
          pdfBytes,
          annotations,
          selectedPages
        );

        if (destination === 'directory' && savedDirectory) {
          await saveBytesToDirectory(
            savedDirectory,
            normalizedName,
            exported,
            'application/pdf'
          );
          showToast(
            `Guardado en carpeta "${savedDirectory.name}"`,
            'success'
          );
        } else if (destination === 'picker') {
          const res = await saveBytesWithPicker(
            exported,
            normalizedName,
            'application/pdf',
            'Documento PDF',
            '.pdf'
          );
          if (res === 'cancelled') {
            setIsExporting(false);
            return;
          }
          if (res === 'unsupported') {
            downloadPdfBytes(exported, normalizedName);
          }
          showToast('PDF guardado en la ubicación elegida', 'success');
        } else {
          downloadPdfBytes(exported, normalizedName);
          showToast('PDF descargado con tus anotaciones', 'success');
        }

        setLastSavedAnnotations(annotations);
        setSaveModalOpen(false);
      } catch (err) {
        console.error('Error al guardar el PDF:', err);
        showToast('No se pudo guardar el PDF en esa ubicación.', 'error');
      } finally {
        setIsExporting(false);
      }
    },
    [pdfBytes, annotations, savedDirectory, showToast]
  );

  const handleSaveCapturePng = useCallback(
    async (capture: CaptureResult) => {
      const base = fileName.replace(/\.pdf$/i, '') || 'captura';
      const pngName = `${base}_pag${capture.pageNumber}_captura.png`;
      try {
        if (savedDirectory) {
          await saveBytesToDirectory(
            savedDirectory,
            pngName,
            capture.bytes,
            'image/png'
          );
          showToast(`Captura guardada en "${savedDirectory.name}"`, 'success');
          return;
        }
        const res = await saveBytesWithPicker(
          capture.bytes,
          pngName,
          'image/png',
          'Imagen PNG',
          '.png'
        );
        if (res === 'cancelled') return;
        if (res === 'unsupported') {
          downloadBlobFile(capture.blob, pngName);
        }
        showToast('Captura PNG guardada', 'success');
      } catch (err) {
        console.error('Error al guardar PNG:', err);
        downloadBlobFile(capture.blob, pngName);
      }
    },
    [fileName, savedDirectory, showToast]
  );

  const handleToggleCapture = useCallback(() => {
    setActiveTool((prev) => (prev === 'capture' ? 'pen' : 'capture'));
  }, []);

  const hasModalOpen = saveModalOpen || shortcutsOpen || Boolean(captureResult);

  useKeyboardShortcuts({
    hasDocument: Boolean(pdfBytes),
    hasModalOpen,
    onSelectTool: handleSelectTool,
    onUndo: undo,
    onRedo: redo,
    onPrevPage: () => handleGoToPage(currentPage - 1),
    onNextPage: () => handleGoToPage(currentPage + 1),
    onZoomIn: handleZoomIn,
    onZoomOut: handleZoomOut,
    onFitWidth: handleFitWidth,
    onToggleFullscreen: handleToggleFullscreen,
    onToggleShortcuts: () => setShortcutsOpen((prev) => !prev),
    onOpenSaveModal: () => setSaveModalOpen(true),
    onDeleteSelected: handleDeleteSelected,
    onEscape: () => {
      if (saveModalOpen) setSaveModalOpen(false);
      else if (shortcutsOpen) setShortcutsOpen(false);
      else if (captureResult) setCaptureResult(null);
      else if (selectedAnnotation) setSelectedAnnotation(null);
      else if (activeTool === 'capture') setActiveTool('pen');
    },
    onSpacePanChange: setSpacePanActive,
  });

  const effectiveTool: ToolType = spacePanActive ? 'hand' : activeTool;

  const hasUnsavedChanges = useMemo(
    () =>
      annotations !== lastSavedAnnotations &&
      Object.values(annotations).some((list) => list.length > 0),
    [annotations, lastSavedAnnotations]
  );

  const hasAnnotationsOnCurrentPage = (annotations[currentPage]?.length ?? 0) > 0;

  return (
    <div className="flex h-full w-full gap-2 overflow-hidden p-2 sm:gap-3 sm:p-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Carril lateral izquierdo carbón mate + bandeja biselada */}
      <LeftRail
        hasDocument={Boolean(pdfBytes)}
        sidebarOpen={sidebarOpen}
        isCaptureActive={effectiveTool === 'capture'}
        isFullscreen={isFullscreen}
        theme={theme}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        onOpenFileClick={handleOpenFileClick}
        onToggleCapture={handleToggleCapture}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onToggleFullscreen={handleToggleFullscreen}
        onToggleTheme={toggleTheme}
      />

      {/* Ventana principal de estudio */}
      <div className="surface-shell flex min-w-0 flex-1 overflow-hidden rounded-[22px]">
        {!pdfBytes ? (
          <EmptyState
            onOpenFileClick={handleOpenFileClick}
            onFileSelected={loadPdfFromFile}
            onLoadSample={handleLoadSample}
            onOpenShortcuts={() => setShortcutsOpen(true)}
            isLoadingSample={isLoadingSample}
          />
        ) : (
          <>
            <PageSidebar
              open={sidebarOpen}
              fileName={fileName}
              pdfDoc={pdfDoc}
              pages={pagesMetrics}
              currentPage={currentPage}
              annotations={annotations}
              onSelectPage={handleGoToPage}
              onCloseMobile={() => setSidebarOpen(false)}
            />

            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
              <TopBar
                fileName={fileName}
                currentPage={currentPage}
                totalPages={totalPages}
                scale={scale}
                theme={theme}
                sidebarOpen={sidebarOpen}
                isFullscreen={isFullscreen}
                isCaptureActive={effectiveTool === 'capture'}
                hasUnsavedChanges={hasUnsavedChanges}
                onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
                onOpenFileClick={handleOpenFileClick}
                onGoToPage={handleGoToPage}
                onZoomIn={handleZoomIn}
                onZoomOut={handleZoomOut}
                onFitWidth={handleFitWidth}
                onToggleTheme={toggleTheme}
                onToggleFullscreen={handleToggleFullscreen}
                onToggleCapture={handleToggleCapture}
                onOpenShortcuts={() => setShortcutsOpen(true)}
                onOpenSaveModal={() => setSaveModalOpen(true)}
              />

              <PdfViewer
                pdfBytes={pdfBytes}
                scale={scale}
                fitWidthSignal={fitWidthSignal}
                scrollToPageRequest={scrollToPageRequest}
                activeTool={effectiveTool}
                selectedAnnotation={selectedAnnotation}
                penSettings={penSettings}
                highlighterSettings={highlighterSettings}
                shapeSettings={shapeSettings}
                textSettings={textSettings}
                stylusOnly={stylusOnly}
                annotations={annotations}
                onDocumentLoaded={handleDocumentLoaded}
                onCurrentPageChange={setCurrentPage}
                onScaleChange={setScale}
                onSelectAnnotation={setSelectedAnnotation}
                onAddAnnotation={handleAddAnnotation}
                onUpdateAnnotation={handleUpdateAnnotation}
                onReplacePageAnnotations={handleReplacePageAnnotations}
                onCaptured={(res) => setCaptureResult(res)}
                onFileDropped={loadPdfFromFile}
              />
            </div>

            <FloatingToolbar
              activeTool={effectiveTool}
              selectedAnnotation={selectedItem}
              penSettings={penSettings}
              highlighterSettings={highlighterSettings}
              shapeSettings={shapeSettings}
              textSettings={textSettings}
              stylusOnly={stylusOnly}
              canUndo={canUndo}
              canRedo={canRedo}
              hasAnnotationsOnCurrentPage={hasAnnotationsOnCurrentPage}
              onSelectTool={handleSelectTool}
              onUpdatePenSettings={(next) =>
                setPenSettings((prev) => ({ ...prev, ...next }))
              }
              onUpdateHighlighterSettings={(next) =>
                setHighlighterSettings((prev) => ({ ...prev, ...next }))
              }
              onUpdateShapeSettings={handleUpdateShapeSettingsAndSelection}
              onUpdateTextSettings={handleUpdateTextSettingsAndSelection}
              onToggleStylusOnly={() => {
                setStylusOnly((prev) => {
                  const next = !prev;
                  showToast(
                    next
                      ? 'Modo Solo Pencil activado'
                      : 'Modo Solo Pencil desactivado',
                    'info'
                  );
                  return next;
                });
              }}
              onUndo={undo}
              onRedo={redo}
              onClearPage={handleClearCurrentPage}
            />
          </>
        )}
      </div>

      {/* Modales */}
      <SavePdfModal
        open={saveModalOpen}
        originalFileName={fileName}
        totalPages={totalPages}
        currentPage={currentPage}
        annotations={annotations}
        savedDirectory={savedDirectory}
        isExporting={isExporting}
        onChangeSavedDirectory={setSavedDirectory}
        onClose={() => setSaveModalOpen(false)}
        onConfirmSave={handleConfirmSavePdf}
      />

      <ShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />

      <CaptureModal
        capture={captureResult}
        onClose={() => setCaptureResult(null)}
        onRetake={() => {
          setCaptureResult(null);
          setActiveTool('capture');
        }}
        onSavePng={handleSaveCapturePng}
      />

      {/* Toast */}
      {toast && (
        <div className="pointer-events-none fixed right-5 top-16 z-50">
          <div
            className={`rounded-xl border px-3.5 py-2 text-xs font-medium shadow-lg backdrop-blur-md ${
              toast.tone === 'success'
                ? 'border-[#68C934]/40 bg-[#1C1D1F]/95 text-[#9AF06A]'
                : toast.tone === 'error'
                  ? 'border-rose-500/40 bg-rose-950/95 text-rose-100'
                  : 'border-white/10 bg-[#1C1D1F]/95 text-neutral-100'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}
    </div>
  );
}
