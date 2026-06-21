'use client';

import { useEffect, useState } from 'react';
import type { ActivityEntry, ActivityAction } from '@/lib/db';

interface Props {
  onClose: () => void;
}

const ACTION_META: Record<ActivityAction, { label: string; color: string; icon: string }> = {
  view:   { label: 'Vista',    color: 'var(--blue)',   icon: '○' },
  edit:   { label: 'Edición',  color: 'var(--amber)',  icon: '◎' },
  create: { label: 'Creación', color: 'var(--green)',  icon: '+' },
  delete: { label: 'Borrado',  color: 'var(--red)',    icon: '×' },
  search: { label: 'Búsqueda', color: 'var(--purple)', icon: '◇' },
  index:  { label: 'Índice',   color: 'var(--blue)',   icon: '⟳' },
  upload: { label: 'Carga',    color: 'var(--green)',  icon: '↑' },
  login:  { label: 'Acceso',   color: 'var(--fg-3)',   icon: '→' },
  share:        { label: 'Compartido', color: 'var(--purple)', icon: '🔗' },
  share_revoke: { label: 'Revocado',   color: 'var(--red)',    icon: '⊘' },
};

function formatRelative(raw: string): string {
  const ms = Date.now() - new Date(raw + 'Z').getTime();
  const s = Math.floor(ms / 1000);
  if (s < 60) return 'ahora';
  const m = Math.floor(s / 60);
  if (m < 60) return `hace ${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `hace ${h}h`;
  return `hace ${Math.floor(h / 24)}d`;
}

export function ActivityLog({ onClose }: Props) {
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/activity?limit=100')
      .then((r) => r.json())
      .then((d) => setEntries(d.entries ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 60,
      background: 'var(--scrim)', backdropFilter: 'blur(3px)',
      display: 'flex', alignItems: 'flex-start', justifyContent: 'flex-start',
      padding: 0,
    }} onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 400, maxWidth: '100vw', height: '100vh',
          background: 'var(--bg-side)', borderRight: '1px solid var(--border)',
          display: 'flex', flexDirection: 'column',
          animation: 'wwfade .2s ease',
        }}
      >
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '16px 16px 14px', borderBottom: '1px solid var(--border)', flexShrink: 0,
        }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 650, color: 'var(--fg)' }}>Log de actividad</div>
            <div style={{ fontSize: 11, color: 'var(--fg-3)', marginTop: 1 }}>Últimas 100 acciones</div>
          </div>
          <button
            onClick={onClose}
            style={{
              width: 28, height: 28, border: 'none', background: 'transparent',
              color: 'var(--fg-3)', cursor: 'pointer', borderRadius: 6,
              fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >×</button>
        </div>

        {/* Lista */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
          {loading ? (
            <div style={{ padding: '40px', textAlign: 'center' }}>
              <div style={{
                width: 18, height: 18, border: '2px solid var(--fg-3)',
                borderRightColor: 'transparent', borderRadius: '50%',
                animation: 'wwspin .7s linear infinite', display: 'inline-block',
              }} />
            </div>
          ) : entries.length === 0 ? (
            <div style={{ padding: '40px 24px', textAlign: 'center', fontSize: 13, color: 'var(--fg-3)' }}>
              Sin actividad registrada aún.
            </div>
          ) : (
            entries.map((entry) => {
              const meta = ACTION_META[entry.action] ?? { label: entry.action, color: 'var(--fg-3)', icon: '·' };
              const details = entry.details ? (() => { try { return JSON.parse(entry.details!); } catch { return null; } })() : null;
              return (
                <div
                  key={entry.id}
                  style={{
                    display: 'flex', alignItems: 'flex-start', gap: 10,
                    padding: '9px 16px',
                    borderBottom: '1px solid var(--border)',
                  }}
                >
                  {/* Ícono de acción */}
                  <div style={{
                    width: 22, height: 22, borderRadius: 5, flexShrink: 0,
                    background: meta.color + '18',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 11, color: meta.color, fontWeight: 700, marginTop: 1,
                  }}>
                    {meta.icon}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                      <span style={{ fontSize: 11, fontWeight: 600, color: meta.color }}>
                        {meta.label}
                      </span>
                      <span style={{ fontSize: 10, color: 'var(--fg-3)' }}>
                        {formatRelative(entry.created_at)}
                      </span>
                    </div>

                    {entry.target && (
                      <div style={{
                        fontSize: 11.5, color: 'var(--fg)',
                        fontFamily: "'JetBrains Mono', monospace",
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        marginBottom: 2,
                      }}>
                        {entry.action === 'search' ? `"${entry.target}"` : entry.target}
                      </div>
                    )}

                    <div style={{ fontSize: 10.5, color: 'var(--fg-3)' }}>
                      {entry.user_email}
                      {details?.results !== undefined && ` · ${details.results} resultado${details.results !== 1 ? 's' : ''}`}
                      {details?.files && Array.isArray(details.files) && ` · ${details.files.length} archivo${details.files.length !== 1 ? 's' : ''}`}
                      {details?.docs !== undefined && ` · ${details.docs} docs indexados`}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
