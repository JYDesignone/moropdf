import { useEffect } from 'react';
import type { ToolType } from '../types/pdf';

interface ShortcutHandlers {
  hasDocument: boolean;
  hasModalOpen: boolean;
  onSelectTool: (tool: ToolType) => void;
  onUndo: () => void;
  onRedo: () => void;
  onPrevPage: () => void;
  onNextPage: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitWidth: () => void;
  onToggleFullscreen: () => void;
  onToggleShortcuts: () => void;
  onOpenSaveModal: () => void;
  onDeleteSelected: () => void;
  onEscape: () => void;
  onSpacePanChange: (active: boolean) => void;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export function useKeyboardShortcuts({
  hasDocument,
  hasModalOpen,
  onSelectTool,
  onUndo,
  onRedo,
  onPrevPage,
  onNextPage,
  onZoomIn,
  onZoomOut,
  onFitWidth,
  onToggleFullscreen,
  onToggleShortcuts,
  onOpenSaveModal,
  onDeleteSelected,
  onEscape,
  onSpacePanChange,
}: ShortcutHandlers) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onEscape();
        return;
      }

      if (isTypingTarget(e.target)) return;

      const isMod = e.metaKey || e.ctrlKey;

      if (e.key === '?' && !isMod && !e.altKey) {
        e.preventDefault();
        onToggleShortcuts();
        return;
      }

      if (!hasDocument || hasModalOpen) return;

      if (isMod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        onOpenSaveModal();
        return;
      }

      if (isMod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          onRedo();
        } else {
          onUndo();
        }
        return;
      }

      if (isMod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        onRedo();
        return;
      }

      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        onSpacePanChange(true);
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        onDeleteSelected();
        return;
      }

      if (isMod || e.altKey) return;

      switch (e.key.toLowerCase()) {
        case 'v':
          e.preventDefault();
          onSelectTool('select');
          break;
        case 'h':
          e.preventDefault();
          onSelectTool('hand');
          break;
        case 'p':
          e.preventDefault();
          onSelectTool('pen');
          break;
        case 'm':
          e.preventDefault();
          onSelectTool('highlighter');
          break;
        case 's':
          e.preventDefault();
          onSelectTool('shape');
          break;
        case 't':
          e.preventDefault();
          onSelectTool('text');
          break;
        case 'e':
          e.preventDefault();
          onSelectTool('eraser');
          break;
        case 'l':
          e.preventDefault();
          onSelectTool('laser');
          break;
        case 'c':
          e.preventDefault();
          onSelectTool('capture');
          break;
        case 'f':
          e.preventDefault();
          onToggleFullscreen();
          break;
        case 'arrowleft':
          e.preventDefault();
          onPrevPage();
          break;
        case 'arrowright':
          e.preventDefault();
          onNextPage();
          break;
        case '+':
        case '=':
          e.preventDefault();
          onZoomIn();
          break;
        case '-':
          e.preventDefault();
          onZoomOut();
          break;
        case '0':
          e.preventDefault();
          onFitWidth();
          break;
        default:
          break;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        onSpacePanChange(false);
      }
    };

    const handleBlur = () => {
      onSpacePanChange(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [
    hasDocument,
    hasModalOpen,
    onSelectTool,
    onUndo,
    onRedo,
    onPrevPage,
    onNextPage,
    onZoomIn,
    onZoomOut,
    onFitWidth,
    onToggleFullscreen,
    onToggleShortcuts,
    onOpenSaveModal,
    onDeleteSelected,
    onEscape,
    onSpacePanChange,
  ]);
}
