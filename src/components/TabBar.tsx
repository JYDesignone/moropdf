import { useEffect, useRef, useState } from 'react';
import { FileText, Globe, Image, Plus, Sparkles, Upload, X } from 'lucide-react';
import type { DocumentTab } from '../types/pdf';

interface TabBarProps {
  tabs: DocumentTab[];
  activeTabId: string | null;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onOpenFileClick: () => void;
  onOpenUrlClick: () => void;
  onLoadSample: () => void;
}

export function TabBar({
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onOpenFileClick,
  onOpenUrlClick,
  onLoadSample,
}: TabBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  return (
    <div className="relative z-30 flex h-10 shrink-0 items-center gap-1.5 border-b border-black/[0.06] bg-black/[0.025] px-2.5 dark:border-white/[0.06] dark:bg-black/20">
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto no-scrollbar py-1">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const hasChanges =
            tab.annotations !== tab.lastSavedAnnotations &&
            Object.values(tab.annotations).some((list) => list.length > 0);
          const Icon =
            tab.kind === 'web'
              ? Globe
              : tab.kind === 'image'
                ? Image
                : FileText;

          return (
            <div
              key={tab.id}
              onClick={() => onSelectTab(tab.id)}
              role="tab"
              aria-selected={isActive}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectTab(tab.id);
                }
              }}
              className={`group relative flex h-7 max-w-[200px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs transition ${
                isActive
                  ? 'surface-pill-active font-semibold text-neutral-900 dark:text-white'
                  : 'text-neutral-600 hover:bg-black/[0.05] dark:text-neutral-400 dark:hover:bg-white/[0.06]'
              }`}
              title={tab.title}
            >
              {isActive && (
                <span className="absolute bottom-0 left-2 right-2 h-[2px] rounded-full bg-[#68C934]" />
              )}
              <Icon
                className={`h-3.5 w-3.5 shrink-0 ${
                  isActive ? 'text-[#54AD24] dark:text-[#68C934]' : 'opacity-70'
                }`}
              />
              <span className="truncate">{tab.title}</span>
              {hasChanges && (
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#68C934]"
                  title="Cambios sin guardar"
                />
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(tab.id);
                }}
                className="ml-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded text-neutral-400 transition hover:bg-black/10 hover:text-neutral-900 dark:hover:bg-white/15 dark:hover:text-white"
                title={`Cerrar ${tab.title}`}
                aria-label={`Cerrar pestaña ${tab.title}`}
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Botón "+" para abrir nueva pestaña */}
      <div ref={menuRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-black/[0.08] bg-white/60 text-neutral-700 transition hover:bg-white dark:border-white/10 dark:bg-white/[0.06] dark:text-neutral-200 dark:hover:bg-white/[0.12]"
          title="Nueva pestaña (PDF, imagen, HTML o página web)"
          aria-label="Abrir nueva pestaña"
        >
          <Plus className="h-4 w-4" />
        </button>

        {menuOpen && (
          <div className="absolute right-0 top-full z-50 mt-1.5 w-56 rounded-xl border border-white/60 bg-[#E9EBED]/98 p-1.5 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-[#1B1D21]/98">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenFileClick();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-neutral-800 hover:bg-black/[0.06] dark:text-neutral-100 dark:hover:bg-white/[0.08]"
            >
              <Upload className="h-3.5 w-3.5 text-[#54AD24] dark:text-[#68C934]" />
              <span>Abrir PDF, imagen o HTML</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenUrlClick();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-neutral-800 hover:bg-black/[0.06] dark:text-neutral-100 dark:hover:bg-white/[0.08]"
            >
              <Globe className="h-3.5 w-3.5 text-[#54AD24] dark:text-[#68C934]" />
              <span>Abrir página web (URL)</span>
            </button>
            <div className="my-1 h-px bg-black/10 dark:bg-white/10" />
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onLoadSample();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-neutral-700 hover:bg-black/[0.06] dark:text-neutral-300 dark:hover:bg-white/[0.08]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#54AD24] dark:text-[#68C934]" />
              <span>Nuevo PDF de ejemplo</span>
            </button>
            <p className="mt-1 px-2.5 pb-1 text-[10px] text-neutral-500 dark:text-neutral-400">
              Tip: pega cualquier captura con Cmd/Ctrl + V.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
