import { useCallback, useEffect, useRef, type PointerEvent } from 'react';

interface LaserOverlayProps {
  active: boolean;
  width: number;
  height: number;
}

interface LaserPoint {
  x: number;
  y: number;
  time: number;
}

const TRAIL_DURATION_MS = 1100;

export function LaserOverlay({ active, width, height }: LaserOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointsRef = useRef<LaserPoint[]>([]);
  const isDrawingRef = useRef(false);
  const rafRef = useRef<number | null>(null);

  const renderFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      rafRef.current = null;
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      rafRef.current = null;
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.max(1, Math.round(width * dpr));
    const targetH = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const now = performance.now();
    pointsRef.current = pointsRef.current.filter(
      (pt) => now - pt.time < TRAIL_DURATION_MS
    );

    const pts = pointsRef.current;
    if (pts.length > 0) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1];
        const curr = pts[i];
        const age = now - curr.time;
        const life = Math.max(0, 1 - age / TRAIL_DURATION_MS);

        // Halo exterior rojo luminoso
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(curr.x, curr.y);
        ctx.strokeStyle = `rgba(239, 68, 68, ${life * 0.38})`;
        ctx.lineWidth = 10 * life + 2;
        ctx.stroke();

        // Núcleo blanco/brillante del láser
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(curr.x, curr.y);
        ctx.strokeStyle = `rgba(255, 255, 255, ${life * 0.9})`;
        ctx.lineWidth = 3 * life + 1;
        ctx.stroke();
      }

      // Punto focal en la punta cuando el usuario mantiene presionado
      const last = pts[pts.length - 1];
      const lastLife = Math.max(0, 1 - (now - last.time) / TRAIL_DURATION_MS);
      if (isDrawingRef.current || lastLife > 0.75) {
        ctx.beginPath();
        ctx.arc(last.x, last.y, 7, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(239, 68, 68, ${lastLife * 0.45})`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(last.x, last.y, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${lastLife})`;
        ctx.fill();
      }

      rafRef.current = requestAnimationFrame(renderFrame);
    } else {
      rafRef.current = null;
    }
  }, [width, height]);

  const ensureLoop = useCallback(() => {
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(renderFrame);
    }
  }, [renderFrame]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const pushPoint = (e: PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    pointsRef.current.push({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      time: performance.now(),
    });
    ensureLoop();
  };

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
      style={{ width: `${width}px`, height: `${height}px` }}
      onPointerDown={(e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        isDrawingRef.current = true;
        pushPoint(e);
      }}
      onPointerMove={(e) => {
        if (!isDrawingRef.current) return;
        pushPoint(e);
      }}
      onPointerUp={(e) => {
        isDrawingRef.current = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      onPointerCancel={() => {
        isDrawingRef.current = false;
      }}
    />
  );
}
