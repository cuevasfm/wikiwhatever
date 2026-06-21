import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import type { Document } from '@/types';

const DB_PATH = path.join(process.cwd(), 'data', 'wiki.db');

// ── Permissions ───────────────────────────────────────────────────────────────

export const ALL_PERMISSIONS = [
  'view', 'create', 'edit', 'delete', 'upload', 'index',
  'share', 'manage_users', 'manage_roles',
] as const;

export type Permission = (typeof ALL_PERMISSIONS)[number];

export const PERMISSION_LABELS: Record<Permission, string> = {
  view:         'Ver y buscar',
  create:       'Crear archivos',
  edit:         'Editar archivos',
  delete:       'Eliminar',
  upload:       'Subir archivos',
  index:        'Indexar vault',
  share:        'Compartir enlaces',
  manage_users: 'Gestionar usuarios',
  manage_roles: 'Gestionar roles',
};

const SYSTEM_ROLES: Array<{ name: string; label: string; is_default: number; permissions: Permission[] }> = [
  {
    name: 'admin',
    label: 'Administrador',
    is_default: 0,
    permissions: [...ALL_PERMISSIONS],
  },
  {
    name: 'editor',
    label: 'Editor',
    is_default: 0,
    permissions: ['view', 'create', 'edit', 'delete', 'upload', 'index', 'share'],
  },
  {
    name: 'visor',
    label: 'Visor',
    is_default: 1,
    permissions: ['view'],
  },
];

// ── DB init ───────────────────────────────────────────────────────────────────

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (_db) return _db;

  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

  _db = new Database(DB_PATH);
  _db.pragma('journal_mode = WAL');
  _db.pragma('foreign_keys = ON');

  _db.exec(`
    CREATE TABLE IF NOT EXISTS documents (
      id         INTEGER PRIMARY KEY,
      path       TEXT UNIQUE NOT NULL,
      hash       TEXT NOT NULL,
      title      TEXT,
      indexed_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS chunks (
      id          INTEGER PRIMARY KEY,
      document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      chunk_index INTEGER NOT NULL,
      heading     TEXT,
      text        TEXT NOT NULL,
      embedding   TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS roles (
      id         INTEGER PRIMARY KEY,
      name       TEXT UNIQUE NOT NULL,
      label      TEXT NOT NULL,
      is_system  INTEGER NOT NULL DEFAULT 0,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS role_permissions (
      role_id    INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
      permission TEXT NOT NULL,
      PRIMARY KEY (role_id, permission)
    );

    CREATE TABLE IF NOT EXISTS users (
      id         INTEGER PRIMARY KEY,
      email      TEXT UNIQUE NOT NULL,
      name       TEXT,
      image      TEXT,
      role       TEXT NOT NULL DEFAULT 'visor',
      active     INTEGER NOT NULL DEFAULT 1,
      first_seen DATETIME DEFAULT (datetime('now')),
      last_seen  DATETIME DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS activity_log (
      id         INTEGER PRIMARY KEY,
      user_email TEXT NOT NULL,
      action     TEXT NOT NULL,
      target     TEXT,
      details    TEXT,
      created_at DATETIME DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS shared_links (
      id             INTEGER PRIMARY KEY,
      token          TEXT UNIQUE NOT NULL,
      doc_path       TEXT NOT NULL,
      created_by     TEXT NOT NULL,
      created_at     DATETIME DEFAULT (datetime('now')),
      expires_at     DATETIME NOT NULL,
      revoked        INTEGER NOT NULL DEFAULT 0,
      view_count     INTEGER NOT NULL DEFAULT 0,
      last_viewed_at DATETIME
    );

    CREATE INDEX IF NOT EXISTS idx_chunks_doc     ON chunks(document_id);
    CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_log(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_shared_token    ON shared_links(token);
    CREATE INDEX IF NOT EXISTS idx_shared_doc      ON shared_links(doc_path);
  `);

  // ── FTS5 — índice de texto completo para búsqueda BM25 ─────────────────────
  // content='chunks' → FTS5 lee el texto de la tabla chunks (sin duplicar).
  // content_rowid='id' → rowid de FTS5 = chunks.id para los JOINs.
  // remove_diacritics → "educación" y "educacion" se indexan igual (útil en español).
  _db.exec(`
    CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5(
      text,
      heading,
      content='chunks',
      content_rowid='id',
      tokenize='unicode61 remove_diacritics 1'
    );

    CREATE TRIGGER IF NOT EXISTS chunks_ai AFTER INSERT ON chunks BEGIN
      INSERT INTO chunks_fts(rowid, text, heading)
        VALUES (new.id, new.text, new.heading);
    END;

    CREATE TRIGGER IF NOT EXISTS chunks_ad AFTER DELETE ON chunks BEGIN
      INSERT INTO chunks_fts(chunks_fts, rowid, text, heading)
        VALUES ('delete', old.id, old.text, old.heading);
    END;

    CREATE TRIGGER IF NOT EXISTS chunks_au AFTER UPDATE ON chunks BEGIN
      INSERT INTO chunks_fts(chunks_fts, rowid, text, heading)
        VALUES ('delete', old.id, old.text, old.heading);
      INSERT INTO chunks_fts(rowid, text, heading)
        VALUES (new.id, new.text, new.heading);
    END;
  `);

  // Reconstruir índice FTS para datos existentes si está vacío.
  // chunks_fts_data es la tabla B-tree interna de FTS5:
  //   1 fila  = tabla recién creada, índice vacío
  //   > 1 filas = índice con contenido real
  const chunkCount   = (_db.prepare('SELECT COUNT(*) as n FROM chunks').get() as { n: number }).n;
  const ftsDataCount = (_db.prepare('SELECT COUNT(*) as n FROM chunks_fts_data').get() as { n: number }).n;
  if (chunkCount > 0 && ftsDataCount <= 1) {
    _db.prepare("INSERT INTO chunks_fts(chunks_fts) VALUES('rebuild')").run();
  }

  // Migration: añadir columna tags si no existe (ALTER TABLE ignora IF NOT EXISTS)
  try { _db.exec('ALTER TABLE documents ADD COLUMN tags TEXT'); } catch { /* ya existe */ }

  // Seed system roles
  const insertRole = _db.prepare(
    'INSERT OR IGNORE INTO roles (name, label, is_system, is_default) VALUES (?, ?, 1, ?)'
  );
  const insertPerm = _db.prepare(
    'INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES (?, ?)'
  );
  const getRoleId = _db.prepare('SELECT id FROM roles WHERE name = ?');

  for (const r of SYSTEM_ROLES) {
    insertRole.run(r.name, r.label, r.is_default);
    const row = getRoleId.get(r.name) as { id: number } | undefined;
    if (row) {
      for (const p of r.permissions) insertPerm.run(row.id, p);
    }
  }

  // Migration: old 'user' role → 'visor', old 'admin' role stays 'admin'
  _db.prepare("UPDATE users SET role = 'visor' WHERE role = 'user'").run();

  return _db;
}

// ── Documents ─────────────────────────────────────────────────────────────────

export function upsertDocument(docPath: string, hash: string, title: string | null, tags?: string[]): number {
  const db = getDb();
  const tagsJson = tags ? JSON.stringify(tags) : null;
  const existing = db.prepare('SELECT id, hash FROM documents WHERE path = ?').get(docPath) as { id: number; hash: string } | undefined;

  if (existing) {
    if (existing.hash !== hash) {
      db.prepare('UPDATE documents SET hash = ?, title = ?, tags = ?, indexed_at = NULL WHERE id = ?').run(hash, title, tagsJson, existing.id);
    } else {
      db.prepare('UPDATE documents SET title = ?, tags = COALESCE(?, tags) WHERE id = ?').run(title, tagsJson, existing.id);
    }
    return existing.id;
  }

  const result = db.prepare('INSERT INTO documents (path, hash, title, tags) VALUES (?, ?, ?, ?)').run(docPath, hash, title, tagsJson);
  return result.lastInsertRowid as number;
}

export function getDocumentByPath(docPath: string): Document | undefined {
  return getDb().prepare('SELECT * FROM documents WHERE path = ?').get(docPath) as Document | undefined;
}

export function getAllDocuments(): Document[] {
  return getDb().prepare('SELECT * FROM documents ORDER BY path').all() as Document[];
}

export function deleteChunksForDocument(documentId: number): void {
  getDb().prepare('DELETE FROM chunks WHERE document_id = ?').run(documentId);
}

export function insertChunk(documentId: number, chunkIndex: number, heading: string | null, text: string, embedding: number[]): void {
  getDb()
    .prepare('INSERT INTO chunks (document_id, chunk_index, heading, text, embedding) VALUES (?, ?, ?, ?, ?)')
    .run(documentId, chunkIndex, heading, text, JSON.stringify(embedding));
}

export function markDocumentIndexed(documentId: number): void {
  getDb().prepare("UPDATE documents SET indexed_at = datetime('now') WHERE id = ?").run(documentId);
}

export function getAllChunksWithPath(): Array<{
  id: number; chunk_index: number; heading: string | null;
  text: string; embedding: string; document_path: string;
}> {
  return getDb()
    .prepare(
      `SELECT c.id, c.chunk_index, c.heading, c.text, c.embedding, d.path AS document_path
       FROM chunks c JOIN documents d ON c.document_id = d.id`
    )
    .all() as ReturnType<typeof getAllChunksWithPath>;
}

export function getIndexedCount(): { indexed: number; total: number } {
  const db = getDb();
  const total = (db.prepare('SELECT COUNT(*) as n FROM documents').get() as { n: number }).n;
  const indexed = (db.prepare('SELECT COUNT(*) as n FROM documents WHERE indexed_at IS NOT NULL').get() as { n: number }).n;
  return { indexed, total };
}

export function deleteDocument(docPath: string): void {
  getDb().prepare('DELETE FROM documents WHERE path = ?').run(docPath);
}

export function renameDocument(oldPath: string, newPath: string): void {
  getDb().prepare('UPDATE documents SET path = ? WHERE path = ?').run(newPath, oldPath);
}

export function renameDocumentsByPathPrefix(oldPrefix: string, newPrefix: string): void {
  const db = getDb();
  const rows = db
    .prepare("SELECT path FROM documents WHERE path = ? OR path LIKE ?")
    .all(oldPrefix, oldPrefix + '/%') as { path: string }[];
  const stmt = db.prepare('UPDATE documents SET path = ? WHERE path = ?');
  for (const row of rows) {
    stmt.run(newPrefix + row.path.slice(oldPrefix.length), row.path);
  }
}

export function deleteDocumentsByPathPrefix(prefix: string): void {
  getDb().prepare("DELETE FROM documents WHERE path = ? OR path LIKE ?").run(prefix, prefix + '/%');
}

export function deleteAllDocuments(): void {
  getDb().prepare('DELETE FROM documents').run();
}

export function getAllTags(): Array<{ tag: string; count: number }> {
  try {
    return getDb().prepare(`
      SELECT j.value AS tag, COUNT(*) AS count
      FROM documents d, json_each(d.tags) j
      WHERE d.tags IS NOT NULL AND d.tags != '[]'
      GROUP BY j.value
      ORDER BY count DESC, j.value ASC
    `).all() as Array<{ tag: string; count: number }>;
  } catch {
    return [];
  }
}

export function getDocumentsByTag(tag: string): Array<{ path: string; title: string | null }> {
  try {
    return getDb().prepare(`
      SELECT d.path, d.title
      FROM documents d, json_each(d.tags) j
      WHERE d.tags IS NOT NULL AND j.value = ?
      ORDER BY d.title ASC, d.path ASC
    `).all(tag) as Array<{ path: string; title: string | null }>;
  } catch {
    return [];
  }
}

export interface BM25Result {
  chunk_id: number;
  document_path: string;
  heading: string | null;
  text: string;
}

export function searchBM25(query: string, limit: number): BM25Result[] {
  const db = getDb();
  // Eliminar caracteres especiales de la sintaxis FTS5 para evitar errores de parse.
  const safe = query.replace(/[,"'*()\-^:.!?;]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!safe) return [];
  try {
    return db.prepare(`
      SELECT c.id AS chunk_id, d.path AS document_path, c.heading, c.text
      FROM chunks_fts
      JOIN chunks   c ON c.id  = chunks_fts.rowid
      JOIN documents d ON d.id = c.document_id
      WHERE chunks_fts MATCH ?
      ORDER BY bm25(chunks_fts)
      LIMIT ?
    `).all(safe, limit) as BM25Result[];
  } catch {
    return [];
  }
}

export function getLastIndexedAt(): string | null {
  const row = getDb()
    .prepare("SELECT MAX(indexed_at) AS last FROM documents WHERE indexed_at IS NOT NULL")
    .get() as { last: string | null } | undefined;
  return row?.last ?? null;
}

// ── Roles ─────────────────────────────────────────────────────────────────────

export interface RoleRecord {
  id: number;
  name: string;
  label: string;
  is_system: number;
  is_default: number;
  created_at: string;
  permissions: Permission[];
}

function loadPermissions(db: Database.Database, roleId: number): Permission[] {
  return (db.prepare('SELECT permission FROM role_permissions WHERE role_id = ?').all(roleId) as { permission: string }[])
    .map((r) => r.permission as Permission);
}

export function getAllRoles(): RoleRecord[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM roles ORDER BY is_system DESC, name').all() as Omit<RoleRecord, 'permissions'>[];
  return rows.map((r) => ({ ...r, permissions: loadPermissions(db, r.id) }));
}

export function getRoleByName(name: string): RoleRecord | undefined {
  const db = getDb();
  const row = db.prepare('SELECT * FROM roles WHERE name = ?').get(name) as Omit<RoleRecord, 'permissions'> | undefined;
  if (!row) return undefined;
  return { ...row, permissions: loadPermissions(db, row.id) };
}

export function createRole(name: string, label: string, permissions: Permission[]): RoleRecord {
  const db = getDb();
  db.prepare('INSERT INTO roles (name, label, is_system, is_default) VALUES (?, ?, 0, 0)').run(name, label);
  const row = db.prepare('SELECT * FROM roles WHERE name = ?').get(name) as Omit<RoleRecord, 'permissions'>;
  for (const p of permissions) {
    db.prepare('INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES (?, ?)').run(row.id, p);
  }
  return { ...row, permissions };
}

export function updateRoleLabel(name: string, label: string): void {
  getDb().prepare('UPDATE roles SET label = ? WHERE name = ?').run(label, name);
}

export function updateRolePermissions(name: string, permissions: Permission[]): void {
  const db = getDb();
  const row = db.prepare('SELECT id FROM roles WHERE name = ?').get(name) as { id: number } | undefined;
  if (!row) return;
  // admin always keeps all permissions — safety guard
  if (name === 'admin') return;
  db.prepare('DELETE FROM role_permissions WHERE role_id = ?').run(row.id);
  for (const p of permissions) {
    db.prepare('INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES (?, ?)').run(row.id, p);
  }
}

export function deleteRole(name: string): void {
  // Cannot delete system roles
  const db = getDb();
  const row = db.prepare('SELECT is_system FROM roles WHERE name = ?').get(name) as { is_system: number } | undefined;
  if (!row || row.is_system) throw new Error('No se puede eliminar un rol del sistema');
  // Reassign users of this role to visor
  db.prepare("UPDATE users SET role = 'visor' WHERE role = ?").run(name);
  db.prepare('DELETE FROM roles WHERE name = ?').run(name);
}

export function getUserPermissions(email: string): Permission[] {
  const db = getDb();
  const user = db.prepare('SELECT role FROM users WHERE email = ?').get(email) as { role: string } | undefined;
  if (!user) return [];
  const role = db.prepare('SELECT id FROM roles WHERE name = ?').get(user.role) as { id: number } | undefined;
  if (!role) return [];
  return loadPermissions(db, role.id);
}

// ── Users ─────────────────────────────────────────────────────────────────────

export interface UserRecord {
  id: number;
  email: string;
  name: string | null;
  image: string | null;
  role: string;
  active: number;
  first_seen: string;
  last_seen: string;
}

export function upsertUser(email: string, name?: string | null, image?: string | null): UserRecord {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRecord | undefined;
  if (existing) {
    db.prepare("UPDATE users SET name = ?, image = ?, last_seen = datetime('now') WHERE email = ?")
      .run(name ?? existing.name, image ?? existing.image, email);
    return db.prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRecord;
  }
  db.prepare("INSERT INTO users (email, name, image, role) VALUES (?, ?, ?, 'visor')").run(email, name ?? null, image ?? null);
  return db.prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRecord;
}

export function getUserByEmail(email: string): UserRecord | undefined {
  return getDb().prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRecord | undefined;
}

export function getAllUsers(): UserRecord[] {
  return getDb()
    .prepare('SELECT * FROM users ORDER BY last_seen DESC')
    .all() as UserRecord[];
}

export function setUserActive(email: string, active: boolean): void {
  getDb().prepare('UPDATE users SET active = ? WHERE email = ?').run(active ? 1 : 0, email);
}

export function setUserRole(email: string, role: string): void {
  getDb().prepare('UPDATE users SET role = ? WHERE email = ?').run(role, email);
}

// ── Shared links ────────────────────────────────────────────────────────────

export interface ShareLinkRecord {
  id: number;
  token: string;
  doc_path: string;
  created_by: string;
  created_at: string;
  expires_at: string;
  revoked: number;
  view_count: number;
  last_viewed_at: string | null;
}

export type ShareLinkStatus = 'active' | 'expired' | 'revoked';

export function createShareLink(
  token: string,
  docPath: string,
  createdBy: string,
  expiresAt: string,
): ShareLinkRecord {
  const db = getDb();
  db.prepare(
    'INSERT INTO shared_links (token, doc_path, created_by, expires_at) VALUES (?, ?, ?, ?)'
  ).run(token, docPath, createdBy, expiresAt);
  return db.prepare('SELECT * FROM shared_links WHERE token = ?').get(token) as ShareLinkRecord;
}

export function getShareLinkByToken(token: string): ShareLinkRecord | undefined {
  return getDb().prepare('SELECT * FROM shared_links WHERE token = ?').get(token) as ShareLinkRecord | undefined;
}

// Computes the current status of a link from its stored fields.
// expires_at is stored in UTC ('now' in SQLite is UTC); compare in UTC.
export function shareLinkStatus(link: ShareLinkRecord): ShareLinkStatus {
  if (link.revoked) return 'revoked';
  const expiresMs = Date.parse(link.expires_at.replace(' ', 'T') + 'Z');
  if (Number.isFinite(expiresMs) && expiresMs <= Date.now()) return 'expired';
  return 'active';
}

export function registerShareView(token: string): void {
  getDb()
    .prepare("UPDATE shared_links SET view_count = view_count + 1, last_viewed_at = datetime('now') WHERE token = ?")
    .run(token);
}

export function getAllShareLinks(): ShareLinkRecord[] {
  return getDb()
    .prepare('SELECT * FROM shared_links ORDER BY created_at DESC')
    .all() as ShareLinkRecord[];
}

export function getShareLinksForPath(docPath: string): ShareLinkRecord[] {
  return getDb()
    .prepare('SELECT * FROM shared_links WHERE doc_path = ? ORDER BY created_at DESC')
    .all(docPath) as ShareLinkRecord[];
}

export function revokeShareLink(token: string): void {
  getDb().prepare('UPDATE shared_links SET revoked = 1 WHERE token = ?').run(token);
}

export function deleteShareLink(token: string): void {
  getDb().prepare('DELETE FROM shared_links WHERE token = ?').run(token);
}

export function deleteShareLinksForPath(docPath: string): void {
  getDb().prepare('DELETE FROM shared_links WHERE doc_path = ? OR doc_path LIKE ?').run(docPath, docPath + '/%');
}

export function deleteAllShareLinks(): void {
  getDb().prepare('DELETE FROM shared_links').run();
}

export function renameShareLinksPath(oldPath: string, newPath: string): void {
  const db = getDb();
  const rows = db
    .prepare('SELECT id, doc_path FROM shared_links WHERE doc_path = ? OR doc_path LIKE ?')
    .all(oldPath, oldPath + '/%') as { id: number; doc_path: string }[];
  const stmt = db.prepare('UPDATE shared_links SET doc_path = ? WHERE id = ?');
  for (const row of rows) {
    stmt.run(newPath + row.doc_path.slice(oldPath.length), row.id);
  }
}

// ── Activity log ──────────────────────────────────────────────────────────────

export type ActivityAction =
  | 'view' | 'edit' | 'create' | 'delete'
  | 'search' | 'index' | 'upload' | 'login'
  | 'share' | 'share_revoke';

export interface ActivityEntry {
  id: number;
  user_email: string;
  action: ActivityAction;
  target: string | null;
  details: string | null;
  created_at: string;
}

export function logActivity(
  userEmail: string,
  action: ActivityAction,
  target?: string,
  details?: Record<string, unknown>,
): void {
  getDb()
    .prepare('INSERT INTO activity_log (user_email, action, target, details) VALUES (?, ?, ?, ?)')
    .run(userEmail, action, target ?? null, details ? JSON.stringify(details) : null);
}

export function getActivityLog(limit = 100): ActivityEntry[] {
  return getDb()
    .prepare('SELECT * FROM activity_log ORDER BY created_at DESC LIMIT ?')
    .all(limit) as ActivityEntry[];
}
