import React, { useState } from 'react';
import { Download, X, CheckCircle2 } from 'lucide-react';

interface ExportModalProps {
  width: number;
  height: number;
  fileName: string;
  onExport: (format: 'png' | 'jpeg', quality: number) => void;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  width,
  height,
  fileName,
  onExport,
  onClose,
}) => {
  const [format, setFormat] = useState<'png' | 'jpeg'>('png');
  const [quality, setQuality] = useState(0.95);

  const baseName = fileName.replace(/\.[^.]+$/, '') || 'screenshot';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="glass-card w-full max-w-md rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-700/70 pb-3">
          <h3 className="text-base font-bold text-white">Export High-Resolution Image</h3>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div className="rounded-xl border border-cyan-500/20 bg-slate-900/70 p-3 text-xs text-slate-300">
            <div className="flex items-center justify-between">
              <span>Output Resolution:</span>
              <span className="font-mono font-semibold text-cyan-300">
                {width} &times; {height} px
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Original quality preserved &bull; Zero watermark</span>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Format
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setFormat('png')}
                className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                  format === 'png'
                    ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                }`}
              >
                PNG (Lossless)
              </button>
              <button
                onClick={() => setFormat('jpeg')}
                className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                  format === 'jpeg'
                    ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                }`}
              >
                JPG (Compressed)
              </button>
            </div>
          </div>

          {format === 'jpeg' && (
            <div>
              <div className="mb-1 flex justify-between text-xs text-slate-300">
                <span>JPG Quality</span>
                <span className="font-mono text-cyan-300">{Math.round(quality * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.6}
                max={1}
                step={0.01}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>
          )}

          <p className="text-xs text-slate-400">
            Filename:{' '}
            <span className="font-mono text-slate-200">
              {baseName}-edited.{format === 'png' ? 'png' : 'jpg'}
            </span>
          </p>

          <button
            onClick={() => {
              onExport(format, quality);
              onClose();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-cyan-300 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/25 transition hover:opacity-95"
          >
            <Download className="h-4 w-4" />
            Download {format.toUpperCase()}
          </button>
        </div>
      </div>
    </div>
  );
};
