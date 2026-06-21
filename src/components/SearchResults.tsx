'use client';

import { useEffect, useRef, useState } from 'react';
import type { SearchResult } from '@/types';

interface GroupedResult {
  documentPath: string;
  documentName: string;
  folderPath: string;
  bestScore: number;
  chunks: SearchResult[];
}

interface Props {
  results: SearchResult[];
  query: string;
  onSelect: (result: SearchResult) => void;
}

function groupByDocument(results: SearchResult[]): GroupedResult[] {
  const map = new Map<string, GroupedResult>();
  for (const r of results) {
    if (!map.has(r.document_path)) {
      const parts = r.document_path.split('/');
      const name = parts.pop()?.replace(/\.md$/, '') ?? r.document_path;
      const folder = parts.join('/');
      map.set(r.document_path, { documentPath: r.document_path, documentName: name, folderPath: folder, bestScore: r.score, chunks: [] });
    }
    map.get(r.document_path)!.chunks.push(r);
  }
  return Array.from(map.values()).sort((a, b) => b.bestScore - a.bestScore);
}

function chunkSnippet(text: string, maxLen = 160): string {
  return text.replace(/^##[^\n]+\n\n/, '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

// Detección de coincidencia exacta con mapeo de posición al texto original.
// Solo se activa cuando el query tiene más de 5 palabras.
function exactMatchSnippet(
  rawText: string,
  query: string,
): { before: string; match: string; after: string } | null {
  const queryWords = query.trim().split(/\s+/).filter(Boolean);
  if (queryWords.length <= 5) return null;

  const cleanText = rawText
    .replace(/^##[^\n]+\n\n/, '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Construir versión normalizada del texto Y un mapa normIdx → cleanTextIdx
  const map: number[] = [];
  let normStr = '';
  let lastWasSpace = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    if (/[\wáéíóúüñ]/i.test(ch)) {
      normStr += ch.toLowerCase();
      map.push(i);
      lastWasSpace = false;
    } else if (!lastWasSpace) {
      normStr += ' ';
      map.push(i);
      lastWasSpace = true;
    }
  }

  // Normalizar query de la misma forma
  let normQuery = '';
  let lws = false;
  for (const ch of query) {
    if (/[\wáéíóúüñ]/i.test(ch)) { normQuery += ch.toLowerCase(); lws = false; }
    else if (!lws) { normQuery += ' '; lws = true; }
  }
  normQuery = normQuery.trim();

  const pos = normStr.indexOf(normQuery);
  if (pos === -1) return null;

  // Mapear posición normalizada → posición en cleanText
  const origStart = map[pos] ?? 0;
  const endNorm = pos + normQuery.length;
  const origEnd = endNorm < map.length ? map[endNorm] : cleanText.length;

  const CTX = 80;
  const sStart = Math.max(0, origStart - CTX);
  const sEnd   = Math.min(cleanText.length, origEnd + CTX);

  return {
    before: (sStart > 0 ? '…' : '') + cleanText.slice(sStart, origStart),
    match:  cleanText.slice(origStart, origEnd),
    after:  cleanText.slice(origEnd, sEnd) + (sEnd < cleanText.length ? '…' : ''),
  };
}

function relColor(score: number) {
  if (score > 0.82) return 'var(--green)';
  if (score > 0.74) return 'var(--amber)';
  return 'var(--fg-3)';
}

function relBorder(score: number) {
  if (score > 0.82) return 'rgba(22,163,74,0.35)';
  if (score > 0.74) return 'var(--amber-bd)';
  return 'var(--border)';
}

function relBadgeBg(score: number) {
  if (score > 0.82) return '#ecfdf3';
  if (score > 0.74) return 'var(--amber-bg)';
  return 'var(--bg-elev)';
}

// ── AI Answer (streaming) ─────────────────────────────────────────────────────

function AIAnswer({ query, results }: { query: string; results: SearchResult[] }) {
  const [answer, setAnswer] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!results.length || !query) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setAnswer('');
    setError(null);
    setIsLoading(true);

    fetch('/api/answer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, chunks: results }),
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(await res.text());
        const reader = res.body!.getReader();
        const decoder = new TextDecoder();
        let text = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          text += decoder.decode(value, { stream: true });
          setAnswer(text);
        }
      })
      .catch((err: Error) => { if (err.name !== 'AbortError') setError(err.message); })
      .finally(() => setIsLoading(false));

    return () => controller.abort();
  }, [query, results]);

  if (!answer && !isLoading && !error) return null;

  return (
    <div style={{
      background: 'var(--blue-bg)', border: '1px solid var(--blue-bd)',
      borderRadius: 13, padding: '17px 18px', marginBottom: 24,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 11 }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--blue)', letterSpacing: '0.01em' }}>Respuesta IA</span>
        <span style={{ fontSize: 12 }}>✨</span>
        {isLoading && <span style={{ fontSize: 11, color: 'var(--blue)', opacity: 0.7 }}>generando…</span>}
      </div>
      <div style={{ fontSize: 14, lineHeight: 1.7, color: 'var(--fg)', whiteSpace: 'pre-wrap' }}>
        {error ? (
          <span style={{ color: 'var(--red)' }}>{error}</span>
        ) : answer ? (
          <>
            {answer}
            {isLoading && (
              <span style={{
                display: 'inline-block', width: 2, height: 15,
                background: 'var(--blue)', marginLeft: 2, verticalAlign: '-2px',
                animation: 'wwblink 1s steps(1) infinite',
              }} />
            )}
          </>
        ) : (
          <span style={{ fontSize: 12, color: 'var(--fg-3)' }}>Analizando fragmentos…</span>
        )}
      </div>
    </div>
  );
}

// ── Document group card ───────────────────────────────────────────────────────

function DocumentGroup({ group, query, onSelect }: { group: GroupedResult; query: string; onSelect: (r: SearchResult) => void }) {
  const [expanded, setExpanded] = useState(true);
  const color = relColor(group.bestScore);

  return (
    <div style={{
      background: 'var(--bg-side)',
      border: `1px solid ${relBorder(group.bestScore)}`,
      borderRadius: 12, overflow: 'hidden',
    }}>
      {/* Group header */}
      <button
        onClick={() => setExpanded((v) => !v)}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', gap: 11,
          padding: '13px 15px', cursor: 'pointer', border: 'none', background: 'transparent',
          textAlign: 'left',
        }}
      >
        <span style={{ width: 10, height: 10, borderRadius: 3, flexShrink: 0, background: color }} />
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 13, fontWeight: 500, color: 'var(--fg)' }}>
            {group.documentName}
          </span>
          <span style={{ fontSize: 11, color: 'var(--fg-3)' }}>
            {group.folderPath || 'raíz'} · {group.chunks.length} {group.chunks.length === 1 ? 'sección' : 'secciones'}
          </span>
        </div>
        <span style={{
          fontFamily: "'JetBrains Mono', monospace", fontSize: 11, fontWeight: 600,
          color, background: relBadgeBg(group.bestScore),
          borderRadius: 6, padding: '3px 7px', flexShrink: 0,
        }}>
          {Math.round(group.bestScore * 100)}%
        </span>
        <span style={{
          color: 'var(--fg-3)', fontSize: 14, flexShrink: 0, width: 14, textAlign: 'center',
          transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform .15s',
          display: 'inline-block',
        }}>⌄</span>
      </button>

      {/* Chunk rows */}
      {expanded && (
        <div style={{ borderTop: '1px solid var(--border)', padding: 6 }}>
          {group.chunks.map((chunk) => {
            const exact = exactMatchSnippet(chunk.text, query);
            return (
              <button
                key={chunk.chunk_id}
                onClick={() => onSelect(chunk)}
                style={{
                  width: '100%', textAlign: 'left', padding: '10px 11px',
                  borderRadius: 8, cursor: 'pointer', border: 'none',
                  background: exact ? 'rgba(37,99,235,0.04)' : 'transparent',
                  display: 'block',
                }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = exact ? 'rgba(37,99,235,0.08)' : 'var(--hover)'; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = exact ? 'rgba(37,99,235,0.04)' : 'transparent'; }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 4, flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: 'var(--blue)' }}>
                    #{chunk.heading || 'sin-sección'}
                  </span>
                  {exact && (
                    <span style={{
                      fontSize: 10, fontWeight: 600, letterSpacing: '0.03em',
                      color: 'var(--blue)', background: 'var(--blue-bg)',
                      border: '1px solid var(--blue-bd)',
                      borderRadius: 5, padding: '1px 6px', lineHeight: 1.6,
                    }}>
                      coincidencia exacta
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 12.5, lineHeight: 1.6, color: 'var(--fg-2)' }}>
                  {exact ? (
                    <>
                      {exact.before}
                      <mark style={{
                        background: 'rgba(37,99,235,0.15)',
                        color: 'var(--fg)',
                        borderRadius: 3,
                        padding: '0 2px',
                      }}>
                        {exact.match}
                      </mark>
                      {exact.after}
                    </>
                  ) : (
                    chunkSnippet(chunk.text)
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export function SearchResults({ results, query, onSelect }: Props) {
  if (results.length === 0) {
    return (
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', height: 200, gap: 8, color: 'var(--fg-3)',
      }}>
        <svg style={{ width: 32, height: 32, opacity: 0.4 }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <span style={{ fontSize: 14 }}>Sin resultados para «{query}»</span>
      </div>
    );
  }

  const groups = groupByDocument(results);
  const docCount = groups.length;
  const chunkCount = results.length;

  return (
    <div style={{ maxWidth: 760, margin: '0 auto' }}>
      {/* Summary */}
      <p style={{ fontSize: 12.5, color: 'var(--fg-3)', marginBottom: 16 }}>
        {docCount} documento{docCount !== 1 ? 's' : ''} · {chunkCount} fragmento{chunkCount !== 1 ? 's' : ''} para «{query}»
      </p>

      {/* AI answer */}
      <AIAnswer query={query} results={results} />

      {/* FUENTES label */}
      <div style={{
        fontSize: 10.5, fontWeight: 600, letterSpacing: '0.04em',
        textTransform: 'uppercase', color: 'var(--fg-3)', marginBottom: 11,
      }}>
        Fuentes
      </div>

      {/* Grouped results */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
        {groups.map((group) => (
          <DocumentGroup key={group.documentPath} group={group} query={query} onSelect={onSelect} />
        ))}
      </div>
    </div>
  );
}
