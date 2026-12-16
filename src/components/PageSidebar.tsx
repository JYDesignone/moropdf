import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { FileText, Search, X } from 'lucide-react';
import type { AnnotationsByPage, PageMetrics } from '../types/pdf';

interface PageSidebarProps {
  open: boolean;
  fileName: string;
  pdfDoc: PDFDocumentProxy | null;
  pages: PageMetrics[];
  currentPage: number;
  annotations: AnnotationsByPage;
  onSelectPage: (page: number) => void;
  onCloseMobile: () => void;
}

interface ThumbnailItemProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  baseWidth: number;
  baseHeight: number;
  isActive: boolean;
  annotationCount: number;
  onSelect: (pageNumber: number) => void;
}

function PageThumbnailItem({
  pdfDoc,
  pageNumber,
  baseWidth,
  baseHeight,
  isActive,
  annotationCount,
  onSelect,
}: ThumbnailItemProps) {
  const itemRef = useRef<HTMLButtonElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [inView, setInView] = useState(pageNumber <= 6);
  const [rendered, setRendered] = useState(false);

  const thumbW = 62;
  const thumbH = Math.max(40, Math.round((thumbW * baseHeight) / Math.max(1, baseWidth)));

  useEffect(() => {
    const el = itemRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '140px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!inView || rendered) return;
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    const renderThumb = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const canvas = canvasRef.current;
        if (!canvas) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const targetScale = (thumbW / baseWidth) * dpr;
        const viewport = page.getViewport({ scale: targetScale });

        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));

        renderTask = page.render({ canvas, viewport });
        await renderTask.promise;
        if (!cancelled) setRendered(true);
      } catch {
        // Ignorar cancelaciones al cambiar archivo
      }
    };

    renderThumb();
    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {
        // Ignorar
      }
    };
  }, [pdfDoc, pageNumber, baseWidth, inView, rendered]);

  return (
    <button
      ref={itemRef}
      type="button"
      onClick={() => onSelect(pageNumber)}
      className={`group relative flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition ${
        isActive
          ? 'surface-pill-active text-neutral-900 dark:text-white'
          : 'text-neutral-600 hover:bg-black/[0.04] dark:text-neutral-400 dark:hover:bg-white/[0.04]'
      }`}
    >
      {/* Indicador lateral verde manzana en página activa */}
      {isActive && (
        <span className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-[#68C934]" />
      )}

      {/* Miniatura real de la hoja */}
      <div
        className={`relative shrink-0 overflow-hidden rounded-md bg-white shadow-sm ring-1 transition ${
          isActive
            ? 'ring-[#68C934]/70'
            : 'ring-black/10 group-hover:ring-black/20 dark:ring-white/10'
        }`}
        style={{ width: `${thumbW}px`, height: `${thumbH}px` }}
      >
        <canvas ref={canvasRef} className="block h-full w-full" />
        {!rendered && (
          <div className="absolute inset-0 flex items-center justify-center bg-neutral-100 text-[10px] font-medium text-neutral-400">
            {pageNumber}
          </div>
        )}
      </div>

      {/* Etiqueta + contador de anotaciones */}
      <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-medium leading-tight">
            Página {pageNumber}
          </p>
          <p className="mt-0.5 text-[11px] text-neutral-400 dark:text-neutral-500">
            {Math.round(baseWidth)} × {Math.round(baseHeight)} pt
          </p>
        </div>

        <span
          className={`inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold ${
            annotationCount > 0
              ? 'bg-[#68C934]/20 text-[#2E6E0B] dark:bg-[#68C934]/25 dark:text-[#8BE65A]'
              : 'bg-black/[0.06] text-neutral-500 dark:bg-white/[0.08] dark:text-neutral-400'
          }`}
          title={
            annotationCount > 0
              ? `${annotationCount} anotación(es) en esta página`
              : 'Sin anotaciones'
          }
        >
          {annotationCount > 0 ? annotationCount : pageNumber}
        </span>
      </div>
    </button>
  );
}

export function PageSidebar({
  open,
  fileName,
  pdfDoc,
  pages,
  currentPage,
  annotations,
  onSelectPage,
  onCloseMobile,
}: PageSidebarProps) {
  const [query, setQuery] = useState('');

  if (!open) return null;

  const trimmed = query.trim();
  const filteredPages = trimmed
    ? pages.filter((p) => String(p.pageNumber).includes(trimmed))
    : pages;

  const totalAnnotations = Object.values(annotations).reduce(
    (sum, list) => sum + list.length,
    0
  );

  return (
    <>
      {/* Backdrop en pantallas pequeñas */}
      <div
        className="fixed inset-0 z-30 bg-black/30 backdrop-blur-[2px] md:hidden"
        onClick={onCloseMobile}
      />

      <aside
        aria-label="Páginas del documento"
        className="fixed inset-y-2 left-2 z-40 flex w-[256px] shrink-0 flex-col rounded-[18px] border border-white/60 bg-[#E1E3E5]/95 p-3 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-[#191B1F]/95 md:static md:inset-auto md:z-auto md:w-[248px] md:rounded-none md:border-y-0 md:border-l-0 md:border-r md:border-black/[0.08] md:bg-transparent md:shadow-none md:backdrop-blur-none md:dark:border-white/[0.07] md:dark:bg-transparent"
      >
        {/* Cabecera estilo referencia */}
        <div className="mb-3 flex items-center justify-between gap-2 px-1">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1C1D1F] text-[#68C934] shadow-sm">
              <FileText className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold text-neutral-900 dark:text-neutral-100">
                {fileName}
              </p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {pages.length} pág. · {totalAnnotations} anot.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-neutral-500 hover:bg-black/5 md:hidden dark:text-neutral-400 dark:hover:bg-white/10"
            aria-label="Cerrar panel de páginas"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Buscador rápido de página */}
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            inputMode="numeric"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ir a página..."
            aria-label="Filtrar páginas por número"
            className="h-8 w-full rounded-xl border border-black/10 bg-black/[0.04] pl-8 pr-7 text-xs text-neutral-800 placeholder-neutral-400 outline-none transition focus:border-[#68C934] focus:bg-white/70 dark:border-white/10 dark:bg-white/[0.05] dark:text-neutral-100 dark:placeholder-neutral-500 dark:focus:bg-white/[0.08]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700"
              aria-label="Limpiar búsqueda"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {/* Encabezado de sección */}
        <div className="mb-2 flex items-center justify-between px-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Páginas
          </span>
          <span className="rounded-full bg-black/[0.06] px-2 py-0.5 text-[10px] font-semibold text-neutral-600 dark:bg-white/[0.08] dark:text-neutral-300">
            {filteredPages.length}
          </span>
        </div>

        {/* Lista de miniaturas */}
        <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
          {pdfDoc &&
            filteredPages.map((page) => (
              <PageThumbnailItem
                key={`${pdfDoc.fingerprints?.[0] ?? 'doc'}-thumb-${page.pageNumber}`}
                pdfDoc={pdfDoc}
                pageNumber={page.pageNumber}
                baseWidth={page.baseWidth}
                baseHeight={page.baseHeight}
                isActive={currentPage === page.pageNumber}
                annotationCount={(annotations[page.pageNumber] ?? []).length}
                onSelect={(num) => {
                  onSelectPage(num);
                  if (window.innerWidth < 768) {
                    onCloseMobile();
                  }
                }}
              />
            ))}

          {filteredPages.length === 0 && (
            <p className="py-6 text-center text-xs text-neutral-400">
              No hay página "{query}"
            </p>
          )}
        </div>
      </aside>
    </>
  );
}
