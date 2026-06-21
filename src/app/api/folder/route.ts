import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth-helpers';
import { createVaultFolder, deleteVaultFolder, deleteVaultAll, renameVaultItem } from '@/lib/vault-loader';
import { deleteDocumentsByPathPrefix, deleteAllDocuments, renameDocumentsByPathPrefix, logActivity, deleteShareLinksForPath, deleteAllShareLinks, renameShareLinksPath } from '@/lib/db';

export async function POST(req: NextRequest) {
  const { error, session } = await requirePermission('create');
  if (error) return error;

  try {
    const { path: folderPath } = (await req.json()) as { path: string };
    if (!folderPath) return NextResponse.json({ error: 'path is required' }, { status: 400 });
    createVaultFolder(folderPath);
    logActivity(session!.user.email!, 'create', folderPath, { type: 'folder' });
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Create failed' }, { status: 500 });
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
    renameDocumentsByPathPrefix(oldPath, newPath);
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
  const folderPath = searchParams.get('path') ?? '';
  if (folderPath.includes('..')) return NextResponse.json({ error: 'Invalid path' }, { status: 400 });

  try {
    if (folderPath === '') {
      deleteVaultAll(); deleteAllDocuments(); deleteAllShareLinks();
      logActivity(session!.user.email!, 'delete', '/', { type: 'vault_reset' });
    } else {
      deleteVaultFolder(folderPath); deleteDocumentsByPathPrefix(folderPath); deleteShareLinksForPath(folderPath);
      logActivity(session!.user.email!, 'delete', folderPath, { type: 'folder' });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Delete failed' }, { status: 500 });
  }
}
