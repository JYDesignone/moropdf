import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import type {
  AnnotationsByPage,
  PageAnnotation,
  ShapeAnnotation,
  TextAnnotation,
} from '../types/pdf';
import { downloadBlobFile } from './fileSystem';
import { getShapeVertices } from './shapeGeometry';
import { getStrokeOutlinePoints, getSvgPathFromOutline } from './strokeGeometry';

function hexToPdfRgb(hex: string) {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) {
    return rgb(0, 0, 0);
  }
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  return rgb(r, g, b);
}

/**
 * Reemplaza caracteres fuera de WinAnsi para que StandardFonts de pdf-lib
 * nunca fallen al incrustar texto del usuario.
 */
function sanitizeWinAnsi(text: string): string {
  // Mantiene ASCII imprimible + Latin-1 extendido (acentos, ñ, ¿, ¡) + guiones comunes
  return text.replace(/[^\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u20AC]/g, '?');
}

/**
 * Mapea un punto visual (vx, vy) en el rectángulo visual [0..visualW, 0..visualH]
 * (con origen arriba-izquierda, Y hacia abajo) a coordenadas nativas de la página PDF,
 * respetando CropBox/MediaBox y rotación de página (0°, 90°, 180°, 270°).
 */
function visualToPdfCoords(
  vx: number,
  vy: number,
  visualW: number,
  visualH: number,
  cropBox: { x: number; y: number; width: number; height: number },
  rotation: number
): [number, number] {
  const nx = visualW > 0 ? vx / visualW : 0;
  const ny = visualH > 0 ? vy / visualH : 0;

  switch (rotation) {
    case 90:
      return [cropBox.x + ny * cropBox.width, cropBox.y + nx * cropBox.height];
    case 180:
      return [
        cropBox.x + (1 - nx) * cropBox.width,
        cropBox.y + ny * cropBox.height,
      ];
    case 270:
      return [
        cropBox.x + (1 - ny) * cropBox.width,
        cropBox.y + (1 - nx) * cropBox.height,
      ];
    case 0:
    default:
      return [
        cropBox.x + nx * cropBox.width,
        cropBox.y + (1 - ny) * cropBox.height,
      ];
  }
}

function buildPolygonSvgPath(points: [number, number][]): string {
  if (points.length < 3) return '';
  const parts = [`M ${points[0][0].toFixed(2)} ${points[0][1].toFixed(2)}`];
  for (let i = 1; i < points.length; i++) {
    parts.push(`L ${points[i][0].toFixed(2)} ${points[i][1].toFixed(2)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

function drawShapeOnPdfPage(
  page: PDFPage,
  shape: ShapeAnnotation,
  visualW: number,
  visualH: number,
  cropBox: { x: number; y: number; width: number; height: number },
  rotation: number
) {
  const sw = shape.width * visualW;
  const sh = shape.height * visualH;
  if (sw < 0.5 || sh < 0.5) return;

  const visualVertices = getShapeVertices(shape, visualW, visualH);
  if (visualVertices.length < 3) return;

  const pdfSvgVertices: [number, number][] = visualVertices.map(([vx, vy]) => {
    const [px, py] = visualToPdfCoords(vx, vy, visualW, visualH, cropBox, rotation);
    return [px, -py];
  });

  const path = buildPolygonSvgPath(pdfSvgVertices);
  if (!path) return;

  if (shape.fillColor) {
    page.drawSvgPath(path, {
      x: 0,
      y: 0,
      color: hexToPdfRgb(shape.fillColor),
      opacity: shape.fillOpacity,
    });
  }

  if (shape.strokeWidth > 0) {
    page.drawSvgPath(path, {
      x: 0,
      y: 0,
      borderColor: hexToPdfRgb(shape.strokeColor),
      borderWidth: shape.strokeWidth,
      borderOpacity: 1,
    });
  }
}

function drawTextOnPdfPage(
  page: PDFPage,
  ann: TextAnnotation,
  font: PDFFont,
  visualW: number,
  visualH: number,
  cropBox: { x: number; y: number; width: number; height: number },
  rotation: number
) {
  const lines = ann.text.split('\n');
  const lineHeight = ann.fontSize * 1.28;
  const padX = 6;
  const padY = 4;
  const vx0 = ann.x * visualW;
  const vy0 = ann.y * visualH;

  if (ann.backgroundColor) {
    const maxLineWidth = lines.reduce((max, line) => {
      const safe = sanitizeWinAnsi(line) || ' ';
      return Math.max(max, font.widthOfTextAtSize(safe, ann.fontSize));
    }, 16);

    const boxW = maxLineWidth + padX * 2;
    const boxH = lines.length * lineHeight + padY * 2;
    const corners: [number, number][] = [
      [vx0, vy0],
      [vx0 + boxW, vy0],
      [vx0 + boxW, vy0 + boxH],
      [vx0, vy0 + boxH],
    ].map(([vx, vy]) => {
      const [px, py] = visualToPdfCoords(vx, vy, visualW, visualH, cropBox, rotation);
      return [px, -py];
    });

    const bgPath = buildPolygonSvgPath(corners);
    if (bgPath) {
      page.drawSvgPath(bgPath, {
        x: 0,
        y: 0,
        color: hexToPdfRgb(ann.backgroundColor),
        opacity: 0.92,
      });
    }
  }

  const textColor = hexToPdfRgb(ann.color);
  lines.forEach((rawLine, idx) => {
    const safeLine = sanitizeWinAnsi(rawLine);
    if (!safeLine) return;
    const baselineVx = vx0 + (ann.backgroundColor ? padX : 2);
    const baselineVy =
      vy0 + (ann.backgroundColor ? padY : 2) + ann.fontSize * 0.88 + idx * lineHeight;
    const [pdfX, pdfY] = visualToPdfCoords(
      baselineVx,
      baselineVy,
      visualW,
      visualH,
      cropBox,
      rotation
    );

    page.drawText(safeLine, {
      x: pdfX,
      y: pdfY,
      size: ann.fontSize,
      font,
      color: textColor,
      rotate: degrees(rotation),
    });
  });
}

function drawAnnotationOnPage(
  page: PDFPage,
  ann: PageAnnotation,
  visualW: number,
  visualH: number,
  cropBox: { x: number; y: number; width: number; height: number },
  rotation: number,
  fonts: { regular: PDFFont; bold: PDFFont }
) {
  if (ann.kind === 'stroke') {
    const outline = getStrokeOutlinePoints(ann, visualW, visualH);
    if (outline.length < 3) return;
    const pdfOutline = outline.map(([vx, vy]) => {
      const [pdfX, pdfY] = visualToPdfCoords(vx, vy, visualW, visualH, cropBox, rotation);
      return [pdfX, -pdfY];
    });
    const svgPath = getSvgPathFromOutline(pdfOutline);
    if (!svgPath) return;
    page.drawSvgPath(svgPath, {
      x: 0,
      y: 0,
      color: hexToPdfRgb(ann.color),
      opacity: ann.opacity,
    });
    return;
  }

  if (ann.kind === 'shape') {
    drawShapeOnPdfPage(page, ann, visualW, visualH, cropBox, rotation);
    return;
  }

  if (ann.kind === 'text') {
    const font = ann.bold ? fonts.bold : fonts.regular;
    drawTextOnPdfPage(page, ann, font, visualW, visualH, cropBox, rotation);
  }
}

/**
 * Incrusta trazos, figuras y textos vectoriales dentro del PDF.
 * Si se pasa `selectedPages` (números base 1), exporta únicamente esas páginas en el orden indicado.
 */
export async function exportAnnotatedPdf(
  originalBytes: Uint8Array,
  annotations: AnnotationsByPage,
  selectedPages?: number[]
): Promise<Uint8Array> {
  const sourceDoc = await PDFDocument.load(originalBytes.slice());
  const totalSourcePages = sourceDoc.getPageCount();

  const targetPageNumbers =
    selectedPages && selectedPages.length > 0
      ? selectedPages.filter((p) => p >= 1 && p <= totalSourcePages)
      : Array.from({ length: totalSourcePages }, (_, i) => i + 1);

  const isFullOriginalOrder =
    targetPageNumbers.length === totalSourcePages &&
    targetPageNumbers.every((num, idx) => num === idx + 1);

  let outDoc: PDFDocument;
  let pagePairs: { page: PDFPage; sourcePageNumber: number }[];

  if (isFullOriginalOrder) {
    outDoc = sourceDoc;
    pagePairs = outDoc.getPages().map((page, idx) => ({
      page,
      sourcePageNumber: idx + 1,
    }));
  } else {
    outDoc = await PDFDocument.create();
    const indices = targetPageNumbers.map((p) => p - 1);
    const copied = await outDoc.copyPages(sourceDoc, indices);
    pagePairs = copied.map((page, idx) => {
      outDoc.addPage(page);
      return { page, sourcePageNumber: targetPageNumbers[idx] };
    });
  }

  // Embeber fuentes estándar solo si alguna página exportada contiene texto
  const needsTextFont = pagePairs.some(({ sourcePageNumber }) =>
    (annotations[sourcePageNumber] ?? []).some((a) => a.kind === 'text')
  );

  const fonts = needsTextFont
    ? {
        regular: await outDoc.embedFont(StandardFonts.Helvetica),
        bold: await outDoc.embedFont(StandardFonts.HelveticaBold),
      }
    : ({} as { regular: PDFFont; bold: PDFFont });

  for (const { page, sourcePageNumber } of pagePairs) {
    const pageAnns = annotations[sourcePageNumber];
    if (!pageAnns || pageAnns.length === 0) continue;

    const cropBox = page.getCropBox() ?? page.getMediaBox();
    const rawAngle = page.getRotation().angle;
    const rotation = ((rawAngle % 360) + 360) % 360;

    const isSwapped = rotation === 90 || rotation === 270;
    const visualW = isSwapped ? cropBox.height : cropBox.width;
    const visualH = isSwapped ? cropBox.width : cropBox.height;

    for (const ann of pageAnns) {
      drawAnnotationOnPage(page, ann, visualW, visualH, cropBox, rotation, fonts);
    }
  }

  return await outDoc.save();
}

export function buildEditedFilename(originalFilename: string): string {
  const baseName = originalFilename.replace(/\.(pdf|png|jpe?g|webp|html?)$/i, '') || 'documento';
  return `${baseName}_editado.pdf`;
}

/**
 * Convierte cualquier imagen (PNG/JPEG/WebP) + anotaciones vectoriales en un PDF de 1 página.
 */
export async function exportImageWithAnnotationsToPdf(
  imageBytes: Uint8Array,
  mimeType: string,
  width: number,
  height: number,
  annotations: PageAnnotation[]
): Promise<Uint8Array> {
  const outDoc = await PDFDocument.create();
  const isJpeg = /jpe?g/i.test(mimeType);
  const embedded = isJpeg
    ? await outDoc.embedJpg(imageBytes.slice())
    : await outDoc.embedPng(imageBytes.slice());

  const page = outDoc.addPage([width, height]);
  page.drawImage(embedded, { x: 0, y: 0, width, height });

  const needsTextFont = annotations.some((a) => a.kind === 'text');
  const fonts = needsTextFont
    ? {
        regular: await outDoc.embedFont(StandardFonts.Helvetica),
        bold: await outDoc.embedFont(StandardFonts.HelveticaBold),
      }
    : ({} as { regular: PDFFont; bold: PDFFont });

  const box = { x: 0, y: 0, width, height };
  for (const ann of annotations) {
    drawAnnotationOnPage(page, ann, width, height, box, 0, fonts);
  }

  return await outDoc.save();
}

/**
 * Exporta únicamente la capa de anotaciones sobre una hoja en blanco (útil para páginas web).
 */
export async function exportAnnotationsLayerToPdf(
  width: number,
  height: number,
  annotations: PageAnnotation[]
): Promise<Uint8Array> {
  const outDoc = await PDFDocument.create();
  const page = outDoc.addPage([width, height]);
  const needsTextFont = annotations.some((a) => a.kind === 'text');
  const fonts = needsTextFont
    ? {
        regular: await outDoc.embedFont(StandardFonts.Helvetica),
        bold: await outDoc.embedFont(StandardFonts.HelveticaBold),
      }
    : ({} as { regular: PDFFont; bold: PDFFont });

  const box = { x: 0, y: 0, width, height };
  for (const ann of annotations) {
    drawAnnotationOnPage(page, ann, width, height, box, 0, fonts);
  }

  return await outDoc.save();
}

/**
 * Descarga un arreglo de bytes como archivo .pdf en el navegador.
 */
export function downloadPdfBytes(bytes: Uint8Array, outFilename: string): void {
  const finalName = outFilename.toLowerCase().endsWith('.pdf')
    ? outFilename
    : `${outFilename}.pdf`;
  const blob = new Blob([bytes.slice().buffer], { type: 'application/pdf' });
  downloadBlobFile(blob, finalName);
}
