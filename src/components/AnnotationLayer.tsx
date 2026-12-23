import { useCallback, useMemo, useRef, useState, type PointerEvent } from 'react';
import { X } from 'lucide-react';
import type {
  PageAnnotation,
  SelectedAnnotationRef,
  ShapeAnnotation,
  ShapeSettings,
  StrokeAnnotation,
  StrokePoint,
  TextAnnotation,
  TextSettings,
  ToolSettings,
  ToolType,
} from '../types/pdf';
import { getShapeVertices, isPointOnShape } from '../utils/shapeGeometry';
import { beautifyStroke } from '../utils/strokeBeautifier';
import {
  getStrokeOutlinePoints,
  getSvgPathFromOutline,
  isPointNearAnnotation,
} from '../utils/strokeGeometry';

interface AnnotationLayerProps {
  pageNumber: number;
  baseWidth: number;
  baseHeight: number;
  scale: number;
  annotations: PageAnnotation[];
  activeTool: ToolType;
  selectedAnnotation: SelectedAnnotationRef;
  penSettings: ToolSettings;
  highlighterSettings: ToolSettings;
  shapeSettings: ShapeSettings;
  textSettings: TextSettings;
  stylusOnly: boolean;
  autoBeautify?: boolean;
  onSelectAnnotation: (ref: SelectedAnnotationRef) => void;
  onAddAnnotation: (pageNumber: number, annotation: PageAnnotation) => void;
  onUpdateAnnotation: (pageNumber: number, annotation: PageAnnotation) => void;
  onReplacePageAnnotations: (pageNumber: number, next: PageAnnotation[]) => void;
  onStrokeBeautified?: (label: string) => void;
}

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
type TextCornerHandle = 'nw' | 'ne' | 'sw' | 'se';

const ERASER_RADIUS_PT = 12;

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function AnnotationLayer({
  pageNumber,
  baseWidth,
  baseHeight,
  scale,
  annotations,
  activeTool,
  selectedAnnotation,
  penSettings,
  highlighterSettings,
  shapeSettings,
  textSettings,
  stylusOnly,
  autoBeautify = false,
  onSelectAnnotation,
  onAddAnnotation,
  onUpdateAnnotation,
  onReplacePageAnnotations,
  onStrokeBeautified,
}: AnnotationLayerProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const shapeOriginRef = useRef<{ x: number; y: number } | null>(null);
  const isCommittingTextRef = useRef<boolean>(false);

  const [draftStroke, setDraftStroke] = useState<StrokeAnnotation | null>(null);
  const [draftShape, setDraftShape] = useState<ShapeAnnotation | null>(null);
  const [erasedIds, setErasedIds] = useState<Set<string>>(new Set());
  const erasedIdsRef = useRef<Set<string>>(new Set());
  const [eraserCursor, setEraserCursor] = useState<{ x: number; y: number } | null>(null);

  // Transformación interactiva de figura seleccionada (mover o redimensionar)
  const [shapeTransform, setShapeTransform] = useState<{
    id: string;
    mode: 'move' | ResizeHandle;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    orig: { x: number; y: number; width: number; height: number };
    cur: { x: number; y: number; width: number; height: number };
  } | null>(null);

  // Editor de texto inline
  const [textDraft, setTextDraft] = useState<{
    editingId: string | null;
    x: number;
    y: number;
    value: string;
    color: string;
    fontSize: number;
    bold: boolean;
    backgroundColor: string | null;
  } | null>(null);

  // Transformación interactiva de texto seleccionado (mover o escalar por esquina)
  const [textTransform, setTextTransform] = useState<{
    id: string;
    mode: 'move' | TextCornerHandle;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origFontSize: number;
    origWNorm: number;
    origHNorm: number;
    curX: number;
    curY: number;
    curFontSize: number;
  } | null>(null);

  const isSvgInteractive =
    activeTool === 'select' ||
    activeTool === 'pen' ||
    activeTool === 'highlighter' ||
    activeTool === 'shape' ||
    activeTool === 'text' ||
    activeTool === 'eraser';

  const selectedIdOnThisPage =
    selectedAnnotation?.pageNumber === pageNumber ? selectedAnnotation.id : null;

  const getNormalizedPoint = useCallback(
    (clientX: number, clientY: number, pressure = 0.5): StrokePoint => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) {
        return { x: 0, y: 0, pressure: 0.5 };
      }
      const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      return { x, y, pressure };
    },
    []
  );

  const eraseAtPoint = useCallback(
    (pt: StrokePoint) => {
      let changed = false;
      const nextSet = new Set(erasedIdsRef.current);
      for (const ann of annotations) {
        if (nextSet.has(ann.id)) continue;
        if (
          isPointNearAnnotation(
            pt.x,
            pt.y,
            ann,
            baseWidth,
            baseHeight,
            ERASER_RADIUS_PT
          )
        ) {
          nextSet.add(ann.id);
          changed = true;
        }
      }
      if (changed) {
        erasedIdsRef.current = nextSet;
        setErasedIds(nextSet);
      }
    },
    [annotations, baseWidth, baseHeight]
  );

  const computeNormalizedShapeBox = useCallback(
    (
      origin: { x: number; y: number },
      curr: { x: number; y: number },
      forceSquare: boolean
    ) => {
      let dxPt = (curr.x - origin.x) * baseWidth;
      let dyPt = (curr.y - origin.y) * baseHeight;

      if (forceSquare) {
        const side = Math.max(Math.abs(dxPt), Math.abs(dyPt));
        dxPt = (dxPt >= 0 ? 1 : -1) * side;
        dyPt = (dyPt >= 0 ? 1 : -1) * side;
      }

      const x0Pt = Math.max(0, Math.min(baseWidth, origin.x * baseWidth + Math.min(0, dxPt)));
      const y0Pt = Math.max(0, Math.min(baseHeight, origin.y * baseHeight + Math.min(0, dyPt)));
      const x1Pt = Math.max(0, Math.min(baseWidth, origin.x * baseWidth + Math.max(0, dxPt)));
      const y1Pt = Math.max(0, Math.min(baseHeight, origin.y * baseHeight + Math.max(0, dyPt)));

      return {
        x: x0Pt / baseWidth,
        y: y0Pt / baseHeight,
        width: (x1Pt - x0Pt) / baseWidth,
        height: (y1Pt - y0Pt) / baseHeight,
      };
    },
    [baseWidth, baseHeight]
  );

  const commitTextDraft = useCallback(() => {
    if (!textDraft || isCommittingTextRef.current) return;
    isCommittingTextRef.current = true;
    const draft = textDraft;
    setTextDraft(null);

    const cleaned = draft.value.trimEnd();
    if (cleaned.trim().length > 0) {
      if (draft.editingId) {
        const existing = annotations.find(
          (a): a is TextAnnotation => a.id === draft.editingId && a.kind === 'text'
        );
        if (existing) {
          onUpdateAnnotation(pageNumber, {
            ...existing,
            text: cleaned,
            color: draft.color,
            fontSize: draft.fontSize,
            bold: draft.bold,
            backgroundColor: draft.backgroundColor,
          });
        }
      } else {
        const newId = createId('text');
        onAddAnnotation(pageNumber, {
          id: newId,
          kind: 'text',
          x: draft.x,
          y: draft.y,
          text: cleaned,
          color: draft.color,
          fontSize: draft.fontSize,
          bold: draft.bold,
          backgroundColor: draft.backgroundColor,
        });
        onSelectAnnotation({ pageNumber, id: newId });
      }
    }

    queueMicrotask(() => {
      isCommittingTextRef.current = false;
    });
  }, [textDraft, annotations, onAddAnnotation, onUpdateAnnotation, onSelectAnnotation, pageNumber]);

  const findTopShapeAt = useCallback(
    (nx: number, ny: number): ShapeAnnotation | null => {
      for (let i = annotations.length - 1; i >= 0; i--) {
        const ann = annotations[i];
        if (
          ann.kind === 'shape' &&
          isPointOnShape(nx, ny, ann, baseWidth, baseHeight, 8)
        ) {
          return ann;
        }
      }
      return null;
    },
    [annotations, baseWidth, baseHeight]
  );

  const handleSvgPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!isSvgInteractive) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (stylusOnly && e.pointerType === 'touch') return;

    const pt = getNormalizedPoint(
      e.clientX,
      e.clientY,
      e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5
    );

    if (activeTool === 'select') {
      const hitShape = findTopShapeAt(pt.x, pt.y);
      if (hitShape) {
        onSelectAnnotation({ pageNumber, id: hitShape.id });
      } else {
        onSelectAnnotation(null);
      }
      return;
    }

    if (activeTool === 'text') {
      e.preventDefault();
      if (textDraft) {
        commitTextDraft();
        return;
      }
      onSelectAnnotation(null);
      setTextDraft({
        editingId: null,
        x: Math.min(0.86, pt.x),
        y: Math.min(0.92, pt.y),
        value: '',
        color: textSettings.color,
        fontSize: textSettings.fontSize,
        bold: textSettings.bold,
        backgroundColor: textSettings.backgroundColor,
      });
      return;
    }

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;

    if (activeTool === 'eraser') {
      setEraserCursor({ x: pt.x * baseWidth, y: pt.y * baseHeight });
      erasedIdsRef.current = new Set();
      setErasedIds(new Set());
      eraseAtPoint(pt);
      return;
    }

    if (activeTool === 'shape') {
      shapeOriginRef.current = { x: pt.x, y: pt.y };
      setDraftShape({
        id: createId('shape'),
        kind: 'shape',
        shapeType: shapeSettings.shapeType,
        polygonSides:
          shapeSettings.shapeType === 'polygon' ? shapeSettings.polygonSides : undefined,
        x: pt.x,
        y: pt.y,
        width: 0,
        height: 0,
        strokeColor: shapeSettings.strokeColor,
        strokeWidth: shapeSettings.strokeEnabled ? shapeSettings.strokeWidth : 0,
        fillColor: shapeSettings.fillEnabled ? shapeSettings.fillColor : null,
        fillOpacity: shapeSettings.fillOpacity,
      });
      return;
    }

    const isHighlighter = activeTool === 'highlighter';
    const settings = isHighlighter ? highlighterSettings : penSettings;

    setDraftStroke({
      id: createId('stroke'),
      kind: 'stroke',
      tool: isHighlighter ? 'highlighter' : 'pen',
      color: settings.color,
      size: settings.size,
      opacity: isHighlighter ? 0.78 : 1,
      points: [pt],
    });
  };

  const handleSvgPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (activeTool === 'eraser') {
      if (!(stylusOnly && e.pointerType === 'touch')) {
        const pt = getNormalizedPoint(e.clientX, e.clientY);
        setEraserCursor({ x: pt.x * baseWidth, y: pt.y * baseHeight });
      }
    }

    if (activePointerIdRef.current !== e.pointerId) return;
    if (stylusOnly && e.pointerType === 'touch') return;

    const pt = getNormalizedPoint(
      e.clientX,
      e.clientY,
      e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5
    );

    if (activeTool === 'eraser') {
      eraseAtPoint(pt);
      return;
    }

    if (activeTool === 'shape' && shapeOriginRef.current) {
      const origin = shapeOriginRef.current;
      const forceSquare = shapeSettings.shapeType === 'square' || e.shiftKey;
      const box = computeNormalizedShapeBox(origin, pt, forceSquare);
      setDraftShape((prev) => (prev ? { ...prev, ...box } : null));
      return;
    }

    const nativeEvt = e.nativeEvent as globalThis.PointerEvent;
    const coalesced =
      typeof nativeEvt.getCoalescedEvents === 'function'
        ? nativeEvt.getCoalescedEvents()
        : null;

    const rect = svgRef.current?.getBoundingClientRect();
    const extraPoints: StrokePoint[] =
      coalesced && coalesced.length > 0 && rect && rect.width > 0 && rect.height > 0
        ? coalesced.map((ce) => ({
            x: Math.max(0, Math.min(1, (ce.clientX - rect.left) / rect.width)),
            y: Math.max(0, Math.min(1, (ce.clientY - rect.top) / rect.height)),
            pressure: ce.pointerType === 'pen' && ce.pressure > 0 ? ce.pressure : 0.5,
          }))
        : [pt];

    setDraftStroke((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        points: [...prev.points, ...extraPoints],
      };
    });
  };

  const finishSvgInteraction = (e: PointerEvent<SVGSVGElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (activeTool === 'eraser') {
      if (erasedIdsRef.current.size > 0) {
        const idsToRemove = erasedIdsRef.current;
        const remaining = annotations.filter((a) => !idsToRemove.has(a.id));
        onReplacePageAnnotations(pageNumber, remaining);
        if (selectedIdOnThisPage && idsToRemove.has(selectedIdOnThisPage)) {
          onSelectAnnotation(null);
        }
      }
      erasedIdsRef.current = new Set();
      setErasedIds(new Set());
      return;
    }

    if (activeTool === 'shape') {
      const origin = shapeOriginRef.current;
      shapeOriginRef.current = null;
      if (
        draftShape &&
        draftShape.width * baseWidth >= 6 &&
        draftShape.height * baseHeight >= 6
      ) {
        onAddAnnotation(pageNumber, draftShape);
        onSelectAnnotation({ pageNumber, id: draftShape.id });
      } else if (origin) {
        const hit = findTopShapeAt(origin.x, origin.y);
        onSelectAnnotation(hit ? { pageNumber, id: hit.id } : null);
      }
      setDraftShape(null);
      return;
    }

    if (draftStroke && draftStroke.points.length > 0) {
      if (autoBeautify && draftStroke.tool === 'pen') {
        const { stroke: polished, recognizedLabel } = beautifyStroke(
          draftStroke,
          baseWidth,
          baseHeight
        );
        onAddAnnotation(pageNumber, polished);
        if (recognizedLabel && onStrokeBeautified) {
          onStrokeBeautified(recognizedLabel);
        }
      } else {
        onAddAnnotation(pageNumber, draftStroke);
      }
    }
    setDraftStroke(null);
  };

  // --- Handlers de transformación para figura seleccionada ---
  const startShapeTransform = (
    e: PointerEvent<HTMLElement>,
    shape: ShapeAnnotation,
    mode: 'move' | ResizeHandle
  ) => {
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const box = { x: shape.x, y: shape.y, width: shape.width, height: shape.height };
    setShapeTransform({
      id: shape.id,
      mode,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      orig: box,
      cur: box,
    });
  };

  const moveShapeTransform = (e: PointerEvent<HTMLElement>, shape: ShapeAnnotation) => {
    if (!shapeTransform || shapeTransform.id !== shape.id || shapeTransform.pointerId !== e.pointerId) {
      return;
    }

    const dxNorm = (e.clientX - shapeTransform.startClientX) / (baseWidth * scale);
    const dyNorm = (e.clientY - shapeTransform.startClientY) / (baseHeight * scale);
    const { orig, mode } = shapeTransform;

    if (mode === 'move') {
      const nextX = Math.max(0, Math.min(1 - orig.width, orig.x + dxNorm));
      const nextY = Math.max(0, Math.min(1 - orig.height, orig.y + dyNorm));
      setShapeTransform((prev) =>
        prev ? { ...prev, cur: { ...orig, x: nextX, y: nextY } } : null
      );
      return;
    }

    const minWNorm = 12 / baseWidth;
    const minHNorm = 12 / baseHeight;

    let left = orig.x;
    let right = orig.x + orig.width;
    let top = orig.y;
    let bottom = orig.y + orig.height;

    if (mode.includes('w')) {
      left = Math.max(0, Math.min(right - minWNorm, orig.x + dxNorm));
    }
    if (mode.includes('e')) {
      right = Math.min(1, Math.max(left + minWNorm, orig.x + orig.width + dxNorm));
    }
    if (mode.includes('n')) {
      top = Math.max(0, Math.min(bottom - minHNorm, orig.y + dyNorm));
    }
    if (mode.includes('s')) {
      bottom = Math.min(1, Math.max(top + minHNorm, orig.y + orig.height + dyNorm));
    }

    let nextW = right - left;
    let nextH = bottom - top;

    if ((e.shiftKey || shape.shapeType === 'square') && mode.length === 2) {
      const sidePt = Math.max(nextW * baseWidth, nextH * baseHeight);
      const lockedW = Math.min(1, sidePt / baseWidth);
      const lockedH = Math.min(1, sidePt / baseHeight);
      if (mode.includes('w')) left = Math.max(0, right - lockedW);
      if (mode.includes('n')) top = Math.max(0, bottom - lockedH);
      nextW = Math.min(1 - left, lockedW);
      nextH = Math.min(1 - top, lockedH);
    }

    setShapeTransform((prev) =>
      prev ? { ...prev, cur: { x: left, y: top, width: nextW, height: nextH } } : null
    );
  };

  const endShapeTransform = (e: PointerEvent<HTMLElement>, shape: ShapeAnnotation) => {
    if (!shapeTransform || shapeTransform.id !== shape.id || shapeTransform.pointerId !== e.pointerId) {
      return;
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const { orig, cur } = shapeTransform;
    setShapeTransform(null);

    const changed =
      Math.abs(cur.x - orig.x) > 0.0005 ||
      Math.abs(cur.y - orig.y) > 0.0005 ||
      Math.abs(cur.width - orig.width) > 0.0005 ||
      Math.abs(cur.height - orig.height) > 0.0005;

    if (changed) {
      onUpdateAnnotation(pageNumber, {
        ...shape,
        x: cur.x,
        y: cur.y,
        width: cur.width,
        height: cur.height,
      });
    }
  };

  // --- Handlers de transformación para texto seleccionado ---
  const startTextMove = (e: PointerEvent<HTMLDivElement>, ann: TextAnnotation) => {
    if (activeTool !== 'text' && activeTool !== 'select') return;
    e.stopPropagation();
    e.preventDefault();
    onSelectAnnotation({ pageNumber, id: ann.id });
    e.currentTarget.setPointerCapture(e.pointerId);

    const box = e.currentTarget.getBoundingClientRect();
    const pageW = baseWidth * scale;
    const pageH = baseHeight * scale;

    setTextTransform({
      id: ann.id,
      mode: 'move',
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: ann.x,
      origY: ann.y,
      origFontSize: ann.fontSize,
      origWNorm: pageW > 0 ? box.width / pageW : 0.15,
      origHNorm: pageH > 0 ? box.height / pageH : 0.05,
      curX: ann.x,
      curY: ann.y,
      curFontSize: ann.fontSize,
    });
  };

  const startTextCornerResize = (
    e: PointerEvent<HTMLDivElement>,
    ann: TextAnnotation,
    corner: TextCornerHandle
  ) => {
    e.stopPropagation();
    e.preventDefault();
    onSelectAnnotation({ pageNumber, id: ann.id });
    e.currentTarget.setPointerCapture(e.pointerId);

    const parentBox = e.currentTarget.parentElement?.getBoundingClientRect();
    const pageW = baseWidth * scale;
    const pageH = baseHeight * scale;
    const origWNorm = parentBox && pageW > 0 ? parentBox.width / pageW : 0.15;
    const origHNorm = parentBox && pageH > 0 ? parentBox.height / pageH : 0.05;

    setTextTransform({
      id: ann.id,
      mode: corner,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: ann.x,
      origY: ann.y,
      origFontSize: ann.fontSize,
      origWNorm,
      origHNorm,
      curX: ann.x,
      curY: ann.y,
      curFontSize: ann.fontSize,
    });
  };

  const moveTextTransform = (e: PointerEvent<HTMLDivElement>, ann: TextAnnotation) => {
    if (!textTransform || textTransform.id !== ann.id || textTransform.pointerId !== e.pointerId) {
      return;
    }

    if (textTransform.mode === 'move') {
      const dx = (e.clientX - textTransform.startClientX) / (baseWidth * scale);
      const dy = (e.clientY - textTransform.startClientY) / (baseHeight * scale);
      setTextTransform((prev) =>
        prev
          ? {
              ...prev,
              curX: Math.max(0, Math.min(0.95, prev.origX + dx)),
              curY: Math.max(0, Math.min(0.95, prev.origY + dy)),
            }
          : null
      );
      return;
    }

    const corner = textTransform.mode;
    const pt = getNormalizedPoint(e.clientX, e.clientY);
    const anchorX = corner.includes('w')
      ? textTransform.origX + textTransform.origWNorm
      : textTransform.origX;
    const anchorY = corner.includes('n')
      ? textTransform.origY + textTransform.origHNorm
      : textTransform.origY;

    const signX = corner.includes('w') ? -1 : 1;
    const signY = corner.includes('n') ? -1 : 1;

    const spanXPt = Math.max(10, (pt.x - anchorX) * baseWidth * signX);
    const spanYPt = Math.max(10, (pt.y - anchorY) * baseHeight * signY);
    const origDiagPt = Math.max(
      20,
      Math.hypot(textTransform.origWNorm * baseWidth, textTransform.origHNorm * baseHeight)
    );

    const rawScale = Math.hypot(spanXPt, spanYPt) / origDiagPt;
    const nextFontSize = Math.max(
      8,
      Math.min(120, Math.round(textTransform.origFontSize * rawScale))
    );
    const actualRatio = nextFontSize / textTransform.origFontSize;

    const nextX = corner.includes('w')
      ? Math.max(0, anchorX - textTransform.origWNorm * actualRatio)
      : anchorX;
    const nextY = corner.includes('n')
      ? Math.max(0, anchorY - textTransform.origHNorm * actualRatio)
      : anchorY;

    setTextTransform((prev) =>
      prev
        ? {
            ...prev,
            curX: Math.min(0.95, nextX),
            curY: Math.min(0.95, nextY),
            curFontSize: nextFontSize,
          }
        : null
    );
  };

  const endTextTransform = (e: PointerEvent<HTMLDivElement>, ann: TextAnnotation) => {
    if (!textTransform || textTransform.id !== ann.id || textTransform.pointerId !== e.pointerId) {
      return;
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const { origX, origY, origFontSize, curX, curY, curFontSize } = textTransform;
    setTextTransform(null);

    const changed =
      Math.abs(curX - origX) > 0.001 ||
      Math.abs(curY - origY) > 0.001 ||
      curFontSize !== origFontSize;

    if (changed) {
      onUpdateAnnotation(pageNumber, {
        ...ann,
        x: curX,
        y: curY,
        fontSize: curFontSize,
      });
    }
  };

  const visibleAnnotations = useMemo(
    () => annotations.filter((a) => !erasedIds.has(a.id)),
    [annotations, erasedIds]
  );

  const strokePaths = useMemo(() => {
    return visibleAnnotations
      .filter((a): a is StrokeAnnotation => a.kind === 'stroke')
      .map((stroke) => {
        const outline = getStrokeOutlinePoints(stroke, baseWidth, baseHeight);
        const d = getSvgPathFromOutline(outline);
        return { stroke, d };
      });
  }, [visibleAnnotations, baseWidth, baseHeight]);

  const shapeItems = useMemo(
    () => visibleAnnotations.filter((a): a is ShapeAnnotation => a.kind === 'shape'),
    [visibleAnnotations]
  );

  const textItems = useMemo(
    () => visibleAnnotations.filter((a): a is TextAnnotation => a.kind === 'text'),
    [visibleAnnotations]
  );

  const selectedShapeOnPage = useMemo(() => {
    if (!selectedIdOnThisPage) return null;
    if (activeTool !== 'select' && activeTool !== 'shape') return null;
    return shapeItems.find((s) => s.id === selectedIdOnThisPage) ?? null;
  }, [selectedIdOnThisPage, activeTool, shapeItems]);

  const draftStrokePath = useMemo(() => {
    if (!draftStroke) return null;
    const outline = getStrokeOutlinePoints(draftStroke, baseWidth, baseHeight);
    return getSvgPathFromOutline(outline);
  }, [draftStroke, baseWidth, baseHeight]);

  const renderSvgShape = (rawShape: ShapeAnnotation) => {
    const isTransforming = shapeTransform?.id === rawShape.id;
    const shape = isTransforming
      ? { ...rawShape, ...shapeTransform.cur }
      : rawShape;

    const x = shape.x * baseWidth;
    const y = shape.y * baseHeight;
    const w = shape.width * baseWidth;
    const h = shape.height * baseHeight;
    const fill = shape.fillColor ?? 'none';
    const fillOpacity = shape.fillColor ? shape.fillOpacity : 0;
    const stroke = shape.strokeWidth > 0 ? shape.strokeColor : 'none';
    const strokeWidth = shape.strokeWidth > 0 ? shape.strokeWidth : 0;

    if (shape.shapeType === 'circle') {
      return (
        <ellipse
          key={shape.id}
          cx={x + w / 2}
          cy={y + h / 2}
          rx={w / 2}
          ry={h / 2}
          fill={fill}
          fillOpacity={fillOpacity}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      );
    }

    if (shape.shapeType === 'triangle' || shape.shapeType === 'polygon') {
      const verts = getShapeVertices(shape, baseWidth, baseHeight);
      const ptsStr = verts.map(([vx, vy]) => `${vx.toFixed(2)},${vy.toFixed(2)}`).join(' ');
      return (
        <polygon
          key={shape.id}
          points={ptsStr}
          fill={fill}
          fillOpacity={fillOpacity}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        />
      );
    }

    return (
      <rect
        key={shape.id}
        x={x}
        y={y}
        width={w}
        height={h}
        rx={2}
        fill={fill}
        fillOpacity={fillOpacity}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
    );
  };

  const cursorClass =
    activeTool === 'pen' || activeTool === 'highlighter' || activeTool === 'shape'
      ? 'cursor-crosshair'
      : activeTool === 'text'
        ? 'cursor-text'
        : activeTool === 'eraser'
          ? 'cursor-cell'
          : activeTool === 'select'
            ? 'cursor-default'
            : '';

  const shapeDisplayBox = selectedShapeOnPage
    ? shapeTransform?.id === selectedShapeOnPage.id
      ? shapeTransform.cur
      : {
          x: selectedShapeOnPage.x,
          y: selectedShapeOnPage.y,
          width: selectedShapeOnPage.width,
          height: selectedShapeOnPage.height,
        }
    : null;

  const resizeHandles: { id: ResizeHandle; posClass: string; cursorClass: string }[] = [
    { id: 'nw', posClass: '-left-1.5 -top-1.5', cursorClass: 'cursor-nwse-resize' },
    { id: 'n', posClass: 'left-1/2 -top-1.5 -translate-x-1/2', cursorClass: 'cursor-ns-resize' },
    { id: 'ne', posClass: '-right-1.5 -top-1.5', cursorClass: 'cursor-nesw-resize' },
    { id: 'e', posClass: '-right-1.5 top-1/2 -translate-y-1/2', cursorClass: 'cursor-ew-resize' },
    { id: 'se', posClass: '-bottom-1.5 -right-1.5', cursorClass: 'cursor-nwse-resize' },
    { id: 's', posClass: '-bottom-1.5 left-1/2 -translate-x-1/2', cursorClass: 'cursor-ns-resize' },
    { id: 'sw', posClass: '-bottom-1.5 -left-1.5', cursorClass: 'cursor-nesw-resize' },
    { id: 'w', posClass: '-left-1.5 top-1/2 -translate-y-1/2', cursorClass: 'cursor-ew-resize' },
  ];

  const textCorners: { id: TextCornerHandle; posClass: string; cursorClass: string }[] = [
    { id: 'nw', posClass: '-left-1.5 -top-1.5', cursorClass: 'cursor-nwse-resize' },
    { id: 'ne', posClass: '-right-1.5 -top-1.5', cursorClass: 'cursor-nesw-resize' },
    { id: 'sw', posClass: '-bottom-1.5 -left-1.5', cursorClass: 'cursor-nesw-resize' },
    { id: 'se', posClass: '-bottom-1.5 -right-1.5', cursorClass: 'cursor-nwse-resize' },
  ];

  return (
    <>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${baseWidth} ${baseHeight}`}
        className={`absolute inset-0 h-full w-full select-none ${
          isSvgInteractive ? `pointer-events-auto ${cursorClass}` : 'pointer-events-none'
        }`}
        style={{
          touchAction:
            isSvgInteractive && !stylusOnly ? 'none' : 'pan-x pan-y pinch-zoom',
        }}
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={finishSvgInteraction}
        onPointerCancel={finishSvgInteraction}
        onPointerLeave={() => setEraserCursor(null)}
      >
        {strokePaths.map(({ stroke, d }) =>
          d ? (
            <path
              key={stroke.id}
              d={d}
              fill={stroke.color}
              fillOpacity={stroke.opacity}
              className={stroke.tool === 'highlighter' ? 'mix-blend-multiply' : undefined}
            />
          ) : null
        )}

        {shapeItems.map((shape) => renderSvgShape(shape))}

        {draftStroke && draftStrokePath && (
          <path
            d={draftStrokePath}
            fill={draftStroke.color}
            fillOpacity={draftStroke.opacity}
            className={draftStroke.tool === 'highlighter' ? 'mix-blend-multiply' : undefined}
          />
        )}

        {draftShape && renderSvgShape(draftShape)}

        {activeTool === 'eraser' && eraserCursor && (
          <circle
            cx={eraserCursor.x}
            cy={eraserCursor.y}
            r={ERASER_RADIUS_PT}
            fill="rgba(244, 63, 94, 0.12)"
            stroke="rgba(244, 63, 94, 0.75)"
            strokeWidth={1.2}
            pointerEvents="none"
          />
        )}
      </svg>

      {/* Capa interactiva de textos y caja de edición de figura */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {/* Caja de selección y redimensión para la figura seleccionada */}
        {selectedShapeOnPage && shapeDisplayBox && (
          <div
            style={{
              left: `${shapeDisplayBox.x * 100}%`,
              top: `${shapeDisplayBox.y * 100}%`,
              width: `${shapeDisplayBox.width * 100}%`,
              height: `${shapeDisplayBox.height * 100}%`,
            }}
            className="pointer-events-auto absolute z-10 cursor-move border border-dashed border-[#68C934] bg-[#68C934]/[0.03]"
            onPointerDown={(e) => startShapeTransform(e, selectedShapeOnPage, 'move')}
            onPointerMove={(e) => moveShapeTransform(e, selectedShapeOnPage)}
            onPointerUp={(e) => endShapeTransform(e, selectedShapeOnPage)}
            onPointerCancel={(e) => endShapeTransform(e, selectedShapeOnPage)}
          >
            {resizeHandles.map((h) => (
              <div
                key={h.id}
                className={`absolute h-3 w-3 rounded-full border-2 border-[#1C1D1F] bg-[#68C934] shadow-sm ${h.posClass} ${h.cursorClass}`}
                onPointerDown={(e) => startShapeTransform(e, selectedShapeOnPage, h.id)}
                onPointerMove={(e) => moveShapeTransform(e, selectedShapeOnPage)}
                onPointerUp={(e) => endShapeTransform(e, selectedShapeOnPage)}
                onPointerCancel={(e) => endShapeTransform(e, selectedShapeOnPage)}
                title="Arrastra para cambiar el tamaño"
              />
            ))}

            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onReplacePageAnnotations(
                  pageNumber,
                  annotations.filter((item) => item.id !== selectedShapeOnPage.id)
                );
                onSelectAnnotation(null);
              }}
              className="absolute -right-2.5 -top-7 flex h-5 w-5 items-center justify-center rounded-full bg-[#1C1D1F] text-white shadow hover:bg-rose-600"
              title="Eliminar figura"
              aria-label="Eliminar figura"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        {/* Textos guardados (seleccionables, movibles y redimensionables por esquina) */}
        {textItems.map((ann) => {
          if (textDraft?.editingId === ann.id) return null;
          const isTransforming = textTransform?.id === ann.id;
          const posX = isTransforming ? textTransform.curX : ann.x;
          const posY = isTransforming ? textTransform.curY : ann.y;
          const displayFontSize = isTransforming ? textTransform.curFontSize : ann.fontSize;
          const isSelected =
            selectedIdOnThisPage === ann.id &&
            (activeTool === 'text' || activeTool === 'select');
          const canInteractWithText = activeTool === 'text' || activeTool === 'select';

          return (
            <div
              key={ann.id}
              style={{
                left: `${posX * 100}%`,
                top: `${posY * 100}%`,
                color: ann.color,
                fontSize: `${displayFontSize * scale}px`,
                lineHeight: 1.28,
                fontWeight: ann.bold ? 700 : 400,
                backgroundColor: ann.backgroundColor ?? 'transparent',
                padding: ann.backgroundColor
                  ? `${4 * scale}px ${6 * scale}px`
                  : `${2 * scale}px`,
              }}
              className={`group absolute whitespace-pre-wrap rounded transition-shadow ${
                canInteractWithText
                  ? isSelected
                    ? 'pointer-events-auto z-20 cursor-move ring-1 ring-[#68C934]'
                    : 'pointer-events-auto cursor-move hover:ring-1 hover:ring-[#68C934]/70'
                  : 'pointer-events-none'
              }`}
              onPointerDown={(e) => startTextMove(e, ann)}
              onPointerMove={(e) => moveTextTransform(e, ann)}
              onPointerUp={(e) => endTextTransform(e, ann)}
              onPointerCancel={(e) => endTextTransform(e, ann)}
              onDoubleClick={(e) => {
                if (!canInteractWithText) return;
                e.stopPropagation();
                setTextDraft({
                  editingId: ann.id,
                  x: ann.x,
                  y: ann.y,
                  value: ann.text,
                  color: ann.color,
                  fontSize: ann.fontSize,
                  bold: ann.bold,
                  backgroundColor: ann.backgroundColor,
                });
              }}
            >
              <span>{ann.text}</span>

              {isSelected && (
                <>
                  {textCorners.map((c) => (
                    <div
                      key={c.id}
                      className={`absolute h-3 w-3 rounded-full border-2 border-[#1C1D1F] bg-[#68C934] shadow-sm ${c.posClass} ${c.cursorClass}`}
                      onPointerDown={(e) => startTextCornerResize(e, ann, c.id)}
                      onPointerMove={(e) => moveTextTransform(e, ann)}
                      onPointerUp={(e) => endTextTransform(e, ann)}
                      onPointerCancel={(e) => endTextTransform(e, ann)}
                      title="Estira desde una esquina para agrandar o achicar el texto"
                    />
                  ))}

                  {isTransforming && textTransform.mode !== 'move' && (
                    <span className="pointer-events-none absolute -top-6 left-0 whitespace-nowrap rounded bg-[#1C1D1F] px-1.5 py-0.5 text-[10px] font-semibold text-[#68C934] shadow">
                      {displayFontSize} pt
                    </span>
                  )}
                </>
              )}

              {canInteractWithText && (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onReplacePageAnnotations(
                      pageNumber,
                      annotations.filter((item) => item.id !== ann.id)
                    );
                    if (selectedIdOnThisPage === ann.id) {
                      onSelectAnnotation(null);
                    }
                  }}
                  className={`absolute -right-2.5 -top-2.5 h-5 w-5 items-center justify-center rounded-full bg-[#1C1D1F] text-white shadow hover:bg-rose-600 ${
                    isSelected ? 'flex' : 'hidden group-hover:flex'
                  }`}
                  title="Eliminar texto"
                  aria-label="Eliminar texto"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}

        {/* Editor inline al crear o editar texto */}
        {textDraft && (
          <div
            style={{
              left: `${textDraft.x * 100}%`,
              top: `${textDraft.y * 100}%`,
            }}
            className="pointer-events-auto absolute z-30"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <textarea
              autoFocus
              rows={2}
              value={textDraft.value}
              onChange={(e) =>
                setTextDraft((prev) => (prev ? { ...prev, value: e.target.value } : null))
              }
              onBlur={commitTextDraft}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setTextDraft(null);
                } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  commitTextDraft();
                }
              }}
              placeholder="Escribe aquí..."
              style={{
                color: textDraft.color,
                fontSize: `${textDraft.fontSize * scale}px`,
                lineHeight: 1.28,
                fontWeight: textDraft.bold ? 700 : 400,
                backgroundColor: textDraft.backgroundColor ?? 'rgba(255,255,255,0.88)',
                minWidth: `${Math.max(150, 140 * scale)}px`,
              }}
              className="resize rounded-lg border-2 border-[#68C934] px-2 py-1 shadow-lg outline-none"
            />
          </div>
        )}
      </div>
    </>
  );
}
