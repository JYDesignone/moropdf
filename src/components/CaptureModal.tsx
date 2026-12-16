import { useState } from 'react';
import { Check, Copy, Crop, Download, X } from 'lucide-react';
import type { CaptureResult } from '../utils/capturePageRegion';

interface CaptureModalProps {
  capture: CaptureResult | null;
  onClose: () => void;
  onRetake: () => void;
  onSavePng: (capture: CaptureResult) => void;
}

export function CaptureModal({
  capture,
  onClose,
  onRetake,
  onSavePng,
}: CaptureModalProps) {
  const [copied, setCopied] = useState(false);

  if (!capture) return null;

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && 'ClipboardItem' in window) {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': capture.blob }),
        ]);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch (err) {
      console.error('No se pudo copiar al portapapeles:', err);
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
        aria-labelledby="capture-modal-title"
        className="surface-shell w-full max-w-xl overflow-hidden rounded-[22px] p-5 text-neutral-900 dark:text-neutral-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 id="capture-modal-title" className="text-base font-semibold">
              Captura de página {capture.pageNumber}
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {capture.pixelWidth} × {capture.pixelHeight} px · Incluye tus trazos, figuras y textos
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

        <div className="checker-bg flex max-h-[55vh] items-center justify-center overflow-auto rounded-2xl border border-black/10 p-4 dark:border-white/10">
          <img
            src={capture.dataUrl}
            alt={`Captura página ${capture.pageNumber}`}
            className="max-h-[48vh] rounded-lg object-contain shadow-lg"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onRetake}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-black/10 bg-black/[0.04] px-3 text-xs font-medium text-neutral-700 hover:bg-black/[0.08] dark:border-white/10 dark:bg-white/[0.06] dark:text-neutral-200"
          >
            <Crop className="h-3.5 w-3.5" />
            Nueva captura
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-black/10 bg-white/70 px-3.5 text-xs font-medium text-neutral-800 hover:bg-white dark:border-white/10 dark:bg-white/[0.08] dark:text-neutral-100"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#54AD24]" />
                  <span>¡Copiada!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copiar imagen</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onSavePng(capture)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#68C934] px-4 text-xs font-semibold text-[#0C1F04] shadow-[0_6px_14px_-4px_rgba(104,201,52,0.55)] hover:bg-[#57B825]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Guardar PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
