import { NextRequest, NextResponse } from 'next/server';
import { getDatabase, saveDatabase, resetDatabase } from '@/lib/db';
import { AppDatabase } from '@/lib/types';

export async function GET() {
  const db = getDatabase();
  return NextResponse.json(db);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (body?.action === 'reset') {
      const db = resetDatabase();
      return NextResponse.json({ ok: true, db });
    }
    const currentDb = getDatabase();
    const updatedDb: AppDatabase = {
      ...currentDb,
      ...(body.data || body),
    };
    saveDatabase(updatedDb);
    return NextResponse.json({ ok: true, db: updatedDb });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Failed to save database' },
      { status: 500 }
    );
  }
}
