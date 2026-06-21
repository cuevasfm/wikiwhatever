import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth-helpers';
import { copyVaultItem } from '@/lib/vault-loader';
import { logActivity } from '@/lib/db';

export async function POST(req: NextRequest) {
  const { error, session } = await requirePermission('create');
  if (error) return error;

  let body: { sourcePath?: string; destPath?: string };
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'Cuerpo de la petición inválido' }, { status: 400 });
  }

  const { sourcePath, destPath } = body;
  if (!sourcePath || !destPath) return NextResponse.json({ error: 'sourcePath y destPath son requeridos' }, { status: 400 });
  if (sourcePath.includes('..') || destPath.includes('..')) return NextResponse.json({ error: 'Ruta inválida' }, { status: 400 });

  try {
    copyVaultItem(sourcePath, destPath);
    logActivity(session!.user?.email ?? 'unknown', 'create', destPath, { copied_from: sourcePath });
    return NextResponse.json({ success: true, destPath });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Error al copiar' }, { status: 500 });
  }
}
