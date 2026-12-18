import React, { useEffect, useState } from 'react';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { Dashboard } from './components/Dashboard';
import { EditorWorkspace } from './components/EditorWorkspace';
import { AdminPanel } from './components/AdminPanel';
import { DEFAULT_SITE_SETTINGS, fetchPublicConfig, trackEvent } from './services/api';
import { SessionImageItem, SiteSettings } from './types/editor';

const SESSION_STORAGE_KEY = 'sk_screenshot_editor_recent_v1';

function createThumbnail(dataUrl: string, maxW = 480): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxW / img.naturalWidth);
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * scale);
      c.height = Math.round(img.naturalHeight * scale);
      const ctx = c.getContext('2d');
      ctx?.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.8));
    };
    img.src = dataUrl;
  });
}

export function App() {
  const [view, setView] = useState<'dashboard' | 'editor' | 'admin'>('dashboard');
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [aiInpaintAvailable, setAiInpaintAvailable] = useState(false);

  const [recentImages, setRecentImages] = useState<SessionImageItem[]>(() => {
    try {
      const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SessionImageItem[]) : [];
    } catch {
      return [];
    }
  });

  const [activeDoc, setActiveDoc] = useState<{
    id: string;
    name: string;
    originalUrl: string;
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    fetchPublicConfig().then(({ config }) => {
      setSettings(config.settings);
      setAiInpaintAvailable(config.capabilities.aiInpaintAvailable);
      document.title = `${config.settings.appName} – ${config.settings.subtitle}`;
    });
  }, []);

  const persistRecent = (items: SessionImageItem[]) => {
    setRecentImages(items);
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore sessionStorage quota limits for very large screenshots
    }
  };

  const handleUploadFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onload = async () => {
        const id = `doc-${crypto.randomUUID()}`;
        const thumb = await createThumbnail(dataUrl);
        const item: SessionImageItem = {
          id,
          name: file.name,
          thumbnailUrl: thumb,
          originalUrl: dataUrl,
          editedUrl: dataUrl,
          width: img.naturalWidth,
          height: img.naturalHeight,
          updatedAt: new Date().toISOString(),
        };
        persistRecent([item, ...recentImages].slice(0, 8));
        setActiveDoc({
          id,
          name: file.name,
          originalUrl: dataUrl,
          width: img.naturalWidth,
          height: img.naturalHeight,
        });
        setView('editor');
        void trackEvent('session');
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleOpenRecent = (item: SessionImageItem) => {
    setActiveDoc({
      id: item.id,
      name: item.name,
      originalUrl: item.editedUrl || item.originalUrl,
      width: item.width,
      height: item.height,
    });
    setView('editor');
  };

  const handleSaveSessionSnapshot = async (editedUrl: string, width: number, height: number) => {
    if (!activeDoc) return;
    const thumb = await createThumbnail(editedUrl);
    persistRecent(
      recentImages.map((item) =>
        item.id === activeDoc.id
          ? { ...item, editedUrl, thumbnailUrl: thumb, width, height, updatedAt: new Date().toISOString() }
          : item
      )
    );
  };

  return (
    <div
      className="flex min-h-screen flex-col text-slate-50"
      style={{ backgroundColor: '#050814' }}
    >
      <Navbar
        settings={settings}
        currentView={view}
        onNavigate={(target) => setView(target)}
      />

      {view === 'dashboard' && (
        <Dashboard
          settings={settings}
          recentImages={recentImages}
          onUploadFile={handleUploadFile}
          onOpenRecent={handleOpenRecent}
          onRemoveRecent={(id) => persistRecent(recentImages.filter((r) => r.id !== id))}
        />
      )}

      {view === 'editor' && activeDoc && (
        <EditorWorkspace
          key={activeDoc.id}
          fileName={activeDoc.name}
          originalUrl={activeDoc.originalUrl}
          initialWidth={activeDoc.width}
          initialHeight={activeDoc.height}
          aiInpaintAvailable={aiInpaintAvailable}
          onSaveSessionSnapshot={handleSaveSessionSnapshot}
        />
      )}

      {view === 'admin' && (
        <AdminPanel
          onSettingsUpdated={(updated) => {
            setSettings(updated);
            document.title = `${updated.appName} – ${updated.subtitle}`;
          }}
        />
      )}

      {view !== 'editor' && <Footer />}
    </div>
  );
}

export default App;
