import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  LogOut,
  Save,
  BarChart3,
  Palette,
  Globe,
  Cpu,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { AdminStats, SiteSettings } from '../types/editor';
import {
  adminLogin,
  adminLogout,
  fetchAdminDashboard,
  updateAdminSettings,
} from '../services/api';

interface AdminPanelProps {
  onSettingsUpdated: (settings: SiteSettings) => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({ onSettingsUpdated }) => {
  const [authenticated, setAuthenticated] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [envStatus, setEnvStatus] = useState<{
    inpaintUrlConfigured: boolean;
    inpaintKeyConfigured: boolean;
    inpaintProvider: string;
    adminPasswordCustomized: boolean;
  } | null>(null);

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const loadDashboard = async () => {
    setCheckingAuth(true);
    try {
      const data = await fetchAdminDashboard();
      setSettings(data.settings);
      setStats(data.stats);
      setEnvStatus(data.envStatus);
      setAuthenticated(true);
    } catch {
      setAuthenticated(false);
    } finally {
      setCheckingAuth(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      await adminLogin(username, password);
      await loadDashboard();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed.');
    }
  };

  const handleLogout = async () => {
    await adminLogout();
    setAuthenticated(false);
    setUsername('');
    setPassword('');
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setSaveMessage(null);
    try {
      const updated = await updateAdminSettings(settings);
      setSettings(updated);
      onSettingsUpdated(updated);
      setSaveMessage('Settings saved and published.');
    } catch (err) {
      setSaveMessage(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (checkingAuth) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-slate-400">
        Verifying admin session...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <form onSubmit={handleLogin} className="glass-card w-full max-w-md rounded-2xl p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Admin Control Panel</h2>
              <p className="text-xs text-slate-400">Sign in to manage branding, stats &amp; theme</p>
            </div>
          </div>

          {authError && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{authError}</span>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Username</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-cyan-300 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/20"
            >
              Sign In
            </button>
          </div>
          <p className="mt-4 text-[11px] text-slate-500">
            Configure credentials via server environment variables (`ADMIN_USERNAME`,
            `ADMIN_PASSWORD`). Backend server must be running.
          </p>
        </form>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-white">Admin Dashboard</h2>
          <p className="text-xs text-slate-400">
            Manage site identity, theme, homepage copy, and monitor server integrations
          </p>
        </div>
        <button
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-rose-400/50 hover:text-rose-300"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>

      {/* Live Usage Statistics */}
      {stats && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Screenshots Opened', value: stats.totalSessions },
            { label: 'OCR Detections Run', value: stats.totalOcrRuns },
            { label: 'High-Res Exports', value: stats.totalExports },
            { label: 'AI Inpaint Requests', value: stats.totalInpaintRequests },
          ].map((card) => (
            <div key={card.label} className="glass-card rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>{card.label}</span>
                <BarChart3 className="h-4 w-4 text-cyan-400" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white">{card.value}</p>
            </div>
          ))}
        </section>
      )}

      {/* Server-Side AI API Status (No Secret Keys Displayed) */}
      {envStatus && (
        <section className="glass-card rounded-2xl p-5">
          <div className="mb-3 flex items-center gap-2">
            <Cpu className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm font-bold text-white">Server-Side AI &amp; Environment Status</h3>
          </div>
          <div className="grid gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <p className="text-slate-400">AI_INPAINT_API_URL</p>
              <p
                className={`mt-1 font-semibold ${
                  envStatus.inpaintUrlConfigured ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                {envStatus.inpaintUrlConfigured ? 'Configured on Server' : 'Not Set in .env'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <p className="text-slate-400">AI_INPAINT_API_KEY</p>
              <p
                className={`mt-1 font-semibold ${
                  envStatus.inpaintKeyConfigured ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                {envStatus.inpaintKeyConfigured ? 'Secured on Server' : 'Not Set in .env'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <p className="text-slate-400">AI_INPAINT_PROVIDER</p>
              <p className="mt-1 font-mono font-semibold text-cyan-300">
                {envStatus.inpaintProvider}
              </p>
            </div>
          </div>
          <p className="mt-3 text-[11px] text-slate-400">
            Secret keys are read exclusively from server environment variables and are never
            transmitted to the browser.
          </p>
        </section>
      )}

      {/* Site & Theme Settings Form */}
      {settings && (
        <form onSubmit={handleSaveSettings} className="glass-card space-y-6 rounded-2xl p-6">
          <div className="grid gap-6 md:grid-cols-2">
            {/* Branding */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Globe className="h-4 w-4 text-cyan-400" />
                <span>Website Name &amp; Logo</span>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">Application Name</label>
                <input
                  type="text"
                  value={settings.appName}
                  onChange={(e) => setSettings({ ...settings, appName: e.target.value })}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">Subtitle</label>
                <input
                  type="text"
                  value={settings.subtitle}
                  onChange={(e) => setSettings({ ...settings, subtitle: e.target.value })}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Custom Logo URL (Optional)
                </label>
                <input
                  type="text"
                  placeholder="https://example.com/logo.png"
                  value={settings.logoUrl}
                  onChange={(e) => setSettings({ ...settings, logoUrl: e.target.value })}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            {/* Theme & Homepage */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Palette className="h-4 w-4 text-cyan-400" />
                <span>Theme &amp; Homepage Content</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-slate-300">Primary Color</label>
                  <input
                    type="color"
                    value={settings.primaryColor}
                    onChange={(e) => setSettings({ ...settings, primaryColor: e.target.value })}
                    className="h-9 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">Accent Cyan Color</label>
                  <input
                    type="color"
                    value={settings.accentColor}
                    onChange={(e) => setSettings({ ...settings, accentColor: e.target.value })}
                    className="h-9 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">Hero Title</label>
                <input
                  type="text"
                  value={settings.heroTitle}
                  onChange={(e) => setSettings({ ...settings, heroTitle: e.target.value })}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">Hero Description</label>
                <textarea
                  rows={3}
                  value={settings.heroDescription}
                  onChange={(e) => setSettings({ ...settings, heroDescription: e.target.value })}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
            {saveMessage ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                {saveMessage}
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-cyan-300 px-5 py-2.5 text-xs font-bold text-slate-950 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      )}
    </main>
  );
};
