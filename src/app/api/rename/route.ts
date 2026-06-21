import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth-helpers';
import { renameVaultItem } from '@/lib/vault-loader';
import { renameDocument, renameDocumentsByPathPrefix, logActivity, renameShareLinksPath } from '@/lib/db';

export async function POST(req: NextRequest) {
  const { error, session } = await requirePermission('edit');
  if (error) return error;

  let body: { oldPath?: string; newPath?: string; type?: string };
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'Cuerpo de la petición inválido' }, { status: 400 });
  }

  const { oldPath, newPath, type } = body;
  if (!oldPath || !newPath) return NextResponse.json({ error: 'oldPath y newPath son requeridos' }, { status: 400 });
  if (oldPath.includes('..') || newPath.includes('..')) return NextResponse.json({ error: 'Ruta inválida' }, { status: 400 });

  try {
    renameVaultItem(oldPath, newPath);
    if (type === 'folder') {
      renameDocumentsByPathPrefix(oldPath, newPath);
    } else {
      renameDocument(oldPath, newPath);
    }
    renameShareLinksPath(oldPath, newPath);
    logActivity(session!.user?.email ?? 'unknown', 'edit', newPath, { renamed_from: oldPath });
    return NextResponse.json({ success: true, newPath });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Error al renombrar' }, { status: 500 });
  }
}
