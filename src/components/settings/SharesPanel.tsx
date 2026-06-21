'use client';

import { useEffect, useMemo, useState } from 'react';
import type { ShareLink } from '@/components/ShareModal';

type Filter = 'all' | 'active' | 'expired' | 'revoked';

function formatDate(iso: string): string {
  const ms = Date.parse(iso.replace(' ', 'T') + (iso.includes('T') ? '' : 'Z'));
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleString('es', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

const STATUS_META: Record<ShareLink['status'], { label: string; color: string; bg: string }> = {
  active:  { label: 'Activo',   color: 'var(--green)', bg: 'color-mix(in srgb, var(--green) 14%, transparent)' },
  expired: { label: 'Vencido',  color: 'var(--amber)', bg: 'var(--amber-bg)' },
  revoked: { label: 'Revocado', color: 'var(--red)',   bg: 'color-mix(in srgb, var(--red) 12%, transparent)' },
};

export function SharesPanel() {
  const [links, setLinks] = useState<ShareLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/share');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al cargar');
      setLinks(data.links ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function handleRevoke(token: string) {
    setError(null);
    try {
      const res = await fetch(`/api/share?token=${encodeURIComponent(token)}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al revocar');
      setLinks((prev) => prev.map((l) => (l.token === token ? { ...l, revoked: 1, status: 'revoked' } : l)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al revocar');
    }
  }

  function copy(url: string, token: string) {
    navigator.clipboard?.writeText(url).then(() => {
      setCopiedToken(token);
      setTimeout(() => setCopiedToken((t) => (t === token ? null : t)), 1800);
    }, () => {});
  }

  const counts = useMemo(() => {
    const c = { all: links.length, active: 0, expired: 0, revoked: 0 };
    for (const l of links) c[l.status]++;
    return c;
  }, [links]);

  const totalReads = useMemo(() => links.reduce((sum, l) => sum + l.view_count, 0), [links]);

  const visible = filter === 'all' ? links : links.filter((l) => l.status === filter);

  return (
    <div>
      {/* Resumen */}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
        {[
          { label: 'Enlaces activos', value: counts.active },
          { label: 'Total de enlaces', value: counts.all },
          { label: 'Lecturas totales', value: totalReads },
        ].map((s) => (
          <div key={s.label} style={{
            flex: '1 1 140px', border: '1px solid var(--border)', borderRadius: 10,
            padding: '12px 14px', background: 'var(--bg-side)',
          }}>
            <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>{s.value}</div>
            <div style={{ fontSize: 11.5, color: 'var(--fg-3)', marginTop: 2 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Filtros */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap' }}>
        {(['all', 'active', 'expired', 'revoked'] as Filter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            style={{
              padding: '5px 12px', fontSize: 12, fontWeight: 500, cursor: 'pointer', borderRadius: 7,
              border: `1px solid ${filter === f ? 'var(--accent)' : 'var(--border)'}`,
              background: filter === f ? 'var(--blue-bg)' : 'transparent',
              color: filter === f ? 'var(--accent)' : 'var(--fg-2)',
            }}
          >
            {f === 'all' ? 'Todos' : f === 'active' ? 'Activos' : f === 'expired' ? 'Vencidos' : 'Revocados'}
            {' '}({counts[f]})
          </button>
        ))}
        <div style={{ flex: 1 }} />
        <button
          onClick={load}
          style={{
            padding: '5px 12px', fontSize: 12, cursor: 'pointer', borderRadius: 7,
            border: '1px solid var(--border)', background: 'transparent', color: 'var(--fg-2)',
          }}
        >Actualizar</button>
      </div>

      {error && <div style={{ fontSize: 12.5, color: 'var(--red)', marginBottom: 12 }}>{error}</div>}

      {loading ? (
        <div style={{ fontSize: 13, color: 'var(--fg-3)' }}>Cargando…</div>
      ) : visible.length === 0 ? (
        <div style={{ fontSize: 13, color: 'var(--fg-3)' }}>No hay enlaces que mostrar.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {visible.map((link) => {
            const meta = STATUS_META[link.status];
            return (
              <div key={link.token} style={{
                border: '1px solid var(--border)', borderRadius: 10, padding: 14,
                background: 'var(--bg-side)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                  <span style={{
                    fontSize: 10.5, fontWeight: 600, padding: '2px 8px', borderRadius: 20,
                    color: meta.color, background: meta.bg,
                  }}>{meta.label}</span>
                  <span style={{
                    fontSize: 13, fontWeight: 600,
                    fontFamily: "'JetBrains Mono', monospace",
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%',
                  }}>/{link.doc_path}</span>
                  <div style={{ flex: 1 }} />
                  <span style={{ fontSize: 12, color: 'var(--fg-2)', fontWeight: 600 }}>
                    👁 {link.view_count} {link.view_count === 1 ? 'lectura' : 'lecturas'}
                  </span>
                  {link.status !== 'revoked' && (
                    <button
                      onClick={() => handleRevoke(link.token)}
                      style={{
                        border: '1px solid var(--border)', background: 'transparent',
                        color: 'var(--red)', borderRadius: 6, padding: '3px 10px',
                        fontSize: 11.5, cursor: 'pointer', fontWeight: 500,
                      }}
                    >Revocar</button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 8 }}>
                  <input
                    readOnly
                    value={link.url}
                    onFocus={(e) => e.currentTarget.select()}
                    style={{
                      flex: 1, minWidth: 0,
                      background: 'var(--bg-main)', border: '1px solid var(--border-strong)',
                      borderRadius: 7, padding: '6px 9px', fontSize: 12,
                      fontFamily: "'JetBrains Mono', monospace",
                      color: link.status === 'active' ? 'var(--fg)' : 'var(--fg-3)', outline: 'none',
                    }}
                  />
                  <button
                    onClick={() => copy(link.url, link.token)}
                    style={{
                      border: '1px solid var(--border)', background: 'var(--bg-elev)',
                      color: 'var(--fg)', borderRadius: 7, padding: '6px 11px',
                      fontSize: 12, cursor: 'pointer', fontWeight: 500, flexShrink: 0,
                    }}
                  >{copiedToken === link.token ? '✓ Copiado' : 'Copiar'}</button>
                </div>

                <div style={{ fontSize: 11, color: 'var(--fg-3)', lineHeight: 1.6 }}>
                  Creado por {link.created_by} el {formatDate(link.created_at)}
                  {' · '}{link.status === 'expired' ? 'Venció el' : 'Vence el'} {formatDate(link.expires_at)}
                  {link.last_viewed_at && <> · Última lectura: {formatDate(link.last_viewed_at)}</>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
