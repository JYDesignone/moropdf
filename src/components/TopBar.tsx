import { useEffect, useState, type FormEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crop,
  Download,
  FolderOpen,
  Keyboard,
  Maximize2,
  Minimize2,
  Moon,
  PanelLeft,
  Scan,
  Sun,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ThemeMode } from '../hooks/useTheme';

interface TopBarProps {
  fileName: string;
  currentPage: number;
  totalPages: number;
  scale: number;
  theme: ThemeMode;
  sidebarOpen: boolean;
  isFullscreen: boolean;
  isCaptureActive: boolean;
  hasUnsavedChanges: boolean;
  onToggleSidebar: () => void;
  onOpenFileClick: () => void;
  onGoToPage: (page: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitWidth: () => void;
  onToggleTheme: () => void;
  onToggleFullscreen: () => void;
  onToggleCapture: () => void;
  onOpenShortcuts: () => void;
  onOpenSaveModal: () => void;
}

export function TopBar({
  fileName,
  currentPage,
  totalPages,
  scale,
  theme,
  sidebarOpen,
  isFullscreen,
  isCaptureActive,
  hasUnsavedChanges,
  onToggleSidebar,
  onOpenFileClick,
  onGoToPage,
  onZoomIn,
  onZoomOut,
  onFitWidth,
  onToggleTheme,
  onToggleFullscreen,
  onToggleCapture,
  onOpenShortcuts,
  onOpenSaveModal,
}: TopBarProps) {
  const [pageInput, setPageInput] = useState(String(currentPage));

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  const handlePageSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(pageInput, 10);
    if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= totalPages) {
      onGoToPage(parsed);
    } else {
      setPageInput(String(currentPage));
    }
  };

  return (
    <header className="z-20 flex h-13 shrink-0 items-center justify-between gap-2 border-b border-black/[0.07] px-3 dark:border-white/[0.07] sm:px-4">
      {/* Izquierda: Toggle móvil de páginas + Nombre archivo */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onToggleSidebar}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition sm:hidden ${
            sidebarOpen
              ? 'border-[#68C934]/50 bg-[#68C934]/15 text-[#2D6B0B] dark:text-[#8BE65A]'
              : 'border-black/10 bg-white/50 text-neutral-700 dark:border-white/10 dark:bg-white/[0.05] dark:text-neutral-200'
          }`}
          title="Ver páginas del PDF"
          aria-label="Ver páginas del PDF"
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onOpenFileClick}
          className="inline-flex min-w-0 max-w-[115px] items-center gap-1.5 rounded-xl border border-black/[0.08] bg-white/55 px-2.5 py-1.5 text-xs font-medium text-neutral-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] transition hover:bg-white/80 dark:border-white/10 dark:bg-white/[0.06] dark:text-neutral-100 dark:shadow-none dark:hover:bg-white/[0.1] lg:max-w-[220px]"
          title={`Cambiar PDF (Actual: ${fileName})`}
        >
          <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#54AD24] dark:text-[#68C934]" />
          <span className="truncate">{fileName}</span>
        </button>
      </div>

      {/* Centro: Paginación + Zoom */}
      <div className="flex items-center gap-1.5">
        <div className="flex items-center rounded-xl border border-black/[0.08] bg-black/[0.04] p-0.5 dark:border-white/10 dark:bg-white/[0.04]">
          <button
            type="button"
            onClick={() => onGoToPage(Math.max(1, currentPage - 1))}
            disabled={currentPage <= 1}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-neutral-700 transition hover:bg-white/80 disabled:opacity-35 dark:text-neutral-300 dark:hover:bg-white/10"
            title="Página anterior (Flecha Izquierda)"
            aria-label="Página anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <form onSubmit={handlePageSubmit} className="flex shrink-0 items-center gap-1 whitespace-nowrap px-1 text-xs">
            <input
              type="text"
              inputMode="numeric"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={() => handlePageSubmit({ preventDefault: () => {} } as FormEvent)}
              aria-label="Número de página"
              className="w-7 rounded bg-transparent text-center font-semibold text-neutral-900 outline-none focus:bg-white focus:ring-1 focus:ring-[#68C934] dark:text-neutral-100 dark:focus:bg-neutral-800"
            />
            <span className="whitespace-nowrap text-neutral-400 dark:text-neutral-500">/ {totalPages || 1}</span>
          </form>

          <button
            type="button"
            onClick={() => onGoToPage(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage >= totalPages}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-neutral-700 transition hover:bg-white/80 disabled:opacity-35 dark:text-neutral-300 dark:hover:bg-white/10"
            title="Página siguiente (Flecha Derecha)"
            aria-label="Página siguiente"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="hidden items-center rounded-xl border border-black/[0.08] bg-black/[0.04] p-0.5 dark:border-white/10 dark:bg-white/[0.04] sm:flex">
          <button
            type="button"
            onClick={onZoomOut}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-neutral-700 transition hover:bg-white/80 dark:text-neutral-300 dark:hover:bg-white/10"
            title="Alejar (-)"
            aria-label="Alejar"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onFitWidth}
            className="min-w-[46px] rounded-lg px-1.5 py-1 text-center text-xs font-semibold text-neutral-800 transition hover:bg-white/80 dark:text-neutral-200 dark:hover:bg-white/10"
            title="Ajustar al ancho (0)"
          >
            {Math.round(scale * 100)}%
          </button>

          <button
            type="button"
            onClick={onZoomIn}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-neutral-700 transition hover:bg-white/80 dark:text-neutral-300 dark:hover:bg-white/10"
            title="Acercar (+)"
            aria-label="Acercar"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onFitWidth}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-neutral-700 transition hover:bg-white/80 dark:text-neutral-300 dark:hover:bg-white/10"
            title="Ajustar al ancho (0)"
            aria-label="Ajustar al ancho"
          >
            <Scan className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Derecha: Acciones rápidas (móvil) + Atajos + Guardar PDF en Verde Manzana */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleCapture}
          className={`flex h-8 w-8 items-center justify-center rounded-xl border transition sm:hidden ${
            isCaptureActive
              ? 'border-[#68C934] bg-[#68C934] text-[#0C1F04]'
              : 'border-black/10 bg-white/50 text-neutral-700 dark:border-white/10 dark:bg-white/[0.05] dark:text-neutral-200'
          }`}
          title="Captura (C)"
          aria-label="Herramienta de captura"
        >
          <Crop className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          className="flex h-8 w-8 items-center justify-center rounded-xl border border-black/10 bg-white/50 text-neutral-700 transition hover:bg-white/80 sm:hidden dark:border-white/10 dark:bg-white/[0.05] dark:text-neutral-200"
          title="Cambiar tema"
          aria-label="Cambiar tema"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={onOpenShortcuts}
          className="hidden h-8 items-center gap-1.5 rounded-xl border border-black/[0.08] bg-white/55 px-2.5 text-xs font-medium text-neutral-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] transition hover:bg-white/85 dark:border-white/10 dark:bg-white/[0.06] dark:text-neutral-200 dark:shadow-none dark:hover:bg-white/[0.1] md:inline-flex"
          title="Consultar atajos de teclado (?)"
        >
          <Keyboard className="h-3.5 w-3.5" />
          <span>Atajos</span>
          <span className="keycap !h-4 !min-w-4 !px-1 !text-[10px]">?</span>
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          className="hidden h-8 w-8 items-center justify-center rounded-xl border border-black/[0.08] bg-white/55 text-neutral-700 transition hover:bg-white/85 sm:flex md:hidden dark:border-white/10 dark:bg-white/[0.06] dark:text-neutral-200"
          title="Pantalla completa (F)"
          aria-label="Pantalla completa"
        >
          {isFullscreen ? (
            <Minimize2 className="h-4 w-4" />
          ) : (
            <Maximize2 className="h-4 w-4" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenSaveModal}
          className="relative inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#68C934] px-3 text-xs font-semibold text-[#0C1F04] shadow-[0_6px_14px_-4px_rgba(104,201,52,0.55),inset_0_1px_0_rgba(255,255,255,0.45)] transition hover:bg-[#57B825] active:scale-[0.98] sm:px-3.5"
          title="Elegir páginas y carpeta para guardar PDF (Cmd/Ctrl + S)"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Guardar PDF</span>
          {hasUnsavedChanges && (
            <span
              className="h-2 w-2 rounded-full bg-[#0C1F04]/75 ring-2 ring-[#68C934]"
              title="Tienes cambios listos para exportar"
            />
          )}
        </button>
      </div>
    </header>
  );
}
