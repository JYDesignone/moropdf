import { useRef, useState, type PointerEvent } from 'react';
import type { NormalizedRect } from '../types/pdf';

interface CaptureOverlayProps {
  active: boolean;
  pageNumber: number;
  baseWidth: number;
  baseHeight: number;
  onCaptureRegion: (pageNumber: number, rect: NormalizedRect) => void;
}

export function CaptureOverlay({
  active,
  pageNumber,
  baseWidth,
  baseHeight,
  onCaptureRegion,
}: CaptureOverlayProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const selectionRef = useRef<NormalizedRect | null>(null);
  const [selection, setSelection] = useState<NormalizedRect | null>(null);

  if (!active) return null;

  const getNorm = (e: PointerEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const resetSelection = () => {
    pointerIdRef.current = null;
    startRef.current = null;
    selectionRef.current = null;
    setSelection(null);
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerIdRef.current = e.pointerId;
    const pt = getNorm(e);
    startRef.current = pt;
    const initRect = { x: pt.x, y: pt.y, width: 0, height: 0 };
    selectionRef.current = initRect;
    setSelection(initRect);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId || !startRef.current) return;
    const pt = getNorm(e);
    const nextRect = {
      x: Math.min(startRef.current.x, pt.x),
      y: Math.min(startRef.current.y, pt.y),
      width: Math.abs(pt.x - startRef.current.x),
      height: Math.abs(pt.y - startRef.current.y),
    };
    selectionRef.current = nextRect;
    setSelection(nextRect);
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const finalRect = selectionRef.current;
    resetSelection();

    if (
      finalRect &&
      finalRect.width * baseWidth >= 10 &&
      finalRect.height * baseHeight >= 10
    ) {
      onCaptureRegion(pageNumber, finalRect);
    }
  };

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 z-20 cursor-crosshair touch-none select-none bg-black/15"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={resetSelection}
    >
      {!selection && (
        <div className="pointer-events-none absolute left-3 top-3 rounded-lg bg-[#1C1D1F]/85 px-2.5 py-1 text-[11px] font-medium text-white shadow backdrop-blur-sm">
          Arrastra sobre la página para capturar un recorte
        </div>
      )}

      {selection && (
        <div
          className="pointer-events-none absolute border-2 border-[#68C934] bg-[#68C934]/10 shadow-[0_0_0_9999px_rgba(12,14,18,0.45)]"
          style={{
            left: `${selection.x * 100}%`,
            top: `${selection.y * 100}%`,
            width: `${selection.width * 100}%`,
            height: `${selection.height * 100}%`,
          }}
        >
          <span className="absolute -top-6 left-0 whitespace-nowrap rounded bg-[#1C1D1F] px-1.5 py-0.5 text-[10px] font-semibold text-[#68C934] shadow">
            {Math.round(selection.width * baseWidth)} × {Math.round(selection.height * baseHeight)} pt
          </span>
        </div>
      )}
    </div>
  );
}
