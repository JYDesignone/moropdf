import type { StrokeAnnotation, StrokePoint } from '../types/pdf';

interface Pt {
  x: number;
  y: number;
}

const SAMPLE_COUNT = 64;

function dist(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pathLength(pts: Pt[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += dist(pts[i - 1], pts[i]);
  }
  return len;
}

function boundingBox(pts: Pt[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(0.001, maxX - minX),
    height: Math.max(0.001, maxY - minY),
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

function resample(raw: Pt[], n: number): Pt[] {
  if (raw.length === 0) return [];
  if (raw.length === 1) return Array.from({ length: n }, () => ({ ...raw[0] }));

  const pts = raw.map((p) => ({ ...p }));
  const totalLen = pathLength(pts);
  if (totalLen === 0) return Array.from({ length: n }, () => ({ ...pts[0] }));

  const interval = totalLen / (n - 1);
  let D = 0;
  const out: Pt[] = [{ ...pts[0] }];

  for (let i = 1; i < pts.length; i++) {
    const d = dist(pts[i - 1], pts[i]);
    if (D + d >= interval && d > 0) {
      const qx = pts[i - 1].x + ((interval - D) / d) * (pts[i].x - pts[i - 1].x);
      const qy = pts[i - 1].y + ((interval - D) / d) * (pts[i].y - pts[i - 1].y);
      const q = { x: qx, y: qy };
      out.push(q);
      pts.splice(i, 0, q);
      D = 0;
    } else {
      D += d;
    }
  }

  while (out.length < n) {
    out.push({ ...pts[pts.length - 1] });
  }
  return out.slice(0, n);
}

/** Normaliza los puntos a un cuadrado unitario [0, 1] x [0, 1] para comparación de forma */
function normalizeToUnitSquare(pts: Pt[]): Pt[] {
  const resampled = resample(pts, SAMPLE_COUNT);
  const box = boundingBox(resampled);
  return resampled.map((p) => ({
    x: (p.x - box.minX) / box.width,
    y: (p.y - box.minY) / box.height,
  }));
}

function fitToBox(unitPts: Pt[], box: ReturnType<typeof boundingBox>): Pt[] {
  return unitPts.map((p) => ({
    x: box.minX + p.x * box.width,
    y: box.minY + p.y * box.height,
  }));
}

function averageDistance(a: Pt[], b: Pt[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += dist(a[i], b[i]);
  }
  return sum / a.length;
}

/** Distancia mínima considerando rotación circular del índice de inicio */
function bestCircularScore(candidate: Pt[], template: Pt[]): number {
  const n = candidate.length;
  let minAvg = Infinity;

  for (let offset = 0; offset < n; offset += 2) {
    let sumFwd = 0;
    let sumRev = 0;
    for (let i = 0; i < n; i++) {
      const ci = (i + offset) % n;
      const ri = (n - 1 - i + offset) % n;
      sumFwd += dist(candidate[ci], template[i]);
      sumRev += dist(candidate[ri], template[i]);
    }
    const avgFwd = sumFwd / n;
    const avgRev = sumRev / n;
    if (avgFwd < minAvg) minAvg = avgFwd;
    if (avgRev < minAvg) minAvg = avgRev;
  }

  // Diagonal del cuadrado unitario es sqrt(2) ≈ 1.414
  return Math.max(0, 1 - minAvg / 0.72);
}

// --- Generadores de formas canónicas en [0, 1] x [0, 1] ---

function buildHeartUnitPoints(samples = 80): Pt[] {
  const raw: Pt[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = (i / samples) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = -(
      13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t)
    );
    raw.push({ x, y });
  }
  return normalizeToUnitSquare(raw);
}

function buildCircleUnitPoints(samples = 64): Pt[] {
  const raw: Pt[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = -Math.PI / 2 + (i / samples) * Math.PI * 2;
    raw.push({
      x: 0.5 + 0.5 * Math.cos(t),
      y: 0.5 + 0.5 * Math.sin(t),
    });
  }
  return raw;
}

function buildTriangleUnitPoints(): Pt[] {
  return resample(
    [
      { x: 0.5, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
      { x: 0.5, y: 0 },
    ],
    SAMPLE_COUNT
  );
}

function buildRectUnitPoints(): Pt[] {
  return resample(
    [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
      { x: 0, y: 0 },
    ],
    SAMPLE_COUNT
  );
}

function buildStarUnitPoints(): Pt[] {
  const raw: Pt[] = [];
  const outer = 0.5;
  const inner = 0.21;
  for (let i = 0; i <= 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outer : inner;
    raw.push({
      x: 0.5 + r * Math.cos(angle),
      y: 0.5 + r * Math.sin(angle),
    });
  }
  return normalizeToUnitSquare(raw);
}

const TEMPLATES: {
  id: 'heart' | 'star' | 'circle' | 'triangle' | 'rect';
  label: string;
  unit: Pt[];
  threshold: number;
}[] = [
  { id: 'heart', label: 'Corazón', unit: buildHeartUnitPoints(80), threshold: 0.78 },
  { id: 'star', label: 'Estrella', unit: buildStarUnitPoints(), threshold: 0.76 },
  { id: 'circle', label: 'Círculo', unit: buildCircleUnitPoints(64), threshold: 0.85 },
  { id: 'triangle', label: 'Triángulo', unit: buildTriangleUnitPoints(), threshold: 0.82 },
  { id: 'rect', label: 'Rectángulo', unit: buildRectUnitPoints(), threshold: 0.84 },
];

// --- Simplificación RDP + Suavizado Chaikin para trazos libres ---

function perpDistToLine(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return dist(p, a);
  return Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / len;
}

function simplifyRDP(pts: Pt[], epsilon: number): Pt[] {
  if (pts.length <= 2) return pts;
  let maxDist = 0;
  let index = 0;
  const end = pts.length - 1;
  for (let i = 1; i < end; i++) {
    const d = perpDistToLine(pts[i], pts[0], pts[end]);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }
  if (maxDist > epsilon) {
    const left = simplifyRDP(pts.slice(0, index + 1), epsilon);
    const right = simplifyRDP(pts.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [pts[0], pts[end]];
}

function chaikinSmooth(pts: Pt[], iterations = 2): Pt[] {
  let curr = pts;
  for (let it = 0; it < iterations; it++) {
    if (curr.length <= 2) return curr;
    const next: Pt[] = [curr[0]];
    for (let i = 0; i < curr.length - 1; i++) {
      const p0 = curr[i];
      const p1 = curr[i + 1];
      next.push({ x: 0.75 * p0.x + 0.25 * p1.x, y: 0.75 * p0.y + 0.25 * p1.y });
      next.push({ x: 0.25 * p0.x + 0.75 * p1.x, y: 0.25 * p0.y + 0.75 * p1.y });
    }
    next.push(curr[curr.length - 1]);
    curr = next;
  }
  return curr;
}

function isStraightLine(pts: Pt[]): boolean {
  if (pts.length < 4) return false;
  const start = pts[0];
  const end = pts[pts.length - 1];
  const direct = dist(start, end);
  const total = pathLength(pts);
  if (direct < 24 || total === 0) return false;
  if (direct / total < 0.94) return false;

  let maxDev = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = perpDistToLine(pts[i], start, end);
    if (d > maxDev) maxDev = d;
  }
  return maxDev / direct <= 0.055;
}

function circleRadialStdDevRatio(pts: Pt[]): number {
  const box = boundingBox(pts);
  const rx = box.width / 2;
  const ry = box.height / 2;
  if (rx < 6 || ry < 6) return 1;
  const radii = pts.map((p) => Math.hypot((p.x - box.cx) / rx, (p.y - box.cy) / ry));
  const mean = radii.reduce((a, b) => a + b, 0) / radii.length;
  const variance = radii.reduce((s, r) => s + Math.pow(r - mean, 2), 0) / radii.length;
  return Math.sqrt(variance) / (mean || 1);
}

function toStrokePoints(pts: Pt[], baseWidth: number, baseHeight: number, pressure = 0.5): StrokePoint[] {
  return pts.map((p) => ({
    x: Math.max(0, Math.min(1, p.x / baseWidth)),
    y: Math.max(0, Math.min(1, p.y / baseHeight)),
    pressure,
  }));
}

/**
 * Mejora automáticamente un trazo a mano alzada 100% en local:
 * - Si coincide con una forma conocida (corazón, estrella, círculo, triángulo,
 *   rectángulo o línea recta), la reemplaza por su versión geométrica perfecta.
 * - Si es un dibujo libre o texto a mano, suaviza el temblor de la curva.
 */
export function beautifyStroke(
  stroke: StrokeAnnotation,
  baseWidth: number,
  baseHeight: number
): { stroke: StrokeAnnotation; recognizedLabel: string | null } {
  if (stroke.tool !== 'pen' || stroke.points.length < 5) {
    return { stroke, recognizedLabel: null };
  }

  const ptsPt: Pt[] = stroke.points.map((p) => ({
    x: p.x * baseWidth,
    y: p.y * baseHeight,
  }));

  const box = boundingBox(ptsPt);
  const diag = Math.hypot(box.width, box.height);
  const totalLen = pathLength(ptsPt);

  // Trazos muy pequeños (como puntos de la "i" o tildes) se conservan sin alterar forma
  if (diag < 16 || totalLen < 20) {
    return { stroke, recognizedLabel: null };
  }

  // 1) Detección de línea recta
  if (isStraightLine(ptsPt)) {
    const start = ptsPt[0];
    const end = ptsPt[ptsPt.length - 1];
    const linePts = resample([start, end], 16);
    return {
      stroke: {
        ...stroke,
        points: toStrokePoints(linePts, baseWidth, baseHeight, 0.5),
      },
      recognizedLabel: 'Línea',
    };
  }

  // 2) Detección de formas cerradas (Corazón, Estrella, Círculo, Triángulo, Rectángulo)
  const endGap = dist(ptsPt[0], ptsPt[ptsPt.length - 1]);
  const isClosed = endGap / diag <= 0.42;

  if (isClosed && diag >= 28 && ptsPt.length >= 10) {
    const candidate = normalizeToUnitSquare(ptsPt);

    let bestMatch: (typeof TEMPLATES)[number] | null = null;
    let bestScore = -1;

    for (const tpl of TEMPLATES) {
      const score = bestCircularScore(candidate, tpl.unit);
      // Desempate cuidadoso: si es un círculo muy uniforme radialmente, priorizar círculo
      const radialErr = circleRadialStdDevRatio(ptsPt);
      const adjustedScore =
        tpl.id === 'circle' && radialErr < 0.14
          ? score + 0.04
          : tpl.id === 'heart' && radialErr < 0.11
            ? score - 0.12
            : score;

      if (adjustedScore >= tpl.threshold && adjustedScore > bestScore) {
        bestScore = adjustedScore;
        bestMatch = tpl;
      }
    }

    if (bestMatch) {
      let targetBox = { ...box };
      if (bestMatch.id === 'circle') {
        const aspect = box.width / box.height;
        if (aspect >= 0.82 && aspect <= 1.22) {
          const size = (box.width + box.height) / 2;
          targetBox = {
            ...box,
            minX: box.cx - size / 2,
            minY: box.cy - size / 2,
            width: size,
            height: size,
            maxX: box.cx + size / 2,
            maxY: box.cy + size / 2,
          };
        }
      }

      const cleanPts = fitToBox(bestMatch.unit, targetBox);
      return {
        stroke: {
          ...stroke,
          points: toStrokePoints(cleanPts, baseWidth, baseHeight, 0.5),
        },
        recognizedLabel: bestMatch.label,
      };
    }
  }

  // 3) Si no es una forma cerrada reconocida, suavizar curva libre eliminando temblor
  const eps = Math.max(0.9, Math.min(2.4, diag * 0.012));
  const simplified = simplifyRDP(ptsPt, eps);
  const smoothed = chaikinSmooth(simplified, 2);

  // Verificación de seguridad: evitar distorsionar trazos demasiado simples
  if (smoothed.length >= 3 && averageDistance(resample(ptsPt, 24), resample(smoothed, 24)) < 14) {
    return {
      stroke: {
        ...stroke,
        points: toStrokePoints(smoothed, baseWidth, baseHeight, 0.5),
      },
      recognizedLabel: null,
    };
  }

  return { stroke, recognizedLabel: null };
}
