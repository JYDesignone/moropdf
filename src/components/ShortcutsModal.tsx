import { Keyboard, X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

interface ShortcutRow {
  label: string;
  keys: string[];
}

const SECTIONS: { title: string; items: ShortcutRow[] }[] = [
  {
    title: 'Herramientas de edición',
    items: [
      { label: 'Seleccionar y editar figuras/texto', keys: ['V'] },
      { label: 'Mano / Desplazar', keys: ['H'] },
      { label: 'Mano temporal (mantener)', keys: ['Espacio'] },
      { label: 'Lápiz vectorial', keys: ['P'] },
      { label: 'Resaltador', keys: ['M'] },
      { label: 'Figuras (cuadro, círculo, triángulo, polígono)', keys: ['S'] },
      { label: 'Agregar texto encima del PDF', keys: ['T'] },
      { label: 'Borrador de anotaciones', keys: ['E'] },
      { label: 'Puntero láser para presentar', keys: ['L'] },
      { label: 'Captura de región en imagen', keys: ['C'] },
    ],
  },
  {
    title: 'Navegación y vista',
    items: [
      { label: 'Página anterior / siguiente', keys: ['←', '→'] },
      { label: 'Acercar / Alejar zoom', keys: ['+', '-'] },
      { label: 'Ajustar página al ancho', keys: ['0'] },
      { label: 'Modo presentación (pantalla completa)', keys: ['F'] },
    ],
  },
  {
    title: 'Historial y archivo',
    items: [
      { label: 'Deshacer última acción', keys: ['Cmd / Ctrl', 'Z'] },
      { label: 'Rehacer acción', keys: ['Cmd / Ctrl', 'Shift', 'Z'] },
      { label: 'Eliminar figura o texto seleccionado', keys: ['Supr'] },
      { label: 'Guardar PDF (elegir páginas y carpeta)', keys: ['Cmd / Ctrl', 'S'] },
      { label: 'Proporción 1:1 al dibujar figura', keys: ['Shift'] },
      { label: 'Confirmar texto al escribir', keys: ['Cmd / Ctrl', 'Enter'] },
      { label: 'Abrir / cerrar esta guía', keys: ['?'] },
    ],
  },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-modal-title"
        className="surface-shell max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-[22px] p-5 text-neutral-900 dark:text-neutral-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1C1D1F] text-[#68C934] shadow-sm">
              <Keyboard className="h-4 w-4" />
            </div>
            <div>
              <h2 id="shortcuts-modal-title" className="text-base font-semibold">
                Atajos de teclado
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Cambia de herramienta rápido mientras presentas en tu laptop.
              </p>
            </div>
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

        <div className="grid gap-4 md:grid-cols-2">
          {SECTIONS.map((section) => (
            <div
              key={section.title}
              className="rounded-2xl border border-black/[0.08] bg-white/55 p-3.5 dark:border-white/10 dark:bg-white/[0.03] md:last:col-span-2"
            >
              <h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                {section.title}
              </h3>
              <div className="space-y-2">
                {section.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="text-neutral-700 dark:text-neutral-200">
                      {item.label}
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      {item.keys.map((k, idx) => (
                        <span key={`${k}-${idx}`} className="keycap">
                          {k}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400">
          <span>Tip: Puedes arrastrar la barra de edición desde su mango izquierdo a cualquier lugar.</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#1C1D1F] px-3 py-1.5 font-medium text-white hover:bg-black"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
