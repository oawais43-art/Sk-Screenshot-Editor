import React from 'react';
import { Sparkles, ShieldCheck, ArrowLeft } from 'lucide-react';
import { SiteSettings } from '../types/editor';

interface NavbarProps {
  settings: SiteSettings;
  currentView: 'dashboard' | 'editor' | 'admin';
  onNavigate: (view: 'dashboard' | 'admin') => void;
}

export const Navbar: React.FC<NavbarProps> = ({ settings, currentView, onNavigate }) => {
  return (
    <header className="sticky top-0 z-40 border-b border-cyan-500/15 bg-[#050814]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <button
          onClick={() => onNavigate('dashboard')}
          className="flex items-center gap-3 text-left transition hover:opacity-90"
        >
          {settings.logoUrl ? (
            <img
              src={settings.logoUrl}
              alt={settings.appName}
              className="h-10 w-10 rounded-xl border border-cyan-400/30 object-cover"
            />
          ) : (
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl shadow-lg shadow-cyan-500/20"
              style={{
                background: `linear-gradient(135deg, ${settings.accentColor}, #2563EB)`,
              }}
            >
              <Sparkles className="h-5 w-5 text-white" />
            </div>
          )}
          <div>
            <h1 className="text-base font-bold tracking-tight text-slate-50 sm:text-lg">
              {settings.appName}
            </h1>
            <p className="text-xs font-medium text-cyan-400">{settings.subtitle}</p>
          </div>
        </button>

        <div className="flex items-center gap-2 sm:gap-3">
          {currentView !== 'dashboard' && (
            <button
              onClick={() => onNavigate('dashboard')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-300 sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              Dashboard
            </button>
          )}
          <button
            onClick={() => onNavigate(currentView === 'admin' ? 'dashboard' : 'admin')}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
              currentView === 'admin'
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-cyan-400/40 hover:text-white'
            }`}
          >
            <ShieldCheck className="h-4 w-4 text-cyan-400" />
            <span>Admin</span>
          </button>
        </div>
      </div>
    </header>
  );
};
