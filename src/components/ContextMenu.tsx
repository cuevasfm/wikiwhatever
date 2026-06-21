'use client';

import { useEffect, useRef } from 'react';
import type { FileNode } from '@/types';

interface MenuItem {
  label: string;
  icon: string;
  danger?: boolean;
  separator?: boolean;
  onClick: () => void;
}

interface Props {
  x: number;
  y: number;
  node: FileNode | null;
  onClose: () => void;
  onDeleteFile: (path: string) => void;
  onDeleteFolder: (path: string) => void;
  onDeleteAll: () => void;
  onCreateFolder: (parentPath: string) => void;
  onCreateFile: (parentPath: string) => void;
  onRename: (node: FileNode) => void;
  onMove: (node: FileNode) => void;
  onCopy: (node: FileNode) => void;
}

export function ContextMenu({ x, y, node, onClose, onDeleteFile, onDeleteFolder, onDeleteAll, onCreateFolder, onCreateFile, onRename, onMove, onCopy }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 767;

  useEffect(() => {
    function handle(e: MouseEvent | TouchEvent | KeyboardEvent) {
      if (e instanceof KeyboardEvent) {
        if (e.key === 'Escape') onClose();
        return;
      }
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    document.addEventListener('mousedown', handle);
    document.addEventListener('touchstart', handle, { passive: true });
    document.addEventListener('keydown', handle);
    return () => {
      document.removeEventListener('mousedown', handle);
      document.removeEventListener('touchstart', handle);
      document.removeEventListener('keydown', handle);
    };
  }, [onClose]);

  const menuW = 200;
  const menuH = 280;
  const left = Math.min(x, window.innerWidth - menuW - 8);
  const top = Math.min(y, window.innerHeight - menuH - 8);

  const isFile = node?.type === 'file';
  const isFolder = node?.type === 'directory';
  const isRoot = node === null;

  const folderParent = isFile
    ? node!.path.includes('/') ? node!.path.split('/').slice(0, -1).join('/') : ''
    : (node?.path ?? '');

  void folderParent; // usado solo en versiones futuras

  const items: MenuItem[] = [];

  if (isRoot) {
    items.push({ icon: '+', label: 'Nuevo archivo', onClick: () => { onCreateFile(''); onClose(); } });
    items.push({ icon: '▸', label: 'Nueva carpeta', onClick: () => { onCreateFolder(''); onClose(); } });
    items.push({ icon: '—', label: '—', separator: true, onClick: () => {} });
    items.push({ icon: '×', label: 'Eliminar todo el vault', danger: true, onClick: () => { onDeleteAll(); onClose(); } });
  } else if (isFolder) {
    items.push({ icon: '+', label: 'Nuevo archivo aquí', onClick: () => { onCreateFile(node!.path); onClose(); } });
    items.push({ icon: '▸', label: 'Nueva carpeta', onClick: () => { onCreateFolder(node!.path); onClose(); } });
    items.push({ icon: '—', label: '—', separator: true, onClick: () => {} });
    items.push({ icon: '✎', label: 'Renombrar', onClick: () => { onRename(node!); onClose(); } });
    items.push({ icon: '→', label: 'Mover a…', onClick: () => { onMove(node!); onClose(); } });
    items.push({ icon: '⧉', label: 'Copiar a…', onClick: () => { onCopy(node!); onClose(); } });
    items.push({ icon: '×', label: 'Eliminar carpeta', danger: true, onClick: () => { onDeleteFolder(node!.path); onClose(); } });
  } else if (isFile) {
    items.push({ icon: '↗', label: 'Abrir', onClick: () => onClose() });
    items.push({ icon: '—', label: '—', separator: true, onClick: () => {} });
    items.push({ icon: '✎', label: 'Renombrar', onClick: () => { onRename(node!); onClose(); } });
    items.push({ icon: '→', label: 'Mover a…', onClick: () => { onMove(node!); onClose(); } });
    items.push({ icon: '⧉', label: 'Copiar a…', onClick: () => { onCopy(node!); onClose(); } });
    items.push({ icon: '×', label: 'Eliminar archivo', danger: true, onClick: () => { onDeleteFile(node!.path); onClose(); } });
  }

  const itemPad = isMobile ? '13px 16px' : '8px 10px';
  const itemFs  = isMobile ? 14 : 12.5;

  const itemStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: 9,
    width: '100%',
    textAlign: 'left',
    border: 'none',
    background: 'transparent',
    cursor: 'pointer',
    padding: itemPad,
    borderRadius: 6,
    fontSize: itemFs,
    color: 'var(--fg)',
    touchAction: 'manipulation',
    WebkitTapHighlightColor: 'transparent' as unknown as string,
  };

  return (
    <>
      {/* Backdrop: cierra el menú al tocar fuera en mobile */}
      {isMobile && (
        <div
          className="ww-backdrop"
          onClick={onClose}
          style={{ zIndex: 398 }}
        />
      )}

      <div
        ref={ref}
        className="ww-context-menu"
        style={{
          position: 'fixed', left, top, zIndex: 399, width: menuW,
          background: 'var(--bg-main)',
          border: '1px solid var(--border)',
          borderRadius: 10,
          boxShadow: '0 16px 40px rgba(0,0,0,0.22)',
          padding: isMobile ? '8px 6px 6px' : 5,
          animation: 'wwpop .12s ease',
        }}
      >
        {/* Drag handle — indicador visual de bottom sheet en mobile */}
        {isMobile && (
          <div style={{
            width: 36, height: 4, borderRadius: 2,
            background: 'var(--border-strong)',
            margin: '0 auto 10px',
          }} />
        )}

        {items.map((item, i) =>
          item.separator ? (
            <div key={i} style={{ height: 1, background: 'var(--border)', margin: '5px 0' }} />
          ) : (
            <button
              key={i}
              onClick={item.onClick}
              style={{ ...itemStyle, color: item.danger ? 'var(--red)' : 'var(--fg)' }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = 'var(--hover)'; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
            >
              <span style={{ width: isMobile ? 18 : 14, flexShrink: 0, textAlign: 'center', fontSize: isMobile ? 14 : 12 }}>{item.icon}</span>
              <span>{item.label}</span>
            </button>
          )
        )}
      </div>
    </>
  );
}
