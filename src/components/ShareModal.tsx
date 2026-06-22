'use client';

import { useEffect, useState } from 'react';

export interface ShareLink {
  id: number;
  token: string;
  doc_path: string;
  created_by: string;
  created_at: string;
  expires_at: string;
  revoked: number;
  view_count: number;
  last_viewed_at: string | null;
  status: 'active' | 'expired' | 'revoked';
  url: string;
}

interface Props {
  filePath: string;
  onClose: () => void;
}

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

export function ShareModal({ filePath, onClose }: Props) {
  const [links, setLinks] = useState<ShareLink[]>([]);
  const [maxDays, setMaxDays] = useState(90);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const [mode, setMode] = useState<'days' | 'date'>('days');
  const [days, setDays] = useState(7);
  const [dateValue, setDateValue] = useState('');

  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 767;

  async function load() {
    setLoading(true);
    try {
      const res = await fetch(`/api/share?path=${encodeURIComponent(filePath)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al cargar enlaces');
      setLinks(data.links ?? []);
      setMaxDays(data.maxDays ?? 90);
      setDays((d) => Math.min(d, data.maxDays ?? 90));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar enlaces');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [filePath]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose(); }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Máximo seleccionable para el input de fecha (formato datetime-local).
  const maxDateLocal = (() => {
    const d = new Date(Date.now() + maxDays * 24 * 60 * 60 * 1000);
    const off = d.getTimezoneOffset();
    return new Date(d.getTime() - off * 60 * 1000).toISOString().slice(0, 16);
  })();

  async function handleCreate() {
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const body = mode === 'days'
        ? { path: filePath, days }
        : { path: filePath, expiresAt: dateValue ? new Date(dateValue).toISOString() : undefined };
      const res = await fetch('/api/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al crear el enlace');
      setLinks((prev) => [data.link, ...prev]);
      if (data.capped) {
        setNotice(`La fecha se ajustó al máximo permitido (${maxDays} días).`);
      }
      // Copia automáticamente el nuevo enlace al portapapeles.
      copyToClipboard(data.link.url, data.link.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al crear el enlace');
    } finally {
      setCreating(false);
    }
  }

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

  function copyToClipboard(url: string, token: string) {
    navigator.clipboard?.writeText(url).then(
      () => { setCopiedToken(token); setTimeout(() => setCopiedToken((t) => (t === token ? null : t)), 1800); },
      () => {},
    );
  }

  const inputStyle: React.CSSProperties = {
    background: 'var(--bg-main)', border: '1px solid var(--border-strong)',
    borderRadius: 8, fontSize: 14, color: 'var(--fg)', outline: 'none',
    padding: '8px 10px', boxSizing: 'border-box',
  };

  return (
    <>
      <div className="ww-backdrop" onClick={onClose} style={{ zIndex: 'var(--z-backdrop)' as unknown as number }} />
      <div
        className="ww-modal"
        role="dialog"
        aria-modal="true"
        style={{
          position: 'fixed',
          top: isMobile ? undefined : '50%',
          left: isMobile ? undefined : '50%',
          transform: isMobile ? undefined : 'translate(-50%, -50%)',
          width: 'min(560px, calc(100vw - 32px))',
          maxHeight: '86vh', overflowY: 'auto',
          background: 'var(--bg-main)', border: '1px solid var(--border)',
          borderRadius: 14, boxShadow: '0 16px 48px rgba(0,0,0,0.28)',
          zIndex: 'var(--z-modal)' as unknown as number,
          padding: 22,
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 6 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, letterSpacing: '-0.01em' }}>
              Compartir documento
            </h2>
            <p style={{
              fontSize: 12, color: 'var(--fg-3)', margin: '4px 0 0',
              fontFamily: "'JetBrains Mono', monospace",
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              /{filePath}
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              border: 'none', background: 'transparent', color: 'var(--fg-3)',
              cursor: 'pointer', fontSize: 22, lineHeight: 1, padding: 2,
            }}
            aria-label="Cerrar"
          >×</button>
        </div>

        {/* Crear nuevo enlace */}
        <div style={{
          background: 'var(--bg-side)', border: '1px solid var(--border)',
          borderRadius: 10, padding: 14, margin: '14px 0 18px',
        }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 10 }}>
            Crear un nuevo enlace
          </div>

          {/* Selector de modo */}
          <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
            {(['days', 'date'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                style={{
                  flex: 1, padding: '7px 10px', fontSize: 12.5, fontWeight: 500,
                  cursor: 'pointer', borderRadius: 7,
                  border: `1px solid ${mode === m ? 'var(--accent)' : 'var(--border)'}`,
                  background: mode === m ? 'var(--blue-bg)' : 'transparent',
                  color: mode === m ? 'var(--accent)' : 'var(--fg-2)',
                }}
              >
                {m === 'days' ? 'Por días' : 'Por fecha'}
              </button>
            ))}
          </div>

          {mode === 'days' ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <input
                type="number"
                min={1}
                max={maxDays}
                value={days}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  setDays(Number.isFinite(v) ? Math.min(Math.max(v, 1), maxDays) : 1);
                }}
                style={{ ...inputStyle, width: 90 }}
              />
              <span style={{ fontSize: 13, color: 'var(--fg-2)' }}>
                {days === 1 ? 'día' : 'días'} de vigencia
              </span>
              <span style={{ fontSize: 11, color: 'var(--fg-3)', width: '100%' }}>
                Máximo permitido: {maxDays} días.
              </span>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <input
                type="datetime-local"
                value={dateValue}
                max={maxDateLocal}
                onChange={(e) => setDateValue(e.target.value)}
                style={{ ...inputStyle, width: '100%' }}
              />
              <span style={{ fontSize: 11, color: 'var(--fg-3)' }}>
                Máximo: {formatDate(maxDateLocal)} ({maxDays} días).
              </span>
            </div>
          )}

          <button
            onClick={handleCreate}
            disabled={creating || (mode === 'date' && !dateValue)}
            style={{
              marginTop: 12, width: '100%', padding: '9px 16px',
              background: 'var(--accent)', color: 'var(--accent-fg)',
              border: 'none', borderRadius: 8, cursor: 'pointer',
              fontSize: 13, fontWeight: 600,
              opacity: creating || (mode === 'date' && !dateValue) ? 0.55 : 1,
            }}
          >
            {creating ? 'Creando…' : '🔗 Crear enlace'}
          </button>

          {notice && (
            <div style={{ marginTop: 10, fontSize: 12, color: 'var(--amber)' }}>{notice}</div>
          )}
          {error && (
            <div style={{ marginTop: 10, fontSize: 12, color: 'var(--red)' }}>{error}</div>
          )}
        </div>

        {/* Lista de enlaces */}
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 10 }}>
          Enlaces de este documento
        </div>

        {loading ? (
          <div style={{ fontSize: 13, color: 'var(--fg-3)', padding: '8px 0' }}>Cargando…</div>
        ) : links.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--fg-3)', padding: '8px 0' }}>
            Aún no has creado enlaces para este documento.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {links.map((link) => {
              const meta = STATUS_META[link.status];
              return (
                <div key={link.token} style={{
                  border: '1px solid var(--border)', borderRadius: 10, padding: 12,
                  background: 'var(--bg-side)',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <span style={{
                      fontSize: 10.5, fontWeight: 600, padding: '2px 8px', borderRadius: 20,
                      color: meta.color, background: meta.bg,
                    }}>{meta.label}</span>
                    <span style={{ fontSize: 11, color: 'var(--fg-3)' }}>
                      👁 {link.view_count} {link.view_count === 1 ? 'lectura' : 'lecturas'}
                    </span>
                    <div style={{ flex: 1 }} />
                    {link.status !== 'revoked' && (
                      <button
                        onClick={() => handleRevoke(link.token)}
                        style={{
                          border: '1px solid var(--border)', background: 'transparent',
                          color: 'var(--red)', borderRadius: 6, padding: '3px 9px',
                          fontSize: 11.5, cursor: 'pointer', fontWeight: 500,
                        }}
                      >Revocar</button>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <input
                      readOnly
                      value={link.url}
                      onFocus={(e) => e.currentTarget.select()}
                      style={{
                        flex: 1, minWidth: 0, ...inputStyle, padding: '6px 9px', fontSize: 12,
                        fontFamily: "'JetBrains Mono', monospace",
                        color: link.status === 'active' ? 'var(--fg)' : 'var(--fg-3)',
                      }}
                    />
                    <button
                      onClick={() => copyToClipboard(link.url, link.token)}
                      style={{
                        border: '1px solid var(--border)', background: 'var(--bg-elev)',
                        color: 'var(--fg)', borderRadius: 7, padding: '6px 11px',
                        fontSize: 12, cursor: 'pointer', fontWeight: 500, flexShrink: 0,
                      }}
                    >{copiedToken === link.token ? '✓ Copiado' : 'Copiar'}</button>
                  </div>

                  <div style={{ fontSize: 11, color: 'var(--fg-3)', marginTop: 8, lineHeight: 1.5 }}>
                    {link.status === 'expired' ? 'Venció el' : 'Vence el'} {formatDate(link.expires_at)}
                    {link.last_viewed_at && <> · Última lectura: {formatDate(link.last_viewed_at)}</>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
