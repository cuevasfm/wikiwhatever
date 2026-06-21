import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { getActivityLog } from '@/lib/db';

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const limit = Math.min(parseInt(new URL(req.url).searchParams.get('limit') ?? '100', 10), 500);
  return NextResponse.json({ entries: getActivityLog(limit) });
}
