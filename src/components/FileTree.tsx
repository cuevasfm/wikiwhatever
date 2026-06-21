'use client';

import { useRef, useState } from 'react';
import type { FileNode } from '@/types';

// Module-level: only one drag at a time across all tree instances
let _dragging: { path: string; type: 'file' | 'directory' } | null = null;

interface Props {
  node: FileNode;
  openFile: string | null;
  onFileClick: (path: string) => void;
  onContextMenu: (node: FileNode, x: number, y: number) => void;
  depth?: number;
  selectedFolder?: string | null;
  onFolderSelect?: (path: string | null) => void;
  defaultCollapsed?: boolean;
  onMoveTo?: (sourcePath: string, sourceType: 'file' | 'directory', targetFolder: string) => void;
  isMobile?: boolean;
}

function isDescendantOrSelf(ancestorPath: string, targetPath: string): boolean {
  return targetPath === ancestorPath || targetPath.startsWith(ancestorPath + '/');
}

function parentOf(p: string): string {
  return p.includes('/') ? p.split('/').slice(0, -1).join('/') : '';
}

export function FileTree({
  node, openFile, onFileClick, onContextMenu,
  depth = 0, selectedFolder, onFolderSelect, defaultCollapsed, onMoveTo, isMobile,
}: Props) {
  // Padding vertical mayor en mobile para target ≥44px
  const rowPadV = isMobile ? 12 : 6;
  const rowPadH = 8;

  const [collapsed, setCollapsed] = useState(depth > 0 ? (defaultCollapsed ?? true) : false);
  const [isDragging, setIsDragging] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const dragEnterCount = useRef(0);

  // Long press — dispara el context menu tras 500ms en mobile
  const lpTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lpPos = useRef({ x: 0, y: 0 });
  // Evita que el click subsecuente al long press abra el archivo/carpeta
  const lpFired = useRef(false);

  function startLongPress(e: React.TouchEvent) {
    const t = e.touches[0];
    lpPos.current = { x: t.clientX, y: t.clientY };
    lpFired.current = false;
    lpTimer.current = setTimeout(() => {
      lpFired.current = true;
      navigator.vibrate?.(30);
      onContextMenu(node, lpPos.current.x, lpPos.current.y);
    }, 500);
  }

  function cancelLongPress() {
    if (lpTimer.current) { clearTimeout(lpTimer.current); lpTimer.current = null; }
  }

  function moveLongPress(e: React.TouchEvent) {
    const t = e.touches[0];
    const dx = Math.abs(t.clientX - lpPos.current.x);
    const dy = Math.abs(t.clientY - lpPos.current.y);
    // Cancelar si el dedo se mueve más de 8px (usuario está scrolleando)
    if (dx > 8 || dy > 8) cancelLongPress();
  }

  const lpHandlers = isMobile ? {
    onTouchStart: startLongPress,
    onTouchMove: moveLongPress,
    onTouchEnd: cancelLongPress,
    onTouchCancel: cancelLongPress,
  } : {};

  function handleContextMenu(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    onContextMenu(node, e.clientX, e.clientY);
  }

  function handleDragStart(e: React.DragEvent) {
    e.stopPropagation();
    _dragging = { path: node.path, type: node.type };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', node.path);
    setIsDragging(true);
  }

  function handleDragEnd() {
    _dragging = null;
    setIsDragging(false);
  }

  // ── Drop target logic (folders only, desktop) ─────────────────────────────

  function isValidDropTarget(folderPath: string): boolean {
    if (!_dragging) return false;
    if (_dragging.type === 'directory' && isDescendantOrSelf(_dragging.path, folderPath)) return false;
    if (parentOf(_dragging.path) === folderPath) return false;
    return true;
  }

  function handleDragEnter(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    dragEnterCount.current += 1;
    if (isValidDropTarget(node.path)) setIsDragOver(true);
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (isValidDropTarget(node.path)) {
      e.dataTransfer.dropEffect = 'move';
      setIsDragOver(true);
    } else {
      e.dataTransfer.dropEffect = 'none';
    }
  }

  function handleDragLeave(e: React.DragEvent) {
    e.stopPropagation();
    dragEnterCount.current -= 1;
    if (dragEnterCount.current <= 0) {
      dragEnterCount.current = 0;
      setIsDragOver(false);
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    dragEnterCount.current = 0;
    setIsDragOver(false);
    if (!_dragging || !isValidDropTarget(node.path)) return;
    onMoveTo?.(_dragging.path, _dragging.type, node.path);
    _dragging = null;
  }

  // ── FILE row ──────────────────────────────────────────────────────────────

  if (node.type === 'file') {
    const isActive = openFile === node.path;
    const displayName = node.name.replace(/\.md$/, '');

    return (
      <button
        draggable={!isMobile}
        onDragStart={!isMobile ? handleDragStart : undefined}
        onDragEnd={!isMobile ? handleDragEnd : undefined}
        {...lpHandlers}
        onClick={() => {
          if (lpFired.current) { lpFired.current = false; return; }
          onFileClick(node.path);
        }}
        onContextMenu={handleContextMenu}
        title={node.path}
        style={{
          width: '100%',
          textAlign: 'left',
          display: 'flex',
          alignItems: 'center',
          gap: 7,
          paddingTop: rowPadV,
          paddingBottom: rowPadV,
          paddingRight: rowPadH,
          paddingLeft: 8 + depth * 16,
          minHeight: isMobile ? 44 : undefined,
          borderRadius: 6,
          cursor: isDragging ? 'grabbing' : 'pointer',
          userSelect: 'none',
          border: 'none',
          background: isActive ? 'var(--hover)' : 'transparent',
          color: isActive ? 'var(--fg)' : 'var(--fg-2)',
          fontWeight: isActive ? 600 : 400,
          fontSize: 12.5,
          fontFamily: "'JetBrains Mono', monospace",
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          opacity: isDragging ? 0.4 : 1,
          transition: 'opacity .1s',
          touchAction: 'manipulation',
          WebkitTapHighlightColor: 'transparent',
        }}
      >
        <span style={{
          width: 5, height: 5, borderRadius: '50%', flexShrink: 0,
          background: isActive ? 'var(--blue)' : 'var(--fg-3)',
          marginLeft: 4, marginRight: 2,
        }} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
          {displayName}
        </span>
      </button>
    );
  }

  // ── FOLDER row ────────────────────────────────────────────────────────────

  const isEmpty = !node.children || node.children.length === 0;
  const isSelected = selectedFolder === node.path;

  return (
    <div
      onDragEnter={!isMobile && depth > 0 ? handleDragEnter : undefined}
      onDragOver={!isMobile && depth > 0 ? handleDragOver : undefined}
      onDragLeave={!isMobile && depth > 0 ? handleDragLeave : undefined}
      onDrop={!isMobile && depth > 0 ? handleDrop : undefined}
      style={{
        borderRadius: 6,
        outline: isDragOver ? '2px solid var(--blue)' : undefined,
        background: isDragOver ? 'var(--blue-bg)' : undefined,
        transition: 'outline .08s, background .08s',
      }}
    >
      {depth > 0 && (
        <button
          draggable={!isMobile}
          onDragStart={!isMobile ? handleDragStart : undefined}
          onDragEnd={!isMobile ? handleDragEnd : undefined}
          {...lpHandlers}
          onClick={() => {
            if (lpFired.current) { lpFired.current = false; return; }
            if (isSelected) {
              onFolderSelect?.(null);
            } else {
              if (!isEmpty) setCollapsed((c) => !c);
              onFolderSelect?.(node.path);
            }
          }}
          onContextMenu={handleContextMenu}
          title={node.path}
          style={{
            width: '100%',
            textAlign: 'left',
            display: 'flex',
            alignItems: 'center',
            gap: 7,
            paddingTop: rowPadV,
            paddingBottom: rowPadV,
            paddingRight: rowPadH,
            paddingLeft: depth * 16,
            minHeight: isMobile ? 44 : undefined,
            borderRadius: 6,
            cursor: isDragging ? 'grabbing' : 'pointer',
            userSelect: 'none',
            border: 'none',
            background: isSelected ? 'var(--hover)' : 'transparent',
            color: 'var(--fg)',
            fontWeight: 600,
            fontSize: 12.5,
            position: 'relative',
            opacity: isDragging ? 0.4 : 1,
            transition: 'opacity .1s',
            touchAction: 'manipulation',
            WebkitTapHighlightColor: 'transparent',
          }}
        >
          {isSelected && (
            <span style={{
              position: 'absolute', left: depth * 16 - 2, top: 4, bottom: 4,
              width: 2, borderRadius: 1, background: 'var(--accent)',
            }} />
          )}
          <span style={{ width: 13, flexShrink: 0, textAlign: 'center', color: 'var(--fg-3)', fontSize: 9 }}>
            {isEmpty ? '·' : collapsed ? '▸' : '▾'}
          </span>
          <span style={{
            width: 12, height: 12, borderRadius: 3, flexShrink: 0,
            background: isSelected ? 'var(--accent)' : 'var(--fg-3)',
            opacity: isSelected ? 0.7 : 0.5,
            transition: 'background .15s, opacity .15s',
          }} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
            {node.name}
          </span>
        </button>
      )}

      {!collapsed && node.children && node.children.length > 0 && (
        <div>
          {node.children.map((child) => (
            <FileTree
              key={child.path}
              node={child}
              openFile={openFile}
              onFileClick={onFileClick}
              onContextMenu={onContextMenu}
              depth={depth + 1}
              selectedFolder={selectedFolder}
              onFolderSelect={onFolderSelect}
              defaultCollapsed={defaultCollapsed}
              onMoveTo={onMoveTo}
              isMobile={isMobile}
            />
          ))}
        </div>
      )}
    </div>
  );
}
