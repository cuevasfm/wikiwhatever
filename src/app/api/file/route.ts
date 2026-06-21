import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth-helpers';
import { readMdFile, saveMdFile, deleteVaultFile, renameVaultItem } from '@/lib/vault-loader';
import { transformWikilinks, parseDocument } from '@/lib/markdown-utils';
import { deleteDocument, renameDocument, logActivity, deleteShareLinksForPath, renameShareLinksPath } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { error, session } = await requirePermission('view');
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const filePath = searchParams.get('path');
  if (!filePath) return NextResponse.json({ error: 'path is required' }, { status: 400 });
  if (filePath.includes('..')) return NextResponse.json({ error: 'Invalid path' }, { status: 400 });

  try {
    const rawContent = readMdFile(filePath);
    const { content: bodyContent } = parseDocument(rawContent, filePath);
    const content = transformWikilinks(bodyContent);
    logActivity(session!.user.email!, 'view', filePath);
    return NextResponse.json({ content, rawContent, path: filePath });
  } catch {
    return NextResponse.json({ error: 'File not found' }, { status: 404 });
  }
}

export async function PUT(req: NextRequest) {
  const { path: filePath, content } = (await req.json()) as { path: string; content: string };
  if (!filePath || typeof content !== 'string') {
    return NextResponse.json({ error: 'path and content are required' }, { status: 400 });
  }
  if (filePath.includes('..')) return NextResponse.json({ error: 'Invalid path' }, { status: 400 });

  // Detect new vs existing to decide which permission to check
  let isNew = false;
  try { readMdFile(filePath); } catch { isNew = true; }

  const { error, session } = await requirePermission(isNew ? 'create' : 'edit');
  if (error) return error;

  try {
    saveMdFile(filePath, content);
    logActivity(session!.user.email!, isNew ? 'create' : 'edit', filePath);
    const { content: bodyContent } = parseDocument(content, filePath);
    const transformed = transformWikilinks(bodyContent);
    return NextResponse.json({ success: true, content: transformed, rawContent: content });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Save failed' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { error, session } = await requirePermission('edit');
  if (error) return error;

  let body: { oldPath?: string; newPath?: string };
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'Cuerpo de la petición inválido' }, { status: 400 });
  }

  const { oldPath, newPath } = body;
  if (!oldPath || !newPath) return NextResponse.json({ error: 'oldPath y newPath son requeridos' }, { status: 400 });
  if (oldPath.includes('..') || newPath.includes('..')) return NextResponse.json({ error: 'Ruta inválida' }, { status: 400 });

  try {
    renameVaultItem(oldPath, newPath);
    renameDocument(oldPath, newPath);
    renameShareLinksPath(oldPath, newPath);
    logActivity(session!.user?.email ?? 'unknown', 'edit', newPath, { renamed_from: oldPath });
    return NextResponse.json({ success: true, newPath });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Error al renombrar' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const { error, session } = await requirePermission('delete');
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const filePath = searchParams.get('path');
  if (!filePath) return NextResponse.json({ error: 'path is required' }, { status: 400 });
  if (filePath.includes('..')) return NextResponse.json({ error: 'Invalid path' }, { status: 400 });

  try {
    deleteVaultFile(filePath);
    deleteDocument(filePath);
    deleteShareLinksForPath(filePath);
    logActivity(session!.user.email!, 'delete', filePath);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Delete failed' }, { status: 500 });
  }
}
