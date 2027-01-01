import { useEffect, useRef, useState, useCallback } from 'react';
import { Crop, Lasso, RotateCcw, Eraser, Check, X } from 'lucide-react';
import { ReferencePhoto } from '../core/comfyRefEngine';

type EditMode = 'crop' | 'lasso';

interface Point {
  x: number;
  y: number;
}

interface RefEditorCanvasProps {
  item: ReferencePhoto;
  currentDataUrl: string;
  hasEdits: boolean;
  onApply: (dataUrl: string) => void;
  onRevert: () => void;
  onClose?: () => void;
}

export function RefEditorCanvas({
  item,
  currentDataUrl,
  hasEdits,
  onApply,
  onRevert,
  onClose,
}: RefEditorCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [mode, setMode] = useState<EditMode>('crop');
  const [resizeMax, setResizeMax] = useState<number>(1024);
  const [imgSize, setImgSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [points, setPoints] = useState<Point[]>([]);
  const [cropStart, setCropStart] = useState<Point | null>(null);
  const [cropEnd, setCropEnd] = useState<Point | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  const redraw = useCallback(
    (
      nextMode = mode,
      nextPoints = points,
      nextStart = cropStart,
      nextEnd = cropEnd,
      drawing = isDrawing,
    ) => {
      const canvas = canvasRef.current;
      const img = imgRef.current;
      if (!canvas || !img) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      if (nextMode === 'lasso' && nextPoints.length > 1) {
        ctx.save();
        ctx.strokeStyle = '#3b82f6';
        ctx.fillStyle = 'rgba(59, 130, 246, 0.22)';
        ctx.lineWidth = Math.max(2, canvas.width / 240);
        ctx.beginPath();
        ctx.moveTo(nextPoints[0].x, nextPoints[0].y);
        for (let i = 1; i < nextPoints.length; i++) {
          ctx.lineTo(nextPoints[i].x, nextPoints[i].y);
        }
        if (!drawing && nextPoints.length > 2) {
          ctx.closePath();
          ctx.fill();
        }
        ctx.stroke();
        ctx.restore();
      } else if (nextMode === 'crop' && nextStart && nextEnd) {
        const x = Math.min(nextStart.x, nextEnd.x);
        const y = Math.min(nextStart.y, nextEnd.y);
        const w = Math.abs(nextEnd.x - nextStart.x);
        const h = Math.abs(nextEnd.y - nextStart.y);
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        if (w > 1 && h > 1) {
          ctx.clearRect(x, y, w, h);
          ctx.drawImage(img, x, y, w, h, x, y, w, h);
          ctx.strokeStyle = '#3b82f6';
          ctx.lineWidth = Math.max(2, canvas.width / 240);
          ctx.strokeRect(x, y, w, h);
        }
        ctx.restore();
      }
    },
    [mode, points, cropStart, cropEnd, isDrawing],
  );

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const scale = Math.min(1, 1000 / Math.max(img.width, img.height));
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      setImgSize({ w: img.width, h: img.height });
      setPoints([]);
      setCropStart(null);
      setCropEnd(null);
      redraw(mode, [], null, null, false);
    };
    img.src = currentDataUrl;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentDataUrl, item.id]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  const getCanvasPoint = (clientX: number, clientY: number): Point => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(canvas.width, (clientX - rect.left) * (canvas.width / rect.width))),
      y: Math.max(0, Math.min(canvas.height, (clientY - rect.top) * (canvas.height / rect.height))),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e.clientX, e.clientY);
    setIsDrawing(true);
    if (mode === 'lasso') {
      setPoints([pt]);
    } else {
      setCropStart(pt);
      setCropEnd(pt);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const pt = getCanvasPoint(e.clientX, e.clientY);
    if (mode === 'lasso') {
      setPoints((prev) => [...prev, pt]);
    } else {
      setCropEnd(pt);
    }
  };

  const handlePointerUp = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
  };

  const handleApply = () => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;

    let out = document.createElement('canvas');
    const octx = out.getContext('2d');
    if (!octx) return;

    if (mode === 'lasso' && points.length > 2) {
      let minX = canvas.width;
      let minY = canvas.height;
      let maxX = 0;
      let maxY = 0;
      points.forEach((p) => {
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      });
      out.width = Math.max(16, Math.round(maxX - minX));
      out.height = Math.max(16, Math.round(maxY - minY));
      octx.beginPath();
      octx.moveTo(points[0].x - minX, points[0].y - minY);
      for (let i = 1; i < points.length; i++) {
        octx.lineTo(points[i].x - minX, points[i].y - minY);
      }
      octx.closePath();
      octx.clip();
      octx.drawImage(img, -minX, -minY, canvas.width, canvas.height);
    } else if (mode === 'crop' && cropStart && cropEnd) {
      const x = Math.round(Math.min(cropStart.x, cropEnd.x));
      const y = Math.round(Math.min(cropStart.y, cropEnd.y));
      const w = Math.max(16, Math.round(Math.abs(cropEnd.x - cropStart.x)));
      const h = Math.max(16, Math.round(Math.abs(cropEnd.y - cropStart.y)));
      out.width = w;
      out.height = h;
      octx.drawImage(img, x, y, w, h, 0, 0, w, h);
    } else {
      out.width = canvas.width;
      out.height = canvas.height;
      octx.drawImage(img, 0, 0, canvas.width, canvas.height);
    }

    if (resizeMax > 0) {
      const ms = Math.max(out.width, out.height);
      if (ms !== resizeMax) {
        const s = resizeMax / ms;
        const rc = document.createElement('canvas');
        rc.width = Math.max(32, Math.round((out.width * s) / 8) * 8);
        rc.height = Math.max(32, Math.round((out.height * s) / 8) * 8);
        rc.getContext('2d')?.drawImage(out, 0, 0, rc.width, rc.height);
        out = rc;
      }
    }

    onApply(out.toDataURL('image/png'));
    setPoints([]);
    setCropStart(null);
    setCropEnd(null);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setMode('crop');
              setPoints([]);
              setCropStart(null);
              setCropEnd(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
              mode === 'crop'
                ? 'bg-[#17263d] border-[#3b82f6] text-white'
                : 'bg-[#151b26] border-[#263042] text-[#c4cddb] hover:text-white'
            }`}
          >
            <Crop className="w-3.5 h-3.5" />
            Crop Box
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('lasso');
              setPoints([]);
              setCropStart(null);
              setCropEnd(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
              mode === 'lasso'
                ? 'bg-[#17263d] border-[#3b82f6] text-white'
                : 'bg-[#151b26] border-[#263042] text-[#c4cddb] hover:text-white'
            }`}
          >
            <Lasso className="w-3.5 h-3.5" />
            Lasso
          </button>
          <button
            type="button"
            onClick={() => {
              setPoints([]);
              setCropStart(null);
              setCropEnd(null);
            }}
            className="px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 bg-[#151b26] hover:bg-[#1e2636] border border-[#263042] text-[#c4cddb] cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            Clear
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-[#8a96a8] font-mono-tabular">
            {imgSize.w > 0 ? `${imgSize.w}×${imgSize.h}` : ''}
          </span>
          <label className="inline-flex items-center gap-1.5 text-xs text-[#9aa4b2]">
            Resize
            <select
              aria-label="Resize target dimension"
              value={resizeMax}
              onChange={(e) => setResizeMax(Number(e.target.value) || 0)}
              className="bg-[#0b0e14] border border-[#242e3f] rounded-lg px-2 py-1 text-xs font-mono-tabular text-white"
            >
              <option value={0}>Original</option>
              <option value={512}>512px</option>
              <option value={768}>768px</option>
              <option value={1024}>1024px</option>
              <option value={1280}>1280px</option>
            </select>
          </label>
        </div>
      </div>

      <div className="w-full max-h-[380px] overflow-auto rounded-lg border border-dashed border-[#344156] checker-canvas flex items-center justify-center p-2">
        <canvas
          ref={canvasRef}
          data-testid="ref-editor-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className="max-w-full max-h-[356px] w-auto h-auto block cursor-crosshair touch-none"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[#8a96a8]">
          Loose head-and-shoulders crop preserves glasses and facial geometry best for Qwen-Image-2.1.
        </p>
        <div className="flex items-center gap-2">
          {hasEdits && (
            <button
              type="button"
              onClick={onRevert}
              className="px-3 py-1.5 rounded-lg bg-[#161c27] hover:bg-[#1f2838] border border-[#2a364b] text-xs font-medium text-[#e2e8f0] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Revert Original
            </button>
          )}
          <button
            type="button"
            onClick={handleApply}
            className="px-3.5 py-1.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            Apply Edit
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-[#161c27] hover:bg-[#1f2838] border border-[#2a364b] text-xs font-medium text-[#cbd5e1] cursor-pointer"
            >
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function RefEditorModal({
  item,
  currentDataUrl,
  hasEdits,
  onApply,
  onRevert,
  onClose,
}: RefEditorCanvasProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit Reference Photo"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-[#11151d] border border-[#253044] rounded-xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#1d2430]">
          <h3 className="text-sm font-semibold text-white">
            Edit Reference — {item.name}
          </h3>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close reference editor"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8a96a8] hover:text-white hover:bg-[#1a2232] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="p-4 overflow-y-auto">
          <RefEditorCanvas
            item={item}
            currentDataUrl={currentDataUrl}
            hasEdits={hasEdits}
            onApply={(url) => {
              onApply(url);
              onClose?.();
            }}
            onRevert={() => {
              onRevert();
              onClose?.();
            }}
            onClose={onClose}
          />
        </div>
      </div>
    </div>
  );
}
