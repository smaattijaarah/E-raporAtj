import { NextRequest, NextResponse } from 'next/server';
import { getDatabase, saveDatabase, resetDatabase } from '@/lib/db';
import { applyDatabasePatch, DatabasePatch } from '@/lib/dbMerge';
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
    let updatedDb: AppDatabase;

    if (body?.action === 'merge_patch' && body?.patch) {
      updatedDb = applyDatabasePatch(currentDb, body.patch as DatabasePatch);
    } else {
      updatedDb = {
        ...currentDb,
        ...(body.data || body),
      };
    }

    let savedDb = updatedDb;
    let persisted = true;
    try {
      savedDb = saveDatabase(updatedDb);
    } catch (saveErr) {
      persisted = false;
      console.warn('Non-fatal error in saveDatabase:', saveErr);
    }
    return NextResponse.json({ ok: true, persisted, db: savedDb });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Failed to save database' },
      { status: 500 }
    );
  }
}
