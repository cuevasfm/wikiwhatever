'use client';

import { useEffect, useState } from 'react';
import type { UserRecord, RoleRecord } from '@/lib/db';

const SUPER_ADMIN = 'miguel@4040apps.com';

function formatDate(raw: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }).format(new Date(raw + 'Z'));
}

const ROLE_COLORS: Record<string, { bg: string; fg: string; bd: string }> = {
  admin:   { bg: 'var(--amber-bg)',  fg: 'var(--amber)',  bd: 'var(--amber-bd)' },
  editor:  { bg: 'var(--purple-bg)', fg: 'var(--purple)', bd: 'var(--purple-bd)' },
  visor:   { bg: 'var(--bg-elev)',   fg: 'var(--fg-3)',   bd: 'var(--border)' },
};

function roleColor(name: string) {
  return ROLE_COLORS[name] ?? { bg: 'var(--blue-bg)', fg: 'var(--blue)', bd: 'var(--blue-bd)' };
}

interface Props { currentUserEmail: string }

export function UsersPanel({ currentUserEmail }: Props) {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const [uRes, rRes] = await Promise.all([
        fetch('/api/settings/users'),
        fetch('/api/settings/roles'),
      ]);
      setUsers((await uRes.json()).users ?? []);
      setRoles((await rRes.json()).roles ?? []);
    } catch { setError('No se pudo cargar la información.'); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function patch(email: string, payload: { active?: boolean; role?: string }) {
    setUpdating(email); setError(null);
    try {
      const res = await fetch('/api/settings/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, ...payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Error');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); }
    finally { setUpdating(null); }
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 4px', letterSpacing: '-0.01em' }}>Usuarios</h2>
          <p style={{ fontSize: 13, color: 'var(--fg-3)', margin: 0 }}>
            Los usuarios nuevos quedan como <strong style={{ color: 'var(--fg-2)' }}>Visor</strong> hasta que un administrador cambie su rol.
          </p>
        </div>
        <div style={{
          fontSize: 11, color: 'var(--fg-3)', background: 'var(--bg-elev)',
          border: '1px solid var(--border)', borderRadius: 6, padding: '4px 10px', marginTop: 2,
        }}>
          {users.length} {users.length === 1 ? 'usuario' : 'usuarios'}
        </div>
      </div>

      {error && (
        <div style={{
          background: 'var(--amber-bg)', border: '1px solid var(--amber-bd)',
          borderRadius: 8, padding: '10px 14px', marginBottom: 16, fontSize: 13, color: 'var(--amber)',
        }}>{error}</div>
      )}

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
          <div style={{ width: 20, height: 20, border: '2px solid var(--fg-3)', borderRightColor: 'transparent', borderRadius: '50%', animation: 'wwspin .7s linear infinite' }} />
        </div>
      ) : (
        <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
          {/* Header */}
          <div style={{
            display: 'grid', gridTemplateColumns: '1fr 160px 120px 150px 90px',
            padding: '9px 16px', background: 'var(--bg-elev)', borderBottom: '1px solid var(--border)',
            fontSize: 10.5, fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--fg-3)',
          }}>
            <span>Usuario</span><span>Rol</span><span>Estado</span><span>Último acceso</span><span style={{ textAlign: 'right' }}>Acciones</span>
          </div>

          {users.length === 0 && (
            <div style={{ padding: '32px 16px', textAlign: 'center', fontSize: 13, color: 'var(--fg-3)' }}>
              Aún no hay usuarios registrados.
            </div>
          )}

          {users.map((u, i) => {
            const isSuper = u.email === SUPER_ADMIN;
            const isMe = u.email === currentUserEmail;
            const busy = updating === u.email;
            const rc = roleColor(u.role);

            return (
              <div key={u.email} style={{
                display: 'grid', gridTemplateColumns: '1fr 160px 120px 150px 90px',
                alignItems: 'center', padding: '12px 16px',
                borderBottom: i < users.length - 1 ? '1px solid var(--border)' : 'none',
                background: !u.active ? 'var(--bg-elev)' : 'transparent',
                opacity: !u.active ? 0.65 : 1,
              }}>

                {/* Usuario */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  {u.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={u.image} alt="" width={30} height={30} style={{ borderRadius: '50%', flexShrink: 0 }} />
                  ) : (
                    <div style={{
                      width: 30, height: 30, borderRadius: '50%',
                      background: 'var(--accent)', color: 'var(--accent-fg)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 12, fontWeight: 700, flexShrink: 0,
                    }}>{u.email[0].toUpperCase()}</div>
                  )}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--fg)', display: 'flex', alignItems: 'center', gap: 5 }}>
                      {u.name ?? u.email.split('@')[0]}
                      {isMe && <span style={{ fontSize: 10, background: 'var(--blue-bg)', color: 'var(--blue)', border: '1px solid var(--blue-bd)', borderRadius: 4, padding: '1px 5px', fontWeight: 600 }}>Tú</span>}
                      {isSuper && <span style={{ fontSize: 10, background: 'var(--amber-bg)', color: 'var(--amber)', border: '1px solid var(--amber-bd)', borderRadius: 4, padding: '1px 5px', fontWeight: 600 }}>Super admin</span>}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--fg-3)', fontFamily: "'JetBrains Mono', monospace", overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.email}</div>
                  </div>
                </div>

                {/* Rol — selector */}
                <div>
                  {isSuper ? (
                    <span style={{ fontSize: 11, fontWeight: 600, background: rc.bg, color: rc.fg, border: `1px solid ${rc.bd}`, borderRadius: 4, padding: '2px 7px' }}>
                      {roles.find(r => r.name === u.role)?.label ?? u.role}
                    </span>
                  ) : (
                    <select
                      value={u.role}
                      disabled={busy}
                      onChange={(e) => patch(u.email, { role: e.target.value })}
                      style={{
                        fontSize: 11, fontWeight: 600,
                        background: rc.bg, color: rc.fg, border: `1px solid ${rc.bd}`,
                        borderRadius: 4, padding: '3px 7px', cursor: 'pointer',
                        appearance: 'none', WebkitAppearance: 'none',
                        paddingRight: 20,
                        backgroundImage: `url("data:image/svg+xml,%3Csvg width='10' height='6' viewBox='0 0 10 6' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M1 1l4 4 4-4' stroke='%23a8a29e' stroke-width='1.5' stroke-linecap='round'/%3E%3C/svg%3E")`,
                        backgroundRepeat: 'no-repeat',
                        backgroundPosition: 'right 5px center',
                      }}
                    >
                      {roles.map(r => (
                        <option key={r.name} value={r.name}>{r.label}</option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Estado */}
                <div>
                  <span style={{
                    fontSize: 11, fontWeight: 600,
                    background: u.active ? 'rgba(22,163,74,0.1)' : 'var(--bg-elev)',
                    color: u.active ? 'var(--green)' : 'var(--fg-3)',
                    border: `1px solid ${u.active ? 'rgba(22,163,74,0.25)' : 'var(--border)'}`,
                    borderRadius: 4, padding: '2px 7px',
                  }}>
                    {u.active ? 'Activo' : 'Desactivado'}
                  </span>
                </div>

                {/* Último acceso */}
                <div style={{ fontSize: 11, color: 'var(--fg-3)' }}>{formatDate(u.last_seen)}</div>

                {/* Acciones */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 4 }}>
                  {isSuper ? (
                    <span style={{ fontSize: 11, color: 'var(--fg-3)' }}>—</span>
                  ) : (
                    <button
                      disabled={busy || isMe}
                      onClick={() => patch(u.email, { active: !u.active })}
                      title={u.active ? 'Desactivar acceso' : 'Activar acceso'}
                      style={{
                        border: `1px solid ${u.active ? 'var(--border)' : 'rgba(22,163,74,0.3)'}`,
                        background: 'transparent',
                        color: u.active ? 'var(--red)' : 'var(--green)',
                        borderRadius: 5, padding: '4px 10px', fontSize: 11,
                        cursor: (busy || isMe) ? 'not-allowed' : 'pointer',
                        opacity: isMe ? 0.4 : 1,
                        fontWeight: 500,
                      }}
                    >
                      {busy ? '…' : u.active ? 'Desactivar' : 'Activar'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p style={{ marginTop: 12, fontSize: 11.5, color: 'var(--fg-3)', lineHeight: 1.6 }}>
        Cambia el rol directamente en el selector. Los usuarios desactivados no pueden iniciar sesión aunque tengan correo <span style={{ fontFamily: "'JetBrains Mono', monospace" }}>@4040apps.com</span>.
      </p>
    </div>
  );
}
