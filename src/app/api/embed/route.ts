import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth-helpers';
import { indexVault } from '@/lib/indexer';
import { getIndexedCount, getLastIndexedAt, logActivity } from '@/lib/db';

export const maxDuration = 300;

export async function POST() {
  const { error, session } = await requirePermission('index');
  if (error) return error;

  try {
    const result = await indexVault();
    const counts = getIndexedCount();
    logActivity(session!.user.email!, 'index', undefined, { docs: counts.indexed });
    return NextResponse.json({ success: true, result, counts });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Indexing failed' }, { status: 500 });
  }
}

export async function GET() {
  const { error } = await requirePermission('view');
  if (error) return error;

  try {
    const counts = getIndexedCount();
    const lastIndexedAt = getLastIndexedAt();
    return NextResponse.json({ ...counts, lastIndexedAt });
  } catch {
    return NextResponse.json({ error: 'Failed to get status' }, { status: 500 });
  }
}
