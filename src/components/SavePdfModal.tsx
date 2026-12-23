import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Download,
  Folder,
  FolderOpen,
  X,
} from 'lucide-react';
import type { AnnotationsByPage, DocumentKind } from '../types/pdf';
import {
  pickSaveDirectory,
  supportsDirectoryPicker,
  supportsSaveFilePicker,
} from '../utils/fileSystem';
import { buildEditedFilename } from '../utils/pdfExport';

type PageSelectionMode = 'all' | 'current' | 'custom';

interface SavePdfModalProps {
  open: boolean;
  documentKind: DocumentKind;
  originalFileName: string;
  totalPages: number;
  currentPage: number;
  annotations: AnnotationsByPage;
  savedDirectory: FileSystemDirectoryHandle | null;
  isExporting: boolean;
  onChangeSavedDirectory: (dir: FileSystemDirectoryHandle | null) => void;
  onClose: () => void;
  onConfirmSave: (options: {
    fileName: string;
    selectedPages: number[];
    destination: 'picker' | 'directory' | 'download';
  }) => void;
}

function parsePageRangeString(input: string, totalPages: number): number[] {
  const result: number[] = [];
  const seen = new Set<number>();
  const tokens = input.split(/[,;\s]+/).filter(Boolean);

  for (const token of tokens) {
    const rangeMatch = token.match(/^(\d+)-(\d+)$/);
    if (rangeMatch) {
      const start = Math.max(1, Math.min(totalPages, Number(rangeMatch[1])));
      const end = Math.max(1, Math.min(totalPages, Number(rangeMatch[2])));
      const step = start <= end ? 1 : -1;
      for (let p = start; step > 0 ? p <= end : p >= end; p += step) {
        if (!seen.has(p)) {
          seen.add(p);
          result.push(p);
        }
      }
      continue;
    }

    const single = Number.parseInt(token, 10);
    if (!Number.isNaN(single) && single >= 1 && single <= totalPages && !seen.has(single)) {
      seen.add(single);
      result.push(single);
    }
  }
  return result;
}

function formatPageSet(pages: Set<number>): string {
  const sorted = Array.from(pages).sort((a, b) => a - b);
  if (sorted.length === 0) return '';
  const parts: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      parts.push(start === prev ? `${start}` : `${start}-${prev}`);
      start = sorted[i];
      prev = sorted[i];
    }
  }
  parts.push(start === prev ? `${start}` : `${start}-${prev}`);
  return parts.join(', ');
}

export function SavePdfModal({
  open,
  documentKind,
  originalFileName,
  totalPages,
  currentPage,
  annotations,
  savedDirectory,
  isExporting,
  onChangeSavedDirectory,
  onClose,
  onConfirmSave,
}: SavePdfModalProps) {
  const [fileName, setFileName] = useState(() => buildEditedFilename(originalFileName));
  const [mode, setMode] = useState<PageSelectionMode>('all');
  const [customSet, setCustomSet] = useState<Set<number>>(
    () => new Set(Array.from({ length: totalPages }, (_, i) => i + 1))
  );
  const [rangeText, setRangeText] = useState(() =>
    totalPages > 1 ? `1-${totalPages}` : '1'
  );
  const [destination, setDestination] = useState<'picker' | 'directory' | 'download'>(() => {
    if (savedDirectory) return 'directory';
    if (supportsSaveFilePicker()) return 'picker';
    return 'download';
  });

  useEffect(() => {
    if (!open) return;
    setFileName(buildEditedFilename(originalFileName));
    setMode('all');
    const full = new Set(Array.from({ length: totalPages }, (_, i) => i + 1));
    setCustomSet(full);
    setRangeText(totalPages > 1 ? `1-${totalPages}` : '1');
    setDestination(
      savedDirectory ? 'directory' : supportsSaveFilePicker() ? 'picker' : 'download'
    );
  }, [open, originalFileName, totalPages, savedDirectory]);

  const selectedPages = useMemo(() => {
    if (mode === 'all') {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    if (mode === 'current') {
      return [currentPage];
    }
    return Array.from(customSet).sort((a, b) => a - b);
  }, [mode, totalPages, currentPage, customSet]);

  if (!open) return null;

  const canPickFile = supportsSaveFilePicker();
  const canPickFolder = supportsDirectoryPicker();

  const togglePageInCustom = (pageNum: number) => {
    const next = new Set(customSet);
    if (next.has(pageNum)) {
      next.delete(pageNum);
    } else {
      next.add(pageNum);
    }
    setCustomSet(next);
    setRangeText(formatPageSet(next));
  };

  const handleRangeInputChange = (val: string) => {
    setRangeText(val);
    const parsed = parsePageRangeString(val, totalPages);
    setCustomSet(new Set(parsed));
  };

  const handleSelectFolder = async () => {
    try {
      const dir = await pickSaveDirectory();
      if (dir) {
        onChangeSavedDirectory(dir);
        setDestination('directory');
      }
    } catch (err) {
      console.error('Error al elegir carpeta:', err);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="save-modal-title"
        className="surface-shell w-full max-w-lg overflow-hidden rounded-[22px] p-5 text-neutral-900 dark:text-neutral-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 id="save-modal-title" className="text-base font-semibold">
              {documentKind === 'web'
                ? 'Exportar anotaciones a PDF'
                : documentKind === 'image'
                  ? 'Guardar imagen anotada como PDF'
                  : 'Guardar documento PDF'}
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {documentKind === 'web'
                ? 'Por seguridad del navegador, solo se exportan tus trazos, figuras y textos sobre fondo blanco.'
                : documentKind === 'image'
                  ? 'Se generará un PDF con la imagen y todas tus anotaciones vectoriales encima.'
                  : 'Elige qué páginas incluir y la ubicación donde deseas guardarlo.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl text-neutral-500 transition hover:bg-black/5 dark:text-neutral-400 dark:hover:bg-white/10"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Nombre del archivo */}
          <div>
            <label
              htmlFor="pdf-output-name"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400"
            >
              Nombre del archivo
            </label>
            <input
              id="pdf-output-name"
              type="text"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              className="h-9 w-full rounded-xl border border-black/10 bg-white/75 px-3 text-sm font-medium text-neutral-900 outline-none focus:border-[#68C934] dark:border-white/10 dark:bg-white/[0.06] dark:text-neutral-100"
            />
          </div>

          {/* Selección de páginas (solo para PDF) */}
          {documentKind === 'pdf' && (
          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Páginas a guardar ({selectedPages.length} de {totalPages})
            </span>

            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-black/[0.08] bg-black/[0.04] p-1 dark:border-white/10 dark:bg-white/[0.04]">
              <button
                type="button"
                onClick={() => setMode('all')}
                className={`rounded-lg py-1.5 text-xs font-medium transition ${
                  mode === 'all'
                    ? 'surface-pill-active text-neutral-900 dark:text-white'
                    : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                Todas (1–{totalPages})
              </button>
              <button
                type="button"
                onClick={() => setMode('current')}
                className={`rounded-lg py-1.5 text-xs font-medium transition ${
                  mode === 'current'
                    ? 'surface-pill-active text-neutral-900 dark:text-white'
                    : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                Actual ({currentPage})
              </button>
              <button
                type="button"
                onClick={() => setMode('custom')}
                className={`rounded-lg py-1.5 text-xs font-medium transition ${
                  mode === 'custom'
                    ? 'surface-pill-active text-neutral-900 dark:text-white'
                    : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                Elegir páginas
              </button>
            </div>

            {mode === 'custom' && (
              <div className="mt-2.5 rounded-xl border border-black/[0.08] bg-white/55 p-3 dark:border-white/10 dark:bg-white/[0.03]">
                <div className="mb-2.5 flex items-center gap-2">
                  <input
                    type="text"
                    value={rangeText}
                    onChange={(e) => handleRangeInputChange(e.target.value)}
                    placeholder="Ej: 1, 3-5"
                    aria-label="Rango de páginas"
                    className="h-8 flex-1 rounded-lg border border-black/10 bg-white/80 px-2.5 text-xs outline-none focus:border-[#68C934] dark:border-white/10 dark:bg-black/30 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const all = new Set(Array.from({ length: totalPages }, (_, i) => i + 1));
                      setCustomSet(all);
                      setRangeText(totalPages > 1 ? `1-${totalPages}` : '1');
                    }}
                    className="rounded-lg bg-black/[0.06] px-2 py-1 text-[11px] font-medium hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15"
                  >
                    Todas
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomSet(new Set());
                      setRangeText('');
                    }}
                    className="rounded-lg bg-black/[0.06] px-2 py-1 text-[11px] font-medium hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15"
                  >
                    Ninguna
                  </button>
                </div>

                <div className="grid max-h-36 grid-cols-6 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-8">
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => {
                    const checked = customSet.has(pageNum);
                    const hasAnns = (annotations[pageNum]?.length ?? 0) > 0;
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => togglePageInCustom(pageNum)}
                        className={`relative flex h-8 items-center justify-center rounded-lg border text-xs font-semibold transition ${
                          checked
                            ? 'border-[#57B825] bg-[#68C934] text-[#0C1F04] shadow-xs'
                            : 'border-black/10 bg-white/60 text-neutral-600 hover:bg-white dark:border-white/10 dark:bg-white/[0.05] dark:text-neutral-300'
                        }`}
                        title={
                          hasAnns
                            ? `Página ${pageNum} (tiene anotaciones)`
                            : `Página ${pageNum}`
                        }
                      >
                        <span>{pageNum}</span>
                        {hasAnns && (
                          <span
                            className={`absolute right-1 top-1 h-1.5 w-1.5 rounded-full ${
                              checked ? 'bg-[#0C1F04]' : 'bg-[#68C934]'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          )}

          {/* Carpeta de destino */}
          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Carpeta de destino
            </span>

            {canPickFile || canPickFolder ? (
              <div className="space-y-1.5">
                {canPickFile && (
                  <button
                    type="button"
                    onClick={() => setDestination('picker')}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                      destination === 'picker'
                        ? 'border-[#68C934] bg-[#68C934]/12 text-neutral-900 dark:text-white'
                        : 'border-black/10 bg-white/50 text-neutral-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-neutral-300'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <FolderOpen className="h-4 w-4 text-[#54AD24] dark:text-[#68C934]" />
                      Elegir carpeta y nombre al guardar (Explorador / Finder)
                    </span>
                    {destination === 'picker' && <Check className="h-4 w-4 text-[#54AD24]" />}
                  </button>
                )}

                {canPickFolder && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        savedDirectory ? setDestination('directory') : handleSelectFolder()
                      }
                      className={`flex flex-1 items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                        destination === 'directory' && savedDirectory
                          ? 'border-[#68C934] bg-[#68C934]/12 text-neutral-900 dark:text-white'
                          : 'border-black/10 bg-white/50 text-neutral-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-neutral-300'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2 font-medium">
                        <Folder className="h-4 w-4 shrink-0 text-[#54AD24] dark:text-[#68C934]" />
                        <span className="truncate">
                          {savedDirectory
                            ? `Carpeta seleccionada: ${savedDirectory.name}`
                            : 'Seleccionar una carpeta fija...'}
                        </span>
                      </span>
                      {destination === 'directory' && savedDirectory && (
                        <Check className="h-4 w-4 shrink-0 text-[#54AD24]" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleSelectFolder}
                      className="h-9 shrink-0 rounded-xl border border-black/10 bg-white/70 px-2.5 text-xs font-medium text-neutral-700 hover:bg-white dark:border-white/10 dark:bg-white/[0.07] dark:text-neutral-200"
                    >
                      {savedDirectory ? 'Cambiar' : 'Elegir'}
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setDestination('download')}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                    destination === 'download'
                      ? 'border-[#68C934] bg-[#68C934]/12 text-neutral-900 dark:text-white'
                      : 'border-black/10 bg-white/50 text-neutral-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-neutral-300'
                  }`}
                >
                  <span className="flex items-center gap-2 font-medium">
                    <Download className="h-4 w-4 text-neutral-500" />
                    Descarga directa (carpeta Descargas predeterminada)
                  </span>
                  {destination === 'download' && <Check className="h-4 w-4 text-[#54AD24]" />}
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-black/10 bg-white/50 px-3 py-2.5 text-xs text-neutral-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-neutral-300">
                Tu navegador guardará el PDF en tu carpeta de <strong>Descargas</strong> (o te preguntará dónde guardarlo si tienes activa esa opción en ajustes del navegador).
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="mt-5 flex items-center justify-end gap-2 border-t border-black/[0.07] pt-4 dark:border-white/[0.08]">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-xl border border-black/10 bg-black/[0.04] px-4 text-xs font-medium text-neutral-700 hover:bg-black/[0.08] dark:border-white/10 dark:bg-white/[0.06] dark:text-neutral-300"
          >
            Cancelar
          </button>

          <button
            type="button"
            disabled={isExporting || selectedPages.length === 0}
            onClick={() =>
              onConfirmSave({
                fileName: fileName.trim() || buildEditedFilename(originalFileName),
                selectedPages,
                destination,
              })
            }
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#68C934] px-4 text-xs font-semibold text-[#0C1F04] shadow-[0_6px_14px_-4px_rgba(104,201,52,0.55)] transition hover:bg-[#57B825] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>
              {isExporting
                ? 'Exportando...'
                : `Guardar (${selectedPages.length} ${selectedPages.length === 1 ? 'página' : 'páginas'})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
