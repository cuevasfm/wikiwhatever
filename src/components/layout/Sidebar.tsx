'use client';

import { useEffect, useRef, useState } from 'react';
import { useSession, signOut } from 'next-auth/react';
import { UploadZone } from '@/components/UploadZone';
import { FileTree } from '@/components/FileTree';
import { ContextMenu } from '@/components/ContextMenu';
import { ActivityLog } from '@/components/ActivityLog';
import { TagsPanel } from '@/components/TagsPanel';
import type { FileNode, IndexResult } from '@/types';
import { VERSION } from '@/version';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useIsMobile } from '@/hooks/useIsMobile';

function formatIndexDate(raw: string): string {
  const date = new Date(raw.replace(' ', 'T') + 'Z');
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }).format(date);
}

interface Props {
  openFile: string | null;
  onFileClick: (path: string) => void;
  onIndexStart: () => void;
  onIndexComplete: (result: IndexResult) => void;
  onIndexError: (message: string) => void;
  isIndexing: boolean;
  onGoHome?: () => void;
  // Mobile drawer — implementado en Fase 3
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

interface CtxState { x: number; y: number; node: FileNode | null; }
interface CreationModal { type: 'file' | 'folder'; parentPath: string; }
interface RenameModal { node: FileNode; currentName: string; }

export function Sidebar({ openFile, onFileClick, onIndexStart, onIndexComplete, onIndexError, isIndexing, onGoHome, mobileOpen = false, onMobileClose }: Props) {
  const isMobile = useIsMobile();
  const { data: session } = useSession();
  const [fileTree, setFileTree] = useState<FileNode | null>(null);
  const [isLoadingTree, setIsLoadingTree] = useState(false);
  const [ctx, setCtx] = useState<CtxState | null>(null);
  const [modal, setModal] = useState<CreationModal | null>(null);
  const [newItemName, setNewItemName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<{ label: string; onConfirm: () => Promise<void> } | null>(null);
  const [lastIndexedAt, setLastIndexedAt] = useState<string | null>(null);
  const [showActivity, setShowActivity] = useState(false);
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [collapseKey, setCollapseKey] = useState(0);
  const [deleteAllStep, setDeleteAllStep] = useState<1 | 2 | null>(null);
  const [deleteAllConfirmText, setDeleteAllConfirmText] = useState('');
  const deleteAllInputRef = useRef<HTMLInputElement>(null);
  const [renameModal, setRenameModal] = useState<RenameModal | null>(null);
  const [renameName, setRenameName] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const newItemInputRef = useRef<HTMLInputElement>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [transferModal, setTransferModal] = useState<{ node: FileNode; op: 'move' | 'copy' } | null>(null);
  const [transferSearch, setTransferSearch] = useState('');
  const [transferError, setTransferError] = useState<string | null>(null);
  const [sidebarView, setSidebarView] = useState<'vault' | 'tags'>('vault');
  const [rootDragOver, setRootDragOver] = useState(false);
  const rootDragCount = useRef(0);
  const wasIndexing = useRef(false);
  const touchStartX = useRef(0);

  // Bloquear scroll del body cuando el drawer está abierto en mobile
  useEffect(() => {
    const html = document.documentElement;
    if (isMobile && mobileOpen) {
      html.classList.add('ww-drawer-open');
    } else {
      html.classList.remove('ww-drawer-open');
    }
    return () => html.classList.remove('ww-drawer-open');
  }, [isMobile, mobileOpen]);

  // Cerrar drawer con tecla Escape
  useEffect(() => {
    if (!isMobile || !mobileOpen) return;
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onMobileClose?.(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [isMobile, mobileOpen, onMobileClose]);

  function handleTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0].clientX;
  }
  function handleTouchEnd(e: React.TouchEvent) {
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    if (dx < -52) onMobileClose?.(); // swipe left ≥ 52px cierra el drawer
  }

  async function refreshTree() {
    setIsLoadingTree(true);
    try {
      const res = await fetch('/api/files');
      setFileTree(await res.json());
    } catch { /* non-fatal */ }
    finally { setIsLoadingTree(false); }
  }

  async function refreshIndexStatus() {
    try {
      const res = await fetch('/api/embed');
      const data = await res.json();
      setLastIndexedAt(data.lastIndexedAt ?? null);
    } catch { /* non-fatal */ }
  }

  useEffect(() => { refreshTree(); refreshIndexStatus(); }, []);
  useEffect(() => { if (modal) setTimeout(() => newItemInputRef.current?.focus(), 50); }, [modal]);
  useEffect(() => { if (renameModal) setTimeout(() => renameInputRef.current?.focus(), 50); }, [renameModal]);
  useEffect(() => {
    if (deleteAllStep === 2) {
      setDeleteAllConfirmText('');
      setTimeout(() => deleteAllInputRef.current?.focus(), 50);
    }
    if (!deleteAllStep) setDeleteAllConfirmText('');
  }, [deleteAllStep]);

  useEffect(() => {
    if (!openFile) return;
    const parts = openFile.split('/');
    if (parts.length > 1) {
      parts.pop();
      setSelectedFolder(parts.join('/'));
    }
  }, [openFile]);

  useEffect(() => {
    if (wasIndexing.current && !isIndexing) refreshIndexStatus();
    wasIndexing.current = isIndexing;
  }, [isIndexing]);

  async function handleRequestEmbed() {
    onIndexStart();
    try {
      const res = await fetch('/api/embed', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Indexing failed');
      onIndexComplete(data.result);
      await refreshIndexStatus();
    } catch (err) {
      onIndexError(err instanceof Error ? err.message : 'Indexing failed');
    }
  }

  async function deleteFile(path: string) {
    setConfirmDelete({
      label: `¿Eliminar «${path.split('/').pop()}»?`,
      onConfirm: async () => {
        const res = await fetch(`/api/file?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
        if (!res.ok) { const d = await res.json(); throw new Error(d.error); }
        await refreshTree();
      },
    });
  }

  async function deleteFolder(path: string) {
    setConfirmDelete({
      label: `¿Eliminar la carpeta «${path.split('/').pop()}» y todo su contenido?`,
      onConfirm: async () => {
        const res = await fetch(`/api/folder?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
        if (!res.ok) { const d = await res.json(); throw new Error(d.error); }
        await refreshTree();
      },
    });
  }

  function deleteAll() {
    setDeleteAllStep(1);
  }

  async function executeDeleteAll() {
    const res = await fetch('/api/folder?path=', { method: 'DELETE' });
    if (!res.ok) { const d = await res.json(); throw new Error(d.error); }
    await refreshTree();
    setDeleteAllStep(null);
  }

  function createFolder(parentPath: string) { setNewItemName(''); setCreateError(null); setModal({ type: 'folder', parentPath }); }
  function createFile(parentPath: string) { setNewItemName(''); setCreateError(null); setModal({ type: 'file', parentPath }); }

  function getSiblings(parentPath: string): FileNode[] {
    if (!fileTree) return [];
    if (parentPath === '') return fileTree.children ?? [];
    const parts = parentPath.split('/');
    let current: FileNode = fileTree;
    for (const part of parts) {
      const next = current.children?.find((c) => c.name === part && c.type === 'directory');
      if (!next) return [];
      current = next;
    }
    return current.children ?? [];
  }

  // ── Move / Copy ─────────────────────────────────────────────────────────

  function collectFolders(node: FileNode): string[] {
    if (node.type === 'file') return [];
    const result: string[] = node.path !== '' ? [node.path] : [];
    for (const child of node.children ?? []) result.push(...collectFolders(child));
    return result;
  }

  function computeDestPath(sourcePath: string, targetFolder: string): string {
    const name = sourcePath.includes('/') ? sourcePath.split('/').pop()! : sourcePath;
    return targetFolder ? `${targetFolder}/${name}` : name;
  }

  async function handleMoveTo(sourcePath: string, sourceType: 'file' | 'directory', targetFolder: string) {
    const destPath = computeDestPath(sourcePath, targetFolder);
    try {
      const res = await fetch('/api/rename', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oldPath: sourcePath, newPath: destPath, type: sourceType }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error ?? `Error ${res.status}`);
      await refreshTree();
      if (sourceType === 'file' && openFile === sourcePath) onFileClick(destPath);
      else if (sourceType === 'directory' && openFile?.startsWith(sourcePath + '/')) {
        onFileClick(openFile.replace(sourcePath, destPath));
      }
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Error al mover');
    }
  }

  async function submitTransfer(targetFolder: string) {
    if (!transferModal) return;
    const { node, op } = transferModal;
    const destPath = computeDestPath(node.path, targetFolder);
    setTransferError(null);
    try {
      if (op === 'move') {
        await handleMoveTo(node.path, node.type, targetFolder);
        setTransferModal(null);
      } else {
        const res = await fetch('/api/copy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sourcePath: node.path, destPath }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error((data as { error?: string }).error ?? `Error ${res.status}`);
        await refreshTree();
        setTransferModal(null);
      }
    } catch (e) {
      setTransferError(e instanceof Error ? e.message : 'Error al transferir');
    }
  }

  function openRename(node: FileNode) {
    const currentName = node.type === 'file' ? node.name.replace(/\.md$/, '') : node.name;
    setRenameName(currentName);
    setRenameError(null);
    setRenameModal({ node, currentName });
  }

  async function submitRename() {
    if (!renameModal || !renameName.trim()) return;
    const { node } = renameModal;
    const newName = renameName.trim();

    const parentDir = node.path.includes('/')
      ? node.path.split('/').slice(0, -1).join('/')
      : '';
    const newPath = node.type === 'file'
      ? (parentDir ? `${parentDir}/${newName.endsWith('.md') ? newName : newName + '.md'}` : `${newName.endsWith('.md') ? newName : newName + '.md'}`)
      : (parentDir ? `${parentDir}/${newName}` : newName);

    // Validar duplicado entre hermanos (excluyendo el nodo actual)
    const siblings = getSiblings(parentDir);
    const targetName = node.type === 'file' ? (newName.endsWith('.md') ? newName : newName + '.md') : newName;
    const conflict = siblings.find(
      (s) => s.path !== node.path && s.name.toLowerCase() === targetName.toLowerCase()
    );
    if (conflict) {
      setRenameError(`Ya existe ${conflict.type === 'directory' ? 'una carpeta' : 'un archivo'} llamado "${conflict.name}" en esta ubicación.`);
      return;
    }

    try {
      const res = await fetch('/api/rename', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oldPath: node.path, newPath, type: node.type === 'file' ? 'file' : 'folder' }),
      });
      let data: { error?: string; newPath?: string } = {};
      try { data = await res.json(); } catch { /* body vacío o no-JSON */ }
      if (!res.ok) throw new Error(data.error ?? `Error ${res.status} al renombrar`);
      await refreshTree();
      if (node.type === 'file' && openFile === node.path) {
        onFileClick(data.newPath ?? newPath);
      }
      setRenameModal(null);
    } catch (e) {
      setRenameError(e instanceof Error ? e.message : 'Error al renombrar');
    }
  }

  async function handleCreateSubmit() {
    if (!modal || !newItemName.trim()) return;
    const name = newItemName.trim();
    setCreateError(null);

    const siblings = getSiblings(modal.parentPath);

    if (modal.type === 'folder') {
      const nameLc = name.toLowerCase();
      const conflict = siblings.find((s) => s.name.toLowerCase() === nameLc);
      if (conflict) {
        setCreateError(`Ya existe ${conflict.type === 'directory' ? 'una carpeta' : 'un archivo'} llamado "${conflict.name}" en esta ubicación.`);
        return;
      }
      const fullPath = modal.parentPath ? `${modal.parentPath}/${name}` : name;
      const res = await fetch('/api/folder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: fullPath }),
      });
      if (res.ok) {
        await refreshTree();
        setModal(null);
      } else {
        const data = await res.json().catch(() => ({}));
        setCreateError((data as { error?: string }).error ?? `Error ${res.status} al crear la carpeta`);
      }
    } else {
      const mdName = name.endsWith('.md') ? name : name + '.md';
      const nameLc = mdName.toLowerCase();
      const conflict = siblings.find((s) => s.name.toLowerCase() === nameLc || s.name.toLowerCase() === name.toLowerCase());
      if (conflict) {
        setCreateError(`Ya existe ${conflict.type === 'directory' ? 'una carpeta' : 'un archivo'} llamado "${conflict.name}" en esta ubicación.`);
        return;
      }
      const fullPath = modal.parentPath ? `${modal.parentPath}/${mdName}` : mdName;
      const res = await fetch('/api/file', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: fullPath, content: `# ${name.replace(/\.md$/, '')}\n\n` }),
      });
      if (res.ok) {
        await refreshTree();
        setModal(null);
        onFileClick(fullPath);
        handleRequestEmbed();
      } else {
        const data = await res.json().catch(() => ({}));
        setCreateError((data as { error?: string }).error ?? `Error ${res.status} al crear el archivo`);
      }
    }
  }

  const hasFiles = fileTree?.children && fileTree.children.length > 0;

  // fontSize: 16 en mobile previene el auto-zoom de iOS en inputs
  const inputStyle: React.CSSProperties = {
    width: '100%',
    fontSize: isMobile ? 16 : 13,
    padding: isMobile ? '13px 12px' : '9px 11px',
    borderRadius: 7,
    border: '1px solid var(--border-strong)',
    background: 'var(--bg-main)', color: 'var(--fg)',
    fontFamily: "'JetBrains Mono', monospace",
    boxSizing: 'border-box',
  };

  const btnSecondary: React.CSSProperties = {
    border: '1px solid var(--border)', background: 'transparent', color: 'var(--fg-2)',
    borderRadius: 7,
    padding: isMobile ? '13px 18px' : '8px 14px',
    fontSize: isMobile ? 14 : 12.5,
    fontWeight: 500, cursor: 'pointer',
    touchAction: 'manipulation',
  };

  const btnPrimary: React.CSSProperties = {
    border: 'none', background: 'var(--accent)', color: 'var(--accent-fg)',
    borderRadius: 7,
    padding: isMobile ? '13px 22px' : '8px 16px',
    fontSize: isMobile ? 14 : 12.5,
    fontWeight: 600, cursor: 'pointer',
    touchAction: 'manipulation',
  };

  const btnDanger: React.CSSProperties = {
    border: 'none', background: 'var(--red)', color: '#fff',
    borderRadius: 7,
    padding: isMobile ? '13px 22px' : '8px 16px',
    fontSize: isMobile ? 14 : 12.5,
    fontWeight: 600, cursor: 'pointer',
    touchAction: 'manipulation',
  };

  // Handle visual para bottom sheets en mobile
  const SheetHandle = isMobile ? (
    <div style={{ width: 36, height: 4, borderRadius: 2, background: 'var(--border-strong)', margin: '0 auto 16px' }} />
  ) : null;

  // Estilos del aside según el breakpoint
  const asideStyle: React.CSSProperties = isMobile ? {
    position: 'fixed',
    top: 0,
    left: 0,
    height: '100%',
    width: 'var(--sidebar-w)',
    zIndex: 200,
    display: 'flex',
    flexDirection: 'column',
    background: 'var(--bg-side)',
    borderRight: '1px solid var(--border)',
    overflow: 'hidden',
    transform: mobileOpen ? 'translateX(0)' : 'translateX(-100%)',
    transition: 'transform .28s cubic-bezier(.32,1,.4,1)',
    paddingTop: 'var(--safe-top)',
    willChange: 'transform',
  } : {
    width: 'var(--sidebar-w)',
    flexShrink: 0,
    display: 'flex',
    flexDirection: 'column',
    background: 'var(--bg-side)',
    borderRight: '1px solid var(--border)',
    height: '100%',
    overflow: 'hidden',
  };

  return (
    <>
      {/* Backdrop mobile — clic fuera cierra el drawer */}
      {isMobile && mobileOpen && (
        <div
          className="ww-backdrop"
          onClick={onMobileClose}
          aria-hidden="true"
        />
      )}

      <aside
        style={asideStyle}
        onTouchStart={isMobile ? handleTouchStart : undefined}
        onTouchEnd={isMobile ? handleTouchEnd : undefined}
      >
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '16px 16px 14px', borderBottom: '1px solid var(--border)',
        }}
          onContextMenu={(e) => { e.preventDefault(); setCtx({ x: e.clientX, y: e.clientY, node: null }); }}
        >
          <div
            onClick={() => onGoHome?.()}
            style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}
          >
            {/* Logo badge */}
            <div style={{
              width: 30, height: 30, borderRadius: 8,
              background: 'var(--accent)', color: 'var(--accent-fg)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontFamily: "'JetBrains Mono', monospace", fontWeight: 600,
              fontSize: 13, letterSpacing: '-0.04em', flexShrink: 0,
            }}>ww</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <span style={{ fontWeight: 600, fontSize: 13.5, letterSpacing: '-0.01em', color: 'var(--fg)' }}>
                Wiki Whatever
              </span>
              <span style={{ fontSize: 10.5, color: 'var(--fg-3)', letterSpacing: '0.01em' }}>
                Explorador semántico · v{VERSION}
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <ThemeToggle />
            {/* Botón cerrar drawer — solo mobile */}
            {isMobile && (
              <button
                onClick={onMobileClose}
                aria-label="Cerrar menú"
                style={{
                  width: 32, height: 32, border: 'none', background: 'transparent',
                  color: 'var(--fg-3)', cursor: 'pointer', borderRadius: 7,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 18, lineHeight: 1,
                }}
              >
                ✕
              </button>
            )}
          </div>
        </div>

        <UploadZone onUploadComplete={refreshTree} onRequestEmbed={handleRequestEmbed} selectedFolder={selectedFolder} />

        {/* Indexing banner */}
        {isIndexing && (
          <div style={{
            animation: 'wwfade .25s ease',
            background: 'var(--blue-bg)', border: '1px solid var(--blue-bd)',
            borderRadius: 8, margin: '0 16px 0', padding: '9px 11px',
            display: 'flex', alignItems: 'center', gap: 9,
          }}>
            <div style={{
              width: 14, height: 14,
              border: '2px solid var(--blue)', borderRightColor: 'transparent',
              borderRadius: '50%', animation: 'wwspin .7s linear infinite', flexShrink: 0,
            }} />
            <span style={{ fontSize: 12, color: 'var(--blue)', fontWeight: 500 }}>Indexando…</span>
          </div>
        )}

        {/* File tree / Tags panel */}
        <div
          style={{ flex: 1, overflowY: 'auto', padding: '6px 8px 10px' }}
          onContextMenu={(e) => {
            if (sidebarView === 'vault' && e.target === e.currentTarget) {
              e.preventDefault();
              setCtx({ x: e.clientX, y: e.clientY, node: null });
            }
          }}
        >
          {/* Vista toggle: Vault | Tags */}
          <div style={{
            display: 'flex', gap: 2, padding: '2px 2px 8px',
          }}>
            {(['vault', 'tags'] as const).map(view => (
              <button
                key={view}
                onClick={() => setSidebarView(view)}
                style={{
                  flex: 1, border: 'none', borderRadius: 6,
                  padding: isMobile ? '9px 4px' : '5px 4px',
                  fontSize: 10.5, fontWeight: 600, cursor: 'pointer',
                  letterSpacing: '0.04em', textTransform: 'uppercase',
                  background: sidebarView === view ? 'var(--accent)' : 'transparent',
                  color: sidebarView === view ? 'var(--accent-fg)' : 'var(--fg-3)',
                  transition: 'background .15s, color .15s',
                }}
                onMouseEnter={e => { if (sidebarView !== view) (e.currentTarget as HTMLElement).style.background = 'var(--hover)'; }}
                onMouseLeave={e => { if (sidebarView !== view) (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
              >
                {view === 'vault' ? 'Vault' : 'Tags'}
              </button>
            ))}
          </div>

          {sidebarView === 'tags' ? (
            <TagsPanel onFileClick={onFileClick} openFile={openFile} />
          ) : (
            <>
              {/* Toolbar VAULT */}
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '0 4px 8px 8px',
              }}>
                <span style={{
                  fontSize: 10.5, fontWeight: 600, letterSpacing: '0.04em',
                  textTransform: 'uppercase', color: 'var(--fg-3)',
                }}>Vault</span>
                <div style={{ display: 'flex', gap: 1 }}>
                  {/* Nuevo archivo */}
                  <button
                    onClick={() => createFile(selectedFolder ?? '')}
                    title={selectedFolder ? `Nuevo archivo en /${selectedFolder}` : 'Nuevo archivo en raíz'}
                    style={{
                      width: isMobile ? 36 : 24, height: isMobile ? 36 : 24, border: 'none', background: 'transparent',
                      color: 'var(--fg-3)', cursor: 'pointer', borderRadius: 5,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      padding: 0,
                    }}
                    onMouseEnter={e => (e.currentTarget.style.color = 'var(--fg)')}
                    onMouseLeave={e => (e.currentTarget.style.color = 'var(--fg-3)')}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                      <polyline points="14 2 14 8 20 8"/>
                      <line x1="12" y1="18" x2="12" y2="13"/>
                      <line x1="9.5" y1="15.5" x2="14.5" y2="15.5"/>
                    </svg>
                  </button>
                  {/* Nueva carpeta */}
                  <button
                    onClick={() => createFolder(selectedFolder ?? '')}
                    title={selectedFolder ? `Nueva carpeta en /${selectedFolder}` : 'Nueva carpeta en raíz'}
                    style={{
                      width: isMobile ? 36 : 24, height: isMobile ? 36 : 24, border: 'none', background: 'transparent',
                      color: 'var(--fg-3)', cursor: 'pointer', borderRadius: 5,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      padding: 0,
                    }}
                    onMouseEnter={e => (e.currentTarget.style.color = 'var(--fg)')}
                    onMouseLeave={e => (e.currentTarget.style.color = 'var(--fg-3)')}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
                      <line x1="12" y1="11" x2="12" y2="17"/>
                      <line x1="9" y1="14" x2="15" y2="14"/>
                    </svg>
                  </button>
                  {/* Colapsar todo */}
                  <button
                    onClick={() => setCollapseKey(k => k + 1)}
                    title="Colapsar todo"
                    style={{
                      width: isMobile ? 36 : 24, height: isMobile ? 36 : 24, border: 'none', background: 'transparent',
                      color: 'var(--fg-3)', cursor: 'pointer', borderRadius: 5,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      padding: 0,
                    }}
                    onMouseEnter={e => (e.currentTarget.style.color = 'var(--fg)')}
                    onMouseLeave={e => (e.currentTarget.style.color = 'var(--fg-3)')}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="17 11 12 6 7 11"/>
                      <polyline points="17 18 12 13 7 18"/>
                    </svg>
                  </button>
                </div>
              </div>

              {/* Zona de drop para raíz */}
              <div
                onDragEnter={(e) => { e.preventDefault(); rootDragCount.current += 1; setRootDragOver(true); }}
                onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}
                onDragLeave={() => { rootDragCount.current -= 1; if (rootDragCount.current <= 0) { rootDragCount.current = 0; setRootDragOver(false); } }}
                onDrop={(e) => {
                  e.preventDefault();
                  rootDragCount.current = 0;
                  setRootDragOver(false);
                  const src = e.dataTransfer.getData('text/plain');
                  if (src) {
                    const srcParent = src.includes('/') ? src.split('/').slice(0, -1).join('/') : '';
                    if (srcParent !== '') handleMoveTo(src, src.includes('.') ? 'file' : 'directory', '');
                  }
                }}
                style={{
                  margin: '0 6px 4px',
                  borderRadius: 6,
                  border: rootDragOver ? '2px dashed var(--blue)' : '2px dashed transparent',
                  background: rootDragOver ? 'var(--blue-bg)' : 'transparent',
                  padding: rootDragOver ? '4px 8px' : '0',
                  fontSize: 11, color: 'var(--blue)', fontWeight: 500,
                  transition: 'all .1s',
                  minHeight: rootDragOver ? 28 : 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
              >
                {rootDragOver && '↓ Mover a raíz del vault'}
              </div>

              {isLoadingTree ? (
                <div style={{ padding: '8px 12px', fontSize: 12, color: 'var(--fg-3)' }}>Cargando…</div>
              ) : hasFiles ? (
                <FileTree
                  key={collapseKey}
                  node={fileTree!}
                  openFile={openFile}
                  onFileClick={onFileClick}
                  onContextMenu={(node, x, y) => setCtx({ x, y, node })}
                  depth={0}
                  selectedFolder={selectedFolder}
                  onFolderSelect={setSelectedFolder}
                  onMoveTo={handleMoveTo}
                  isMobile={isMobile}
                />
              ) : (
                <div style={{ padding: '24px 12px', fontSize: 12, color: 'var(--fg-3)', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 4px' }}>Aún no hay archivos cargados.</p>
                  <p style={{ margin: '0 0 10px' }}>Suelta un .md, .pdf o .zip arriba.</p>
                  <p style={{ margin: 0, fontSize: 11, color: 'var(--fg-3)', opacity: 0.6 }}>Clic derecho para crear una carpeta.</p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div style={{ borderTop: '1px solid var(--border)', padding: '10px 12px', flexShrink: 0 }}>
          {/* Índice */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <div style={{ width: 10, height: 10, border: '1.5px solid var(--fg-3)', borderRadius: '50%', flexShrink: 0 }} />
            <span style={{ fontSize: 10.5, color: 'var(--fg-3)' }}>
              {lastIndexedAt ? `Índice: ${formatIndexDate(lastIndexedAt)}` : 'Sin índice'}
            </span>
          </div>

          {/* Usuario + acciones */}
          {session?.user && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {/* Avatar */}
              {session.user.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={session.user.image}
                  alt={session.user.name ?? ''}
                  width={26} height={26}
                  style={{ borderRadius: '50%', flexShrink: 0 }}
                />
              ) : (
                <div style={{
                  width: 26, height: 26, borderRadius: '50%',
                  background: 'var(--accent)', color: 'var(--accent-fg)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 11, fontWeight: 700, flexShrink: 0,
                }}>
                  {(session.user.email ?? '?')[0].toUpperCase()}
                </div>
              )}

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--fg)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {session.user.name ?? session.user.email}
                </div>
              </div>

              {/* Actividad */}
              <button
                onClick={() => setShowActivity(true)}
                title="Log de actividad"
                style={{
                  width: 26, height: 26, border: '1px solid var(--border)',
                  background: 'transparent', color: 'var(--fg-3)',
                  borderRadius: 6, cursor: 'pointer', fontSize: 12,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0,
                }}
              >≡</button>

              {/* Configuración — solo admins */}
              {session.user.role === 'admin' && (
                <a
                  href="/settings"
                  title="Configuración"
                  style={{
                    width: 26, height: 26, border: '1px solid var(--border)',
                    background: 'transparent', color: 'var(--fg-3)',
                    borderRadius: 6, cursor: 'pointer', fontSize: 13,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0, textDecoration: 'none',
                  }}
                >⚙</a>
              )}

              {/* Cerrar sesión */}
              <button
                onClick={() => signOut({ callbackUrl: `${window.location.origin}/login` })}
                title="Cerrar sesión"
                style={{
                  width: 26, height: 26, border: '1px solid var(--border)',
                  background: 'transparent', color: 'var(--fg-3)',
                  borderRadius: 6, cursor: 'pointer', fontSize: 12,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0,
                }}
              >→</button>
            </div>
          )}
        </div>
      </aside>

      {/* Context menu */}
      {ctx && (
        <ContextMenu
          x={ctx.x} y={ctx.y} node={ctx.node}
          onClose={() => setCtx(null)}
          onDeleteFile={deleteFile}
          onDeleteFolder={deleteFolder}
          onDeleteAll={deleteAll}
          onCreateFolder={createFolder}
          onCreateFile={createFile}
          onRename={openRename}
          onMove={(node) => { setTransferSearch(''); setTransferError(null); setTransferModal({ node, op: 'move' }); }}
          onCopy={(node) => { setTransferSearch(''); setTransferError(null); setTransferModal({ node, op: 'copy' }); }}
        />
      )}

      {/* Create file/folder modal */}
      {modal && (
        <div
          onClick={() => setModal(null)}
          style={{
            position: 'fixed', inset: 0, zIndex: 300,
            background: 'var(--scrim)', backdropFilter: 'blur(3px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="ww-modal"
            style={{
              width: 380, maxWidth: '100%',
              background: 'var(--bg-main)', border: '1px solid var(--border)',
              borderRadius: 14, boxShadow: '0 24px 60px rgba(0,0,0,0.3)',
              padding: 20, animation: 'wwpop .18s ease',
            }}
          >
            {SheetHandle}
            <div style={{ fontSize: 15, fontWeight: 650, color: 'var(--fg)', marginBottom: 4 }}>
              {modal.type === 'folder' ? 'Nueva carpeta' : 'Nuevo archivo'}
            </div>
            <div style={{ fontSize: 12, color: 'var(--fg-3)', marginBottom: 16 }}>
              Se creará dentro del vault e indexará al guardar.
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 18 }}>
              <label style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--fg-3)' }}>
                Ruta
              </label>
              <div style={{
                background: 'var(--bg-elev)', border: '1px solid var(--border)',
                borderRadius: 7, padding: '8px 11px',
                fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: 'var(--fg-3)',
              }}>
                /{modal.parentPath ? modal.parentPath + '/' : ''}
              </div>
              <label style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--fg-3)', marginTop: 6 }}>
                Nombre
              </label>
              <input
                ref={newItemInputRef}
                type="text"
                value={newItemName}
                onChange={(e) => { setNewItemName(e.target.value); setCreateError(null); }}
                onKeyDown={(e) => { if (e.key === 'Enter') handleCreateSubmit(); if (e.key === 'Escape') setModal(null); }}
                placeholder={modal.type === 'folder' ? 'nombre-carpeta' : 'nombre-nota'}
                style={{ ...inputStyle, borderColor: createError ? 'var(--red)' : undefined }}
              />
              {createError && (
                <div style={{ fontSize: 12, color: 'var(--red)', marginTop: 2 }}>{createError}</div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button onClick={() => setModal(null)} style={btnSecondary}>Cancelar</button>
              <button
                onClick={handleCreateSubmit}
                disabled={!newItemName.trim()}
                style={{ ...btnPrimary, opacity: !newItemName.trim() ? 0.4 : 1 }}
              >
                Crear
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rename modal */}
      {renameModal && (
        <div
          onClick={() => setRenameModal(null)}
          style={{
            position: 'fixed', inset: 0, zIndex: 300,
            background: 'var(--scrim)', backdropFilter: 'blur(3px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="ww-modal"
            style={{
              width: 380, maxWidth: '100%',
              background: 'var(--bg-main)', border: '1px solid var(--border)',
              borderRadius: 14, boxShadow: '0 24px 60px rgba(0,0,0,0.3)',
              padding: 20, animation: 'wwpop .18s ease',
            }}
          >
            {SheetHandle}
            <div style={{ fontSize: 15, fontWeight: 650, color: 'var(--fg)', marginBottom: 4 }}>
              Renombrar {renameModal.node.type === 'file' ? 'archivo' : 'carpeta'}
            </div>
            <div style={{ fontSize: 12, color: 'var(--fg-3)', marginBottom: 16, fontFamily: "'JetBrains Mono', monospace" }}>
              /{renameModal.node.path}
            </div>

            {renameError && (
              <div style={{
                background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.25)',
                borderRadius: 7, padding: '8px 11px', marginBottom: 12,
                fontSize: 12, color: 'var(--red)',
              }}>{renameError}</div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 18 }}>
              <label style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--fg-3)' }}>
                Nuevo nombre{renameModal.node.type === 'file' ? ' (sin extensión)' : ''}
              </label>
              <input
                ref={renameInputRef}
                type="text"
                value={renameName}
                onChange={(e) => { setRenameName(e.target.value); setRenameError(null); }}
                onKeyDown={(e) => { if (e.key === 'Enter') submitRename(); if (e.key === 'Escape') setRenameModal(null); }}
                style={inputStyle}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button onClick={() => setRenameModal(null)} style={btnSecondary}>Cancelar</button>
              <button
                onClick={submitRename}
                disabled={!renameName.trim() || renameName.trim() === renameModal.currentName}
                style={{ ...btnPrimary, opacity: (!renameName.trim() || renameName.trim() === renameModal.currentName) ? 0.4 : 1 }}
              >
                Renombrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Activity log drawer */}
      {showActivity && <ActivityLog onClose={() => setShowActivity(false)} />}

      {/* Delete all vault — doble confirmación */}
      {deleteAllStep && (
        <div
          onClick={() => setDeleteAllStep(null)}
          style={{
            position: 'fixed', inset: 0, zIndex: 300,
            background: 'var(--scrim)', backdropFilter: 'blur(3px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="ww-modal"
            style={{
              width: 400, maxWidth: '100%',
              background: 'var(--bg-main)', border: '1px solid var(--border)',
              borderRadius: 14, boxShadow: '0 24px 60px rgba(0,0,0,0.3)',
              padding: 24, animation: 'wwpop .18s ease',
            }}
          >
            {SheetHandle}
            {deleteAllStep === 1 ? (
              <>
                <div style={{ fontSize: 15, fontWeight: 650, color: 'var(--fg)', marginBottom: 6 }}>
                  Eliminar todo el vault
                </div>
                <div style={{ fontSize: 13, color: 'var(--fg-2)', marginBottom: 20, lineHeight: 1.6 }}>
                  Esta acción eliminará <strong>todos los archivos y carpetas</strong> del vault, incluyendo los embeddings generados. No se puede deshacer.
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button onClick={() => setDeleteAllStep(null)} style={btnSecondary}>Cancelar</button>
                  <button
                    onClick={() => setDeleteAllStep(2)}
                    style={{
                      ...btnSecondary,
                      color: 'var(--red)', borderColor: 'rgba(220,38,38,0.35)',
                    }}
                  >
                    Continuar →
                  </button>
                </div>
              </>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: 8, flexShrink: 0,
                    background: 'rgba(220,38,38,0.1)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--red)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
                      <line x1="12" y1="9" x2="12" y2="13"/>
                      <line x1="12" y1="17" x2="12.01" y2="17"/>
                    </svg>
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 650, color: 'var(--red)' }}>
                    ¿Confirmas la eliminación total?
                  </div>
                </div>
                <div style={{ fontSize: 13, color: 'var(--fg-2)', marginBottom: 16, lineHeight: 1.6 }}>
                  Esta es tu <strong>última oportunidad</strong> para cancelar. Se eliminarán permanentemente todos los archivos y el índice semántico del vault.
                </div>
                <div style={{ marginBottom: 20 }}>
                  <label style={{
                    display: 'block', fontSize: 11, fontWeight: 600,
                    letterSpacing: '0.04em', textTransform: 'uppercase',
                    color: 'var(--fg-3)', marginBottom: 7,
                  }}>
                    Escribe{' '}
                    <span style={{ fontFamily: "'JetBrains Mono', monospace", color: 'var(--red)', letterSpacing: 0 }}>
                      ELIMINAR
                    </span>
                    {' '}para confirmar
                  </label>
                  <input
                    ref={deleteAllInputRef}
                    type="text"
                    value={deleteAllConfirmText}
                    onChange={(e) => setDeleteAllConfirmText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && deleteAllConfirmText === 'ELIMINAR') {
                        executeDeleteAll().catch((err) => { console.error(err); setDeleteAllStep(null); });
                      }
                      if (e.key === 'Escape') setDeleteAllStep(null);
                    }}
                    placeholder="ELIMINAR"
                    autoComplete="off"
                    style={{
                      width: '100%', boxSizing: 'border-box',
                      padding: '9px 11px', borderRadius: 7, fontSize: 13,
                      fontFamily: "'JetBrains Mono', monospace",
                      border: `1px solid ${deleteAllConfirmText === 'ELIMINAR' ? 'var(--red)' : 'var(--border-strong)'}`,
                      background: deleteAllConfirmText === 'ELIMINAR' ? 'rgba(220,38,38,0.06)' : 'var(--bg-elev)',
                      color: 'var(--fg)',
                      outline: 'none',
                      transition: 'border-color .15s, background .15s',
                    }}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button onClick={() => setDeleteAllStep(null)} style={btnSecondary}>Cancelar</button>
                  <button
                    disabled={deleteAllConfirmText !== 'ELIMINAR'}
                    onClick={async () => {
                      try { await executeDeleteAll(); } catch (e) { console.error(e); setDeleteAllStep(null); }
                    }}
                    style={{ ...btnDanger, opacity: deleteAllConfirmText !== 'ELIMINAR' ? 0.35 : 1, cursor: deleteAllConfirmText !== 'ELIMINAR' ? 'not-allowed' : 'pointer' }}
                  >
                    Sí, eliminar todo
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {confirmDelete && (
        <div
          onClick={() => setConfirmDelete(null)}
          style={{
            position: 'fixed', inset: 0, zIndex: 300,
            background: 'var(--scrim)', backdropFilter: 'blur(3px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="ww-modal"
            style={{
              width: 380, maxWidth: '100%',
              background: 'var(--bg-main)', border: '1px solid var(--border)',
              borderRadius: 14, boxShadow: '0 24px 60px rgba(0,0,0,0.3)',
              padding: 20, animation: 'wwpop .18s ease',
            }}
          >
            {SheetHandle}
            <div style={{ fontSize: 15, fontWeight: 650, color: 'var(--fg)', marginBottom: 4 }}>
              Confirmar eliminación
            </div>
            <div style={{ fontSize: 13, color: 'var(--fg-2)', marginBottom: 20, lineHeight: 1.5 }}>
              {confirmDelete.label}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button onClick={() => setConfirmDelete(null)} style={btnSecondary}>Cancelar</button>
              <button
                onClick={async () => {
                  try { await confirmDelete.onConfirm(); } catch (e) { console.error(e); }
                  setConfirmDelete(null);
                }}
                style={btnDanger}
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Move / Copy folder picker modal */}
      {transferModal && (() => {
        const folders = fileTree ? collectFolders(fileTree) : [];
        const query = transferSearch.toLowerCase();
        const filtered = [
          { label: '/ (raíz)', path: '' },
          ...folders.map((f) => ({ label: `/${f}`, path: f })),
        ].filter((f) => {
          if (f.label.toLowerCase().includes(query)) {
            // exclude self and descendants for move
            if (transferModal.op === 'move' && transferModal.node.type === 'directory') {
              if (f.path === transferModal.node.path || f.path.startsWith(transferModal.node.path + '/')) return false;
            }
            // exclude current parent (already there)
            const currentParent = transferModal.node.path.includes('/')
              ? transferModal.node.path.split('/').slice(0, -1).join('/')
              : '';
            if (f.path === currentParent) return false;
            return true;
          }
          return false;
        });
        return (
          <div
            onClick={() => setTransferModal(null)}
            style={{
              position: 'fixed', inset: 0, zIndex: 300,
              background: 'var(--scrim)', backdropFilter: 'blur(3px)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="ww-modal"
              style={{
                width: 380, maxWidth: '100%',
                background: 'var(--bg-main)', border: '1px solid var(--border)',
                borderRadius: 14, boxShadow: '0 24px 60px rgba(0,0,0,0.3)',
                padding: 20, animation: 'wwpop .18s ease',
                display: 'flex', flexDirection: 'column', gap: 12,
              }}
            >
              {SheetHandle}
              <div>
                <div style={{ fontSize: 15, fontWeight: 650, color: 'var(--fg)', marginBottom: 2 }}>
                  {transferModal.op === 'move' ? 'Mover' : 'Copiar'} a…
                </div>
                <div style={{
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: 'var(--fg-3)',
                  background: 'var(--bg-elev)', borderRadius: 6, padding: '4px 8px', marginTop: 6,
                }}>
                  {transferModal.node.path}
                </div>
              </div>

              <input
                autoFocus
                type="text"
                value={transferSearch}
                onChange={(e) => setTransferSearch(e.target.value)}
                placeholder="Buscar carpeta…"
                style={{
                  width: '100%', fontSize: 13, padding: '8px 11px', borderRadius: 7,
                  border: '1px solid var(--border-strong)',
                  background: 'var(--bg-main)', color: 'var(--fg)',
                  fontFamily: "'JetBrains Mono', monospace", boxSizing: 'border-box',
                }}
              />

              <div style={{
                maxHeight: 220, overflowY: 'auto',
                border: '1px solid var(--border)', borderRadius: 8,
                display: 'flex', flexDirection: 'column',
              }}>
                {filtered.length === 0 ? (
                  <div style={{ padding: '12px', fontSize: 12, color: 'var(--fg-3)', textAlign: 'center' }}>
                    Sin resultados
                  </div>
                ) : filtered.map((f) => (
                  <button
                    key={f.path}
                    onClick={() => submitTransfer(f.path)}
                    style={{
                      textAlign: 'left', border: 'none', background: 'transparent',
                      padding: isMobile ? '14px 16px' : '8px 12px',
                      fontSize: isMobile ? 14 : 12, color: 'var(--fg)',
                      fontFamily: "'JetBrains Mono', monospace", cursor: 'pointer',
                      borderBottom: '1px solid var(--border)',
                      touchAction: 'manipulation',
                    }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = 'var(--hover)'; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {transferError && (
                <div style={{ fontSize: 12, color: 'var(--red)' }}>{transferError}</div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button onClick={() => setTransferModal(null)} style={btnSecondary}>Cancelar</button>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}
