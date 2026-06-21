import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth-helpers';
import { search } from '@/lib/searcher';
import { logActivity } from '@/lib/db';

export async function GET(req: NextRequest) {
  const { error, session } = await requirePermission('view');
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const query = searchParams.get('q');
  const limit = Math.min(parseInt(searchParams.get('limit') ?? '10', 10), 20);

  if (!query?.trim()) return NextResponse.json({ error: 'q is required' }, { status: 400 });

  try {
    const results = await search(query.trim(), limit);
    logActivity(session!.user.email!, 'search', query.trim(), { results: results.length });
    return NextResponse.json({ results, query });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Search failed' }, { status: 500 });
  }
}
