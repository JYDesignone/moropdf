import { useState, type DragEvent } from 'react';
import { FolderOpen, Globe, Keyboard, Sparkles, Upload } from 'lucide-react';

interface EmptyStateProps {
  onOpenFileClick: () => void;
  onOpenUrlClick: () => void;
  onFilesSelected: (files: File[]) => void;
  onLoadSample: () => void;
  onOpenShortcuts: () => void;
  isLoadingSample: boolean;
}

export function EmptyState({
  onOpenFileClick,
  onOpenUrlClick,
  onFilesSelected,
  onLoadSample,
  onOpenShortcuts,
  isLoadingSample,
}: EmptyStateProps) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length > 0) {
      onFilesSelected(files);
    }
  };

  return (
    <div
      className="surface-recessed relative flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-10"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="w-full max-w-xl">
        {/* Cabecera sobria y directa */}
        <div className="mb-6 flex items-end justify-between px-1">
          <div>
            <div className="mb-1.5 inline-flex items-center gap-2 rounded-full border border-black/10 bg-white/60 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-neutral-300">
              <span className="h-2 w-2 rounded-full bg-[#68C934]" />
              Espacio local · 100% privado
            </div>
            <h1 className="text-3xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
              MoroPDF Studio
            </h1>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              Abre varios PDFs, imágenes, archivos HTML o webs compatibles en pestañas.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenShortcuts}
            className="hidden items-center gap-1.5 rounded-xl border border-black/10 bg-white/60 px-3 py-1.5 text-xs font-medium text-neutral-700 transition hover:bg-white/90 sm:inline-flex dark:border-white/10 dark:bg-white/[0.06] dark:text-neutral-200 dark:hover:bg-white/[0.1]"
          >
            <Keyboard className="h-3.5 w-3.5" />
            <span>Atajos</span>
            <span className="keycap !h-4 !min-w-4 !px-1 !text-[10px]">?</span>
          </button>
        </div>

        {/* Bandeja Drop táctil */}
        <div
          className={`surface-pill-active rounded-[22px] p-8 text-center transition-all sm:p-10 ${
            isDragging
              ? 'ring-2 ring-[#68C934] ring-offset-2 ring-offset-[#CFD3D6] dark:ring-offset-[#0E1013]'
              : ''
          }`}
        >
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1C1D1F] text-[#68C934] shadow-md">
            <Upload className="h-5 w-5" />
          </div>

          <p className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            Arrastra uno o varios archivos (PDF, imágenes o HTML)
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            También puedes pegar capturas con <strong>Cmd/Ctrl + V</strong> o abrir una URL web.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onOpenFileClick}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#68C934] px-4 py-2.5 text-sm font-semibold text-[#0C1F04] shadow-[0_8px_18px_-5px_rgba(104,201,52,0.55),inset_0_1px_0_rgba(255,255,255,0.45)] transition hover:bg-[#57B825] active:scale-[0.98]"
            >
              <FolderOpen className="h-4 w-4" />
              Abrir archivos
            </button>

            <button
              type="button"
              onClick={onOpenUrlClick}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-black/10 bg-[#1C1D1F] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-black active:scale-[0.98]"
            >
              <Globe className="h-4 w-4 text-[#68C934]" />
              Página web (URL)
            </button>

            <button
              type="button"
              onClick={onLoadSample}
              disabled={isLoadingSample}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-black/10 bg-black/[0.04] px-4 py-2.5 text-sm font-medium text-neutral-800 transition hover:bg-black/[0.08] active:scale-[0.98] disabled:opacity-60 dark:border-white/10 dark:bg-white/[0.06] dark:text-neutral-200 dark:hover:bg-white/[0.1]"
            >
              <Sparkles className="h-4 w-4 text-[#54AD24] dark:text-[#68C934]" />
              {isLoadingSample ? 'Generando...' : 'PDF de ejemplo'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
