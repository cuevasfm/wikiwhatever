'use client';

import { useEffect, useRef, useState } from 'react';
import { SearchBar } from '@/components/SearchBar';
import { SearchResults } from '@/components/SearchResults';
import { DocumentViewer } from '@/components/DocumentViewer';
import { MobileTopBar } from '@/components/MobileTopBar';
import type { SearchResult, IndexResult } from '@/types';

interface Props {
  openFile: string | null;
  onFileOpen: (path: string, highlightResult?: SearchResult) => void;
  indexResult: IndexResult | null;
  onFileSaved?: () => void;
  goHomeSignal?: number;
  // Mobile top bar — implementado en Fase 4
  onOpenSidebar?: () => void;
  isMobile?: boolean;
}

type PanelView = 'welcome' | 'search-results' | 'document';

const EXAMPLES = [
  '¿Cómo funciona la autenticación?',
  '¿Qué pasa durante una interrupción de Redis?',
  '¿Cuánto tiempo viven los access tokens?',
];

export function MainPanel({ openFile, onFileOpen, indexResult, onFileSaved, goHomeSignal, onOpenSidebar, isMobile }: Props) {
  const [view, setView] = useState<PanelView>('welcome');
  const [fileContent, setFileContent] = useState<string | null>(null);
  const [fileRawContent, setFileRawContent] = useState<string>('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [lastQuery, setLastQuery] = useState('');
  const [highlightResult, setHighlightResult] = useState<SearchResult | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [isIndexed, setIsIndexed] = useState(false);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [resultsAnimKey, setResultsAnimKey] = useState(0);

  // Rastrea la vista real antes de abrir un documento — evita regresar
  // a resultados de búsqueda si el usuario llegó desde el sidebar
  const viewRef = useRef<PanelView>('welcome');
  viewRef.current = view;
  const prevViewRef = useRef<'welcome' | 'search-results'>('welcome');

  useEffect(() => {
    fetch('/api/embed')
      .then((r) => r.json())
      .then((d) => setIsIndexed(d.indexed > 0))
      .catch(() => {});
  }, [indexResult]);

  useEffect(() => {
    if (!goHomeSignal) return;
    setView('welcome');
    setHighlightResult(null);
  }, [goHomeSignal]);

  useEffect(() => {
    if (!openFile) return;
    // Captura la vista de origen antes de cambiar a 'document'
    if (viewRef.current !== 'document') {
      prevViewRef.current = viewRef.current as 'welcome' | 'search-results';
    }
    setIsLoadingFile(true);
    setFileError(null);
    fetch(`/api/file?path=${encodeURIComponent(openFile)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        setFileContent(data.content);
        setFileRawContent(data.rawContent ?? '');
        setView('document');
      })
      .catch((err: Error) => setFileError(err.message))
      .finally(() => setIsLoadingFile(false));
  }, [openFile]);

  async function handleSearch(query: string) {
    setLastQuery(query);
    setIsSearching(true);

    if (view === 'welcome') {
      setIsTransitioning(true);
      setTimeout(() => {
        setView('search-results');
        setIsTransitioning(false);
        setResultsAnimKey(k => k + 1);
      }, 280);
    } else {
      setResultsAnimKey(k => k + 1);
    }

    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Search failed');
      setSearchResults(data.results);
    } catch (err) {
      console.error(err);
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  }

  function handleSelectResult(result: SearchResult) {
    setHighlightResult(result);
    if (openFile === result.document_path) {
      setView('document');
    } else {
      onFileOpen(result.document_path, result);
    }
  }

  function handleWikilinkClick(target: string) {
    const normalized = target.toLowerCase().replace(/\.md$/, '');
    fetch('/api/files')
      .then((r) => r.json())
      .then((tree) => {
        const match = findFileByName(tree, normalized);
        if (match) { setHighlightResult(null); onFileOpen(match); }
      })
      .catch(() => {});
  }

  async function handleSave(newRawContent: string) {
    if (!openFile) throw new Error('No file open');
    const res = await fetch('/api/file', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: openFile, content: newRawContent }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Save failed');
    setFileContent(data.content);
    setFileRawContent(data.rawContent);
    onFileSaved?.();
  }

  return (
    <main style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--bg-main)' }}>

      {/* Top bar mobile — hamburger + título dinámico (Fase 4) */}
      {isMobile && (
        <MobileTopBar
          view={view}
          openFile={openFile}
          onOpenSidebar={onOpenSidebar ?? (() => {})}
          onBack={() => {
            setView(prevViewRef.current);
            setHighlightResult(null);
          }}
        />
      )}

      {/* Search bar — oculto en mobile vista documento (MobileTopBar lo reemplaza) */}
      {view !== 'welcome' && !(isMobile && view === 'document') && (
        <div style={{
          flexShrink: 0,
          padding: isMobile ? '10px 16px' : '14px 24px',
          background: 'var(--bg-main)',
          animation: 'wwSlideDown .28s ease',
        }}>
          <SearchBar onSearch={handleSearch} isSearching={isSearching} isIndexed={isIndexed} />
        </div>
      )}

      {/* Content area */}
      <div style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>

        {/* WELCOME */}
        {view === 'welcome' && (
          <div style={{
            height: '100%',
            display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: isMobile ? 'flex-start' : 'center',
            padding: isMobile ? '32px 16px 24px' : 40, textAlign: 'center',
            overflowY: isMobile ? 'auto' : undefined,
            animation: isTransitioning ? 'wwSlideUpOut .28s ease forwards' : 'wwfade .25s ease',
            pointerEvents: isTransitioning ? 'none' : undefined,
          }}>
            {/* Logo badge */}
            <div style={{
              width: isMobile ? 44 : 56,
              height: isMobile ? 44 : 56,
              borderRadius: isMobile ? 12 : 15,
              background: 'var(--accent)', color: 'var(--accent-fg)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontFamily: "'JetBrains Mono', monospace", fontWeight: 600,
              fontSize: isMobile ? 18 : 22, letterSpacing: '-0.04em',
              marginBottom: isMobile ? 16 : 22,
              flexShrink: 0,
            }}>ww</div>

            <h1 style={{ fontSize: isMobile ? 22 : 26, fontWeight: 700, letterSpacing: '-0.02em', margin: '0 0 8px', color: 'var(--fg)' }}>
              Busca en tu vault
            </h1>
            <p style={{ fontSize: 13, color: 'var(--fg-2)', margin: '0 0 24px', maxWidth: 420, lineHeight: 1.6 }}>
              {isIndexed
                ? 'Pregunta lo que sea y recibe una respuesta sintetizada con enlaces al fragmento exacto.'
                : 'Selecciona una nota del panel lateral o sube y activa el índice para buscar.'}
            </p>

            {isIndexed ? (
              <>
                {/* Search bar centrado */}
                <div style={{ width: '100%', maxWidth: isMobile ? '100%' : 500, marginBottom: 24 }}>
                  <SearchBar onSearch={handleSearch} isSearching={isSearching} isIndexed={isIndexed} />
                </div>

                {/* Ejemplos */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%', maxWidth: isMobile ? '100%' : 500 }}>
                  <div style={{
                    fontSize: 10.5, fontWeight: 600, letterSpacing: '0.04em',
                    textTransform: 'uppercase', color: 'var(--fg-3)', textAlign: 'left', marginBottom: 2,
                  }}>
                    Prueba
                  </div>
                  {EXAMPLES.map((q) => (
                    <button
                      key={q}
                      onClick={() => handleSearch(q)}
                      style={{
                        textAlign: 'left', border: '1px solid var(--border)',
                        background: 'var(--bg-side)', borderRadius: 9,
                        padding: isMobile ? '14px' : '12px 14px',
                        fontSize: 13, color: 'var(--fg)', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', gap: 10,
                        touchAction: 'manipulation',
                      }}
                      onMouseEnter={(e) => {
                        (e.currentTarget as HTMLElement).style.borderColor = 'var(--border-strong)';
                        (e.currentTarget as HTMLElement).style.background = 'var(--bg-elev)';
                      }}
                      onMouseLeave={(e) => {
                        (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)';
                        (e.currentTarget as HTMLElement).style.background = 'var(--bg-side)';
                      }}
                    >
                      <span style={{ color: 'var(--fg-3)', fontFamily: "'JetBrains Mono', monospace", fontSize: 13 }}>›</span>
                      <span style={{ flex: 1 }}>{q}</span>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p style={{ fontSize: 12, color: 'var(--fg-3)' }}>
                Sube un vault e indexa para habilitar la búsqueda semántica.
              </p>
            )}
          </div>
        )}

        {/* SEARCH RESULTS — permanece montado para preservar la respuesta IA */}
        <div style={view === 'search-results' ? {
          height: '100%', overflowY: 'auto',
          padding: isMobile ? '16px 16px 80px' : '24px 24px 64px',
        } : { display: 'none' }}>
          <div key={resultsAnimKey} style={{ animation: 'wwSlideUpIn .32s ease' }}>
            {lastQuery && (
              <SearchResults results={searchResults} query={lastQuery} onSelect={handleSelectResult} />
            )}
          </div>
        </div>

        {/* DOCUMENT */}
        {view === 'document' && (
          <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            {/* En desktop: botón volver arriba del documento. En mobile lo maneja MobileTopBar. */}
            {searchResults.length > 0 && !isMobile && (
              <div style={{ padding: '6px 16px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
                <button
                  onClick={() => { setView('search-results'); setHighlightResult(null); }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    border: 'none', background: 'transparent',
                    color: 'var(--fg-3)', fontSize: 12, cursor: 'pointer', padding: '2px 0',
                  }}
                >
                  <svg style={{ width: 13, height: 13 }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                  </svg>
                  Volver a resultados
                </button>
              </div>
            )}

            <div style={{ flex: 1, overflow: 'hidden' }}>
              {isLoadingFile ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                  <div style={{
                    width: 20, height: 20, border: '2px solid var(--fg-3)',
                    borderRightColor: 'transparent', borderRadius: '50%',
                    animation: 'wwspin .7s linear infinite',
                  }} />
                </div>
              ) : fileError ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--red)', fontSize: 14 }}>
                  {fileError}
                </div>
              ) : fileContent !== null && openFile ? (
                <DocumentViewer
                  content={fileContent}
                  rawContent={fileRawContent}
                  filePath={openFile}
                  highlightResult={highlightResult}
                  onWikilinkClick={handleWikilinkClick}
                  onSave={handleSave}
                  onClose={() => { setView('welcome'); setHighlightResult(null); }}
                />
              ) : null}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

function findFileByName(
  node: { name: string; path: string; type: string; children?: unknown[] },
  target: string
): string | null {
  if (node.type === 'file') {
    const name = node.name.toLowerCase().replace(/\.md$/, '');
    return name === target ? node.path : null;
  }
  for (const child of (node.children ?? []) as typeof node[]) {
    const found = findFileByName(child as typeof node, target);
    if (found) return found;
  }
  return null;
}
