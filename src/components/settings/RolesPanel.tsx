'use client';

import { useEffect, useState } from 'react';
import type { RoleRecord, Permission } from '@/lib/db';

const ALL_PERMISSIONS: Permission[] = [
  'view', 'create', 'edit', 'delete', 'upload', 'index', 'share', 'manage_users', 'manage_roles',
];

const PERMISSION_LABELS: Record<Permission, { short: string; desc: string }> = {
  view:         { short: 'Ver',      desc: 'Ver y buscar documentos' },
  create:       { short: 'Crear',    desc: 'Crear archivos y carpetas' },
  edit:         { short: 'Editar',   desc: 'Editar archivos existentes' },
  delete:       { short: 'Borrar',   desc: 'Eliminar archivos y carpetas' },
  upload:       { short: 'Subir',    desc: 'Subir archivos al vault' },
  index:        { short: 'Indexar',  desc: 'Disparar la indexación del vault' },
  share:        { short: 'Compartir', desc: 'Crear enlaces públicos con vencimiento' },
  manage_users: { short: 'Usuarios', desc: 'Gestionar usuarios' },
  manage_roles: { short: 'Roles',    desc: 'Gestionar roles y permisos' },
};

type DraftRole = { name: string; label: string; permissions: Permission[] };

export function RolesPanel() {
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [draft, setDraft] = useState<DraftRole>({ name: '', label: '', permissions: [] });
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  // Local edits buffer: roleName → permissions[]
  const [edits, setEdits] = useState<Record<string, Permission[]>>({});

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/settings/roles');
      const data = await res.json();
      setRoles(data.roles ?? []);
      setEdits({});
    } catch { setError('Error al cargar roles.'); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  function togglePermission(roleName: string, perm: Permission, currentPerms: Permission[]) {
    if (roleName === 'admin') return;
    const base = edits[roleName] ?? currentPerms;
    const next = base.includes(perm) ? base.filter(p => p !== perm) : [...base, perm];
    setEdits(prev => ({ ...prev, [roleName]: next }));
  }

  async function saveRole(roleName: string) {
    const permissions = edits[roleName];
    if (!permissions) return;
    setSaving(roleName); setError(null);
    try {
      const res = await fetch('/api/settings/roles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: roleName, permissions }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Error');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); }
    finally { setSaving(null); }
  }

  async function createRole() {
    if (!draft.label.trim()) return;
    setSaving('new'); setError(null);
    try {
      const res = await fetch('/api/settings/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Error');
      setShowNew(false);
      setDraft({ name: '', label: '', permissions: [] });
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); }
    finally { setSaving(null); }
  }

  async function confirmDelete(name: string) {
    setSaving(name); setError(null);
    try {
      const res = await fetch('/api/settings/roles', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Error');
      setDeleteConfirm(null);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); }
    finally { setSaving(null); }
  }

  const btn = (label: string, onClick: () => void, variant: 'primary' | 'danger' | 'ghost' = 'ghost', disabled = false) => (
    <button
      onClick={onClick} disabled={disabled}
      style={{
        fontSize: 12, fontWeight: 500, padding: '5px 12px', borderRadius: 6, cursor: disabled ? 'not-allowed' : 'pointer',
        border: variant === 'ghost' ? '1px solid var(--border)' : 'none',
        background: variant === 'primary' ? 'var(--accent)' : variant === 'danger' ? 'var(--red)' : 'transparent',
        color: variant === 'primary' ? 'var(--accent-fg)' : variant === 'danger' ? '#fff' : 'var(--fg-2)',
        opacity: disabled ? 0.4 : 1,
      }}
    >{label}</button>
  );

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 4px', letterSpacing: '-0.01em' }}>Roles y permisos</h2>
          <p style={{ fontSize: 13, color: 'var(--fg-3)', margin: 0 }}>
            Define qué puede hacer cada rol. El rol <strong style={{ color: 'var(--fg-2)' }}>Visor</strong> es el predeterminado para nuevos usuarios.
          </p>
        </div>
        <button
          onClick={() => setShowNew(true)}
          style={{
            fontSize: 12.5, fontWeight: 600, padding: '7px 14px', borderRadius: 7,
            border: 'none', background: 'var(--accent)', color: 'var(--accent-fg)',
            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
          }}
        >
          + Nuevo rol
        </button>
      </div>

      {error && (
        <div style={{
          background: 'var(--amber-bg)', border: '1px solid var(--amber-bd)',
          borderRadius: 8, padding: '10px 14px', marginBottom: 16, fontSize: 13, color: 'var(--amber)',
        }}>{error}</div>
      )}

      {/* Modal: nuevo rol */}
      {showNew && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 60, background: 'var(--scrim)', backdropFilter: 'blur(3px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
        }} onClick={() => setShowNew(false)}>
          <div onClick={e => e.stopPropagation()} style={{
            width: 440, background: 'var(--bg-main)', border: '1px solid var(--border)',
            borderRadius: 14, padding: 24, animation: 'wwpop .18s ease',
          }}>
            <div style={{ fontSize: 15, fontWeight: 650, marginBottom: 16 }}>Nuevo rol personalizado</div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--fg-3)', display: 'block', marginBottom: 6 }}>Nombre visible</label>
                <input
                  value={draft.label}
                  onChange={e => setDraft(d => ({ ...d, label: e.target.value }))}
                  placeholder="Ej: Colaborador externo"
                  style={{ width: '100%', padding: '8px 11px', borderRadius: 7, border: '1px solid var(--border-strong)', background: 'var(--bg-elev)', color: 'var(--fg)', fontSize: 13, boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--fg-3)', display: 'block', marginBottom: 8 }}>Permisos</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  {ALL_PERMISSIONS.map(p => (
                    <label key={p} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer', color: 'var(--fg)' }}>
                      <input
                        type="checkbox"
                        checked={draft.permissions.includes(p)}
                        onChange={() => setDraft(d => ({
                          ...d,
                          permissions: d.permissions.includes(p)
                            ? d.permissions.filter(x => x !== p)
                            : [...d.permissions, p],
                        }))}
                        style={{ width: 14, height: 14, accentColor: 'var(--accent)', cursor: 'pointer' }}
                      />
                      <span>
                        <strong>{PERMISSION_LABELS[p].short}</strong>
                        <span style={{ color: 'var(--fg-3)', fontSize: 11, marginLeft: 4 }}>{PERMISSION_LABELS[p].desc}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
              {btn('Cancelar', () => setShowNew(false))}
              {btn('Crear rol', createRole, 'primary', !draft.label.trim() || saving === 'new')}
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
          <div style={{ width: 20, height: 20, border: '2px solid var(--fg-3)', borderRightColor: 'transparent', borderRadius: '50%', animation: 'wwspin .7s linear infinite' }} />
        </div>
      ) : (
        <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
          {/* Cabecera de permisos */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: `200px repeat(${ALL_PERMISSIONS.length}, 1fr) 90px`,
            padding: '10px 16px',
            background: 'var(--bg-elev)', borderBottom: '1px solid var(--border)',
            fontSize: 10, fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--fg-3)',
          }}>
            <span>Rol</span>
            {ALL_PERMISSIONS.map(p => (
              <span key={p} title={PERMISSION_LABELS[p].desc} style={{ textAlign: 'center' }}>
                {PERMISSION_LABELS[p].short}
              </span>
            ))}
            <span />
          </div>

          {roles.map((role, i) => {
            const currentPerms = edits[role.name] ?? role.permissions;
            const isDirty = !!edits[role.name];
            const isAdmin = role.name === 'admin';
            const isLast = i === roles.length - 1;
            const isSys = role.is_system && !isAdmin;

            return (
              <div key={role.name}>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: `200px repeat(${ALL_PERMISSIONS.length}, 1fr) 90px`,
                  alignItems: 'center', padding: '10px 16px',
                  borderBottom: isLast && !isDirty ? 'none' : '1px solid var(--border)',
                  background: isDirty ? 'var(--amber-hl)' : 'transparent',
                }}>
                  {/* Nombre del rol */}
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--fg)', display: 'flex', alignItems: 'center', gap: 6 }}>
                      {role.label}
                      {role.is_default ? (
                        <span style={{ fontSize: 9.5, background: 'var(--green)', color: '#fff', borderRadius: 4, padding: '1px 5px', fontWeight: 700 }}>DEFAULT</span>
                      ) : null}
                      {isAdmin ? (
                        <span style={{ fontSize: 9.5, background: 'var(--amber-bg)', color: 'var(--amber)', border: '1px solid var(--amber-bd)', borderRadius: 4, padding: '1px 5px', fontWeight: 600 }}>SISTEMA</span>
                      ) : isSys ? (
                        <span style={{ fontSize: 9.5, background: 'var(--bg-elev)', color: 'var(--fg-3)', border: '1px solid var(--border)', borderRadius: 4, padding: '1px 5px', fontWeight: 600 }}>SISTEMA</span>
                      ) : null}
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--fg-3)', fontFamily: "'JetBrains Mono', monospace" }}>{role.name}</div>
                  </div>

                  {/* Checkboxes de permisos */}
                  {ALL_PERMISSIONS.map(p => (
                    <div key={p} style={{ display: 'flex', justifyContent: 'center' }}>
                      <input
                        type="checkbox"
                        checked={isAdmin ? true : currentPerms.includes(p)}
                        disabled={isAdmin}
                        onChange={() => togglePermission(role.name, p, role.permissions)}
                        style={{
                          width: 15, height: 15,
                          accentColor: 'var(--accent)',
                          cursor: isAdmin ? 'not-allowed' : 'pointer',
                          opacity: isAdmin ? 0.5 : 1,
                        }}
                      />
                    </div>
                  ))}

                  {/* Acciones */}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 4 }}>
                    {isAdmin ? (
                      <span style={{ fontSize: 11, color: 'var(--fg-3)' }}>—</span>
                    ) : isDirty ? (
                      <>
                        {btn('Guardar', () => saveRole(role.name), 'primary', saving === role.name)}
                        {btn('×', () => setEdits(prev => { const e = { ...prev }; delete e[role.name]; return e; }))}
                      </>
                    ) : !isSys ? (
                      <button
                        onClick={() => setDeleteConfirm(role.name)}
                        title="Eliminar rol"
                        style={{ fontSize: 11, border: '1px solid var(--border)', background: 'transparent', color: 'var(--red)', borderRadius: 5, padding: '3px 8px', cursor: 'pointer' }}
                      >Borrar</button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p style={{ marginTop: 12, fontSize: 11.5, color: 'var(--fg-3)', lineHeight: 1.6 }}>
        Marca o desmarca los permisos de cada rol y pulsa <strong style={{ color: 'var(--fg-2)' }}>Guardar</strong>. Los cambios afectan a todos los usuarios con ese rol en el próximo inicio de sesión.
      </p>

      {/* Modal: confirmar borrado */}
      {deleteConfirm && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 60, background: 'var(--scrim)', backdropFilter: 'blur(3px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
        }} onClick={() => setDeleteConfirm(null)}>
          <div onClick={e => e.stopPropagation()} style={{
            width: 380, background: 'var(--bg-main)', border: '1px solid var(--border)',
            borderRadius: 14, padding: 24, animation: 'wwpop .18s ease',
          }}>
            <div style={{ fontSize: 15, fontWeight: 650, marginBottom: 8 }}>Eliminar rol</div>
            <div style={{ fontSize: 13, color: 'var(--fg-2)', marginBottom: 20, lineHeight: 1.5 }}>
              Los usuarios con el rol <strong>{roles.find(r => r.name === deleteConfirm)?.label}</strong> pasarán automáticamente a <strong>Visor</strong>. Esta acción no se puede deshacer.
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              {btn('Cancelar', () => setDeleteConfirm(null))}
              {btn('Eliminar', () => confirmDelete(deleteConfirm!), 'danger', saving === deleteConfirm)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
