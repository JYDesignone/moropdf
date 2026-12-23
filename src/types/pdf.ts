export type ToolType =
  | 'select'
  | 'hand'
  | 'pen'
  | 'highlighter'
  | 'shape'
  | 'text'
  | 'eraser'
  | 'laser'
  | 'capture';

export type ShapeKind = 'rect' | 'square' | 'circle' | 'triangle' | 'polygon';

export type DocumentKind = 'pdf' | 'image' | 'web';

export interface StrokePoint {
  /** Coordenada X normalizada [0, 1] respecto al ancho visual de la página */
  x: number;
  /** Coordenada Y normalizada [0, 1] respecto al alto visual de la página */
  y: number;
  /** Presión normalizada [0, 1] */
  pressure: number;
}

export interface StrokeAnnotation {
  id: string;
  kind: 'stroke';
  tool: 'pen' | 'highlighter';
  color: string;
  /** Grosor base en puntos PDF (equivalente a CSS px a escala 1.0) */
  size: number;
  opacity: number;
  points: StrokePoint[];
}

export interface ShapeAnnotation {
  id: string;
  kind: 'shape';
  shapeType: ShapeKind;
  /** Número de lados cuando shapeType === 'polygon' (por defecto 6) */
  polygonSides?: number;
  /** Esquina superior izquierda normalizada [0, 1] */
  x: number;
  y: number;
  /** Ancho y alto normalizados [0, 1] */
  width: number;
  height: number;
  strokeColor: string;
  /** Grosor de borde en puntos PDF (0 = sin borde) */
  strokeWidth: number;
  /** Color de relleno opcional (null = sin relleno) */
  fillColor: string | null;
  /** Opacidad del relleno [0, 1] */
  fillOpacity: number;
}

export interface TextAnnotation {
  id: string;
  kind: 'text';
  /** Esquina superior izquierda normalizada [0, 1] */
  x: number;
  y: number;
  text: string;
  color: string;
  /** Tamaño de fuente en puntos PDF */
  fontSize: number;
  bold: boolean;
  /** Fondo opcional detrás de la etiqueta de texto */
  backgroundColor: string | null;
}

export type PageAnnotation = StrokeAnnotation | ShapeAnnotation | TextAnnotation;

/** Mapa de número de página (base 1) a lista de anotaciones */
export type AnnotationsByPage = Record<number, PageAnnotation[]>;

export type SelectedAnnotationRef = {
  pageNumber: number;
  id: string;
} | null;

export interface DocumentTab {
  id: string;
  kind: DocumentKind;
  title: string;
  pdfBytes?: Uint8Array;
  imageUrl?: string;
  imageBytes?: Uint8Array;
  imageMime?: string;
  imageWidth?: number;
  imageHeight?: number;
  webUrl?: string;
  htmlContent?: string;
  currentPage: number;
  totalPages: number;
  scale: number;
  hasAutoFitted?: boolean;
  historyPast: AnnotationsByPage[];
  annotations: AnnotationsByPage;
  historyFuture: AnnotationsByPage[];
  lastSavedAnnotations: AnnotationsByPage | null;
}

export interface PageMetrics {
  pageNumber: number;
  /** Ancho en puntos PDF a escala 1.0 (ya considerando rotación de página) */
  baseWidth: number;
  /** Alto en puntos PDF a escala 1.0 (ya considerando rotación de página) */
  baseHeight: number;
}

export interface ToolSettings {
  color: string;
  size: number;
}

export interface ShapeSettings {
  shapeType: ShapeKind;
  polygonSides: number;
  strokeEnabled: boolean;
  strokeColor: string;
  strokeWidth: number;
  fillEnabled: boolean;
  fillColor: string;
  fillOpacity: number;
}

export interface TextSettings {
  color: string;
  fontSize: number;
  bold: boolean;
  backgroundColor: string | null;
}

export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
