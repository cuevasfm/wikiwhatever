'use client';

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { useEffect, useRef, useState } from 'react';
import { headingToId } from '@/lib/markdown-utils';

// Extrae tags del bloque frontmatter sin dependencias server-side
function parseTagsFromRaw(raw: string): string[] {
  const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fm) return [];
  const block = fm[1];
  const arr = block.match(/^tags:\s*\[([^\]]*)\]/m);
  if (arr) return arr[1].split(',').map(t => t.trim().replace(/['"]/g, '')).filter(Boolean);
  const multi = block.match(/^tags:\s*\n((?:[ \t]+-[ \t]+\S[^\n]*\n?)+)/m);
  if (multi) return multi[1].split('\n').map(l => l.replace(/^[ \t]+-[ \t]+/, '').trim()).filter(Boolean);
  return [];
}

// Reconstruye el raw content con los tags actualizados
function buildRawWithTags(raw: string, tags: string[]): string {
  const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  const tagsLine = tags.length ? `tags: [${tags.join(', ')}]` : null;

  if (!fmMatch) {
    return tagsLine ? `---\n${tagsLine}\n---\n\n${raw}` : raw;
  }
  const body = raw.slice(fmMatch[0].length);
  let inner = fmMatch[1];
  if (/^tags:/m.test(inner)) {
    if (tagsLine) {
      inner = inner
        .replace(/^tags:[ \t]*\[[^\]]*\]/m, tagsLine)
        .replace(/^tags:[ \t]*\n(?:[ \t]+-[ \t]+[^\n]+\n?)+/m, tagsLine + '\n');
    } else {
      inner = inner
        .replace(/^tags:[ \t]*\[[^\]]*\]\n?/m, '')
        .replace(/^tags:[ \t]*\n(?:[ \t]+-[ \t]+[^\n]+\n?)+/m, '');
    }
  } else if (tagsLine) {
    inner = `${tagsLine}\n${inner}`;
  }
  return `---\n${inner}\n---\n${body}`;
}
import { useIsMobile } from '@/hooks/useIsMobile';
import { useSession } from 'next-auth/react';
import { WikiEditor, type WikiEditorHandle } from '@/components/editor/WikiEditor';
import { ShareModal } from '@/components/ShareModal';
import type { SearchResult } from '@/types';

interface Props {
  content: string;
  rawContent: string;
  filePath: string;
  highlightResult: SearchResult | null;
  onWikilinkClick: (target: string) => void;
  onSave: (newRawContent: string) => Promise<void>;
  onClose?: () => void;
}

function Spinner() {
  return (
    <div style={{
      width: 11, height: 11,
      border: '2px solid currentColor',
      borderRightColor: 'transparent',
      borderRadius: '50%',
      animation: 'wwspin .7s linear infinite',
      display: 'inline-block',
    }} />
  );
}

function extractText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (node && typeof node === 'object' && 'props' in node) {
    return extractText((node as React.ReactElement<{ children?: React.ReactNode }>).props.children);
  }
  return '';
}

function makeHeadingComponent(tag: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6', highlightHeading: string | null) {
  return function HeadingComponent({ children, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
    const text = extractText(children);
    const id = headingToId(text);
    const isHighlighted = !!highlightHeading && headingToId(highlightHeading) === id;
    const Tag = tag;
    return (
      <Tag
        id={id}
        style={isHighlighted ? { background: 'var(--amber-hl)', borderRadius: 6, padding: '4px 8px', marginLeft: -8, marginRight: -8, scrollMarginTop: 90 } : { scrollMarginTop: 32 }}
        {...props}
      >
        {children}
      </Tag>
    );
  };
}

const BLOCK_TAGS = new Set(['P', 'LI', 'BLOCKQUOTE', 'TD', 'TH', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'PRE']);

function nearestBlock(el: HTMLElement, root: HTMLElement): HTMLElement {
  let cur: HTMLElement | null = el;
  while (cur && cur !== root) {
    if (BLOCK_TAGS.has(cur.tagName)) return cur;
    cur = cur.parentElement;
  }
  return el;
}

function scrollToChunkText(container: HTMLElement, chunkText: string): boolean {
  const body = chunkText.replace(/^##[^\n]+\n\n/, '').trim();
  const needle = body.replace(/\s+/g, ' ').slice(0, 60).toLowerCase();
  if (needle.length < 10) return false;
  const shortNeedle = needle.slice(0, 30);
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    const text = (node.textContent || '').replace(/\s+/g, ' ').toLowerCase();
    if (text.includes(shortNeedle)) {
      const el = node.parentElement;
      if (el && el !== container) {
        const block = nearestBlock(el, container);
        block.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const prev = block.style.backgroundColor;
        block.style.transition = 'background-color 0.15s';
        block.style.backgroundColor = 'rgba(251, 191, 36, 0.35)';
        setTimeout(() => {
          block.style.transition = 'background-color 1.8s ease';
          block.style.backgroundColor = prev;
        }, 1600);
        return true;
      }
    }
    node = walker.nextNode();
  }
  return false;
}

export function DocumentViewer({ content, rawContent, filePath, highlightResult, onWikilinkClick, onSave, onClose }: Props) {
  const isMobile = useIsMobile();
  const { data: session } = useSession();
  const canShare = session?.user?.permissions?.includes('share') ?? false;
  const [showShareModal, setShowShareModal] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<WikiEditorHandle>(null);
  const improveInputRef = useRef<HTMLInputElement>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isFormatting, setIsFormatting] = useState(false);
  const [isImproving, setIsImproving] = useState(false);
  const [showImprovePanel, setShowImprovePanel] = useState(false);
  const [improveInstructions, setImproveInstructions] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [docTags, setDocTags] = useState<string[]>(() => parseTagsFromRaw(rawContent));
  const [isAddingTag, setIsAddingTag] = useState(false);
  const [newTagInput, setNewTagInput] = useState('');
  const [tagError, setTagError] = useState<string | null>(null);
  const tagInputRef = useRef<HTMLInputElement>(null);
  // Evita doble-commit cuando Enter desmonta el input y dispara onBlur en el mismo ciclo
  const tagBlurSkipRef = useRef(false);

  useEffect(() => {
    if (isEditing || !highlightResult) return;
    const frame = requestAnimationFrame(() => {
      const container = containerRef.current;
      if (!container) return;
      if (highlightResult.heading) {
        const id = headingToId(highlightResult.heading);
        const el = container.querySelector(`#${CSS.escape(id)}`);
        if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      }
      scrollToChunkText(container, highlightResult.text);
    });
    return () => cancelAnimationFrame(frame);
  }, [highlightResult, content, isEditing]);

  useEffect(() => { setIsEditing(false); setSaveError(null); }, [filePath]);
  useEffect(() => { setDocTags(parseTagsFromRaw(rawContent)); }, [rawContent]);
  useEffect(() => {
    if (isAddingTag) {
      tagBlurSkipRef.current = false;
      setTimeout(() => tagInputRef.current?.focus(), 30);
    }
  }, [isAddingTag]);

  async function handleTagsChange(newTags: string[]) {
    // Actualización optimista inmediata para que el check de duplicados en commitTag
    // refleje el estado real aunque el guardado aún no haya terminado.
    const deduped = [...new Set(newTags)];
    setDocTags(deduped);
    setTagError(null);
    try {
      await onSave(buildRawWithTags(rawContent, deduped));
      // Notifica al TagsPanel (sibling) para que recargue contadores y lista de docs
      window.dispatchEvent(new CustomEvent('ww:tags-changed'));
    } catch (err) {
      setDocTags(parseTagsFromRaw(rawContent)); // rollback
      const msg = err instanceof Error ? err.message : 'Error al guardar';
      setTagError(msg);
      setTimeout(() => setTagError(null), 5000);
    }
  }

  function commitTag() {
    const t = newTagInput.trim().toLowerCase().replace(/\s+/g, '-');
    if (t && !docTags.some(ex => ex.toLowerCase() === t)) {
      handleTagsChange([...docTags, t]);
    }
    setNewTagInput('');
    setIsAddingTag(false);
  }

  function enterEdit() {
    setSaveError(null);
    setIsEditing(true);
    setTimeout(() => editorRef.current?.focus(), 50);
  }

  const isBusy = isSaving || isFormatting || isImproving;

  function cancelEdit() {
    setIsEditing(false);
    setSaveError(null);
    setIsFormatting(false);
    setIsImproving(false);
    setShowImprovePanel(false);
    setImproveInstructions('');
  }

  function toggleImprovePanel() {
    setShowImprovePanel((v) => {
      if (!v) setTimeout(() => improveInputRef.current?.focus(), 50);
      return !v;
    });
    setSaveError(null);
  }

  async function handleFormat() {
    const md = editorRef.current?.getMarkdown() ?? '';
    if (!md.trim()) return;
    setIsFormatting(true);
    setSaveError(null);
    try {
      const res = await fetch('/api/format', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: md }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al formatear');
      editorRef.current?.setMarkdown(data.content);
      setTimeout(() => editorRef.current?.focus(), 0);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Error al formatear');
    } finally {
      setIsFormatting(false);
    }
  }

  async function handleImprove() {
    const md = editorRef.current?.getMarkdown() ?? '';
    if (!md.trim()) return;
    setIsImproving(true);
    setSaveError(null);
    setShowImprovePanel(false);
    try {
      const res = await fetch('/api/improve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: md, instructions: improveInstructions }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al mejorar');
      editorRef.current?.setMarkdown(data.content);
      setImproveInstructions('');
      setTimeout(() => editorRef.current?.focus(), 0);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Error al mejorar');
    } finally {
      setIsImproving(false);
    }
  }

  async function handleSave() {
    setIsSaving(true);
    setSaveError(null);
    try {
      const body = editorRef.current?.getMarkdown() ?? '';
      // Preservar el bloque frontmatter original — tiptap-markdown no lo soporta
      // y lo convertiría en <hr> + texto al serializar.
      const fmMatch = rawContent.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
      await onSave((fmMatch ? fmMatch[0] : '') + body);
      setIsEditing(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setIsSaving(false);
    }
  }

  const highlightHeading = highlightResult?.heading ?? null;

  // ── Toolbar de edición: 2 filas en mobile ──────────────────────────────────

  const editToolbar = isMobile ? (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
      {/* Fila IA */}
      <div style={{ display: 'flex', gap: 7 }}>
        <button
          onClick={handleFormat}
          disabled={isBusy}
          title="Solo agrega estructura sin modificar el contenido"
          style={{
            flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
            border: '1px solid var(--purple-bd)', background: 'var(--purple-bg)',
            color: 'var(--purple)', borderRadius: 8, padding: '11px 8px',
            fontSize: 13, fontWeight: 500, cursor: 'pointer',
            opacity: isBusy ? 0.5 : 1, touchAction: 'manipulation',
          }}
        >
          {isFormatting ? <><Spinner /> Formateando…</> : <>✨ Formatear</>}
        </button>
        <button
          onClick={toggleImprovePanel}
          disabled={isBusy}
          title="La IA puede ampliar, reducir o mejorar el contenido"
          style={{
            flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
            border: `1px solid ${showImprovePanel ? 'var(--blue)' : 'var(--blue-bd)'}`,
            background: 'var(--blue-bg)', color: 'var(--blue)',
            borderRadius: 8, padding: '11px 8px',
            fontSize: 13, fontWeight: 500, cursor: 'pointer',
            opacity: isBusy ? 0.5 : 1, touchAction: 'manipulation',
          }}
        >
          {isImproving ? <><Spinner /> Mejorando…</> : <>🪄 Mejorar</>}
        </button>
      </div>
      {/* Fila guardar */}
      <div style={{ display: 'flex', gap: 7, justifyContent: 'flex-end' }}>
        {saveError && (
          <span style={{ fontSize: 12, color: 'var(--red)', flex: 1, display: 'flex', alignItems: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {saveError}
          </span>
        )}
        <button
          onClick={cancelEdit}
          disabled={isBusy}
          style={{
            border: '1px solid var(--border)', background: 'transparent',
            color: 'var(--fg-2)', borderRadius: 8, padding: '11px 18px',
            fontSize: 13, fontWeight: 500, cursor: 'pointer',
            opacity: isBusy ? 0.5 : 1, touchAction: 'manipulation',
          }}
        >
          Cancelar
        </button>
        <button
          onClick={handleSave}
          disabled={isBusy}
          style={{
            border: 'none', background: 'var(--accent)', color: 'var(--accent-fg)',
            borderRadius: 8, padding: '11px 22px',
            fontSize: 13, fontWeight: 600, cursor: 'pointer',
            opacity: isBusy ? 0.5 : 1, touchAction: 'manipulation',
          }}
        >
          {isSaving ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </div>
  ) : (
    // Desktop: una sola fila
    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
      {saveError && <span style={{ fontSize: 12, color: 'var(--red)', maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{saveError}</span>}

      <button
        onClick={handleFormat}
        disabled={isBusy}
        title="Solo agrega estructura (encabezados, listas) sin modificar el contenido"
        style={{
          display: 'flex', alignItems: 'center', gap: 5,
          border: '1px solid var(--purple-bd)', background: 'var(--purple-bg)',
          color: 'var(--purple)', borderRadius: 7, padding: '7px 11px',
          fontSize: 12, fontWeight: 500, cursor: 'pointer',
          opacity: isBusy ? 0.5 : 1,
        }}
      >
        {isFormatting ? <><Spinner /> Formateando…</> : <>Formatear ✨</>}
      </button>

      <button
        onClick={toggleImprovePanel}
        disabled={isBusy}
        title="La IA puede ampliar, reducir, mejorar explicaciones y agregar información"
        style={{
          display: 'flex', alignItems: 'center', gap: 5,
          border: `1px solid ${showImprovePanel ? 'var(--blue)' : 'var(--blue-bd)'}`,
          background: 'var(--blue-bg)', color: 'var(--blue)',
          borderRadius: 7, padding: '7px 11px',
          fontSize: 12, fontWeight: 500, cursor: 'pointer',
          opacity: isBusy ? 0.5 : 1,
        }}
      >
        {isImproving ? <><Spinner /> Mejorando…</> : <>Mejorar 🪄</>}
      </button>

      <div style={{ width: 1, height: 20, background: 'var(--border)', margin: '0 2px' }} />

      <button
        onClick={cancelEdit}
        disabled={isBusy}
        style={{
          border: '1px solid var(--border)', background: 'transparent',
          color: 'var(--fg-2)', borderRadius: 7, padding: '7px 12px',
          fontSize: 12, fontWeight: 500, cursor: 'pointer', opacity: isBusy ? 0.5 : 1,
        }}
      >
        Cancelar
      </button>

      <button
        onClick={handleSave}
        disabled={isBusy}
        style={{
          border: 'none', background: 'var(--accent)', color: 'var(--accent-fg)',
          borderRadius: 7, padding: '7px 14px',
          fontSize: 12, fontWeight: 600, cursor: 'pointer', opacity: isBusy ? 0.5 : 1,
        }}
      >
        {isSaving ? 'Guardando…' : 'Guardar'}
      </button>
    </div>
  );

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>

      {/* ── Toolbar — sticky ──────────────────────────────────────────────── */}
      <div style={{
        position: 'sticky', top: 0, zIndex: 5,
        background: 'var(--bg-main)', borderBottom: '1px solid var(--border)',
        padding: isMobile ? (isEditing ? '10px 12px' : '8px 12px') : '10px 24px',
        display: 'flex',
        alignItems: isMobile && isEditing ? 'stretch' : 'center',
        gap: 12, flexShrink: 0,
      }}>

        {/* Ruta del archivo — oculta en mobile (la muestra MobileTopBar) */}
        {!isMobile && (
          <span style={{
            flex: 1, minWidth: 0,
            fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: 'var(--fg-3)',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            direction: 'rtl', textAlign: 'left',
          }}>
            /{filePath}
          </span>
        )}

        {!isEditing ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: isMobile ? 'auto' : undefined }}>
            {canShare && (
              <button
                onClick={() => setShowShareModal(true)}
                title="Compartir con un enlace temporal"
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  border: '1px solid var(--border)', background: 'var(--bg-elev)',
                  color: 'var(--fg)', borderRadius: 7,
                  padding: isMobile ? '10px 14px' : '7px 11px',
                  fontSize: isMobile ? 14 : 13,
                  minHeight: isMobile ? 44 : undefined,
                  cursor: 'pointer', lineHeight: 1,
                  touchAction: 'manipulation',
                }}
              >
                <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                </svg>
                {isMobile ? 'Compartir' : 'Compartir'}
              </button>
            )}
            <button
              onClick={enterEdit}
              title="Editar"
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: '1px solid var(--border)', background: 'var(--bg-elev)',
                color: 'var(--fg)', borderRadius: 7,
                padding: isMobile ? '10px 18px' : '7px 9px',
                fontSize: isMobile ? 14 : 13,
                minHeight: isMobile ? 44 : undefined,
                cursor: 'pointer', lineHeight: 1,
                touchAction: 'manipulation',
              }}
            >
              {isMobile ? 'Editar' : '✎'}
            </button>

            {/* Botón cerrar — siempre visible.
                Mobile: va al inicio (onClose → welcome); ← en MobileTopBar va a la vista previa.
                Desktop: cierra el documento. */}
            {onClose && (
              <button
                onClick={onClose}
                title={isMobile ? 'Ir al inicio' : 'Cerrar documento'}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  border: '1px solid var(--border)', background: 'transparent',
                  color: 'var(--fg-3)', borderRadius: 7,
                  padding: isMobile ? '10px 12px' : '7px 9px',
                  minHeight: isMobile ? 44 : undefined,
                  cursor: 'pointer', lineHeight: 1,
                  touchAction: 'manipulation',
                }}
                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = 'var(--fg)'; (e.currentTarget as HTMLElement).style.borderColor = 'var(--border-strong)'; }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = 'var(--fg-3)'; (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)'; }}
              >
                <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        ) : editToolbar}
      </div>

      {/* ── Panel "Mejorar" ────────────────────────────────────────────────── */}
      {isEditing && showImprovePanel && (
        <div style={{
          background: 'var(--blue-bg)', borderBottom: '1px solid var(--blue-bd)',
          padding: isMobile ? '10px 12px' : '11px 24px',
          display: 'flex', alignItems: 'center', gap: 10,
          animation: 'wwfade .2s ease', flexShrink: 0,
          flexWrap: isMobile ? 'wrap' : undefined,
        }}>
          <span style={{ fontSize: 12, color: 'var(--blue)', fontWeight: 600, flexShrink: 0 }}>🪄</span>
          <input
            ref={improveInputRef}
            type="text"
            value={improveInstructions}
            onChange={(e) => setImproveInstructions(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleImprove();
              if (e.key === 'Escape') { setShowImprovePanel(false); setImproveInstructions(''); }
            }}
            placeholder="Describe cómo mejorar esta nota…"
            style={{
              flex: 1, minWidth: isMobile ? '100%' : undefined,
              border: '1px solid var(--blue-bd)', background: 'var(--bg-main)',
              color: 'var(--fg)', borderRadius: 7,
              padding: isMobile ? '12px 11px' : '8px 11px',
              fontSize: isMobile ? 16 : 13,
              order: isMobile ? -1 : undefined,
            }}
          />
          <button
            onClick={handleImprove}
            style={{
              border: 'none', background: 'var(--blue)', color: '#fff',
              borderRadius: 7,
              padding: isMobile ? '12px 18px' : '8px 14px',
              fontSize: isMobile ? 14 : 12,
              fontWeight: 600, cursor: 'pointer', touchAction: 'manipulation',
            }}
          >
            Aplicar
          </button>
          <button
            onClick={() => { setShowImprovePanel(false); setImproveInstructions(''); }}
            style={{
              width: 30, height: 30, border: 'none', background: 'transparent',
              color: 'var(--blue)', cursor: 'pointer', borderRadius: 6, fontSize: 18, lineHeight: 1,
            }}
          >×</button>
        </div>
      )}

      {/* ── Tags row ─────────────────────────────────────────────────────── */}
      <div style={{
        display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 5,
        padding: isMobile ? '8px 12px' : '8px 24px',
        borderBottom: (docTags.length > 0 || isAddingTag) ? '1px solid var(--border)' : 'none',
        minHeight: (docTags.length > 0 || isAddingTag) ? undefined : 0,
      }}>
        {docTags.map(tag => (
          <span key={tag} style={{
            display: 'inline-flex', alignItems: 'center', gap: 3,
            fontSize: 11.5, color: 'var(--accent)',
            background: 'var(--blue-bg)', border: '1px solid var(--blue-bd)',
            borderRadius: 12, padding: '2px 8px',
          }}>
            <span style={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 600, fontSize: 11 }}>#</span>
            {tag}
            <button
              onClick={() => handleTagsChange(docTags.filter(t => t !== tag))}
              style={{
                border: 'none', background: 'transparent', cursor: 'pointer',
                color: 'var(--fg-3)', padding: '0 0 0 3px', fontSize: 13, lineHeight: 1,
                display: 'flex', alignItems: 'center',
              }}
              title={`Quitar tag "${tag}"`}
            >×</button>
          </span>
        ))}
        {tagError && (
          <span style={{ fontSize: 11, color: 'var(--red)', fontStyle: 'italic' }}>
            {tagError}
          </span>
        )}
        {isAddingTag ? (
          <input
            ref={tagInputRef}
            value={newTagInput}
            onChange={e => setNewTagInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                tagBlurSkipRef.current = true; // El desmontaje del input dispara onBlur; lo ignoramos
                commitTag();
              }
              if (e.key === 'Escape') {
                tagBlurSkipRef.current = true;
                setIsAddingTag(false);
                setNewTagInput('');
              }
            }}
            onBlur={() => {
              if (tagBlurSkipRef.current) { tagBlurSkipRef.current = false; return; }
              commitTag();
            }}
            placeholder="nuevo-tag"
            style={{
              fontSize: 11.5, padding: '2px 8px', borderRadius: 12,
              border: '1px solid var(--blue-bd)', background: 'var(--blue-bg)',
              color: 'var(--fg)', outline: 'none', width: 110,
              fontFamily: "'JetBrains Mono', monospace",
            }}
          />
        ) : (
          <button
            onClick={() => setIsAddingTag(true)}
            style={{
              border: '1px dashed var(--border)', background: 'transparent',
              color: 'var(--fg-3)', borderRadius: 12, padding: '2px 9px',
              fontSize: 11, cursor: 'pointer', lineHeight: 1.6,
            }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--accent)'; (e.currentTarget as HTMLElement).style.color = 'var(--accent)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)'; (e.currentTarget as HTMLElement).style.color = 'var(--fg-3)'; }}
          >+ tag</button>
        )}
      </div>

      {/* ── Edit mode — WYSIWYG Notion-like ──────────────────────────────── */}
      {isEditing ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <div style={{
            flex: 1, overflowY: 'auto',
            background: 'var(--bg-elev)',
            padding: isMobile ? '16px 16px 80px' : '24px 24px 64px',
          }}>
            <div style={{ maxWidth: 700, margin: '0 auto' }}>
              <WikiEditor
                ref={editorRef}
                content={rawContent.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')}
                isMobile={isMobile}
                onSave={handleSave}
                onCancel={cancelEdit}
              />
            </div>
          </div>

          {/* Footer — atajos de teclado solo en desktop */}
          {!isMobile && (
            <div style={{
              flexShrink: 0, borderTop: '1px solid var(--border)',
              padding: '9px 24px', display: 'flex', alignItems: 'center', gap: 16,
              background: 'var(--bg-main)',
            }}>
              <span style={{ fontSize: 11, color: 'var(--fg-3)' }}>
                <kbd style={{ fontFamily: "'JetBrains Mono', monospace" }}>⌘S</kbd> guardar
              </span>
              <span style={{ fontSize: 11, color: 'var(--fg-3)' }}>
                <kbd style={{ fontFamily: "'JetBrains Mono', monospace" }}>Esc</kbd> cancelar
              </span>
              {isFormatting && (
                <span style={{ fontSize: 11, color: 'var(--purple)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Spinner /> procesando con IA…
                </span>
              )}
              {isImproving && (
                <span style={{ fontSize: 11, color: 'var(--blue)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Spinner /> mejorando con IA…
                </span>
              )}
            </div>
          )}
        </div>
      ) : (

        /* ── Read mode ──────────────────────────────────────────────────── */
        <div ref={containerRef} style={{ flex: 1, overflowY: 'auto' }}>
          <div style={{
            maxWidth: 700, margin: '0 auto',
            padding: isMobile ? '24px 16px 80px' : '40px 24px 80px',
          }}>
            <div className={`
              prose prose-stone dark:prose-invert max-w-none
              prose-headings:font-semibold prose-headings:tracking-tight
              prose-code:text-sm prose-code:before:content-none prose-code:after:content-none
              prose-pre:bg-[var(--bg-elev)] prose-pre:border prose-pre:border-[var(--border)]
              prose-a:text-[var(--blue)] dark:prose-a:text-[var(--blue)] prose-a:no-underline hover:prose-a:underline
              prose-blockquote:border-l-[var(--border-strong)]
              prose-table:text-sm
            `}>
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                rehypePlugins={[rehypeHighlight]}
                components={{
                  h1: makeHeadingComponent('h1', highlightHeading),
                  h2: makeHeadingComponent('h2', highlightHeading),
                  h3: makeHeadingComponent('h3', highlightHeading),
                  h4: makeHeadingComponent('h4', highlightHeading),
                  a: ({ href, children, ...props }) => {
                    if (href?.startsWith('wiki://')) {
                      const target = decodeURIComponent(href.replace('wiki://', ''));
                      return (
                        <button onClick={() => onWikilinkClick(target)}
                          style={{ color: 'var(--blue)', cursor: 'pointer', fontWeight: 'normal', background: 'none', border: 'none', padding: 0, textDecoration: 'underline' }}>
                          {children}
                        </button>
                      );
                    }
                    return <a href={href} target="_blank" rel="noopener noreferrer" {...props}>{children}</a>;
                  },
                }}
              >
                {content}
              </ReactMarkdown>
            </div>
          </div>
        </div>
      )}

      {showShareModal && (
        <ShareModal filePath={filePath} onClose={() => setShowShareModal(false)} />
      )}
    </div>
  );
}
