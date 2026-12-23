import {
  Crop,
  FolderOpen,
  Globe,
  Keyboard,
  Maximize2,
  Minimize2,
  Moon,
  PanelLeft,
  Sun,
} from 'lucide-react';
import type { ThemeMode } from '../hooks/useTheme';

interface LeftRailProps {
  hasDocument: boolean;
  sidebarOpen: boolean;
  isCaptureActive: boolean;
  isFullscreen: boolean;
  theme: ThemeMode;
  onToggleSidebar: () => void;
  onOpenFileClick: () => void;
  onOpenUrlClick: () => void;
  onToggleCapture: () => void;
  onOpenShortcuts: () => void;
  onToggleFullscreen: () => void;
  onToggleTheme: () => void;
}

export function LeftRail({
  hasDocument,
  sidebarOpen,
  isCaptureActive,
  isFullscreen,
  theme,
  onToggleSidebar,
  onOpenFileClick,
  onOpenUrlClick,
  onToggleCapture,
  onOpenShortcuts,
  onToggleFullscreen,
  onToggleTheme,
}: LeftRailProps) {
  return (
    <aside
      aria-label="Barra lateral de estudio"
      className="rail-housing hidden w-[60px] shrink-0 flex-col items-center justify-between rounded-[22px] p-1.5 sm:flex"
    >
      {/* Cápsula superior en carbón mate */}
      <div className="rail-capsule flex w-full flex-col items-center gap-1.5 rounded-[16px] p-1.5">
        {/* Emblema MoroPDF con punto verde manzana */}
        <div
          className="relative flex h-9 w-9 items-center justify-center rounded-xl text-white/90"
          title="MoroPDF Studio"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M7 3h7l5 5v12a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 6 20V4.5A1.5 1.5 0 0 1 7.5 3z" />
            <path d="M14 3v5h5" />
            <path d="M9 15.5c2-2 4-1 5.5-2.5 1-1 1.8-2 2.5-3" stroke="#68C934" strokeWidth="2.2" />
          </svg>
          <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#68C934]" />
        </div>

        <div className="h-px w-6 bg-white/10" />

        {/* Toggle panel de páginas */}
        <button
          type="button"
          onClick={onToggleSidebar}
          disabled={!hasDocument}
          className={`relative flex h-9 w-9 items-center justify-center rounded-xl transition active:scale-95 disabled:opacity-35 ${
            hasDocument && sidebarOpen
              ? 'bg-white text-[#17181B] shadow-md'
              : 'text-neutral-400 hover:bg-white/10 hover:text-white'
          }`}
          title="Mostrar u ocultar páginas del PDF"
          aria-label="Panel de páginas"
          aria-pressed={hasDocument && sidebarOpen}
        >
          <PanelLeft className="h-4 w-4" />
          {hasDocument && sidebarOpen && (
            <span className="absolute -right-0.5 top-1.5 h-2 w-2 rounded-full border border-[#17181B] bg-[#68C934]" />
          )}
        </button>

        {/* Abrir archivo */}
        <button
          type="button"
          onClick={onOpenFileClick}
          className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-400 transition hover:bg-white/10 hover:text-white active:scale-95"
          title="Abrir PDF, imagen o HTML"
          aria-label="Abrir archivo"
        >
          <FolderOpen className="h-4 w-4" />
        </button>

        {/* Abrir página web */}
        <button
          type="button"
          onClick={onOpenUrlClick}
          className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-400 transition hover:bg-white/10 hover:text-white active:scale-95"
          title="Abrir página web (URL)"
          aria-label="Abrir página web"
        >
          <Globe className="h-4 w-4" />
        </button>

        {/* Herramienta Captura */}
        <button
          type="button"
          onClick={onToggleCapture}
          disabled={!hasDocument}
          className={`flex h-9 w-9 items-center justify-center rounded-xl transition active:scale-95 disabled:opacity-35 ${
            isCaptureActive
              ? 'bg-[#68C934] text-[#0C1F04] shadow-md shadow-[#68C934]/30'
              : 'text-neutral-400 hover:bg-white/10 hover:text-white'
          }`}
          title="Captura de región en imagen (C)"
          aria-label="Herramienta de captura"
          aria-pressed={isCaptureActive}
        >
          <Crop className="h-4 w-4" />
        </button>

        {/* Atajos de teclado */}
        <button
          type="button"
          onClick={onOpenShortcuts}
          className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-400 transition hover:bg-white/10 hover:text-white active:scale-95"
          title="Consultar atajos de teclado (?)"
          aria-label="Atajos de teclado"
        >
          <Keyboard className="h-4 w-4" />
        </button>

        {/* Pantalla completa */}
        <button
          type="button"
          onClick={onToggleFullscreen}
          disabled={!hasDocument}
          className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-400 transition hover:bg-white/10 hover:text-white active:scale-95 disabled:opacity-35"
          title={isFullscreen ? 'Salir de pantalla completa (F)' : 'Modo presentación (F)'}
          aria-label="Pantalla completa"
        >
          {isFullscreen ? (
            <Minimize2 className="h-4 w-4" />
          ) : (
            <Maximize2 className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Etiqueta vertical estilizada de la referencia */}
      <div className="pointer-events-none select-none py-2">
        <span className="block rotate-180 text-[9px] font-semibold uppercase tracking-[0.26em] text-neutral-500/80 [writing-mode:vertical-rl] dark:text-neutral-500">
          MOROPDF STUDIO
        </span>
      </div>

      {/* Cápsula inferior: Tema Claro / Oscuro */}
      <div className="rail-capsule flex w-full flex-col items-center rounded-[16px] p-1.5">
        <button
          type="button"
          onClick={onToggleTheme}
          className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-300 transition hover:bg-white/10 hover:text-white active:scale-95"
          title={theme === 'dark' ? 'Cambiar a aluminio claro' : 'Cambiar a grafito oscuro'}
          aria-label="Cambiar tema"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>
    </aside>
  );
}
