import type { ShapeAnnotation } from '../types/pdf';

/**
 * Calcula los vértices en coordenadas de página [0..pageWidth, 0..pageHeight]
 * para cualquier figura soportada (rect, square, circle, triangle, polygon).
 */
export function getShapeVertices(
  shape: ShapeAnnotation,
  pageWidth: number,
  pageHeight: number
): [number, number][] {
  const sx = shape.x * pageWidth;
  const sy = shape.y * pageHeight;
  const sw = shape.width * pageWidth;
  const sh = shape.height * pageHeight;

  switch (shape.shapeType) {
    case 'triangle':
      return [
        [sx + sw / 2, sy],
        [sx + sw, sy + sh],
        [sx, sy + sh],
      ];

    case 'polygon': {
      const sides = Math.max(3, Math.min(12, shape.polygonSides ?? 6));
      const cx = sx + sw / 2;
      const cy = sy + sh / 2;
      const rx = sw / 2;
      const ry = sh / 2;
      const verts: [number, number][] = [];
      for (let i = 0; i < sides; i++) {
        const theta = -Math.PI / 2 + (i / sides) * Math.PI * 2;
        verts.push([cx + rx * Math.cos(theta), cy + ry * Math.sin(theta)]);
      }
      return verts;
    }

    case 'circle': {
      const cx = sx + sw / 2;
      const cy = sy + sh / 2;
      const rx = sw / 2;
      const ry = sh / 2;
      const steps = 48;
      const verts: [number, number][] = [];
      for (let i = 0; i < steps; i++) {
        const theta = (i / steps) * Math.PI * 2;
        verts.push([cx + rx * Math.cos(theta), cy + ry * Math.sin(theta)]);
      }
      return verts;
    }

    case 'square':
    case 'rect':
    default:
      return [
        [sx, sy],
        [sx + sw, sy],
        [sx + sw, sy + sh],
        [sx, sy + sh],
      ];
  }
}

export function pointInPolygon(
  px: number,
  py: number,
  vertices: [number, number][]
): boolean {
  let inside = false;
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    const [xi, yi] = vertices[i];
    const [xj, yj] = vertices[j];
    const intersect =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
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

/**
 * Hit-testing exacto para todas las figuras (con o sin relleno / borde).
 */
export function isPointOnShape(
  nx: number,
  ny: number,
  shape: ShapeAnnotation,
  pageWidth: number,
  pageHeight: number,
  tolerancePt: number
): boolean {
  const px = nx * pageWidth;
  const py = ny * pageHeight;
  const tol = tolerancePt + shape.strokeWidth / 2;

  if (shape.shapeType === 'circle') {
    const sx = shape.x * pageWidth;
    const sy = shape.y * pageHeight;
    const sw = Math.max(1, shape.width * pageWidth);
    const sh = Math.max(1, shape.height * pageHeight);
    const cx = sx + sw / 2;
    const cy = sy + sh / 2;
    const rx = sw / 2;
    const ry = sh / 2;
    const normDist = Math.hypot((px - cx) / rx, (py - cy) / ry);
    const tolNorm = tol / Math.min(rx, ry);
    if (shape.fillColor) {
      return normDist <= 1 + tolNorm;
    }
    return Math.abs(normDist - 1) <= tolNorm;
  }

  const vertices = getShapeVertices(shape, pageWidth, pageHeight);
  if (vertices.length < 3) return false;

  if (shape.fillColor && pointInPolygon(px, py, vertices)) {
    return true;
  }

  const tolSq = tol * tol;
  for (let i = 0; i < vertices.length; i++) {
    const [ax, ay] = vertices[i];
    const [bx, by] = vertices[(i + 1) % vertices.length];
    if (distToSegmentSq(px, py, ax, ay, bx, by) <= tolSq) {
      return true;
    }
  }

  return false;
}
