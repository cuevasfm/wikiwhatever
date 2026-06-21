import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import unzipper from 'unzipper';
import { upsertDocument, getDocumentByPath, getDb } from './db';
import { parseDocument, extractTags } from './markdown-utils';
import { pdfBufferToMarkdown } from './pdf-extractor';
import { txtToMarkdown, htmlToMarkdown, docxToMarkdown, odtToMarkdown, epubToMarkdown, rtfToMarkdown } from './document-converter';
import type { FileNode } from '@/types';

const VAULT_DIR = path.join(process.cwd(), 'data', 'vault');

const IGNORED_PREFIXES = ['.obsidian/', '.trash/', '.git/', '__MACOSX/'];

// PDF, txt, docx, odt, epub, rtf, html are intentionally NOT in this set — we handle them
const IGNORED_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico', '.bmp',
  '.mp3', '.mp4', '.wav', '.mov', '.avi', '.mkv',
  '.zip', '.tar', '.gz', '.7z',
  '.json', '.js', '.ts', '.css', '.xml',
  '.DS_Store',
]);

function isIgnored(filePath: string): boolean {
  const normalized = filePath.replace(/\\/g, '/');
  const ext = path.extname(filePath).toLowerCase();
  return (
    IGNORED_PREFIXES.some((p) => normalized.includes(p)) ||
    IGNORED_EXTENSIONS.has(ext) ||
    path.basename(filePath).startsWith('.')
  );
}

function sha256(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

export function getVaultDir(): string {
  return VAULT_DIR;
}

export function saveMdFile(
  relativePath: string,
  content: string
): { path: string; isNew: boolean; hashChanged: boolean } {
  fs.mkdirSync(VAULT_DIR, { recursive: true });

  const absolutePath = path.join(VAULT_DIR, relativePath);
  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
  fs.writeFileSync(absolutePath, content, 'utf8');

  const hash = sha256(content);
  const existing = getDocumentByPath(relativePath);
  const isNew = !existing;
  const hashChanged = existing ? existing.hash !== hash : false;

  let title: string | null = null;
  let tags: string[] = [];
  try {
    const parsed = parseDocument(content, relativePath);
    title = parsed.title;
    tags = parsed.tags;
  } catch {
    title = path.basename(relativePath, '.md');
  }
  upsertDocument(relativePath, hash, title, tags);

  return { path: relativePath, isNew, hashChanged };
}

// Converts a PDF buffer to markdown and saves it under a .md path.
export async function savePdfAsMarkdown(
  mdRelativePath: string,
  pdfBuffer: Buffer,
  originalFilename: string
): Promise<{ path: string; isNew: boolean; hashChanged: boolean }> {
  const markdown = await pdfBufferToMarkdown(pdfBuffer, originalFilename);
  return saveMdFile(mdRelativePath, markdown);
}

function findCommonPrefix(paths: string[]): string {
  if (paths.length === 0) return '';
  const segments = paths[0].split('/');
  let prefix = '';
  for (let depth = 1; depth <= segments.length; depth++) {
    const candidate = segments.slice(0, depth).join('/') + '/';
    if (paths.every((p) => p.startsWith(candidate))) prefix = candidate;
    else break;
  }
  return prefix;
}

export async function extractZip(
  zipBuffer: Buffer
): Promise<Array<{ path: string; isNew: boolean; hashChanged: boolean }>> {
  const directory = await unzipper.Open.buffer(zipBuffer);
  const allPaths = directory.files.map((f) => f.path);
  const prefix = findCommonPrefix(allPaths);

  const results: Array<{ path: string; isNew: boolean; hashChanged: boolean }> = [];

  for (const file of directory.files) {
    if (file.type === 'Directory') continue;

    const relativePath = prefix ? file.path.slice(prefix.length) : file.path;
    if (!relativePath || isIgnored(file.path)) continue;

    const buffer = await file.buffer();

    const lc = relativePath.toLowerCase();
    if (lc.endsWith('.md')) {
      results.push(saveMdFile(relativePath, buffer.toString('utf8')));
    } else if (lc.endsWith('.pdf')) {
      const mdPath = relativePath.replace(/\.pdf$/i, '.md');
      results.push(await savePdfAsMarkdown(mdPath, buffer, path.basename(relativePath)));
    } else if (lc.endsWith('.txt')) {
      const mdPath = relativePath.replace(/\.txt$/i, '.md');
      results.push(saveMdFile(mdPath, txtToMarkdown(buffer.toString('utf8'), path.basename(relativePath))));
    } else if (lc.endsWith('.html') || lc.endsWith('.htm')) {
      const mdPath = relativePath.replace(/\.html?$/i, '.md');
      results.push(saveMdFile(mdPath, htmlToMarkdown(buffer.toString('utf8'), path.basename(relativePath))));
    } else if (lc.endsWith('.docx')) {
      const mdPath = relativePath.replace(/\.docx$/i, '.md');
      results.push(saveMdFile(mdPath, await docxToMarkdown(buffer, path.basename(relativePath))));
    } else if (lc.endsWith('.odt')) {
      const mdPath = relativePath.replace(/\.odt$/i, '.md');
      results.push(saveMdFile(mdPath, await odtToMarkdown(buffer, path.basename(relativePath))));
    } else if (lc.endsWith('.epub')) {
      const mdPath = relativePath.replace(/\.epub$/i, '.md');
      results.push(saveMdFile(mdPath, await epubToMarkdown(buffer, path.basename(relativePath))));
    } else if (lc.endsWith('.rtf')) {
      const mdPath = relativePath.replace(/\.rtf$/i, '.md');
      results.push(saveMdFile(mdPath, rtfToMarkdown(buffer.toString('utf8'), path.basename(relativePath))));
    }
  }

  return results;
}

export function buildFileTree(): FileNode {
  const root: FileNode = { name: 'vault', path: '', type: 'directory', children: [] };
  if (!fs.existsSync(VAULT_DIR)) return root;

  function walk(dir: string, node: FileNode): void {
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => {
      if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });

    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(dir, entry.name);
      const relativePath = path.relative(VAULT_DIR, fullPath);

      if (entry.isDirectory()) {
        const child: FileNode = { name: entry.name, path: relativePath, type: 'directory', children: [] };
        walk(fullPath, child);
        node.children!.push(child);
      } else if (entry.name.endsWith('.md')) {
        node.children!.push({ name: entry.name, path: relativePath, type: 'file' });
      }
    }
  }

  walk(VAULT_DIR, root);
  return root;
}

export function readMdFile(relativePath: string): string {
  const resolved = path.resolve(VAULT_DIR, relativePath);
  if (!resolved.startsWith(VAULT_DIR)) throw new Error('Invalid path');
  if (!fs.existsSync(resolved)) throw new Error(`File not found: ${relativePath}`);
  return fs.readFileSync(resolved, 'utf8');
}

export function deleteVaultFile(relativePath: string): void {
  const resolved = path.resolve(VAULT_DIR, relativePath);
  if (!resolved.startsWith(VAULT_DIR)) throw new Error('Invalid path');
  if (fs.existsSync(resolved)) fs.unlinkSync(resolved);
}

export function deleteVaultFolder(relativePath: string): void {
  const resolved = relativePath
    ? path.resolve(VAULT_DIR, relativePath)
    : VAULT_DIR;
  if (resolved !== VAULT_DIR && !resolved.startsWith(VAULT_DIR + path.sep)) throw new Error('Invalid path');
  if (fs.existsSync(resolved)) fs.rmSync(resolved, { recursive: true, force: true });
}

export function deleteVaultAll(): void {
  if (fs.existsSync(VAULT_DIR)) fs.rmSync(VAULT_DIR, { recursive: true, force: true });
  fs.mkdirSync(VAULT_DIR, { recursive: true });
}

export function createVaultFolder(relativePath: string): void {
  if (!relativePath || relativePath.includes('..')) throw new Error('Invalid path');
  const resolved = path.resolve(VAULT_DIR, relativePath);
  if (!resolved.startsWith(VAULT_DIR)) throw new Error('Invalid path');
  if (fs.existsSync(resolved)) throw new Error('Ya existe una carpeta con ese nombre');
  fs.mkdirSync(resolved, { recursive: true });
}

export function copyVaultItem(oldRelative: string, newRelative: string): void {
  if (oldRelative.includes('..') || newRelative.includes('..')) throw new Error('Invalid path');
  const oldAbs = path.resolve(VAULT_DIR, oldRelative);
  const newAbs = path.resolve(VAULT_DIR, newRelative);
  if (!oldAbs.startsWith(VAULT_DIR) || !newAbs.startsWith(VAULT_DIR)) throw new Error('Invalid path');
  if (!fs.existsSync(oldAbs)) throw new Error('Elemento no encontrado');
  if (fs.existsSync(newAbs)) throw new Error('Ya existe un elemento con ese nombre en el destino');
  fs.mkdirSync(path.dirname(newAbs), { recursive: true });
  const stat = fs.statSync(oldAbs);
  if (stat.isDirectory()) {
    fs.cpSync(oldAbs, newAbs, { recursive: true });
  } else {
    fs.copyFileSync(oldAbs, newAbs);
  }
}

// Sincroniza tags desde el frontmatter del vault.
// Detecta docs sin tags (migración inicial) Y docs cuyo archivo cambió en disco
// desde la última vez que se guardó a través de la app (hash distinto).
export function syncTagsFromVault(): void {
  const db = getDb();
  const docs = db.prepare('SELECT path, hash, tags FROM documents').all() as {
    path: string; hash: string; tags: string | null;
  }[];
  if (!docs.length) return;

  const update = db.prepare('UPDATE documents SET tags = ? WHERE path = ?');
  for (const doc of docs) {
    try {
      const absPath = path.join(VAULT_DIR, doc.path);
      if (!fs.existsSync(absPath)) {
        if (doc.tags === null) update.run('[]', doc.path);
        continue;
      }
      const raw = fs.readFileSync(absPath, 'utf8');
      const currentHash = sha256(raw);
      // Saltar si ya fue sincronizado Y el archivo no cambió en disco
      if (doc.tags !== null && currentHash === doc.hash) continue;
      const { frontmatter } = parseDocument(raw, doc.path);
      update.run(JSON.stringify(extractTags(frontmatter)), doc.path);
    } catch {
      if (doc.tags === null) update.run('[]', doc.path);
    }
  }
}

export function renameVaultItem(oldRelative: string, newRelative: string): void {
  if (oldRelative.includes('..') || newRelative.includes('..')) throw new Error('Invalid path');
  const oldAbs = path.resolve(VAULT_DIR, oldRelative);
  const newAbs = path.resolve(VAULT_DIR, newRelative);
  if (!oldAbs.startsWith(VAULT_DIR) || !newAbs.startsWith(VAULT_DIR)) throw new Error('Invalid path');
  if (!fs.existsSync(oldAbs)) throw new Error('Item not found');
  if (fs.existsSync(newAbs)) throw new Error('Ya existe un elemento con ese nombre');
  fs.mkdirSync(path.dirname(newAbs), { recursive: true });
  fs.renameSync(oldAbs, newAbs);
}
