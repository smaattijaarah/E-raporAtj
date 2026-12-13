import { applyDatabasePatch, DatabasePatch, isPatchEmpty } from './dbMerge';
import { AppDatabase } from './types';

export interface SheetsActionResult {
  ok: boolean;
  empty?: boolean;
  error?: string;
  db?: AppDatabase;
  spreadsheetName?: string;
  spreadsheetUrl?: string;
  updatedAt?: string;
}

function buildUrlWithAction(webAppUrl: string, action: string): string {
  return `${webAppUrl}${webAppUrl.includes('?') ? '&' : '?'}action=${encodeURIComponent(action)}`;
}

async function fetchJsonDirect(url: string, init?: RequestInit): Promise<any> {
  const res = await fetch(url, {
    ...init,
    redirect: 'follow',
  });
  const text = await res.text();
  return JSON.parse(text);
}

async function postViaApiFallback(payload: Record<string, unknown>): Promise<SheetsActionResult> {
  const res = await fetch('/api/sheets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return (await res.json()) as SheetsActionResult;
}

function buildSyncedDb(
  baseDb: AppDatabase,
  webAppUrl: string,
  autoSync: boolean | undefined,
  spreadsheetUrl?: string,
  spreadsheetName?: string,
  messagePrefix = 'Tersinkron ke Google Spreadsheet'
): AppDatabase {
  const nowIso = new Date().toISOString();
  return {
    ...baseDb,
    spreadsheetConfig: {
      webAppUrl,
      spreadsheetUrl: spreadsheetUrl || baseDb.spreadsheetConfig?.spreadsheetUrl,
      autoSync:
        autoSync !== undefined ? Boolean(autoSync) : Boolean(baseDb.spreadsheetConfig?.autoSync),
      lastSyncedAt: nowIso,
      lastSyncStatus: 'success',
      lastSyncMessage: `${messagePrefix} (${spreadsheetName || 'Online'})`,
    },
  };
}

/**
 * Menguji koneksi langsung ke Google Apps Script Web App dari browser
 * (menghemat kuota Fast Origin Transfer server), dengan fallback ke /api/sheets.
 */
export async function testSheetsDirectOrFallback(webAppUrl: string): Promise<SheetsActionResult> {
  const trimmed = webAppUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'URL Google Apps Script Web App belum diisi.' };
  }
  try {
    const json = await fetchJsonDirect(buildUrlWithAction(trimmed, 'ping'), { method: 'GET' });
    return json as SheetsActionResult;
  } catch {
    return postViaApiFallback({ action: 'test', webAppUrl: trimmed });
  }
}

/**
 * Menarik data langsung dari Google Apps Script Web App dari browser,
 * dengan fallback ke /api/sheets bila browser/jaringan memblokir CORS.
 */
export async function pullSheetsDirectOrFallback(
  webAppUrl: string,
  currentDb: AppDatabase,
  autoSync?: boolean
): Promise<SheetsActionResult> {
  const trimmed = webAppUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'URL Google Apps Script Web App belum diisi.' };
  }
  try {
    const json = await fetchJsonDirect(buildUrlWithAction(trimmed, 'load'), { method: 'GET' });
    if (!json?.ok) {
      return {
        ok: false,
        error: json?.error || 'Terjadi kesalahan pada Google Apps Script.',
      };
    }
    if (json.empty || !json.db) {
      return {
        ok: false,
        empty: true,
        error:
          'Google Spreadsheet masih kosong. Silakan klik "Kirim Seluruh Data ke Spreadsheet (Push)" terlebih dahulu.',
      };
    }
    const mergedDb = buildSyncedDb(
      { ...currentDb, ...json.db },
      trimmed,
      autoSync,
      json.spreadsheetUrl,
      json.spreadsheetName,
      'Berhasil memuat data dari Google Spreadsheet'
    );
    return {
      ok: true,
      db: mergedDb,
      spreadsheetName: json.spreadsheetName,
      spreadsheetUrl: json.spreadsheetUrl,
    };
  } catch {
    return postViaApiFallback({
      action: 'pull',
      webAppUrl: trimmed,
      autoSync,
    });
  }
}

/**
 * Mengirim data (push penuh atau merge_push) langsung ke Google Apps Script Web App
 * dari browser agar 0 KB membebani Fast Origin Transfer Vercel, dengan fallback ke /api/sheets.
 */
export async function pushSheetsDirectOrFallback(params: {
  action: 'push' | 'merge_push';
  webAppUrl: string;
  currentDb: AppDatabase;
  autoSync?: boolean;
  patch?: DatabasePatch;
}): Promise<SheetsActionResult> {
  const trimmed = params.webAppUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'URL Google Apps Script Web App belum diisi.' };
  }

  try {
    let baseDb: AppDatabase = params.currentDb;
    if (
      params.action === 'merge_push' &&
      params.patch &&
      !isPatchEmpty(params.patch)
    ) {
      try {
        const cloudJson = await fetchJsonDirect(buildUrlWithAction(trimmed, 'load'), {
          method: 'GET',
        });
        if (cloudJson?.ok && !cloudJson?.empty && cloudJson?.db) {
          baseDb = applyDatabasePatch(
            { ...params.currentDb, ...cloudJson.db },
            params.patch
          );
        } else {
          baseDb = applyDatabasePatch(baseDb, params.patch);
        }
      } catch {
        baseDb = applyDatabasePatch(baseDb, params.patch);
      }
    }

    const json = await fetchJsonDirect(trimmed, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ db: baseDb }),
    });

    if (!json?.ok) {
      return {
        ok: false,
        error: json?.error || 'Gagal menyimpan ke Google Spreadsheet.',
      };
    }

    const updatedDb = buildSyncedDb(
      baseDb,
      trimmed,
      params.autoSync,
      json.spreadsheetUrl,
      json.spreadsheetName
    );
    return {
      ok: true,
      db: updatedDb,
      spreadsheetName: json.spreadsheetName,
      spreadsheetUrl: json.spreadsheetUrl,
      updatedAt: updatedDb.spreadsheetConfig?.lastSyncedAt,
    };
  } catch {
    return postViaApiFallback({
      action: params.action,
      webAppUrl: trimmed,
      autoSync: params.autoSync,
      patch: params.patch,
      db: params.currentDb,
    });
  }
}
