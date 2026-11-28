import { NextRequest, NextResponse } from 'next/server';
import { getDatabase, saveDatabase } from '@/lib/db';
import { AppDatabase } from '@/lib/types';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action: 'push' | 'pull' | 'test' = body.action || 'push';
    const currentDb = getDatabase();
    const webAppUrl: string =
      body.webAppUrl?.trim() || currentDb.spreadsheetConfig?.webAppUrl?.trim() || '';

    if (!webAppUrl) {
      return NextResponse.json(
        { ok: false, error: 'URL Google Apps Script Web App belum diisi.' },
        { status: 400 }
      );
    }

    if (action === 'test') {
      const targetUrl = `${webAppUrl}${webAppUrl.includes('?') ? '&' : '?'}action=ping`;
      const res = await fetch(targetUrl, {
        method: 'GET',
        redirect: 'follow',
      });
      const text = await res.text();
      let json: any;
      try {
        json = JSON.parse(text);
      } catch {
        return NextResponse.json(
          {
            ok: false,
            error:
              'Respons dari Google Apps Script bukan JSON. Pastikan saat Deploy Anda memilih "Who has access: Anyone (Siapa saja)".',
          },
          { status: 400 }
        );
      }
      return NextResponse.json(json);
    }

    if (action === 'pull') {
      const targetUrl = `${webAppUrl}${webAppUrl.includes('?') ? '&' : '?'}action=load`;
      const res = await fetch(targetUrl, {
        method: 'GET',
        redirect: 'follow',
      });
      const text = await res.text();
      let json: any;
      try {
        json = JSON.parse(text);
      } catch {
        return NextResponse.json(
          {
            ok: false,
            error:
              'Gagal membaca data JSON dari Google Spreadsheet. Pastikan akses Web App disetel ke "Anyone (Siapa saja)".',
          },
          { status: 400 }
        );
      }

      if (!json.ok) {
        return NextResponse.json(
          { ok: false, error: json.error || 'Terjadi kesalahan pada Google Apps Script.' },
          { status: 400 }
        );
      }

      if (json.empty || !json.db) {
        return NextResponse.json({
          ok: false,
          empty: true,
          error:
            'Google Spreadsheet masih kosong. Silakan klik "Kirim Seluruh Data ke Spreadsheet (Push)" terlebih dahulu.',
        });
      }

      const nowIso = new Date().toISOString();
      const mergedDb: AppDatabase = {
        ...currentDb,
        ...json.db,
        spreadsheetConfig: {
          webAppUrl,
          spreadsheetUrl: json.spreadsheetUrl || currentDb.spreadsheetConfig?.spreadsheetUrl,
          autoSync:
            body.autoSync !== undefined
              ? Boolean(body.autoSync)
              : Boolean(currentDb.spreadsheetConfig?.autoSync),
          lastSyncedAt: nowIso,
          lastSyncStatus: 'success',
          lastSyncMessage: `Berhasil memuat data dari Google Spreadsheet (${
            json.spreadsheetName || 'Online'
          })`,
        },
      };
      try {
        saveDatabase(mergedDb);
      } catch (saveErr) {
        console.warn('Non-fatal error saving db locally:', saveErr);
      }
      return NextResponse.json({
        ok: true,
        db: mergedDb,
        spreadsheetName: json.spreadsheetName,
        spreadsheetUrl: json.spreadsheetUrl,
      });
    }

    // Default action === 'push'
    const dbToPush: AppDatabase = body.db ? { ...currentDb, ...body.db } : currentDb;
    const res = await fetch(webAppUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ db: dbToPush }),
      redirect: 'follow',
    });

    const text = await res.text();
    let json: any;
    try {
      json = JSON.parse(text);
    } catch {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Respons dari Google Apps Script tidak valid. Pastikan akses Web App disetel ke "Siapa saja (Anyone)".',
        },
        { status: 400 }
      );
    }

    if (!json.ok) {
      return NextResponse.json(
        { ok: false, error: json.error || 'Gagal menyimpan ke Google Spreadsheet.' },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const updatedDb: AppDatabase = {
      ...dbToPush,
      spreadsheetConfig: {
        webAppUrl,
        spreadsheetUrl: json.spreadsheetUrl || dbToPush.spreadsheetConfig?.spreadsheetUrl,
        autoSync:
          body.autoSync !== undefined
            ? Boolean(body.autoSync)
            : Boolean(dbToPush.spreadsheetConfig?.autoSync),
        lastSyncedAt: nowIso,
        lastSyncStatus: 'success',
        lastSyncMessage: `Tersinkron ke Google Spreadsheet (${json.spreadsheetName || 'Online'})`,
      },
    };
    try {
      saveDatabase(updatedDb);
    } catch (saveErr) {
      console.warn('Non-fatal error saving db locally:', saveErr);
    }

    return NextResponse.json({
      ok: true,
      db: updatedDb,
      spreadsheetName: json.spreadsheetName,
      spreadsheetUrl: json.spreadsheetUrl,
      updatedAt: nowIso,
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        ok: false,
        error: err?.message || 'Gagal menghubungi Google Spreadsheet.',
      },
      { status: 500 }
    );
  }
}
