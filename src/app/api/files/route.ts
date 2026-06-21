import { requirePermission } from '@/lib/auth-helpers';
import { NextResponse } from 'next/server';
import { buildFileTree } from '@/lib/vault-loader';

export async function GET() {
  const { error } = await requirePermission('view');
  if (error) return error;

  try {
    return NextResponse.json(buildFileTree());
  } catch (err) {
    return NextResponse.json({ error: 'Failed to list files' }, { status: 500 });
  }
}
