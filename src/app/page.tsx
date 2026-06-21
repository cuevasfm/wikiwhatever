'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Sidebar } from '@/components/layout/Sidebar';
import { MainPanel } from '@/components/layout/MainPanel';
import { useIsMobile } from '@/hooks/useIsMobile';
import type { IndexResult, SearchResult } from '@/types';

function WikiApp() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isMobile = useIsMobile();

  const [openFile, setOpenFile] = useState<string | null>(null);
  const [isIndexing, setIsIndexing] = useState(false);
  const [indexResult, setIndexResult] = useState<IndexResult | null>(null);
  const [homeSignal, setHomeSignal] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Restaurar archivo desde URL al montar
  useEffect(() => {
    const file = searchParams.get('file');
    if (file) setOpenFile(file);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // En mobile: cerrar el sidebar automáticamente al abrir un archivo
  useEffect(() => {
    if (isMobile && openFile) setSidebarOpen(false);
  }, [isMobile, openFile]);

  // Al rotar de mobile a desktop: cerrar el drawer (ya no aplica)
  useEffect(() => {
    if (!isMobile) setSidebarOpen(false);
  }, [isMobile]);

  function handleGoHome() {
    setOpenFile(null);
    setHomeSignal(k => k + 1);
    router.push('/', { scroll: false });
  }

  function handleFileOpen(path: string, _highlightResult?: SearchResult) {
    setOpenFile(path);
    router.push(`/?file=${encodeURIComponent(path)}`, { scroll: false });
  }

  function handleIndexComplete(result: IndexResult) {
    setIsIndexing(false);
    setIndexResult(result);
  }

  function handleIndexError(message: string) {
    setIsIndexing(false);
    console.error('[index error]', message);
  }

  function handleFileSaved() {
    if (isIndexing) return;
    setIsIndexing(true);
    fetch('/api/embed', { method: 'POST' })
      .then((r) => r.json())
      .then((data) => handleIndexComplete(data.result ?? { total: 0, indexed: 0, skipped: 0, errors: [] }))
      .catch(() => handleIndexError('No se pudo re-indexar el archivo'));
  }

  function openSidebar() { setSidebarOpen(true); }
  function closeSidebar() { setSidebarOpen(false); }

  return (
    <div
      style={{
        display: 'flex',
        height: '100%',
        overflow: 'hidden',
        // En mobile el sidebar sale del flujo (position: fixed en Fase 3),
        // el main panel ocupa el 100% del ancho
        flexDirection: 'row',
      }}
    >
      <Sidebar
        openFile={openFile}
        onFileClick={handleFileOpen}
        onIndexStart={() => setIsIndexing(true)}
        onIndexComplete={handleIndexComplete}
        onIndexError={handleIndexError}
        isIndexing={isIndexing}
        onGoHome={handleGoHome}
        mobileOpen={sidebarOpen}
        onMobileClose={closeSidebar}
      />
      <MainPanel
        openFile={openFile}
        onFileOpen={handleFileOpen}
        indexResult={indexResult}
        onFileSaved={handleFileSaved}
        goHomeSignal={homeSignal}
        onOpenSidebar={openSidebar}
        isMobile={isMobile}
      />
    </div>
  );
}

export default function Home() {
  return (
    <Suspense>
      <WikiApp />
    </Suspense>
  );
}
