import type { NormalizedRect, PageAnnotation } from '../types/pdf';
import { getShapeVertices } from './shapeGeometry';
import { getStrokeOutlinePoints, getSvgPathFromOutline } from './strokeGeometry';

export interface CaptureResult {
  blob: Blob;
  bytes: Uint8Array;
  dataUrl: string;
  pixelWidth: number;
  pixelHeight: number;
  pageNumber: number;
}

/**
 * Recorta una región de una página PDF renderizada y compone encima los trazos,
 * figuras y textos vectoriales dentro de una imagen PNG nítida.
 */
export async function capturePageRegionToPng(
  sourceCanvas: HTMLCanvasElement,
  rectNorm: NormalizedRect,
  baseWidth: number,
  baseHeight: number,
  annotations: PageAnnotation[],
  pageNumber: number
): Promise<CaptureResult> {
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;

  const sx = Math.max(0, Math.floor(rectNorm.x * srcW));
  const sy = Math.max(0, Math.floor(rectNorm.y * srcH));
  const sw = Math.max(4, Math.min(srcW - sx, Math.ceil(rectNorm.width * srcW)));
  const sh = Math.max(4, Math.min(srcH - sy, Math.ceil(rectNorm.height * srcH)));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = sw;
  outCanvas.height = sh;

  const ctx = outCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el contexto de captura.');
  }

  // Fondo blanco base + recorte de la página PDF
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sw, sh);
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

  // Escala de coordenadas base (puntos PDF) a píxeles reales del canvas fuente
  const scaleX = srcW / baseWidth;
  const scaleY = srcH / baseHeight;

  ctx.save();
  ctx.translate(-sx, -sy);
  ctx.scale(scaleX, scaleY);

  for (const ann of annotations) {
    if (ann.kind === 'stroke') {
      const outline = getStrokeOutlinePoints(ann, baseWidth, baseHeight);
      const d = getSvgPathFromOutline(outline);
      if (!d) continue;
      ctx.save();
      ctx.fillStyle = ann.color;
      ctx.globalAlpha = ann.opacity;
      if (ann.tool === 'highlighter') {
        ctx.globalCompositeOperation = 'multiply';
      }
      ctx.fill(new Path2D(d));
      ctx.restore();
      continue;
    }

    if (ann.kind === 'shape') {
      const x = ann.x * baseWidth;
      const y = ann.y * baseHeight;
      const w = ann.width * baseWidth;
      const h = ann.height * baseHeight;

      ctx.save();
      ctx.beginPath();
      if (ann.shapeType === 'circle') {
        ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      } else if (ann.shapeType === 'triangle' || ann.shapeType === 'polygon') {
        const verts = getShapeVertices(ann, baseWidth, baseHeight);
        if (verts.length >= 3) {
          ctx.moveTo(verts[0][0], verts[0][1]);
          for (let i = 1; i < verts.length; i++) {
            ctx.lineTo(verts[i][0], verts[i][1]);
          }
          ctx.closePath();
        }
      } else {
        ctx.rect(x, y, w, h);
      }

      if (ann.fillColor) {
        ctx.save();
        ctx.fillStyle = ann.fillColor;
        ctx.globalAlpha = ann.fillOpacity;
        ctx.fill();
        ctx.restore();
      }

      if (ann.strokeWidth > 0) {
        ctx.strokeStyle = ann.strokeColor;
        ctx.lineWidth = ann.strokeWidth;
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
      ctx.restore();
      continue;
    }

    if (ann.kind === 'text') {
      const x = ann.x * baseWidth;
      const y = ann.y * baseHeight;
      const lines = ann.text.split('\n');
      const lineHeight = ann.fontSize * 1.28;
      const padX = 6;
      const padY = 4;

      ctx.save();
      ctx.font = `${ann.bold ? '700' : '400'} ${ann.fontSize}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.textBaseline = 'top';

      if (ann.backgroundColor) {
        const maxW = lines.reduce(
          (m, l) => Math.max(m, ctx.measureText(l || ' ').width),
          16
        );
        ctx.fillStyle = ann.backgroundColor;
        ctx.globalAlpha = 0.92;
        ctx.beginPath();
        ctx.roundRect(x, y, maxW + padX * 2, lines.length * lineHeight + padY * 2, 4);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      ctx.fillStyle = ann.color;
      lines.forEach((line, idx) => {
        ctx.fillText(
          line,
          x + (ann.backgroundColor ? padX : 2),
          y + (ann.backgroundColor ? padY : 2) + idx * lineHeight
        );
      });
      ctx.restore();
    }
  }

  ctx.restore();

  const blob = await new Promise<Blob>((resolve, reject) => {
    outCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Error al generar imagen PNG'))),
      'image/png'
    );
  });

  const bytes = new Uint8Array(await blob.arrayBuffer());
  const dataUrl = outCanvas.toDataURL('image/png');

  return {
    blob,
    bytes,
    dataUrl,
    pixelWidth: sw,
    pixelHeight: sh,
    pageNumber,
  };
}
