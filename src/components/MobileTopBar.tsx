'use client';

import type React from 'react';

interface Props {
  view: 'welcome' | 'search-results' | 'document';
  openFile: string | null;
  onOpenSidebar: () => void;
  onBack?: () => void;
}

function getTitle(view: Props['view'], openFile: string | null): string {
  if (view === 'document' && openFile) {
    const base = openFile.split('/').pop() ?? openFile;
    return base.replace(/\.md$/, '');
  }
  if (view === 'search-results') return 'Búsqueda';
  return 'Wiki Whatever';
}

const IconMenu = () => (
  <svg width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
  </svg>
);

const IconBack = () => (
  <svg width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
  </svg>
);

const btnStyle: React.CSSProperties = {
  width: 44, height: 44,
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  border: 'none', background: 'transparent',
  color: 'var(--fg)', cursor: 'pointer', borderRadius: 8,
  flexShrink: 0,
  touchAction: 'manipulation',
  WebkitTapHighlightColor: 'transparent',
};

export function MobileTopBar({ view, openFile, onOpenSidebar, onBack }: Props) {
  const title = getTitle(view, openFile);
  const isDocument = view === 'document';

  return (
    <div style={{
      flexShrink: 0,
      display: 'flex',
      alignItems: 'center',
      height: 'calc(52px + var(--safe-top))',
      paddingTop: 'var(--safe-top)',
      paddingLeft: 4,
      paddingRight: 4,
      background: 'var(--bg-side)',
      borderBottom: '1px solid var(--border)',
    }}>

      {/* Izquierda: ← en documento, ☰ en otras vistas */}
      {isDocument ? (
        <button onClick={onBack} style={btnStyle} aria-label="Volver">
          <IconBack />
        </button>
      ) : (
        <button onClick={onOpenSidebar} style={btnStyle} aria-label="Abrir menú lateral">
          <IconMenu />
        </button>
      )}

      {/* Centro: título dinámico */}
      <div style={{
        flex: 1,
        textAlign: 'center',
        fontSize: 15,
        fontWeight: 600,
        color: 'var(--fg)',
        letterSpacing: '-0.01em',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        padding: '0 6px',
      }}>
        {title}
      </div>

      {/* Derecha: ☰ cuando ← ocupa la izquierda, spacer en el resto */}
      {isDocument ? (
        <button onClick={onOpenSidebar} style={btnStyle} aria-label="Abrir menú lateral">
          <IconMenu />
        </button>
      ) : (
        <div style={{ width: 44, flexShrink: 0 }} />
      )}

    </div>
  );
}
