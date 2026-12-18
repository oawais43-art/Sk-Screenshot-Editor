import React, { useRef, useState } from 'react';
import {
  Upload,
  ScanText,
  Wand2,
  Download,
  Clock,
  Trash2,
  Image as ImageIcon,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { SessionImageItem, SiteSettings } from '../types/editor';

interface DashboardProps {
  settings: SiteSettings;
  recentImages: SessionImageItem[];
  onUploadFile: (file: File) => void;
  onOpenRecent: (item: SessionImageItem) => void;
  onRemoveRecent: (id: string) => void;
}

const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];

export const Dashboard: React.FC<DashboardProps> = ({
  settings,
  recentImages,
  onUploadFile,
  onOpenRecent,
  onRemoveRecent,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validateAndLoad = (file: File | undefined) => {
    setError(null);
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ACCEPTED_TYPES.includes(file.type) && !['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
      setError('Unsupported format. Please upload a PNG, JPG, JPEG, or WEBP screenshot.');
      return;
    }
    onUploadFile(file);
  };

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl border border-cyan-500/20 bg-gradient-to-br from-[#0D152E] via-[#091024] to-[#050814] p-6 shadow-2xl shadow-cyan-950/40 sm:p-10">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-cyan-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-blue-600/15 blur-3xl" />

        <div className="relative z-10 grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3.5 py-1 text-xs font-semibold text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" />
              OCR + Pixel-Accurate Screenshot Studio
            </span>
            <h2 className="text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">
              {settings.heroTitle}
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              {settings.heroDescription}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-500/25 transition hover:scale-[1.02] active:scale-[0.99]"
                style={{
                  background: `linear-gradient(135deg, ${settings.accentColor}, #67E8F9)`,
                }}
              >
                <Upload className="h-4 w-4" />
                Upload Screenshot
              </button>
              <span className="text-xs text-slate-400">
                Supports PNG, JPG, JPEG, WEBP &bull; No login required
              </span>
            </div>
          </div>

          {/* Drag & Drop Zone */}
          <div className="lg:col-span-6">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                validateAndLoad(e.dataTransfer.files?.[0]);
              }}
              onClick={() => inputRef.current?.click()}
              className={`glass-card flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition duration-200 sm:p-12 ${
                isDragging
                  ? 'border-cyan-400 bg-cyan-500/10 shadow-lg shadow-cyan-500/20'
                  : 'border-cyan-500/30 hover:border-cyan-400/70'
              }`}
            >
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-400/30">
                <ImageIcon className="h-8 w-8" />
              </div>
              <p className="text-base font-semibold text-white">
                Drag &amp; drop your screenshot here
              </p>
              <p className="mt-1 text-xs text-slate-400 sm:text-sm">
                or tap to browse files from your device
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {['PNG', 'JPG', 'JPEG', 'WEBP'].map((fmt) => (
                  <span
                    key={fmt}
                    className="rounded-md border border-slate-700 bg-slate-900/80 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300"
                  >
                    {fmt}
                  </span>
                ))}
              </div>
              <input
                ref={inputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  validateAndLoad(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>

            {error && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{error}</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* First-Time Instructions */}
      <section className="mt-10">
        <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-cyan-400">
          How It Works
        </h3>
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { icon: Upload, title: '1. Upload Screenshot', text: settings.instructions[0] },
            { icon: ScanText, title: '2. Detect & Edit Text', text: settings.instructions[1] },
            { icon: Wand2, title: '3. Reconstruct & Export', text: settings.instructions[2] },
          ].map((step, idx) => (
            <div key={idx} className="glass-card rounded-2xl p-5 transition hover:border-cyan-400/40">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
                <step.icon className="h-5 w-5" />
              </div>
              <h4 className="text-sm font-bold text-white">{step.title}</h4>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
                {step.text}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Session Recent Images */}
      <section className="mt-10">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
              Recently Edited (Current Session)
            </h3>
          </div>
          <span className="text-xs text-slate-400">{recentImages.length} item(s)</span>
        </div>

        {recentImages.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center text-sm text-slate-400">
            No screenshots edited yet in this session. Upload a screenshot above to get started.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recentImages.map((item) => (
              <div
                key={item.id}
                className="glass-card group overflow-hidden rounded-2xl transition hover:border-cyan-400/50"
              >
                <div
                  onClick={() => onOpenRecent(item)}
                  className="relative aspect-video cursor-pointer overflow-hidden bg-slate-950"
                >
                  <img
                    src={item.thumbnailUrl}
                    alt={item.name}
                    className="h-full w-full object-contain transition duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">{item.name}</p>
                    <p className="text-[11px] text-slate-400">
                      {item.width}&times;{item.height} &bull;{' '}
                      {new Date(item.updatedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <a
                      href={item.editedUrl}
                      download={`edited-${item.name.replace(/\.[^.]+$/, '')}.png`}
                      title="Download PNG"
                      className="rounded-lg p-1.5 text-slate-300 hover:bg-cyan-500/20 hover:text-cyan-300"
                    >
                      <Download className="h-4 w-4" />
                    </a>
                    <button
                      onClick={() => onRemoveRecent(item.id)}
                      title="Remove from session"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
};
