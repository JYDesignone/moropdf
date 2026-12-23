import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { CaptureModal } from './components/CaptureModal';
import { EmptyState } from './components/EmptyState';
import { FloatingToolbar } from './components/FloatingToolbar';
import { ImageCanvasViewer } from './components/ImageCanvasViewer';
import { LeftRail } from './components/LeftRail';
import { OpenUrlModal } from './components/OpenUrlModal';
import { PageSidebar } from './components/PageSidebar';
import { PdfViewer } from './components/PdfViewer';
import { SavePdfModal } from './components/SavePdfModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { TabBar } from './components/TabBar';
import { TopBar } from './components/TopBar';
import { WebPageViewer } from './components/WebPageViewer';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useTheme } from './hooks/useTheme';
import type {
  AnnotationsByPage,
  DocumentTab,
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
import {
  downloadPdfBytes,
  exportAnnotatedPdf,
  exportAnnotationsLayerToPdf,
  exportImageWithAnnotationsToPdf,
} from './utils/pdfExport';
import { createSamplePdf } from './utils/samplePdf';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error';
}

function createTabId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function normalizeImageForPdf(file: File): Promise<{
  url: string;
  bytes: Uint8Array;
  mime: string;
  width: number;
  height: number;
}> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('No se pudo cargar la imagen'));
    img.src = url;
  });
  const width = img.naturalWidth || 800;
  const height = img.naturalHeight || 600;

  // pdf-lib solo soporta PNG y JPEG de forma nativa; WebP u otros se convierten a PNG
  if (/image\/(png|jpe?g)/i.test(file.type)) {
    const buf = await file.arrayBuffer();
    return { url, bytes: new Uint8Array(buf), mime: file.type, width, height };
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx?.drawImage(img, 0, 0);
  const pngBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Error PNG'))), 'image/png');
  });
  const buf = await pngBlob.arrayBuffer();
  return { url, bytes: new Uint8Array(buf), mime: 'image/png', width, height };
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { theme, toggleTheme } = useTheme();

  const [tabs, setTabs] = useState<DocumentTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);

  // Cache en memoria del PDF.js proxy y métricas por pestaña PDF activa
  const [pdfCache, setPdfCache] = useState<
    Record<string, { doc: PDFDocumentProxy; pages: PageMetrics[] }>
  >({});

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
  const [autoBeautify, setAutoBeautify] = useState<boolean>(true);

  const [penSettings, setPenSettings] = useState<ToolSettings>({
    color: '#141619',
    size: 4,
  });

  const [highlighterSettings, setHighlighterSettings] = useState<ToolSettings>({
    color: '#fff000',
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

  const [isLoadingSample, setIsLoadingSample] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [savedDirectory, setSavedDirectory] =
    useState<FileSystemDirectoryHandle | null>(null);

  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [openUrlModalOpen, setOpenUrlModalOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [captureResult, setCaptureResult] = useState<CaptureResult | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? null,
    [tabs, activeTabId]
  );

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

  const updateTabById = useCallback(
    (tabId: string, updater: (tab: DocumentTab) => DocumentTab) => {
      setTabs((prev) => prev.map((t) => (t.id === tabId ? updater(t) : t)));
    },
    []
  );

  const pushAnnotationsOnTab = useCallback(
    (tabId: string, updater: (prev: AnnotationsByPage) => AnnotationsByPage) => {
      updateTabById(tabId, (tab) => {
        const nextPresent = updater(tab.annotations);
        if (nextPresent === tab.annotations) return tab;
        return {
          ...tab,
          historyPast: [...tab.historyPast, tab.annotations].slice(-80),
          annotations: nextPresent,
          historyFuture: [],
        };
      });
    },
    [updateTabById]
  );

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const addTabAndActivate = useCallback((newTab: DocumentTab) => {
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.id);
    setSelectedAnnotation(null);
    if (newTab.kind === 'pdf') {
      setSidebarOpen(true);
    }
  }, []);

  const openFiles = useCallback(
    async (files: File[]) => {
      let openedCount = 0;
      for (const file of files) {
        const lower = file.name.toLowerCase();
        try {
          if (file.type === 'application/pdf' || lower.endsWith('.pdf')) {
            const buffer = await file.arrayBuffer();
            addTabAndActivate({
              id: createTabId(),
              kind: 'pdf',
              title: file.name,
              pdfBytes: new Uint8Array(buffer),
              currentPage: 1,
              totalPages: 1,
              scale: 1,
              hasAutoFitted: false,
              historyPast: [],
              annotations: {},
              historyFuture: [],
              lastSavedAnnotations: null,
            });
            openedCount += 1;
          } else if (file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(lower)) {
            const img = await normalizeImageForPdf(file);
            addTabAndActivate({
              id: createTabId(),
              kind: 'image',
              title: file.name || 'Captura.png',
              imageUrl: img.url,
              imageBytes: img.bytes,
              imageMime: img.mime,
              imageWidth: img.width,
              imageHeight: img.height,
              currentPage: 1,
              totalPages: 1,
              scale: Math.min(1.5, Math.max(0.45, 760 / Math.max(1, img.width))),
              historyPast: [],
              annotations: {},
              historyFuture: [],
              lastSavedAnnotations: null,
            });
            openedCount += 1;
          } else if (file.type === 'text/html' || /\.html?$/i.test(lower)) {
            const htmlText = await file.text();
            addTabAndActivate({
              id: createTabId(),
              kind: 'web',
              title: file.name,
              htmlContent: htmlText,
              currentPage: 1,
              totalPages: 1,
              scale: 0.85,
              historyPast: [],
              annotations: {},
              historyFuture: [],
              lastSavedAnnotations: null,
            });
            openedCount += 1;
          }
        } catch (err) {
          console.error(`No se pudo abrir ${file.name}:`, err);
          showToast(`No se pudo abrir ${file.name}`, 'error');
        }
      }
      if (openedCount === 1) {
        showToast(`Abierto: ${files[0].name}`, 'success');
      } else if (openedCount > 1) {
        showToast(`${openedCount} archivos abiertos en pestañas`, 'success');
      }
    },
    [addTabAndActivate, showToast]
  );

  // Pegar capturas o imágenes desde el portapapeles (Cmd/Ctrl + V)
  useEffect(() => {
    const handlePaste = async (e: ClipboardEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      const items = Array.from(e.clipboardData?.items ?? []);
      const imgItem = items.find((it) => it.type.startsWith('image/'));
      if (!imgItem) return;

      const file = imgItem.getAsFile();
      if (!file) return;
      e.preventDefault();

      try {
        const img = await normalizeImageForPdf(file);
        const timestamp = new Date().toLocaleTimeString('es-ES', {
          hour: '2-digit',
          minute: '2-digit',
        });
        addTabAndActivate({
          id: createTabId(),
          kind: 'image',
          title: `Captura ${timestamp}`,
          imageUrl: img.url,
          imageBytes: img.bytes,
          imageMime: img.mime,
          imageWidth: img.width,
          imageHeight: img.height,
          currentPage: 1,
          totalPages: 1,
          scale: Math.min(1.2, Math.max(0.45, 760 / Math.max(1, img.width))),
          historyPast: [],
          annotations: {},
          historyFuture: [],
          lastSavedAnnotations: null,
        });
        showToast('Captura pegada en nueva pestaña', 'success');
      } catch (err) {
        console.error('Error al pegar captura:', err);
        showToast('No se pudo pegar la imagen del portapapeles', 'error');
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [addTabAndActivate, showToast]);

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length > 0) {
      openFiles(files);
    }
    e.target.value = '';
  };

  const handleOpenFileClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleOpenUrl = useCallback(
    (url: string) => {
      let hostLabel = 'Página web';
      try {
        hostLabel = new URL(url).hostname.replace(/^www\./i, '');
      } catch {
        // fallback
      }
      addTabAndActivate({
        id: createTabId(),
        kind: 'web',
        title: hostLabel,
        webUrl: url,
        currentPage: 1,
        totalPages: 1,
        scale: 0.85,
        historyPast: [],
        annotations: {},
        historyFuture: [],
        lastSavedAnnotations: null,
      });
      showToast(`Abierta pestaña web: ${hostLabel}`, 'success');
    },
    [addTabAndActivate, showToast]
  );

  const handleLoadSample = useCallback(async () => {
    setIsLoadingSample(true);
    try {
      const bytes = await createSamplePdf();
      const count = tabs.filter((t) => t.title.startsWith('MoroPDF_Demo')).length;
      const title = count === 0 ? 'MoroPDF_Demo.pdf' : `MoroPDF_Demo_${count + 1}.pdf`;
      addTabAndActivate({
        id: createTabId(),
        kind: 'pdf',
        title,
        pdfBytes: bytes,
        currentPage: 1,
        totalPages: 3,
        scale: 1,
        hasAutoFitted: false,
        historyPast: [],
        annotations: {},
        historyFuture: [],
        lastSavedAnnotations: null,
      });
      showToast('Documento de ejemplo listo para probar', 'success');
    } catch (err) {
      console.error('Error al generar PDF de ejemplo:', err);
      showToast('No se pudo generar el PDF de ejemplo.', 'error');
    } finally {
      setIsLoadingSample(false);
    }
  }, [tabs, addTabAndActivate, showToast]);

  const handleCloseTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        const idx = prev.findIndex((t) => t.id === tabId);
        if (idx === -1) return prev;
        const closing = prev[idx];
        if (closing.imageUrl) {
          URL.revokeObjectURL(closing.imageUrl);
        }
        const nextTabs = prev.filter((t) => t.id !== tabId);
        if (activeTabId === tabId) {
          const fallback = nextTabs[Math.min(idx, nextTabs.length - 1)] ?? null;
          setActiveTabId(fallback ? fallback.id : null);
          setSelectedAnnotation(null);
        }
        return nextTabs;
      });
      setPdfCache((prev) => {
        if (!(tabId in prev)) return prev;
        const next = { ...prev };
        delete next[tabId];
        return next;
      });
    },
    [activeTabId]
  );

  const handleDocumentLoaded = useCallback(
    (tabId: string, doc: PDFDocumentProxy, metrics: PageMetrics[]) => {
      setPdfCache((prev) => ({ ...prev, [tabId]: { doc, pages: metrics } }));
      updateTabById(tabId, (tab) => ({ ...tab, totalPages: metrics.length }));
    },
    [updateTabById]
  );

  const handleAddAnnotation = useCallback(
    (pageNumber: number, annotation: PageAnnotation) => {
      if (!activeTabId) return;
      pushAnnotationsOnTab(activeTabId, (prev) => ({
        ...prev,
        [pageNumber]: [...(prev[pageNumber] ?? []), annotation],
      }));
    },
    [activeTabId, pushAnnotationsOnTab]
  );

  const handleUpdateAnnotation = useCallback(
    (pageNumber: number, updated: PageAnnotation) => {
      if (!activeTabId) return;
      pushAnnotationsOnTab(activeTabId, (prev) => ({
        ...prev,
        [pageNumber]: (prev[pageNumber] ?? []).map((item) =>
          item.id === updated.id ? updated : item
        ),
      }));
    },
    [activeTabId, pushAnnotationsOnTab]
  );

  const handleReplacePageAnnotations = useCallback(
    (pageNumber: number, next: PageAnnotation[]) => {
      if (!activeTabId) return;
      pushAnnotationsOnTab(activeTabId, (prev) => ({
        ...prev,
        [pageNumber]: next,
      }));
    },
    [activeTabId, pushAnnotationsOnTab]
  );

  const handleUndo = useCallback(() => {
    if (!activeTabId) return;
    updateTabById(activeTabId, (tab) => {
      if (tab.historyPast.length === 0) return tab;
      const previous = tab.historyPast[tab.historyPast.length - 1];
      return {
        ...tab,
        historyPast: tab.historyPast.slice(0, -1),
        annotations: previous,
        historyFuture: [tab.annotations, ...tab.historyFuture],
      };
    });
  }, [activeTabId, updateTabById]);

  const handleRedo = useCallback(() => {
    if (!activeTabId) return;
    updateTabById(activeTabId, (tab) => {
      if (tab.historyFuture.length === 0) return tab;
      const next = tab.historyFuture[0];
      return {
        ...tab,
        historyPast: [...tab.historyPast, tab.annotations],
        annotations: next,
        historyFuture: tab.historyFuture.slice(1),
      };
    });
  }, [activeTabId, updateTabById]);

  const annotations = activeTab?.annotations ?? {};
  const currentPage = activeTab?.currentPage ?? 1;
  const totalPages = activeTab?.totalPages ?? 1;
  const scale = activeTab?.scale ?? 1;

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
    if (!activeTabId) return;
    const items = annotations[currentPage] ?? [];
    if (items.length === 0) return;
    pushAnnotationsOnTab(activeTabId, (prev) => ({
      ...prev,
      [currentPage]: [],
    }));
    if (selectedAnnotation?.pageNumber === currentPage) {
      setSelectedAnnotation(null);
    }
    showToast(`Página ${currentPage} limpiada (Cmd/Ctrl + Z para deshacer)`, 'info');
  }, [activeTabId, annotations, currentPage, pushAnnotationsOnTab, selectedAnnotation, showToast]);

  const handleSetScale = useCallback(
    (nextScale: number) => {
      if (!activeTabId) return;
      const clamped = Number(Math.min(10, Math.max(0.35, nextScale)).toFixed(2));
      updateTabById(activeTabId, (tab) => ({ ...tab, scale: clamped }));
    },
    [activeTabId, updateTabById]
  );

  const handleZoomIn = useCallback(() => {
    const step = scale >= 5 ? 1 : scale >= 2 ? 0.5 : 0.15;
    handleSetScale(scale + step);
  }, [scale, handleSetScale]);

  const handleZoomOut = useCallback(() => {
    const step = scale > 5 ? 1 : scale > 2 ? 0.5 : 0.15;
    handleSetScale(scale - step);
  }, [scale, handleSetScale]);

  const handleFitWidth = useCallback(() => {
    setFitWidthSignal((n) => n + 1);
  }, []);

  const handleGoToPage = useCallback(
    (page: number) => {
      if (!activeTabId) return;
      const clamped = Math.max(1, Math.min(totalPages, page));
      updateTabById(activeTabId, (tab) => ({ ...tab, currentPage: clamped }));
      setScrollToPageRequest({ page: clamped, nonce: Date.now() });
    },
    [activeTabId, totalPages, updateTabById]
  );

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
      if (!activeTab) return;
      const normalizedName = targetName.toLowerCase().endsWith('.pdf')
        ? targetName
        : `${targetName}.pdf`;

      setIsExporting(true);
      try {
        let exported: Uint8Array;
        if (activeTab.kind === 'pdf' && activeTab.pdfBytes) {
          exported = await exportAnnotatedPdf(
            activeTab.pdfBytes,
            activeTab.annotations,
            selectedPages
          );
        } else if (
          activeTab.kind === 'image' &&
          activeTab.imageBytes &&
          activeTab.imageWidth &&
          activeTab.imageHeight
        ) {
          exported = await exportImageWithAnnotationsToPdf(
            activeTab.imageBytes,
            activeTab.imageMime ?? 'image/png',
            activeTab.imageWidth,
            activeTab.imageHeight,
            activeTab.annotations[1] ?? []
          );
        } else {
          exported = await exportAnnotationsLayerToPdf(
            1200,
            900,
            activeTab.annotations[1] ?? []
          );
        }

        if (destination === 'directory' && savedDirectory) {
          await saveBytesToDirectory(
            savedDirectory,
            normalizedName,
            exported,
            'application/pdf'
          );
          showToast(`Guardado en carpeta "${savedDirectory.name}"`, 'success');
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

        updateTabById(activeTab.id, (tab) => ({
          ...tab,
          lastSavedAnnotations: tab.annotations,
        }));
        setSaveModalOpen(false);
      } catch (err) {
        console.error('Error al guardar el PDF:', err);
        showToast('No se pudo guardar el PDF en esa ubicación.', 'error');
      } finally {
        setIsExporting(false);
      }
    },
    [activeTab, savedDirectory, showToast, updateTabById]
  );

  const handleSaveCapturePng = useCallback(
    async (capture: CaptureResult) => {
      const base = (activeTab?.title ?? 'captura').replace(/\.(pdf|png|jpe?g|webp)$/i, '') || 'captura';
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
    [activeTab?.title, savedDirectory, showToast]
  );

  const handleStrokeBeautified = useCallback(
    (label: string) => {
      showToast(`Forma mejorada: ${label}`, 'success');
    },
    [showToast]
  );

  const handleToggleCapture = useCallback(() => {
    setActiveTool((prev) => (prev === 'capture' ? 'pen' : 'capture'));
  }, []);

  const hasModalOpen =
    saveModalOpen || openUrlModalOpen || shortcutsOpen || Boolean(captureResult);

  useKeyboardShortcuts({
    hasDocument: Boolean(activeTab),
    hasModalOpen,
    onSelectTool: handleSelectTool,
    onUndo: handleUndo,
    onRedo: handleRedo,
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
      else if (openUrlModalOpen) setOpenUrlModalOpen(false);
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
      Boolean(
        activeTab &&
          activeTab.annotations !== activeTab.lastSavedAnnotations &&
          Object.values(activeTab.annotations).some((list) => list.length > 0)
      ),
    [activeTab]
  );

  const hasAnnotationsOnCurrentPage = (annotations[currentPage]?.length ?? 0) > 0;
  const activePdfEntry = activeTab ? pdfCache[activeTab.id] : undefined;

  return (
    <div className="flex h-full w-full gap-2 overflow-hidden p-2 sm:gap-3 sm:p-3">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="application/pdf,.pdf,image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp,text/html,.html,.htm"
        onChange={handleFileInputChange}
        className="hidden"
      />

      <LeftRail
        hasDocument={Boolean(activeTab)}
        sidebarOpen={sidebarOpen}
        isCaptureActive={effectiveTool === 'capture'}
        isFullscreen={isFullscreen}
        theme={theme}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        onOpenFileClick={handleOpenFileClick}
        onOpenUrlClick={() => setOpenUrlModalOpen(true)}
        onToggleCapture={handleToggleCapture}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onToggleFullscreen={handleToggleFullscreen}
        onToggleTheme={toggleTheme}
      />

      <div className="surface-shell flex min-w-0 flex-1 overflow-hidden rounded-[22px]">
        {!activeTab ? (
          <EmptyState
            onOpenFileClick={handleOpenFileClick}
            onOpenUrlClick={() => setOpenUrlModalOpen(true)}
            onFilesSelected={openFiles}
            onLoadSample={handleLoadSample}
            onOpenShortcuts={() => setShortcutsOpen(true)}
            isLoadingSample={isLoadingSample}
          />
        ) : (
          <>
            {activeTab.kind === 'pdf' && (
              <PageSidebar
                open={sidebarOpen}
                fileName={activeTab.title}
                pdfDoc={activePdfEntry?.doc ?? null}
                pages={activePdfEntry?.pages ?? []}
                currentPage={currentPage}
                annotations={annotations}
                onSelectPage={handleGoToPage}
                onCloseMobile={() => setSidebarOpen(false)}
              />
            )}

            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
              <TabBar
                tabs={tabs}
                activeTabId={activeTabId}
                onSelectTab={(id) => {
                  setActiveTabId(id);
                  setSelectedAnnotation(null);
                }}
                onCloseTab={handleCloseTab}
                onOpenFileClick={handleOpenFileClick}
                onOpenUrlClick={() => setOpenUrlModalOpen(true)}
                onLoadSample={handleLoadSample}
              />

              <TopBar
                fileName={activeTab.title}
                documentKind={activeTab.kind}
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
                onSetScale={handleSetScale}
                onFitWidth={handleFitWidth}
                onToggleTheme={toggleTheme}
                onToggleFullscreen={handleToggleFullscreen}
                onToggleCapture={handleToggleCapture}
                onOpenShortcuts={() => setShortcutsOpen(true)}
                onOpenSaveModal={() => setSaveModalOpen(true)}
              />

              {activeTab.kind === 'pdf' && activeTab.pdfBytes && (
                <PdfViewer
                  key={activeTab.id}
                  pdfBytes={activeTab.pdfBytes}
                  scale={scale}
                  shouldAutoFit={!activeTab.hasAutoFitted}
                  fitWidthSignal={fitWidthSignal}
                  scrollToPageRequest={scrollToPageRequest}
                  activeTool={effectiveTool}
                  selectedAnnotation={selectedAnnotation}
                  penSettings={penSettings}
                  highlighterSettings={highlighterSettings}
                  shapeSettings={shapeSettings}
                  textSettings={textSettings}
                  stylusOnly={stylusOnly}
                  autoBeautify={autoBeautify}
                  annotations={annotations}
                  onDocumentLoaded={(doc, metrics) =>
                    handleDocumentLoaded(activeTab.id, doc, metrics)
                  }
                  onAutoFitted={() =>
                    updateTabById(activeTab.id, (tab) => ({ ...tab, hasAutoFitted: true }))
                  }
                  onCurrentPageChange={(page) =>
                    updateTabById(activeTab.id, (tab) => ({ ...tab, currentPage: page }))
                  }
                  onScaleChange={handleSetScale}
                  onSelectAnnotation={setSelectedAnnotation}
                  onAddAnnotation={handleAddAnnotation}
                  onUpdateAnnotation={handleUpdateAnnotation}
                  onReplacePageAnnotations={handleReplacePageAnnotations}
                  onStrokeBeautified={handleStrokeBeautified}
                  onCaptured={(res) => setCaptureResult(res)}
                  onFilesDropped={openFiles}
                />
              )}

              {activeTab.kind === 'image' && activeTab.imageUrl && (
                <ImageCanvasViewer
                  key={activeTab.id}
                  imageUrl={activeTab.imageUrl}
                  imageWidth={activeTab.imageWidth ?? 800}
                  imageHeight={activeTab.imageHeight ?? 600}
                  scale={scale}
                  fitWidthSignal={fitWidthSignal}
                  activeTool={effectiveTool}
                  selectedAnnotation={selectedAnnotation}
                  penSettings={penSettings}
                  highlighterSettings={highlighterSettings}
                  shapeSettings={shapeSettings}
                  textSettings={textSettings}
                  stylusOnly={stylusOnly}
                  autoBeautify={autoBeautify}
                  annotations={annotations[1] ?? []}
                  onScaleChange={handleSetScale}
                  onSelectAnnotation={setSelectedAnnotation}
                  onAddAnnotation={handleAddAnnotation}
                  onUpdateAnnotation={handleUpdateAnnotation}
                  onReplacePageAnnotations={handleReplacePageAnnotations}
                  onStrokeBeautified={handleStrokeBeautified}
                  onCaptured={(res) => setCaptureResult(res)}
                  onFilesDropped={openFiles}
                />
              )}

              {activeTab.kind === 'web' && (
                <WebPageViewer
                  key={activeTab.id}
                  webUrl={activeTab.webUrl}
                  htmlContent={activeTab.htmlContent}
                  scale={scale}
                  fitWidthSignal={fitWidthSignal}
                  activeTool={effectiveTool}
                  selectedAnnotation={selectedAnnotation}
                  penSettings={penSettings}
                  highlighterSettings={highlighterSettings}
                  shapeSettings={shapeSettings}
                  textSettings={textSettings}
                  stylusOnly={stylusOnly}
                  autoBeautify={autoBeautify}
                  annotations={annotations[1] ?? []}
                  onScaleChange={handleSetScale}
                  onSelectAnnotation={setSelectedAnnotation}
                  onAddAnnotation={handleAddAnnotation}
                  onUpdateAnnotation={handleUpdateAnnotation}
                  onReplacePageAnnotations={handleReplacePageAnnotations}
                  onStrokeBeautified={handleStrokeBeautified}
                />
              )}
            </div>

            <FloatingToolbar
              activeTool={effectiveTool}
              selectedAnnotation={selectedItem}
              penSettings={penSettings}
              highlighterSettings={highlighterSettings}
              shapeSettings={shapeSettings}
              textSettings={textSettings}
              stylusOnly={stylusOnly}
              autoBeautify={autoBeautify}
              canUndo={activeTab.historyPast.length > 0}
              canRedo={activeTab.historyFuture.length > 0}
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
              onToggleAutoBeautify={() => {
                setAutoBeautify((prev) => {
                  const next = !prev;
                  showToast(
                    next
                      ? 'Mejora automática de trazos activada'
                      : 'Mejora automática de trazos desactivada',
                    'info'
                  );
                  return next;
                });
              }}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onClearPage={handleClearCurrentPage}
            />
          </>
        )}
      </div>

      {/* Modales */}
      <SavePdfModal
        open={saveModalOpen}
        documentKind={activeTab?.kind ?? 'pdf'}
        originalFileName={activeTab?.title ?? 'documento.pdf'}
        totalPages={totalPages}
        currentPage={currentPage}
        annotations={annotations}
        savedDirectory={savedDirectory}
        isExporting={isExporting}
        onChangeSavedDirectory={setSavedDirectory}
        onClose={() => setSaveModalOpen(false)}
        onConfirmSave={handleConfirmSavePdf}
      />

      <OpenUrlModal
        open={openUrlModalOpen}
        onClose={() => setOpenUrlModalOpen(false)}
        onConfirmUrl={handleOpenUrl}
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
        <div className="pointer-events-none fixed right-5 top-28 z-50">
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
