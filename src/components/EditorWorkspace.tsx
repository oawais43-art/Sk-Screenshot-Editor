import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Crop,
  Maximize2,
  Type,
  Trash2,
  ScanText,
  Eraser,
  Droplets,
  Paintbrush,
  Copy,
  Square,
  Circle,
  ArrowUpRight,
  Highlighter,
  MousePointer2,
  Sparkles,
  RotateCcw,
  Download,
  Columns,
  Loader2,
  AlertTriangle,
  Check,
  X,
  AlignLeft,
  AlignCenter,
  AlignRight,
  BoxSelect,
} from 'lucide-react';
import {
  BBox,
  EditorSnapshot,
  PixelStroke,
  Point,
  ShapeAnnotation,
  TextLayer,
  ToolMode,
} from '../types/editor';
import {
  analyzeBoxColors,
  cropImageUrl,
  renderCompositeToCanvas,
  resizeImageUrl,
  rotateImageUrl,
} from '../utils/canvasEngine';
import { OCR_LANGUAGES, runScreenshotOCR } from '../utils/ocrEngine';
import { requestServerInpaint, trackEvent } from '../services/api';
import { BeforeAfterModal } from './BeforeAfterModal';
import { ExportModal } from './ExportModal';

interface EditorWorkspaceProps {
  fileName: string;
  originalUrl: string;
  initialWidth: number;
  initialHeight: number;
  aiInpaintAvailable: boolean;
  onSaveSessionSnapshot: (editedUrl: string, width: number, height: number) => void;
}

const FONT_FAMILIES = ['Inter', 'Roboto', 'Poppins', 'JetBrains Mono', 'Arial', 'Georgia'];

export const EditorWorkspace: React.FC<EditorWorkspaceProps> = ({
  fileName,
  originalUrl,
  initialWidth,
  initialHeight,
  aiInpaintAvailable,
  onSaveSessionSnapshot,
}) => {
  // Core Snapshot State + History
  const [snapshot, setSnapshot] = useState<EditorSnapshot>({
    baseImageUrl: originalUrl,
    width: initialWidth,
    height: initialHeight,
    textLayers: [],
    annotations: [],
    strokes: [],
  });
  const [history, setHistory] = useState<EditorSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<EditorSnapshot[]>([]);

  const [baseImgEl, setBaseImgEl] = useState<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Tooling & Selection State
  const [tool, setTool] = useState<ToolMode>('select');
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [selectedAnnId, setSelectedAnnId] = useState<string | null>(null);
  const [showTextBoxes, setShowTextBoxes] = useState(true);
  const [zoom, setZoom] = useState(1);

  // Brush & Shape Settings
  const [brushSize, setBrushSize] = useState(22);
  const [brushColor, setBrushColor] = useState('#22D3EE');
  const [blurRadius, setBlurRadius] = useState(12);
  const [cloneSource, setCloneSource] = useState<Point | null>(null);
  const [pickingCloneSource, setPickingCloneSource] = useState(false);

  // OCR & AI State
  const [ocrLang, setOcrLang] = useState('eng');
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatus, setOcrStatus] = useState('');
  const [inpaintLoading, setInpaintLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modals & Interactive Dragging State
  const [cropRect, setCropRect] = useState<BBox | null>(null);
  const [resizeOpen, setResizeOpen] = useState(false);
  const [resizeDims, setResizeDims] = useState({ w: initialWidth, h: initialHeight, lock: true });
  const [showBeforeAfter, setShowBeforeAfter] = useState(false);
  const [beforeAfterUrls, setBeforeAfterUrls] = useState({ orig: originalUrl, edited: originalUrl });
  const [showExport, setShowExport] = useState(false);

  // Transient Pointer Interaction State
  const interactionRef = useRef<{
    active: boolean;
    mode: 'drag-text' | 'draw-stroke' | 'draw-shape' | 'draw-crop' | 'draw-manual-text' | null;
    startPt: Point;
    originX: number;
    originY: number;
    draftStroke?: PixelStroke;
    draftAnn?: ShapeAnnotation;
    draftBox?: BBox;
  }>({ active: false, mode: null, startPt: { x: 0, y: 0 }, originX: 0, originY: 0 });

  const [draftBoxUi, setDraftBoxUi] = useState<BBox | null>(null);

  // Fit zoom automatically when image loads or changes dimensions
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const availW = Math.max(280, el.clientWidth - 48);
    const availH = Math.max(240, el.clientHeight - 48);
    const fit = Math.min(1, availW / snapshot.width, availH / snapshot.height);
    setZoom(Number(Math.max(0.15, fit).toFixed(2)));
  }, [snapshot.width, snapshot.height]);

  // Load baseImageUrl into HTMLImageElement
  useEffect(() => {
    const img = new Image();
    img.onload = () => setBaseImgEl(img);
    img.src = snapshot.baseImageUrl;
  }, [snapshot.baseImageUrl]);

  // Re-render canvas whenever snapshot or baseImgEl updates
  useEffect(() => {
    if (!baseImgEl || !canvasRef.current) return;
    renderCompositeToCanvas(
      canvasRef.current,
      baseImgEl,
      snapshot.width,
      snapshot.height,
      snapshot.textLayers,
      snapshot.annotations,
      snapshot.strokes
    );
  }, [baseImgEl, snapshot]);

  // Helper: push current snapshot to history before mutating
  const commitSnapshot = useCallback(
    (updater: (prev: EditorSnapshot) => EditorSnapshot) => {
      setSnapshot((prev) => {
        setHistory((h) => [...h.slice(-29), prev]);
        setRedoStack([]);
        return updater(prev);
      });
    },
    []
  );

  const handleUndo = () => {
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setRedoStack((r) => [...r, snapshot]);
    setSnapshot(previous);
    setSelectedTextId(null);
    setSelectedAnnId(null);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setHistory((h) => [...h, snapshot]);
    setSnapshot(next);
  };

  const handleResetEditor = () => {
    if (!window.confirm('Reset all edits and restore the original uploaded screenshot?')) return;
    setHistory([]);
    setRedoStack([]);
    setCropRect(null);
    setSelectedTextId(null);
    setSelectedAnnId(null);
    setSnapshot({
      baseImageUrl: originalUrl,
      width: initialWidth,
      height: initialHeight,
      textLayers: [],
      annotations: [],
      strokes: [],
    });
  };

  // Run OCR via Tesseract.js
  const handleRunOCR = async () => {
    if (!baseImgEl) return;
    setErrorMsg(null);
    setOcrLoading(true);
    setOcrProgress(0);
    setOcrStatus('Starting OCR...');
    try {
      const detected = await runScreenshotOCR(baseImgEl, ocrLang, (p, st) => {
        setOcrProgress(p);
        setOcrStatus(st);
      });
      if (detected.length === 0) {
        setErrorMsg(
          'No text was automatically detected. Use the "Manual Text" tool to select and edit any text region.'
        );
      } else {
        commitSnapshot((prev) => ({
          ...prev,
          // Keep user-created manual layers and replace old OCR-detected unmodified layers
          textLayers: [...prev.textLayers.filter((t) => !t.isOcrDetected), ...detected],
        }));
        setShowTextBoxes(true);
        setTool('select');
        void trackEvent('ocr');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OCR processing failed.');
    } finally {
      setOcrLoading(false);
    }
  };

  // Convert pointer event to exact canvas image pixel coordinates
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = snapshot.width / rect.width;
    const scaleY = snapshot.height / rect.height;
    return {
      x: Math.max(0, Math.min(snapshot.width, (e.clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(snapshot.height, (e.clientY - rect.top) * scaleY)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    setErrorMsg(null);

    if (tool === 'clone-stamp' && (e.altKey || pickingCloneSource || !cloneSource)) {
      setCloneSource(pt);
      setPickingCloneSource(false);
      return;
    }

    if (tool === 'select') {
      // Check text layers top-down
      const hitText = [...snapshot.textLayers]
        .reverse()
        .find(
          (l) =>
            !l.deleted &&
            pt.x >= l.x - 6 &&
            pt.x <= l.x + l.width + 6 &&
            pt.y >= l.y - 6 &&
            pt.y <= l.y + l.height + 6
        );
      if (hitText) {
        setSelectedTextId(hitText.id);
        setSelectedAnnId(null);
        interactionRef.current = {
          active: true,
          mode: 'drag-text',
          startPt: pt,
          originX: hitText.x,
          originY: hitText.y,
        };
        return;
      }

      // Check annotations
      const hitAnn = [...snapshot.annotations].reverse().find((a) => {
        const ax = Math.min(a.x, a.x + a.width);
        const ay = Math.min(a.y, a.y + a.height);
        const aw = Math.abs(a.width);
        const ah = Math.abs(a.height);
        return pt.x >= ax - 8 && pt.x <= ax + aw + 8 && pt.y >= ay - 8 && pt.y <= ay + ah + 8;
      });
      if (hitAnn) {
        setSelectedAnnId(hitAnn.id);
        setSelectedTextId(null);
      } else {
        setSelectedTextId(null);
        setSelectedAnnId(null);
      }
      return;
    }

    if (tool === 'add-text') {
      const id = `manual-${crypto.randomUUID()}`;
      const newLayer: TextLayer = {
        id,
        text: 'New Text',
        originalText: '',
        x: Math.round(pt.x),
        y: Math.round(pt.y),
        width: 160,
        height: 36,
        originBBox: null,
        reconstructOrigin: false,
        bgFillColor: 'transparent',
        fontSize: 24,
        fontFamily: 'Inter',
        fontWeight: '600',
        color: brushColor,
        align: 'left',
        isOcrDetected: false,
      };
      commitSnapshot((prev) => ({ ...prev, textLayers: [...prev.textLayers, newLayer] }));
      setSelectedTextId(id);
      setTool('select');
      return;
    }

    if (tool === 'manual-text') {
      interactionRef.current = {
        active: true,
        mode: 'draw-manual-text',
        startPt: pt,
        originX: pt.x,
        originY: pt.y,
        draftBox: { x: pt.x, y: pt.y, width: 0, height: 0 },
      };
      setDraftBoxUi({ x: pt.x, y: pt.y, width: 0, height: 0 });
      return;
    }

    if (tool === 'crop') {
      interactionRef.current = {
        active: true,
        mode: 'draw-crop',
        startPt: pt,
        originX: pt.x,
        originY: pt.y,
      };
      setCropRect({ x: pt.x, y: pt.y, width: 0, height: 0 });
      return;
    }

    if (
      tool === 'repair-brush' ||
      tool === 'blur-brush' ||
      tool === 'draw-brush' ||
      tool === 'clone-stamp'
    ) {
      const kindMap: Record<string, PixelStroke['kind']> = {
        'repair-brush': 'repair',
        'blur-brush': 'blur',
        'draw-brush': 'draw',
        'clone-stamp': 'clone',
      };
      const draftStroke: PixelStroke = {
        id: `stroke-${crypto.randomUUID()}`,
        kind: kindMap[tool],
        points: [pt],
        size: brushSize,
        color: brushColor,
        blurRadius,
        cloneSource: tool === 'clone-stamp' && cloneSource ? cloneSource : undefined,
      };
      interactionRef.current = {
        active: true,
        mode: 'draw-stroke',
        startPt: pt,
        originX: pt.x,
        originY: pt.y,
        draftStroke,
      };
      // Live preview by pushing snapshot once on pointer down
      commitSnapshot((prev) => ({ ...prev, strokes: [...prev.strokes, draftStroke] }));
      return;
    }

    if (tool === 'rect' || tool === 'circle' || tool === 'arrow' || tool === 'highlight') {
      const draftAnn: ShapeAnnotation = {
        id: `ann-${crypto.randomUUID()}`,
        kind: tool,
        x: pt.x,
        y: pt.y,
        width: 0,
        height: 0,
        color: tool === 'highlight' ? '#FACC15' : brushColor,
        strokeWidth: tool === 'highlight' ? 0 : Math.max(2, Math.round(brushSize / 4)),
        opacity: tool === 'highlight' ? 0.38 : 1,
      };
      interactionRef.current = {
        active: true,
        mode: 'draw-shape',
        startPt: pt,
        originX: pt.x,
        originY: pt.y,
        draftAnn,
      };
      commitSnapshot((prev) => ({ ...prev, annotations: [...prev.annotations, draftAnn] }));
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const inter = interactionRef.current;
    if (!inter.active) return;
    const pt = getCanvasPoint(e);

    if (inter.mode === 'drag-text' && selectedTextId) {
      const dx = pt.x - inter.startPt.x;
      const dy = pt.y - inter.startPt.y;
      setSnapshot((prev) => ({
        ...prev,
        textLayers: prev.textLayers.map((l) =>
          l.id === selectedTextId
            ? {
                ...l,
                x: Math.round(inter.originX + dx),
                y: Math.round(inter.originY + dy),
                reconstructOrigin: Boolean(l.originBBox),
              }
            : l
        ),
      }));
    } else if (inter.mode === 'draw-stroke' && inter.draftStroke) {
      const id = inter.draftStroke.id;
      setSnapshot((prev) => ({
        ...prev,
        strokes: prev.strokes.map((s) => (s.id === id ? { ...s, points: [...s.points, pt] } : s)),
      }));
    } else if (inter.mode === 'draw-shape' && inter.draftAnn) {
      const id = inter.draftAnn.id;
      setSnapshot((prev) => ({
        ...prev,
        annotations: prev.annotations.map((a) =>
          a.id === id ? { ...a, width: pt.x - inter.startPt.x, height: pt.y - inter.startPt.y } : a
        ),
      }));
    } else if (inter.mode === 'draw-crop') {
      const x = Math.min(inter.startPt.x, pt.x);
      const y = Math.min(inter.startPt.y, pt.y);
      setCropRect({
        x,
        y,
        width: Math.abs(pt.x - inter.startPt.x),
        height: Math.abs(pt.y - inter.startPt.y),
      });
    } else if (inter.mode === 'draw-manual-text') {
      const box = {
        x: Math.min(inter.startPt.x, pt.x),
        y: Math.min(inter.startPt.y, pt.y),
        width: Math.abs(pt.x - inter.startPt.x),
        height: Math.abs(pt.y - inter.startPt.y),
      };
      inter.draftBox = box;
      setDraftBoxUi(box);
    }
  };

  const handlePointerUp = () => {
    const inter = interactionRef.current;
    if (!inter.active) return;

    if (inter.mode === 'draw-manual-text' && inter.draftBox && canvasRef.current) {
      const box = inter.draftBox;
      setDraftBoxUi(null);
      if (box.width > 12 && box.height > 10) {
        const ctx = canvasRef.current.getContext('2d', { willReadFrequently: true });
        const sampled = ctx
          ? analyzeBoxColors(ctx, box)
          : { bgColor: '#ffffff', textColor: '#0f172a', isBoldLikely: false };
        const id = `manual-region-${crypto.randomUUID()}`;
        const layer: TextLayer = {
          id,
          text: 'Edited Text',
          originalText: '',
          x: Math.round(box.x),
          y: Math.round(box.y),
          width: Math.round(box.width),
          height: Math.round(box.height),
          originBBox: {
            x: Math.round(box.x),
            y: Math.round(box.y),
            width: Math.round(box.width),
            height: Math.round(box.height),
          },
          reconstructOrigin: true,
          bgFillColor: sampled.bgColor,
          fontSize: Math.max(11, Math.round(box.height * 0.72)),
          fontFamily: 'Inter',
          fontWeight: sampled.isBoldLikely ? '700' : '500',
          color: sampled.textColor,
          align: 'left',
          isOcrDetected: false,
        };
        commitSnapshot((prev) => ({ ...prev, textLayers: [...prev.textLayers, layer] }));
        setSelectedTextId(id);
        setTool('select');
      }
    }

    interactionRef.current = { active: false, mode: null, startPt: { x: 0, y: 0 }, originX: 0, originY: 0 };
  };

  // Bake current composite to a new base image (used for Crop / Rotate / Resize / AI Inpaint)
  const bakeCurrentCanvas = (): HTMLCanvasElement | null => {
    if (!baseImgEl) return null;
    const offscreen = document.createElement('canvas');
    renderCompositeToCanvas(
      offscreen,
      baseImgEl,
      snapshot.width,
      snapshot.height,
      snapshot.textLayers,
      snapshot.annotations,
      snapshot.strokes
    );
    return offscreen;
  };

  const handleApplyCrop = () => {
    if (!cropRect || cropRect.width < 10 || cropRect.height < 10) return;
    const baked = bakeCurrentCanvas();
    if (!baked) return;
    const res = cropImageUrl(baked, cropRect);
    commitSnapshot(() => ({
      baseImageUrl: res.dataUrl,
      width: res.width,
      height: res.height,
      textLayers: [],
      annotations: [],
      strokes: [],
    }));
    setCropRect(null);
    setTool('select');
  };

  const handleRotate = () => {
    const baked = bakeCurrentCanvas();
    if (!baked) return;
    const res = rotateImageUrl(baked, 90);
    commitSnapshot(() => ({
      baseImageUrl: res.dataUrl,
      width: res.width,
      height: res.height,
      textLayers: [],
      annotations: [],
      strokes: [],
    }));
  };

  const handleApplyResize = () => {
    const baked = bakeCurrentCanvas();
    if (!baked) return;
    const res = resizeImageUrl(baked, resizeDims.w, resizeDims.h);
    commitSnapshot(() => ({
      baseImageUrl: res.dataUrl,
      width: res.width,
      height: res.height,
      textLayers: [],
      annotations: [],
      strokes: [],
    }));
    setResizeOpen(false);
  };

  // Server-side AI Inpainting for selected text region
  const handleServerAiInpaint = async (layer: TextLayer) => {
    const bbox = layer.originBBox || { x: layer.x, y: layer.y, width: layer.width, height: layer.height };
    const baked = bakeCurrentCanvas();
    if (!baked) return;

    setInpaintLoading(true);
    setErrorMsg(null);
    try {
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = snapshot.width;
      maskCanvas.height = snapshot.height;
      const mCtx = maskCanvas.getContext('2d')!;
      mCtx.fillStyle = '#000000';
      mCtx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);
      mCtx.fillStyle = '#FFFFFF';
      mCtx.fillRect(bbox.x - 4, bbox.y - 4, bbox.width + 8, bbox.height + 8);

      const inpaintedBaseUrl = await requestServerInpaint(
        baked.toDataURL('image/png'),
        maskCanvas.toDataURL('image/png')
      );

      commitSnapshot((prev) => ({
        baseImageUrl: inpaintedBaseUrl,
        width: prev.width,
        height: prev.height,
        textLayers: prev.textLayers.map((l) =>
          l.id === layer.id ? { ...l, originBBox: null, reconstructOrigin: false } : l
        ),
        annotations: [],
        strokes: [],
      }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI Inpainting request failed.');
    } finally {
      setInpaintLoading(false);
    }
  };

  const updateSelectedText = (patch: Partial<TextLayer>) => {
    if (!selectedTextId) return;
    setSnapshot((prev) => ({
      ...prev,
      textLayers: prev.textLayers.map((l) => (l.id === selectedTextId ? { ...l, ...patch } : l)),
    }));
  };

  const handleDeleteSelected = () => {
    if (selectedTextId) {
      commitSnapshot((prev) => ({
        ...prev,
        textLayers: prev.textLayers
          .map((l) => {
            if (l.id !== selectedTextId) return l;
            // If it came from OCR/manual region, mark deleted so background reconstructs
            return l.originBBox ? { ...l, deleted: true, reconstructOrigin: true } : null;
          })
          .filter(Boolean) as TextLayer[],
      }));
      setSelectedTextId(null);
    } else if (selectedAnnId) {
      commitSnapshot((prev) => ({
        ...prev,
        annotations: prev.annotations.filter((a) => a.id !== selectedAnnId),
      }));
      setSelectedAnnId(null);
    }
  };

  const handleOpenBeforeAfter = () => {
    const baked = bakeCurrentCanvas();
    if (!baked) return;
    const editedUrl = baked.toDataURL('image/png');
    setBeforeAfterUrls({ orig: originalUrl, edited: editedUrl });
    onSaveSessionSnapshot(editedUrl, snapshot.width, snapshot.height);
    setShowBeforeAfter(true);
  };

  const handleExport = (format: 'png' | 'jpeg', quality: number) => {
    const baked = bakeCurrentCanvas();
    if (!baked) return;
    const mime = format === 'png' ? 'image/png' : 'image/jpeg';
    const dataUrl = baked.toDataURL(mime, quality);
    const link = document.createElement('a');
    const base = fileName.replace(/\.[^.]+$/, '') || 'screenshot';
    link.download = `${base}-edited.${format === 'png' ? 'png' : 'jpg'}`;
    link.href = dataUrl;
    link.click();
    onSaveSessionSnapshot(baked.toDataURL('image/png'), snapshot.width, snapshot.height);
    void trackEvent('export');
  };

  const selectedLayer = snapshot.textLayers.find((l) => l.id === selectedTextId && !l.deleted);

  const toolButtons: { id: ToolMode; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'select', label: 'Select', icon: MousePointer2 },
    { id: 'manual-text', label: 'Manual Region', icon: BoxSelect },
    { id: 'add-text', label: 'Add Text', icon: Type },
    { id: 'repair-brush', label: 'Repair Brush', icon: Eraser },
    { id: 'blur-brush', label: 'Blur', icon: Droplets },
    { id: 'clone-stamp', label: 'Clone/Cover', icon: Copy },
    { id: 'draw-brush', label: 'Brush', icon: Paintbrush },
    { id: 'rect', label: 'Rectangle', icon: Square },
    { id: 'circle', label: 'Circle', icon: Circle },
    { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
    { id: 'highlight', label: 'Highlight', icon: Highlighter },
    { id: 'crop', label: 'Crop', icon: Crop },
  ];

  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-[#050814]">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 bg-[#091024] px-3 py-2.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={handleUndo}
            disabled={history.length === 0}
            title="Undo"
            className="rounded-lg border border-slate-700/80 bg-slate-900 p-2 text-slate-200 transition hover:border-cyan-400/50 disabled:opacity-35"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="Redo"
            className="rounded-lg border border-slate-700/80 bg-slate-900 p-2 text-slate-200 transition hover:border-cyan-400/50 disabled:opacity-35"
          >
            <Redo2 className="h-4 w-4" />
          </button>

          <div className="mx-1 h-5 w-px bg-slate-700/70" />

          <button
            onClick={() => setZoom((z) => Math.max(0.15, Number((z - 0.15).toFixed(2))))}
            title="Zoom Out"
            className="rounded-lg border border-slate-700/80 bg-slate-900 p-2 text-slate-200 hover:border-cyan-400/50"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="min-w-[46px] text-center font-mono text-xs text-cyan-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.15).toFixed(2))))}
            title="Zoom In"
            className="rounded-lg border border-slate-700/80 bg-slate-900 p-2 text-slate-200 hover:border-cyan-400/50"
          >
            <ZoomIn className="h-4 w-4" />
          </button>

          <div className="mx-1 h-5 w-px bg-slate-700/70" />

          <button
            onClick={handleRotate}
            title="Rotate 90°"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/50"
          >
            <RotateCw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Rotate</span>
          </button>
          <button
            onClick={() => {
              setResizeDims({ w: snapshot.width, h: snapshot.height, lock: true });
              setResizeOpen(true);
            }}
            title="Resize Image"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/50"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Resize</span>
          </button>
          <button
            onClick={handleDeleteSelected}
            disabled={!selectedTextId && !selectedAnnId}
            title="Delete Selected Layer"
            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-35"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Delete</span>
          </button>
        </div>

        {/* OCR + Compare + Reset + Export */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-cyan-500/30 bg-slate-900/90 p-0.5">
            <select
              value={ocrLang}
              onChange={(e) => setOcrLang(e.target.value)}
              aria-label="OCR Language"
              className="bg-transparent px-2 py-1 text-xs text-slate-200 outline-none"
            >
              {OCR_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="bg-slate-900">
                  {l.label}
                </option>
              ))}
            </select>
            <button
              onClick={handleRunOCR}
              disabled={ocrLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-60"
            >
              {ocrLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ScanText className="h-3.5 w-3.5" />
              )}
              {ocrLoading ? `${Math.round(ocrProgress * 100)}%` : 'Detect Text (OCR)'}
            </button>
          </div>

          <button
            onClick={handleOpenBeforeAfter}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-cyan-400/50"
          >
            <Columns className="h-3.5 w-3.5 text-cyan-400" />
            Before &amp; After
          </button>

          <button
            onClick={handleResetEditor}
            title="Reset Editor"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-rose-400/50 hover:text-rose-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Reset</span>
          </button>

          <button
            onClick={() => setShowExport(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-400 to-blue-500 px-4 py-1.5 text-xs font-bold text-slate-950 shadow-md shadow-cyan-500/20 hover:opacity-95"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </button>
        </div>
      </div>

      {/* Status / Error Banner */}
      {(ocrLoading || errorMsg) && (
        <div className="border-b border-slate-800 bg-slate-950/90 px-4 py-2 text-xs">
          {ocrLoading && (
            <div className="flex items-center gap-3 text-cyan-300">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="capitalize">
                {ocrStatus} ({Math.round(ocrProgress * 100)}%)
              </span>
            </div>
          )}
          {errorMsg && (
            <div className="flex items-center justify-between gap-2 text-amber-300">
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                {errorMsg}
              </span>
              <button onClick={() => setErrorMsg(null)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Workspace Grid */}
      <div className="flex flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Left Tool Dock (horizontal scroll on mobile, vertical on desktop) */}
        <aside className="flex shrink-0 gap-1 overflow-x-auto border-b border-cyan-500/10 bg-[#080E20] p-2 lg:w-20 lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r">
          {toolButtons.map((tb) => {
            const Icon = tb.icon;
            const active = tool === tb.id;
            return (
              <button
                key={tb.id}
                onClick={() => {
                  setTool(tb.id);
                  if (tb.id !== 'crop') setCropRect(null);
                }}
                className={`flex shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-[10px] font-medium transition lg:w-full ${
                  active
                    ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-400/60'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="whitespace-nowrap">{tb.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Center Canvas Viewport */}
        <div
          ref={containerRef}
          className="relative flex flex-1 items-center justify-center overflow-auto bg-[radial-gradient(#162244_1px,transparent_1px)] [background-size:20px_20px] p-4 sm:p-6"
        >
          {/* Floating Crop Action Bar */}
          {tool === 'crop' && cropRect && cropRect.width > 10 && (
            <div className="fixed bottom-24 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-cyan-400/40 bg-slate-900/95 px-4 py-2 shadow-xl">
              <span className="font-mono text-xs text-slate-300">
                {Math.round(cropRect.width)} &times; {Math.round(cropRect.height)}
              </span>
              <button
                onClick={handleApplyCrop}
                className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-3 py-1 text-xs font-bold text-slate-950"
              >
                <Check className="h-3.5 w-3.5" /> Apply Crop
              </button>
              <button
                onClick={() => setCropRect(null)}
                className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs text-slate-300"
              >
                Cancel
              </button>
            </div>
          )}

          {/* Canvas + Interactive Overlays Wrapper */}
          <div
            className="relative shrink-0 shadow-2xl shadow-black/70 ring-1 ring-white/10"
            style={{
              width: snapshot.width * zoom,
              height: snapshot.height * zoom,
            }}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              style={{ width: '100%', height: '100%', touchAction: 'none' }}
              className={`block rounded-sm ${
                tool === 'select' ? 'cursor-default' : 'cursor-crosshair'
              }`}
            />

            {/* Selectable Bounding Boxes Overlay */}
            {showTextBoxes &&
              snapshot.textLayers
                .filter((l) => !l.deleted)
                .map((layer) => {
                  const isSel = layer.id === selectedTextId;
                  return (
                    <div
                      key={layer.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedTextId(layer.id);
                        setTool('select');
                      }}
                      style={{
                        left: layer.x * zoom,
                        top: layer.y * zoom,
                        width: Math.max(18, layer.width * zoom),
                        height: Math.max(16, layer.height * zoom),
                      }}
                      className={`pointer-events-auto absolute rounded transition-colors ${
                        isSel
                          ? 'border-2 border-cyan-400 bg-cyan-400/15 shadow-[0_0_0_2px_rgba(34,211,238,0.25)]'
                          : 'border border-dashed border-cyan-400/55 hover:border-cyan-300 hover:bg-cyan-400/10'
                      }`}
                    />
                  );
                })}

            {/* Manual Text Box Draft Preview */}
            {draftBoxUi && (
              <div
                style={{
                  left: draftBoxUi.x * zoom,
                  top: draftBoxUi.y * zoom,
                  width: draftBoxUi.width * zoom,
                  height: draftBoxUi.height * zoom,
                }}
                className="pointer-events-none absolute border-2 border-dashed border-amber-400 bg-amber-400/15"
              />
            )}

            {/* Crop Selection Preview */}
            {cropRect && (
              <div
                style={{
                  left: cropRect.x * zoom,
                  top: cropRect.y * zoom,
                  width: cropRect.width * zoom,
                  height: cropRect.height * zoom,
                }}
                className="pointer-events-none absolute border-2 border-cyan-300 bg-cyan-400/10 shadow-[0_0_0_9999px_rgba(0,0,0,0.5)]"
              />
            )}

            {/* Clone Stamp Source Marker */}
            {tool === 'clone-stamp' && cloneSource && (
              <div
                style={{ left: cloneSource.x * zoom - 8, top: cloneSource.y * zoom - 8 }}
                className="pointer-events-none absolute h-4 w-4 rounded-full border-2 border-amber-400 bg-amber-400/30"
              />
            )}
          </div>
        </div>

        {/* Right Inspector Panel */}
        <aside className="w-full shrink-0 overflow-y-auto border-t border-cyan-500/15 bg-[#080E20] p-4 lg:w-80 lg:border-l lg:border-t-0">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-400">
              Inspector &amp; Properties
            </h3>
            <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-300">
              <input
                type="checkbox"
                checked={showTextBoxes}
                onChange={(e) => setShowTextBoxes(e.target.checked)}
                className="accent-cyan-400"
              />
              Show Boxes
            </label>
          </div>

          {/* Codia-style OCR text replacement list */}
          {snapshot.textLayers.filter((layer) => layer.isOcrDetected && !layer.deleted).length > 0 && (
            <div className="mb-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-300">Detected Text · Replace</h4>
                <span className="rounded-full bg-cyan-500/10 px-2 py-1 text-[10px] text-cyan-300">
                  {snapshot.textLayers.filter((layer) => layer.isOcrDetected && !layer.deleted).length} lines
                </span>
              </div>
              {snapshot.textLayers.filter((layer) => layer.isOcrDetected && !layer.deleted).map((layer, index) => (
                <div key={layer.id} className="rounded-xl border border-slate-700 bg-slate-900/80 p-3">
                  <label className="mb-1 block text-[11px] text-slate-400">Original: {layer.originalText || layer.text || `Text ${index + 1}`}</label>
                  <textarea
                    rows={2}
                    value={layer.text}
                    onFocus={() => setSelectedTextId(layer.id)}
                    onChange={(e) => setSnapshot((prev) => ({
                      ...prev,
                      textLayers: prev.textLayers.map((item) => item.id === layer.id
                        ? { ...item, text: e.target.value, reconstructOrigin: Boolean(item.originBBox) }
                        : item),
                    }))}
                    className="w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    aria-label={`Replacement text ${index + 1}`}
                  />
                </div>
              ))}
              <p className="text-[10px] leading-relaxed text-slate-500">Edit any detected line above. Export applies the replacement text; original pixels are reconstructed where the OCR region supports it.</p>
            </div>
          )}

          {/* Selected Text Layer Inspector */}
          {selectedLayer ? (
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Text Content</label>
                <textarea
                  rows={3}
                  value={selectedLayer.text}
                  onChange={(e) =>
                    updateSelectedText({
                      text: e.target.value,
                      reconstructOrigin: Boolean(selectedLayer.originBBox),
                    })
                  }
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Font Family</label>
                  <select
                    value={selectedLayer.fontFamily}
                    onChange={(e) =>
                      updateSelectedText({
                        fontFamily: e.target.value,
                        reconstructOrigin: Boolean(selectedLayer.originBBox),
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                  >
                    {FONT_FAMILIES.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Weight</label>
                  <select
                    value={selectedLayer.fontWeight}
                    onChange={(e) =>
                      updateSelectedText({
                        fontWeight: e.target.value as TextLayer['fontWeight'],
                        reconstructOrigin: Boolean(selectedLayer.originBBox),
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                  >
                    <option value="400">Regular (400)</option>
                    <option value="500">Medium (500)</option>
                    <option value="600">SemiBold (600)</option>
                    <option value="700">Bold (700)</option>
                    <option value="800">ExtraBold (800)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Font Size (px)</label>
                  <input
                    type="number"
                    min={8}
                    max={220}
                    value={selectedLayer.fontSize}
                    onChange={(e) =>
                      updateSelectedText({
                        fontSize: Math.max(8, Number(e.target.value)),
                        reconstructOrigin: Boolean(selectedLayer.originBBox),
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Text Color</label>
                  <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1">
                    <input
                      type="color"
                      value={selectedLayer.color}
                      onChange={(e) =>
                        updateSelectedText({
                          color: e.target.value,
                          reconstructOrigin: Boolean(selectedLayer.originBBox),
                        })
                      }
                      className="h-6 w-8 cursor-pointer border-0 bg-transparent"
                    />
                    <span className="font-mono text-[11px] text-slate-300">
                      {selectedLayer.color}
                    </span>
                  </div>
                </div>
              </div>

              {/* Alignment & Position */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Align</label>
                  <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-0.5">
                    {(
                      [
                        ['left', AlignLeft],
                        ['center', AlignCenter],
                        ['right', AlignRight],
                      ] as const
                    ).map(([align, Icon]) => (
                      <button
                        key={align}
                        onClick={() =>
                          updateSelectedText({
                            align,
                            reconstructOrigin: Boolean(selectedLayer.originBBox),
                          })
                        }
                        className={`flex-1 rounded p-1 ${
                          selectedLayer.align === align
                            ? 'bg-cyan-500 text-slate-950'
                            : 'text-slate-400'
                        }`}
                      >
                        <Icon className="mx-auto h-3.5 w-3.5" />
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">X</label>
                  <input
                    type="number"
                    value={selectedLayer.x}
                    onChange={(e) =>
                      updateSelectedText({
                        x: Number(e.target.value),
                        reconstructOrigin: Boolean(selectedLayer.originBBox),
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Y</label>
                  <input
                    type="number"
                    value={selectedLayer.y}
                    onChange={(e) =>
                      updateSelectedText({
                        y: Number(e.target.value),
                        reconstructOrigin: Boolean(selectedLayer.originBBox),
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono text-xs text-white"
                  />
                </div>
              </div>

              {/* Background Reconstruction Controls */}
              <div className="space-y-2 rounded-xl border border-slate-700/80 bg-slate-900/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Background Reconstruction
                </p>
                {selectedLayer.originBBox && (
                  <button
                    onClick={() =>
                      updateSelectedText({ reconstructOrigin: !selectedLayer.reconstructOrigin })
                    }
                    className="w-full rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20"
                  >
                    {selectedLayer.reconstructOrigin
                      ? 'Re-applied Local Pixel Fill'
                      : 'Reconstruct Background (Local Pixels)'}
                  </button>
                )}

                <button
                  onClick={() => handleServerAiInpaint(selectedLayer)}
                  disabled={inpaintLoading}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-indigo-400/40 bg-indigo-500/15 px-3 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25 disabled:opacity-50"
                >
                  {inpaintLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {aiInpaintAvailable
                    ? 'AI Inpaint Region (Server API)'
                    : 'AI Inpaint (API Not Configured)'}
                </button>
                <p className="text-[10px] leading-snug text-slate-400">
                  Local reconstruction interpolates surrounding pixels cleanly. Server AI Inpainting
                  connects to a configured backend API.
                </p>
              </div>

              <button
                onClick={handleDeleteSelected}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Text Layer
              </button>
            </div>
          ) : (
            /* Brush / Shape / General Settings */
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs text-slate-300">
                <p className="font-semibold text-white">
                  Active Tool: <span className="capitalize text-cyan-300">{tool.replace('-', ' ')}</span>
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {tool === 'select' &&
                    'Click "Detect Text (OCR)" or tap any bounding box to edit text, font, color, and position.'}
                  {tool === 'manual-text' &&
                    'Drag a box over any text in the screenshot to reconstruct its background and replace the text.'}
                  {tool === 'clone-stamp' &&
                    'Hold Alt+Click (or use "Pick Source" below) to sample pixels, then paint to cover details.'}
                  {tool === 'repair-brush' &&
                    'Paint over artifacts or leftover text to patch using surrounding pixel colors.'}
                  {tool === 'blur-brush' &&
                    'Paint over sensitive details (emails, keys, numbers) to blur them out.'}
                  {tool === 'crop' && 'Drag across the canvas to define a crop area.'}
                </p>
              </div>

              {tool === 'clone-stamp' && (
                <button
                  onClick={() => setPickingCloneSource(true)}
                  className={`w-full rounded-xl border px-3 py-2 text-xs font-semibold ${
                    pickingCloneSource
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-slate-700 bg-slate-900 text-slate-200'
                  }`}
                >
                  {pickingCloneSource
                    ? 'Tap anywhere on canvas to set source...'
                    : cloneSource
                    ? `Source Set (${Math.round(cloneSource.x)}, ${Math.round(cloneSource.y)}) – Re-pick`
                    : 'Pick Clone Source Point'}
                </button>
              )}

              <div>
                <div className="mb-1 flex justify-between text-xs text-slate-300">
                  <span>Brush / Stroke Size</span>
                  <span className="font-mono text-cyan-300">{brushSize}px</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={100}
                  value={brushSize}
                  onChange={(e) => setBrushSize(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </div>

              {tool === 'blur-brush' && (
                <div>
                  <div className="mb-1 flex justify-between text-xs text-slate-300">
                    <span>Blur Strength</span>
                    <span className="font-mono text-cyan-300">{blurRadius}px</span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={32}
                    value={blurRadius}
                    onChange={(e) => setBlurRadius(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs text-slate-300">Primary Color</label>
                <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2">
                  <input
                    type="color"
                    value={brushColor}
                    onChange={(e) => setBrushColor(e.target.value)}
                    className="h-7 w-10 cursor-pointer border-0 bg-transparent"
                  />
                  <span className="font-mono text-xs text-slate-200">{brushColor}</span>
                </div>
              </div>

              <div className="border-t border-slate-800 pt-3 text-[11px] text-slate-400">
                <div className="flex justify-between">
                  <span>Dimensions:</span>
                  <span className="font-mono text-slate-200">
                    {snapshot.width} &times; {snapshot.height} px
                  </span>
                </div>
                <div className="mt-1 flex justify-between">
                  <span>Text Layers:</span>
                  <span className="font-mono text-slate-200">
                    {snapshot.textLayers.filter((l) => !l.deleted).length}
                  </span>
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Resize Modal */}
      {resizeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="glass-card w-full max-w-sm rounded-2xl p-5">
            <h4 className="text-sm font-bold text-white">Resize Screenshot</h4>
            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs text-slate-400">Width (px)</label>
                <input
                  type="number"
                  value={resizeDims.w}
                  onChange={(e) => {
                    const w = Math.max(16, Number(e.target.value));
                    const ratio = snapshot.height / snapshot.width;
                    setResizeDims((d) => ({ ...d, w, h: d.lock ? Math.round(w * ratio) : d.h }));
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Height (px)</label>
                <input
                  type="number"
                  value={resizeDims.h}
                  onChange={(e) => {
                    const h = Math.max(16, Number(e.target.value));
                    const ratio = snapshot.width / snapshot.height;
                    setResizeDims((d) => ({ ...d, h, w: d.lock ? Math.round(h * ratio) : d.w }));
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={resizeDims.lock}
                  onChange={(e) => setResizeDims((d) => ({ ...d, lock: e.target.checked }))}
                  className="accent-cyan-400"
                />
                Maintain aspect ratio
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setResizeOpen(false)}
                  className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-300"
                >
                  Cancel
                </button>
                <button
                  onClick={handleApplyResize}
                  className="rounded-lg bg-cyan-500 px-4 py-1.5 text-xs font-bold text-slate-950"
                >
                  Apply Resize
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showBeforeAfter && (
        <BeforeAfterModal
          originalUrl={beforeAfterUrls.orig}
          editedUrl={beforeAfterUrls.edited}
          fileName={fileName}
          onClose={() => setShowBeforeAfter(false)}
        />
      )}

      {showExport && (
        <ExportModal
          width={snapshot.width}
          height={snapshot.height}
          fileName={fileName}
          onExport={handleExport}
          onClose={() => setShowExport(false)}
        />
      )}
    </div>
  );
};
