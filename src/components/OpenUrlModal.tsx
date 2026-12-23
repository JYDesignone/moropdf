import { useEffect, useState, type FormEvent } from 'react';
import { Globe, Info, X } from 'lucide-react';

interface OpenUrlModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmUrl: (url: string) => void;
}

function normalizeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function OpenUrlModal({ open, onClose, onConfirmUrl }: OpenUrlModalProps) {
  const [urlInput, setUrlInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setUrlInput('');
      setError(null);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const normalized = normalizeUrl(urlInput);
    if (!normalized) {
      setError('Ingresa una dirección web válida (por ejemplo: https://ejemplo.com).');
      return;
    }
    onConfirmUrl(normalized);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="open-url-modal-title"
        className="surface-shell w-full max-w-md rounded-[22px] p-5 text-neutral-900 dark:text-neutral-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1C1D1F] text-[#68C934]">
              <Globe className="h-4 w-4" />
            </div>
            <div>
              <h2 id="open-url-modal-title" className="text-base font-semibold">
                Abrir página web
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Anota, resalta y dibuja encima en una nueva pestaña.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl text-neutral-500 hover:bg-black/5 dark:text-neutral-400 dark:hover:bg-white/10"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label
              htmlFor="web-url-input"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400"
            >
              URL de la página web
            </label>
            <input
              id="web-url-input"
              type="text"
              autoFocus
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                setError(null);
              }}
              placeholder="https://example.com"
              className="h-10 w-full rounded-xl border border-black/10 bg-white/80 px-3 text-sm text-neutral-900 outline-none focus:border-[#68C934] dark:border-white/10 dark:bg-white/[0.06] dark:text-white"
            />
            {error && <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-black/[0.08] bg-white/50 p-3 text-[11px] leading-relaxed text-neutral-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-neutral-300">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#54AD24] dark:text-[#68C934]" />
            <span>
              Solo se muestran páginas que permiten incrustarse en <strong>iframe</strong>. Si un sitio aparece en blanco por bloqueo de seguridad, puedes pegar una captura con <strong>Cmd/Ctrl + V</strong> o abrir un archivo <strong>.html</strong> guardado.
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-xl border border-black/10 bg-black/[0.04] px-4 text-xs font-medium text-neutral-700 hover:bg-black/[0.08] dark:border-white/10 dark:bg-white/[0.06] dark:text-neutral-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="h-9 rounded-xl bg-[#68C934] px-4 text-xs font-semibold text-[#0C1F04] shadow-[0_6px_14px_-4px_rgba(104,201,52,0.55)] hover:bg-[#57B825]"
            >
              Abrir en pestaña
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
