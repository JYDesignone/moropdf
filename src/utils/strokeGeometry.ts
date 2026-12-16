import { getStroke } from 'perfect-freehand';
import type {
  PageAnnotation,
  ShapeAnnotation,
  StrokeAnnotation,
  TextAnnotation,
} from '../types/pdf';
import { isPointOnShape } from './shapeGeometry';

const average = (a: number, b: number) => (a + b) / 2;

/**
 * Calcula los vértices del contorno poligonal de un trazo en el sistema de
 * coordenadas de la página (0..pageWidth, 0..pageHeight).
 */
export function getStrokeOutlinePoints(
  stroke: StrokeAnnotation,
  pageWidth: number,
  pageHeight: number
): number[][] {
  if (stroke.points.length === 0) return [];

  const scaledPoints: [number, number, number][] = stroke.points.map((pt) => [
    pt.x * pageWidth,
    pt.y * pageHeight,
    pt.pressure,
  ]);

  if (scaledPoints.length === 1) {
    const [x, y, p] = scaledPoints[0];
    scaledPoints.push([x + 0.01, y + 0.01, p]);
  }

  const hasRealPressure = stroke.points.some(
    (pt) => pt.pressure > 0 && Math.abs(pt.pressure - 0.5) > 0.03
  );

  if (stroke.tool === 'highlighter') {
    return getStroke(scaledPoints, {
      size: stroke.size,
      thinning: 0,
      smoothing: 0.6,
      streamline: 0.6,
      simulatePressure: false,
      start: { cap: true, taper: 0 },
      end: { cap: true, taper: 0 },
      last: true,
    });
  }

  return getStroke(scaledPoints, {
    size: stroke.size,
    thinning: 0.45,
    smoothing: 0.55,
    streamline: 0.5,
    simulatePressure: !hasRealPressure,
    start: { cap: true, taper: 0 },
    end: { cap: true, taper: 0 },
    last: true,
  });
}

/**
 * Convierte un arreglo de vértices de contorno en un string `d` de SVG suave
 * usando únicamente comandos M, Q y Z (totalmente compatible con SVG nativo y pdf-lib).
 */
export function getSvgPathFromOutline(outline: number[][]): string {
  const len = outline.length;
  if (len === 0) return '';
  if (len < 3) {
    const [x, y] = outline[0];
    return `M ${x.toFixed(2)} ${y.toFixed(2)} Z`;
  }

  const firstMidX = average(outline[0][0], outline[1][0]);
  const firstMidY = average(outline[0][1], outline[1][1]);
  const parts: string[] = [
    `M ${firstMidX.toFixed(2)} ${firstMidY.toFixed(2)}`,
  ];

  for (let i = 1; i <= len; i++) {
    const curr = outline[i % len];
    const next = outline[(i + 1) % len];
    const midX = average(curr[0], next[0]);
    const midY = average(curr[1], next[1]);
    parts.push(
      `Q ${curr[0].toFixed(2)} ${curr[1].toFixed(2)} ${midX.toFixed(2)} ${midY.toFixed(2)}`
    );
  }

  parts.push('Z');
  return parts.join(' ');
}

function distToSegmentSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    const ox = px - ax;
    const oy = py - ay;
    return ox * ox + oy * oy;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  const rx = px - projX;
  const ry = py - projY;
  return rx * rx + ry * ry;
}

export function isPointNearStroke(
  nx: number,
  ny: number,
  stroke: StrokeAnnotation,
  pageWidth: number,
  pageHeight: number,
  eraserRadiusPt: number
): boolean {
  if (stroke.points.length === 0) return false;

  const px = nx * pageWidth;
  const py = ny * pageHeight;
  const threshold = eraserRadiusPt + stroke.size / 2;
  const thresholdSq = threshold * threshold;

  if (stroke.points.length === 1) {
    const ax = stroke.points[0].x * pageWidth;
    const ay = stroke.points[0].y * pageHeight;
    const dx = px - ax;
    const dy = py - ay;
    return dx * dx + dy * dy <= thresholdSq;
  }

  for (let i = 0; i < stroke.points.length - 1; i++) {
    const p1 = stroke.points[i];
    const p2 = stroke.points[i + 1];
    const dSq = distToSegmentSq(
      px,
      py,
      p1.x * pageWidth,
      p1.y * pageHeight,
      p2.x * pageWidth,
      p2.y * pageHeight
    );
    if (dSq <= thresholdSq) {
      return true;
    }
  }

  return false;
}

export function isPointNearShape(
  nx: number,
  ny: number,
  shape: ShapeAnnotation,
  pageWidth: number,
  pageHeight: number,
  eraserRadiusPt: number
): boolean {
  return isPointOnShape(nx, ny, shape, pageWidth, pageHeight, eraserRadiusPt);
}

export function isPointNearText(
  nx: number,
  ny: number,
  textAnn: TextAnnotation,
  pageWidth: number,
  pageHeight: number,
  eraserRadiusPt: number
): boolean {
  const px = nx * pageWidth;
  const py = ny * pageHeight;
  const tx = textAnn.x * pageWidth;
  const ty = textAnn.y * pageHeight;
  const lines = textAnn.text.split('\n');
  const maxLen = lines.reduce((m, l) => Math.max(m, l.length), 1);
  const estWidth = Math.max(36, maxLen * textAnn.fontSize * 0.58 + 12);
  const estHeight = Math.max(20, lines.length * textAnn.fontSize * 1.3 + 8);

  return (
    px >= tx - eraserRadiusPt &&
    px <= tx + estWidth + eraserRadiusPt &&
    py >= ty - eraserRadiusPt &&
    py <= ty + estHeight + eraserRadiusPt
  );
}

export function isPointNearAnnotation(
  nx: number,
  ny: number,
  ann: PageAnnotation,
  pageWidth: number,
  pageHeight: number,
  eraserRadiusPt: number
): boolean {
  switch (ann.kind) {
    case 'stroke':
      return isPointNearStroke(nx, ny, ann, pageWidth, pageHeight, eraserRadiusPt);
    case 'shape':
      return isPointNearShape(nx, ny, ann, pageWidth, pageHeight, eraserRadiusPt);
    case 'text':
      return isPointNearText(nx, ny, ann, pageWidth, pageHeight, eraserRadiusPt);
  }
}
