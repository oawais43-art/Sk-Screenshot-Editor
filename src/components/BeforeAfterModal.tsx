import React, { useState } from 'react';
import { X, Columns, SlidersHorizontal, Download } from 'lucide-react';

interface BeforeAfterModalProps {
  originalUrl: string;
  editedUrl: string;
  fileName: string;
  onClose: () => void;
}

export const BeforeAfterModal: React.FC<BeforeAfterModalProps> = ({
  originalUrl,
  editedUrl,
  fileName,
  onClose,
}) => {
  const [mode, setMode] = useState<'side-by-side' | 'slider'>('side-by-side');
  const [splitPos, setSplitPos] = useState(50);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="glass-card flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700/70 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <h3 className="text-base font-bold text-white">Before &amp; After Comparison</h3>
            <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-xs">
              <button
                onClick={() => setMode('side-by-side')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium ${
                  mode === 'side-by-side' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                <Columns className="h-3.5 w-3.5" />
                Side by Side
              </button>
              <button
                onClick={() => setMode('slider')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium ${
                  mode === 'slider' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Split Slider
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={editedUrl}
              download={`edited-${fileName.replace(/\.[^.]+$/, '')}.png`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
            >
              <Download className="h-4 w-4" />
              Download Result
            </a>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4 sm:p-6">
          {mode === 'side-by-side' ? (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <span className="inline-block rounded-md bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-300">
                  Original
                </span>
                <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
                  <img src={originalUrl} alt="Original" className="mx-auto max-h-[65vh] object-contain" />
                </div>
              </div>
              <div className="space-y-2">
                <span className="inline-block rounded-md bg-cyan-500/20 px-2.5 py-1 text-xs font-semibold text-cyan-300">
                  Edited
                </span>
                <div className="overflow-hidden rounded-xl border border-cyan-500/40 bg-slate-950">
                  <img src={editedUrl} alt="Edited" className="mx-auto max-h-[65vh] object-contain" />
                </div>
              </div>
            </div>
          ) : (
            <div className="mx-auto flex max-w-4xl flex-col items-center gap-4">
              <div className="relative w-full overflow-hidden rounded-xl border border-cyan-500/30 bg-slate-950 select-none">
                <img src={editedUrl} alt="Edited" className="block w-full object-contain max-h-[62vh]" />
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
                >
                  <img
                    src={originalUrl}
                    alt="Original"
                    className="block w-full object-contain max-h-[62vh]"
                  />
                </div>
                <div
                  className="pointer-events-none absolute inset-y-0 w-0.5 bg-cyan-400 shadow-[0_0_10px_#22d3ee]"
                  style={{ left: `${splitPos}%` }}
                />
                <span className="absolute left-3 top-3 rounded bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white">
                  Original
                </span>
                <span className="absolute right-3 top-3 rounded bg-cyan-500/80 px-2 py-0.5 text-[11px] font-semibold text-slate-950">
                  Edited
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={splitPos}
                onChange={(e) => setSplitPos(Number(e.target.value))}
                className="w-full max-w-md accent-cyan-400"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
