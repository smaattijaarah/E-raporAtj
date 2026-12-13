'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { AppDatabase, User } from '@/lib/types';
import { initialDatabase } from '@/lib/seed';
import {
  applyDatabasePatch,
  DatabasePatch,
  extractDatabasePatch,
  getAllowedKelasForUser,
  isPatchEmpty,
  mergeDatabasePatches,
} from '@/lib/dbMerge';
import {
  pullSheetsDirectOrFallback,
  pushSheetsDirectOrFallback,
  testSheetsDirectOrFallback,
} from '@/lib/sheetsClient';

interface AppContextType {
  db: AppDatabase;
  loading: boolean;
  saving: boolean;
  syncingSheets: boolean;
  hasPendingSync: boolean;
  lastSaved: string | null;
  currentUser: User | null;
  selectedKelasId: string;
  selectedTahunAjaran: string;
  selectedSemester: '1 (Satu)' | '2 (Dua)';
  setSelectedKelasId: (id: string) => void;
  setSelectedTahunAjaran: (ta: string) => void;
  setSelectedSemester: (sem: '1 (Satu)' | '2 (Dua)') => void;
  authenticate: (username: string, password: string) => { ok: boolean; error?: string };
  logout: () => void;
  updateDb: (updater: (prev: AppDatabase) => AppDatabase) => Promise<void>;
  resetDb: () => Promise<void>;
  saveAndSyncNow: () => Promise<{ ok: boolean; message: string }>;
  syncLatestData: (options?: { silent?: boolean }) => Promise<{ ok: boolean; message: string }>;
  pushToGoogleSheets: (customUrl?: string, customAutoSync?: boolean) => Promise<{ ok: boolean; message: string }>;
  pullFromGoogleSheets: (customUrl?: string) => Promise<{ ok: boolean; message: string }>;
  testGoogleSheetsConnection: (customUrl: string) => Promise<{ ok: boolean; message: string; spreadsheetUrl?: string }>;
}

const CACHE_DB_KEY = 'eraport_cached_db';
const PENDING_DB_PATCH_KEY = 'eraport_pending_db_patch';
const PENDING_SHEET_PATCH_KEY = 'eraport_pending_sheet_patch';
const SELECTED_TAHUN_KEY = 'eraport_selected_tahun_ajaran';
const SELECTED_SEMESTER_KEY = 'eraport_selected_semester';

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<AppDatabase>(initialDatabase);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncingSheets, setSyncingSheets] = useState(false);
  const [hasPendingSync, setHasPendingSync] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [selectedKelasId, setSelectedKelasId] = useState<string>('kls_5');
  const [selectedTahunAjaran, setSelectedTahunAjaranState] = useState<string>('2025/2026');
  const [selectedSemester, setSelectedSemesterState] = useState<'1 (Satu)' | '2 (Dua)'>('1 (Satu)');

  const setSelectedTahunAjaran = useCallback((ta: string) => {
    setSelectedTahunAjaranState(ta);
    try {
      localStorage.setItem(SELECTED_TAHUN_KEY, ta);
    } catch {}
  }, []);

  const setSelectedSemester = useCallback((sem: '1 (Satu)' | '2 (Dua)') => {
    setSelectedSemesterState(sem);
    try {
      localStorage.setItem(SELECTED_SEMESTER_KEY, sem);
    } catch {}
  }, []);

  const dbRef = useRef<AppDatabase>(initialDatabase);
  const cacheWriteTimerRef = useRef<NodeJS.Timeout | null>(null);
  const dbFlushTimerRef = useRef<NodeJS.Timeout | null>(null);
  const sheetSyncTimerRef = useRef<NodeJS.Timeout | null>(null);

  const pendingDbPatchRef = useRef<DatabasePatch>({});
  const inFlightDbPatchRef = useRef<DatabasePatch>({});
  const pendingSheetPatchRef = useRef<DatabasePatch>({});
  const inFlightSheetPatchRef = useRef<DatabasePatch>({});

  const dbPushInFlightRef = useRef<boolean>(false);
  const sheetPushInFlightRef = useRef<boolean>(false);
  const syncInFlightRef = useRef<boolean>(false);
  const serverReadOnlyRef = useRef<boolean>(false);

  const persistPendingDbPatch = useCallback((patch: DatabasePatch) => {
    try {
      if (isPatchEmpty(patch)) {
        localStorage.removeItem(PENDING_DB_PATCH_KEY);
      } else {
        localStorage.setItem(PENDING_DB_PATCH_KEY, JSON.stringify(patch));
      }
    } catch {}
  }, []);

  const persistPendingSheetPatch = useCallback((patch: DatabasePatch) => {
    const empty = isPatchEmpty(patch);
    setHasPendingSync(!empty);
    try {
      if (empty) {
        localStorage.removeItem(PENDING_SHEET_PATCH_KEY);
      } else {
        localStorage.setItem(PENDING_SHEET_PATCH_KEY, JSON.stringify(patch));
      }
    } catch {}
  }, []);

  const getAllLocalPendingPatch = useCallback((): DatabasePatch => {
    let combined: DatabasePatch = {};
    combined = mergeDatabasePatches(combined, pendingDbPatchRef.current);
    combined = mergeDatabasePatches(combined, inFlightDbPatchRef.current);
    combined = mergeDatabasePatches(combined, pendingSheetPatchRef.current);
    combined = mergeDatabasePatches(combined, inFlightSheetPatchRef.current);
    return combined;
  }, []);

  const scheduleCacheWrite = useCallback((dataToCache: AppDatabase, immediate = false) => {
    if (cacheWriteTimerRef.current) {
      clearTimeout(cacheWriteTimerRef.current);
      cacheWriteTimerRef.current = null;
    }
    const writeNow = () => {
      try {
        localStorage.setItem(CACHE_DB_KEY, JSON.stringify(dataToCache));
      } catch {}
    };
    if (immediate) {
      writeNow();
    } else {
      cacheWriteTimerRef.current = setTimeout(writeNow, 200);
    }
  }, []);

  const commitLocalDb = useCallback(
    (next: AppDatabase, immediateCache = false) => {
      dbRef.current = next;
      setDb(next);
      scheduleCacheWrite(next, immediateCache);
      // Pastikan currentUser ikut terbarui jika Admin mengubah hak akses / mapelnya
      setCurrentUser((prevUser) => {
        if (!prevUser) return null;
        const updatedUser = next.users.find((u) => u.id === prevUser.id);
        return updatedUser || prevUser;
      });
    },
    [scheduleCacheWrite]
  );

  useEffect(() => {
    const title = db.school.appTitle?.trim() || 'e-RAPOR KMPM';
    const sub =
      db.school.namaSekolah?.trim() ||
      db.school.appSubtitle?.trim() ||
      'Kurikulum Merdeka';
    if (typeof document !== 'undefined') {
      document.title = `${title} — ${sub}`;
    }
  }, [db.school.appTitle, db.school.appSubtitle, db.school.namaSekolah]);

  // Antrean kirim Google Spreadsheet berjalan bertahap di latar belakang (terpisah & tidak mengganggu ketikan)
  const flushSheetPatchQueue = useCallback(async (force = false): Promise<boolean> => {
    const cfg = dbRef.current.spreadsheetConfig;
    if (!cfg?.webAppUrl) return false;
    if (!force && !cfg?.autoSync) return false;
    if (sheetPushInFlightRef.current) return false;
    if (isPatchEmpty(pendingSheetPatchRef.current)) {
      setHasPendingSync(false);
      return true;
    }

    const patchToSend = pendingSheetPatchRef.current;
    pendingSheetPatchRef.current = {};
    inFlightSheetPatchRef.current = patchToSend;
    sheetPushInFlightRef.current = true;
    setSyncingSheets(true);

    try {
      const json = await pushSheetsDirectOrFallback({
        action: 'merge_push',
        webAppUrl: cfg.webAppUrl,
        currentDb: dbRef.current,
        autoSync: true,
        patch: patchToSend,
      });
      if (json?.ok) {
        inFlightSheetPatchRef.current = {};
        if (json.db) {
          const remaining = getAllLocalPendingPatch();
          const merged = isPatchEmpty(remaining)
            ? json.db
            : applyDatabasePatch(json.db, remaining);
          commitLocalDb(merged);
        }
        persistPendingSheetPatch(pendingSheetPatchRef.current);
        const syncNow = new Date();
        setLastSaved(
          `Spreadsheet (${syncNow.toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          })})`
        );
        return true;
      } else {
        // Kembalikan ke antrean bila server / Google Apps Script gagal atau sibuk
        pendingSheetPatchRef.current = mergeDatabasePatches(
          patchToSend,
          pendingSheetPatchRef.current
        );
        inFlightSheetPatchRef.current = {};
        persistPendingSheetPatch(pendingSheetPatchRef.current);
        return false;
      }
    } catch (e) {
      pendingSheetPatchRef.current = mergeDatabasePatches(
        patchToSend,
        pendingSheetPatchRef.current
      );
      inFlightSheetPatchRef.current = {};
      persistPendingSheetPatch(pendingSheetPatchRef.current);
      console.warn('Auto-sync ke Google Spreadsheet tertunda:', e);
      return false;
    } finally {
      sheetPushInFlightRef.current = false;
      setSyncingSheets(false);

      // Jika saat push berjalan guru mengetik nilai baru lagi, jadwalkan batch berikutnya dengan tenang (2.5 detik)
      if (!isPatchEmpty(pendingSheetPatchRef.current)) {
        if (sheetSyncTimerRef.current) {
          clearTimeout(sheetSyncTimerRef.current);
        }
        sheetSyncTimerRef.current = setTimeout(() => {
          flushSheetPatchQueue();
        }, 2500);
      }
    }
  }, [commitLocalDb, getAllLocalPendingPatch, persistPendingSheetPatch]);

  const scheduleSheetSync = useCallback(
    (delayMs = 30000) => {
      const cfg = dbRef.current.spreadsheetConfig;
      if (!cfg?.autoSync || !cfg?.webAppUrl) return;
      if (sheetSyncTimerRef.current) {
        clearTimeout(sheetSyncTimerRef.current);
      }
      sheetSyncTimerRef.current = setTimeout(() => {
        flushSheetPatchQueue();
      }, delayMs);
    },
    [flushSheetPatchQueue]
  );

  const saveAndSyncNow = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (sheetSyncTimerRef.current) {
      clearTimeout(sheetSyncTimerRef.current);
      sheetSyncTimerRef.current = null;
    }
    const cfg = dbRef.current.spreadsheetConfig;
    if (!cfg?.webAppUrl) {
      persistPendingSheetPatch({});
      return { ok: true, message: 'Perubahan tersimpan lokal di browser.' };
    }
    if (isPatchEmpty(pendingSheetPatchRef.current) && !sheetPushInFlightRef.current) {
      setHasPendingSync(false);
      return { ok: true, message: 'Semua data sudah tersinkron dengan Google Spreadsheet.' };
    }
    const ok = await flushSheetPatchQueue(true);
    return ok
      ? { ok: true, message: 'Perubahan berhasil disimpan & disinkronkan ke Google Spreadsheet!' }
      : { ok: false, message: 'Gagal menyinkronkan ke Spreadsheet. Perubahan tetap aman di browser.' };
  }, [flushSheetPatchQueue, persistPendingSheetPatch]);

  // Flush cache saat halaman ditutup & beri peringatan jika masih ada perubahan belum tersinkron ke Spreadsheet
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      try {
        localStorage.setItem(CACHE_DB_KEY, JSON.stringify(dbRef.current));
        const pendingDbAll = mergeDatabasePatches(
          pendingDbPatchRef.current,
          inFlightDbPatchRef.current
        );
        if (!isPatchEmpty(pendingDbAll)) {
          localStorage.setItem(PENDING_DB_PATCH_KEY, JSON.stringify(pendingDbAll));
        }
        const pendingSheetAll = mergeDatabasePatches(
          pendingSheetPatchRef.current,
          inFlightSheetPatchRef.current
        );
        if (!isPatchEmpty(pendingSheetAll)) {
          localStorage.setItem(PENDING_SHEET_PATCH_KEY, JSON.stringify(pendingSheetAll));
          if (dbRef.current.spreadsheetConfig?.webAppUrl) {
            e.preventDefault();
            e.returnValue = '';
          }
        }
      } catch {}
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
    };
  }, []);

  // Muat aplikasi SEGERA dari cache lokal & /api/db (tanpa menunggu Spreadsheet yang lambat!)
  useEffect(() => {
    async function load() {
      let cachedDb: AppDatabase | null = null;
      let savedPendingDbPatch: DatabasePatch = {};
      let savedPendingSheetPatch: DatabasePatch = {};
      let savedTahun: string | null = null;
      let savedSemester: string | null = null;
      try {
        const rawCache = localStorage.getItem(CACHE_DB_KEY);
        if (rawCache) {
          cachedDb = JSON.parse(rawCache) as AppDatabase;
        }
        const rawPendingDb = localStorage.getItem(PENDING_DB_PATCH_KEY);
        if (rawPendingDb) {
          savedPendingDbPatch = JSON.parse(rawPendingDb) as DatabasePatch;
        }
        const rawPendingSheet = localStorage.getItem(PENDING_SHEET_PATCH_KEY);
        if (rawPendingSheet) {
          savedPendingSheetPatch = JSON.parse(rawPendingSheet) as DatabasePatch;
        }
        savedTahun = localStorage.getItem(SELECTED_TAHUN_KEY);
        savedSemester = localStorage.getItem(SELECTED_SEMESTER_KEY);
      } catch {}

      try {
        let serverDb: AppDatabase | null = null;
        try {
          const res = await fetch('/api/db', { cache: 'no-store' });
          if (res.ok) {
            serverDb = await res.json();
          }
        } catch {}

        // Gunakan data paling lengkap antara serverDb vs cachedDb (mencegah cold-start Vercel menimpa cache lokal)
        let data: AppDatabase = serverDb || cachedDb || initialDatabase;
        if (
          serverDb &&
          cachedDb &&
          (serverDb.siswaList?.length || 0) === 0 &&
          (cachedDb.siswaList?.length || 0) > 0
        ) {
          data = cachedDb;
        }
        // Pada Vercel / cold-start /api/db, lindungi data penilaian & identitas sekolah dari cachedDb
        // agar perubahan lokal (seperti gelar kepala sekolah / no telepon) tidak tertimpa file bawaan yang read-only
        if (serverDb && cachedDb) {
          if (!data.spreadsheetConfig?.webAppUrl && cachedDb.spreadsheetConfig?.webAppUrl) {
            data = { ...data, spreadsheetConfig: cachedDb.spreadsheetConfig };
          }
          if (cachedDb.school && (cachedDb.school.namaSekolah || cachedDb.school.kepalaSekolah || cachedDb.school.telepon)) {
            data = { ...data, school: cachedDb.school };
          }
          if (
            (cachedDb.nilaiKokurikuler?.length || 0) > 0 &&
            (serverDb.nilaiKokurikuler?.length || 0) === 0
          ) {
            data = {
              ...data,
              kokurikulerConfigs: cachedDb.kokurikulerConfigs || data.kokurikulerConfigs,
              nilaiKokurikuler: cachedDb.nilaiKokurikuler,
            };
          }
          if (
            (cachedDb.nilaiMapel?.length || 0) > 0 &&
            (serverDb.nilaiMapel?.length || 0) === 0
          ) {
            data = { ...data, nilaiMapel: cachedDb.nilaiMapel };
          }
          if (
            (cachedDb.nilaiEkskul?.length || 0) > 0 &&
            (serverDb.nilaiEkskul?.length || 0) === 0
          ) {
            data = { ...data, nilaiEkskul: cachedDb.nilaiEkskul };
          }
          if (
            (cachedDb.kehadiranCatatan?.length || 0) > 0 &&
            (serverDb.kehadiranCatatan?.length || 0) === 0
          ) {
            data = { ...data, kehadiranCatatan: cachedDb.kehadiranCatatan };
          }
        }

        if (!isPatchEmpty(savedPendingDbPatch)) {
          data = applyDatabasePatch(data, savedPendingDbPatch);
          pendingDbPatchRef.current = mergeDatabasePatches(
            pendingDbPatchRef.current,
            savedPendingDbPatch
          );
        }
        if (!isPatchEmpty(savedPendingSheetPatch)) {
          data = applyDatabasePatch(data, savedPendingSheetPatch);
          pendingSheetPatchRef.current = mergeDatabasePatches(
            pendingSheetPatchRef.current,
            savedPendingSheetPatch
          );
        }

        dbRef.current = data;
        setDb(data);
        scheduleCacheWrite(data, true);

        // Pertahankan pilihan Tahun Pelajaran & Semester terakhir pengguna di browser ini agar tidak reset setiap buka app
        setSelectedTahunAjaranState(savedTahun || data.school.tahunAjaranAktif || '2025/2026');
        setSelectedSemesterState(
          (savedSemester === '1 (Satu)' || savedSemester === '2 (Dua)'
            ? savedSemester
            : data.school.semesterAktif) || '1 (Satu)'
        );

        const savedUserId = localStorage.getItem('eraport_auth_user_id');
        if (savedUserId) {
          const foundUser = data.users.find((u) => u.id === savedUserId) || null;
          setCurrentUser(foundUser);
          const allowedKelas = getAllowedKelasForUser(data.kelasList, foundUser);
          if (foundUser?.role === 'wali_kelas' && foundUser.kelasId) {
            setSelectedKelasId(foundUser.kelasId);
          } else if (allowedKelas.length > 0) {
            const defaultKls =
              allowedKelas.find((k) => k.id === 'kls_5') || allowedKelas[0];
            setSelectedKelasId(defaultKls.id);
          }
        }

        // Jika ada patch lokal yang belum sempat tersimpan ke /api/db, kirim segera di latar belakang
        if (!isPatchEmpty(pendingDbPatchRef.current)) {
          setTimeout(async () => {
            const dbPatch = pendingDbPatchRef.current;
            pendingDbPatchRef.current = {};
            try {
              const res = await fetch('/api/db', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'merge_patch', patch: dbPatch }),
              });
              const json = await res.json();
              if (res.ok && json?.ok) {
                persistPendingDbPatch(pendingDbPatchRef.current);
              } else {
                pendingDbPatchRef.current = mergeDatabasePatches(
                  dbPatch,
                  pendingDbPatchRef.current
                );
                persistPendingDbPatch(pendingDbPatchRef.current);
              }
            } catch {
              pendingDbPatchRef.current = mergeDatabasePatches(
                dbPatch,
                pendingDbPatchRef.current
              );
              persistPendingDbPatch(pendingDbPatchRef.current);
            }
          }, 100);
        }

        // Jalankan sinkronisasi Google Spreadsheet di latar belakang setelah aplikasi sudah terbuka & siap dipakai!
        if (data.spreadsheetConfig?.autoSync && data.spreadsheetConfig?.webAppUrl) {
          setTimeout(async () => {
            if (!isPatchEmpty(pendingSheetPatchRef.current)) {
              await flushSheetPatchQueue();
            } else {
              try {
                const pullJson = await pullSheetsDirectOrFallback(
                  data.spreadsheetConfig?.webAppUrl || '',
                  dbRef.current,
                  true
                );
                if (pullJson.ok && pullJson.db) {
                    const localPending = getAllLocalPendingPatch();
                    let remoteWithLocal = isPatchEmpty(localPending)
                      ? (pullJson.db as AppDatabase)
                      : applyDatabasePatch(pullJson.db as AppDatabase, localPending);

                    // Jangan sampai tarikan Google Sheets yang lebih lama/kosong menghapus nilai yang baru diinput lokal
                    const cur = dbRef.current;
                    const preserveZero = (localVal?: string, remoteVal?: string) =>
                      localVal && /^0\d+$/.test(localVal) && remoteVal === localVal.replace(/^0+/, '')
                        ? localVal
                        : remoteVal ?? '';
                    if (cur.school && remoteWithLocal.school) {
                      remoteWithLocal = {
                        ...remoteWithLocal,
                        school: {
                          ...remoteWithLocal.school,
                          telepon: preserveZero(cur.school.telepon, remoteWithLocal.school.telepon),
                          kodePos: preserveZero(cur.school.kodePos, remoteWithLocal.school.kodePos),
                          npsn: preserveZero(cur.school.npsn, remoteWithLocal.school.npsn),
                          nipKepalaSekolah: preserveZero(cur.school.nipKepalaSekolah, remoteWithLocal.school.nipKepalaSekolah),
                        },
                      };
                    }
                    if (
                      (cur.nilaiMapel?.length || 0) > 0 &&
                      (remoteWithLocal.nilaiMapel?.length || 0) === 0
                    ) {
                      remoteWithLocal = { ...remoteWithLocal, nilaiMapel: cur.nilaiMapel };
                    }
                    if (
                      (cur.nilaiKokurikuler?.length || 0) > 0 &&
                      (remoteWithLocal.nilaiKokurikuler?.length || 0) === 0
                    ) {
                      remoteWithLocal = {
                        ...remoteWithLocal,
                        kokurikulerConfigs: cur.kokurikulerConfigs,
                        nilaiKokurikuler: cur.nilaiKokurikuler,
                      };
                    }
                    commitLocalDb(remoteWithLocal, true);
                    setLastSaved('Tersinkron dari Spreadsheet');
                } else {
                  setLastSaved('Spreadsheet belum dimuat (klik Segarkan)');
                }
              } catch {
                setLastSaved('Koneksi Spreadsheet tertunda');
              }
            }
          }, 150);
        }
      } catch (e) {
        console.error('Failed to initialize DB:', e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [commitLocalDb, flushSheetPatchQueue, getAllLocalPendingPatch, scheduleCacheWrite]);

  const syncLatestData = useCallback(
    async (options?: { silent?: boolean }): Promise<{ ok: boolean; message: string }> => {
      const silent = options?.silent ?? false;
      const latestConfig = dbRef.current.spreadsheetConfig;
      const useSheets = Boolean(latestConfig?.autoSync && latestConfig?.webAppUrl);

      // Jika mode diam (otomatis pindah tab / polling) dan masih ada perubahan lokal yang belum terkirim,
      // JANGAN tarik data lama dari luar agar input lokal tidak tertimpa/melambat!
      const hasLocalPending =
        !isPatchEmpty(pendingDbPatchRef.current) ||
        !isPatchEmpty(inFlightDbPatchRef.current) ||
        !isPatchEmpty(pendingSheetPatchRef.current) ||
        !isPatchEmpty(inFlightSheetPatchRef.current) ||
        dbPushInFlightRef.current ||
        sheetPushInFlightRef.current;

      if (silent && hasLocalPending) {
        return { ok: true, message: 'Perubahan lokal aktif dipertahankan.' };
      }

      if (syncInFlightRef.current) {
        return { ok: true, message: 'Sinkronisasi sedang berjalan.' };
      }

      // Jika sinkron manual & ada perubahan lokal yang belum dikirim ke Spreadsheet, kirim dulu sebelum tarik!
      if (!silent && useSheets && !isPatchEmpty(pendingSheetPatchRef.current)) {
        await flushSheetPatchQueue();
      }

      syncInFlightRef.current = true;
      if (!silent) setSyncingSheets(true);

      try {
        let remoteDb: AppDatabase | null = null;
        let sourceLabel = 'Server';

        if (useSheets && latestConfig?.webAppUrl) {
          const pullJson = await pullSheetsDirectOrFallback(
            latestConfig.webAppUrl,
            dbRef.current,
            true
          );
          if (pullJson.ok && pullJson.db) {
            remoteDb = pullJson.db;
            sourceLabel = 'Spreadsheet';
          }
        } else {
          const res = await fetch('/api/db', { cache: 'no-store' });
          if (res.ok) {
            remoteDb = await res.json();
            sourceLabel = 'Server';
          }
        }

        if (remoteDb) {
          // Selalu gabungkan perubahan lokal (yang masih antre maupun sedang dikirim) di atas data remote
          const cur = dbRef.current;
          const preserveZero = (localVal?: string, remoteVal?: string) =>
            localVal && /^0\d+$/.test(localVal) && remoteVal === localVal.replace(/^0+/, '')
              ? localVal
              : remoteVal ?? '';
          const safeRemoteDb: AppDatabase =
            cur.school && remoteDb.school
              ? {
                  ...remoteDb,
                  school: {
                    ...remoteDb.school,
                    telepon: preserveZero(cur.school.telepon, remoteDb.school.telepon),
                    kodePos: preserveZero(cur.school.kodePos, remoteDb.school.kodePos),
                    npsn: preserveZero(cur.school.npsn, remoteDb.school.npsn),
                    nipKepalaSekolah: preserveZero(cur.school.nipKepalaSekolah, remoteDb.school.nipKepalaSekolah),
                  },
                }
              : remoteDb;
          const localPending = getAllLocalPendingPatch();
          const merged = isPatchEmpty(localPending)
            ? safeRemoteDb
            : applyDatabasePatch(safeRemoteDb, localPending);

          commitLocalDb(merged);
          const syncTime = new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          });
          setLastSaved(`${sourceLabel} (${syncTime})`);
          return {
            ok: true,
            message: `Data terbaru berhasil dimuat dari ${sourceLabel}.`,
          };
        }

        return { ok: false, message: 'Tidak ada pembaruan dari server.' };
      } catch (err: any) {
        return {
          ok: false,
          message: err?.message || 'Gagal menyinkronkan data terbaru.',
        };
      } finally {
        syncInFlightRef.current = false;
        if (!silent) setSyncingSheets(false);
      }
    },
    [commitLocalDb, flushSheetPatchQueue, getAllLocalPendingPatch]
  );

  // Polling latar belakang hemat kuota setiap 10 menit (hanya saat autoSync Spreadsheet aktif & tidak ada antrean)
  useEffect(() => {
    let lastPullTime = Date.now();
    const intervalMs = 10 * 60 * 1000;

    async function pollLatest() {
      const cfg = dbRef.current.spreadsheetConfig;
      if (!cfg?.autoSync || !cfg?.webAppUrl) return;
      const now = Date.now();
      if (now - lastPullTime < 5 * 60 * 1000) return;
      if (
        !isPatchEmpty(pendingDbPatchRef.current) ||
        !isPatchEmpty(pendingSheetPatchRef.current) ||
        sheetPushInFlightRef.current ||
        dbPushInFlightRef.current
      ) {
        return;
      }

      lastPullTime = now;
      await syncLatestData({ silent: true });
    }

    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        pollLatest();
      }
    }, intervalMs);

    return () => {
      clearInterval(timer);
    };
  }, [syncLatestData]);

  const pushToGoogleSheets = useCallback(
    async (
      customUrl?: string,
      customAutoSync?: boolean
    ): Promise<{ ok: boolean; message: string }> => {
      setSyncingSheets(true);
      try {
        const targetUrl = customUrl || dbRef.current.spreadsheetConfig?.webAppUrl || '';
        const json = await pushSheetsDirectOrFallback({
          action: 'push',
          webAppUrl: targetUrl,
          currentDb: dbRef.current,
          autoSync:
            customAutoSync !== undefined
              ? customAutoSync
              : dbRef.current.spreadsheetConfig?.autoSync,
        });
        if (!json.ok) {
          return {
            ok: false,
            message: json.error || 'Gagal menyimpan data ke Google Spreadsheet.',
          };
        }
        if (json.db) {
          pendingSheetPatchRef.current = {};
          inFlightSheetPatchRef.current = {};
          persistPendingSheetPatch({});
          commitLocalDb(json.db, true);
        }
        const now = new Date();
        setLastSaved(
          `Spreadsheet (${now.toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          })})`
        );
        return {
          ok: true,
          message: `Berhasil menyimpan seluruh data ke Google Spreadsheet "${
            json.spreadsheetName || 'Online'
          }"!`,
        };
      } catch (err: any) {
        return {
          ok: false,
          message: err?.message || 'Gagal menghubungi server Google Spreadsheet.',
        };
      } finally {
        setSyncingSheets(false);
      }
    },
    [commitLocalDb, persistPendingSheetPatch]
  );

  const pullFromGoogleSheets = useCallback(
    async (customUrl?: string): Promise<{ ok: boolean; message: string }> => {
      setSyncingSheets(true);
      try {
        const targetUrl = customUrl || dbRef.current.spreadsheetConfig?.webAppUrl || '';
        const json = await pullSheetsDirectOrFallback(
          targetUrl,
          dbRef.current,
          dbRef.current.spreadsheetConfig?.autoSync
        );
        if (!json.ok) {
          return {
            ok: false,
            message: json.error || 'Gagal memuat data dari Google Spreadsheet.',
          };
        }
        if (json.db) {
          const cur = dbRef.current;
          const preserveZero = (localVal?: string, remoteVal?: string) =>
            localVal && /^0\d+$/.test(localVal) && remoteVal === localVal.replace(/^0+/, '')
              ? localVal
              : remoteVal ?? '';
          const nextRemote: AppDatabase =
            cur.school && json.db.school
              ? {
                  ...json.db,
                  school: {
                    ...json.db.school,
                    telepon: preserveZero(cur.school.telepon, json.db.school.telepon),
                    kodePos: preserveZero(cur.school.kodePos, json.db.school.kodePos),
                    npsn: preserveZero(cur.school.npsn, json.db.school.npsn),
                    nipKepalaSekolah: preserveZero(cur.school.nipKepalaSekolah, json.db.school.nipKepalaSekolah),
                  },
                }
              : json.db;
          pendingDbPatchRef.current = {};
          inFlightDbPatchRef.current = {};
          pendingSheetPatchRef.current = {};
          inFlightSheetPatchRef.current = {};
          persistPendingSheetPatch({});
          commitLocalDb(nextRemote, true);
        }
        const now = new Date();
        setLastSaved(
          `Dimuat dari Spreadsheet (${now.toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          })})`
        );
        return {
          ok: true,
          message: `Berhasil memuat data terbaru dari Google Spreadsheet "${
            json.spreadsheetName || 'Online'
          }"!`,
        };
      } catch (err: any) {
        return {
          ok: false,
          message: err?.message || 'Gagal menghubungi Google Spreadsheet.',
        };
      } finally {
        setSyncingSheets(false);
      }
    },
    [commitLocalDb, persistPendingSheetPatch]
  );

  const testGoogleSheetsConnection = useCallback(
    async (
      customUrl: string
    ): Promise<{ ok: boolean; message: string; spreadsheetUrl?: string }> => {
      setSyncingSheets(true);
      try {
        const json = await testSheetsDirectOrFallback(customUrl);
        if (!json.ok) {
          return {
            ok: false,
            message: json.error || 'Koneksi gagal. Periksa kembali URL Web App Anda.',
          };
        }
        return {
          ok: true,
          message: `Terhubung ke Google Spreadsheet: "${json.spreadsheetName}"`,
          spreadsheetUrl: json.spreadsheetUrl,
        };
      } catch (err: any) {
        return {
          ok: false,
          message: err?.message || 'Gagal menguji koneksi.',
        };
      } finally {
        setSyncingSheets(false);
      }
    },
    []
  );

  const updateDb = useCallback(
    async (updater: (prev: AppDatabase) => AppDatabase) => {
      const prevState = dbRef.current;
      const nextState = updater(prevState);
      if (nextState === prevState) return;

      const patch = extractDatabasePatch(prevState, nextState);
      // 1. LANGSUNG masuk seketika di memori aplikasi & cache browser agar tidak hilang saat refresh
      commitLocalDb(nextState, true);

      if (isPatchEmpty(patch)) return;

      pendingDbPatchRef.current = mergeDatabasePatches(pendingDbPatchRef.current, patch);
      pendingSheetPatchRef.current = mergeDatabasePatches(pendingSheetPatchRef.current, patch);
      persistPendingDbPatch(pendingDbPatchRef.current);
      persistPendingSheetPatch(pendingSheetPatchRef.current);

      // 2. Simpan cepat ke server lokal/API (/api/db) dalam 250ms setelah berhenti mengetik
      // (Jika server read-only seperti Vercel, lewati /api/db agar hemat Fast Origin Transfer)
      if (dbFlushTimerRef.current) {
        clearTimeout(dbFlushTimerRef.current);
      }
      setSaving(true);
      dbFlushTimerRef.current = setTimeout(async () => {
        const patchToSend = pendingDbPatchRef.current;
        pendingDbPatchRef.current = {};
        if (serverReadOnlyRef.current) {
          persistPendingDbPatch({});
          const hasQueuedSheet =
            Boolean(dbRef.current.spreadsheetConfig?.autoSync && dbRef.current.spreadsheetConfig?.webAppUrl) &&
            !isPatchEmpty(pendingSheetPatchRef.current);
          const now = new Date();
          const timeStr = now.toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          });
          setLastSaved(
            hasQueuedSheet ? `Tersimpan lokal (${timeStr}) • Antre Spreadsheet` : `Tersimpan lokal (${timeStr})`
          );
          setSaving(false);
          return;
        }
        inFlightDbPatchRef.current = patchToSend;
        dbPushInFlightRef.current = true;
        try {
          const res = await fetch('/api/db', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'merge_patch', patch: patchToSend }),
          });
          const json = await res.json();
          if (res.ok && json?.ok) {
            inFlightDbPatchRef.current = {};
            persistPendingDbPatch(pendingDbPatchRef.current);
            if (json.persisted === false) {
              serverReadOnlyRef.current = true;
            } else if (json.db) {
              // Gabungkan data server + antrean lokal (termasuk ketikan yang sedang menunggu sinkron ke Spreadsheet!)
              const localPending = getAllLocalPendingPatch();
              const merged = isPatchEmpty(localPending)
                ? json.db
                : applyDatabasePatch(json.db, localPending);
              commitLocalDb(merged);
            }
          } else {
            inFlightDbPatchRef.current = {};
            pendingDbPatchRef.current = mergeDatabasePatches(
              patchToSend,
              pendingDbPatchRef.current
            );
            persistPendingDbPatch(pendingDbPatchRef.current);
          }
          const hasQueuedSheet =
            Boolean(dbRef.current.spreadsheetConfig?.autoSync && dbRef.current.spreadsheetConfig?.webAppUrl) &&
            !isPatchEmpty(pendingSheetPatchRef.current);
          const now = new Date();
          const timeStr = now.toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          });
          setLastSaved(
            hasQueuedSheet ? `Tersimpan (${timeStr}) • Antre Spreadsheet` : `Tersimpan (${timeStr})`
          );
        } catch (e) {
          inFlightDbPatchRef.current = {};
          pendingDbPatchRef.current = mergeDatabasePatches(
            patchToSend,
            pendingDbPatchRef.current
          );
          console.error('Failed to save DB patch:', e);
        } finally {
          dbPushInFlightRef.current = false;
          setSaving(false);
        }
      }, 250);

      // 3. Auto-sinkron cadangan santai ke Google Spreadsheet (jeda 30 detik jika guru lupa klik tombol Simpan)
      if (nextState.spreadsheetConfig?.autoSync && nextState.spreadsheetConfig?.webAppUrl) {
        scheduleSheetSync(30000);
      }
    },
    [
      commitLocalDb,
      getAllLocalPendingPatch,
      persistPendingDbPatch,
      persistPendingSheetPatch,
      scheduleSheetSync,
    ]
  );

  const resetDb = useCallback(async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset' }),
      });
      if (res.ok) {
        const json = await res.json();
        pendingDbPatchRef.current = {};
        inFlightDbPatchRef.current = {};
        pendingSheetPatchRef.current = {};
        inFlightSheetPatchRef.current = {};
        persistPendingDbPatch({});
        persistPendingSheetPatch({});
        commitLocalDb(json.db, true);
        setLastSaved('Reset ke Data Awal');
      }
    } finally {
      setSaving(false);
    }
  }, [commitLocalDb, persistPendingDbPatch, persistPendingSheetPatch]);

  const authenticate = useCallback(
    (username: string, password: string): { ok: boolean; error?: string } => {
      const cleanUser = username.trim().toLowerCase();
      const found = dbRef.current.users.find(
        (u) => u.username.trim().toLowerCase() === cleanUser
      );
      if (!found) {
        return { ok: false, error: 'Username tidak ditemukan.' };
      }
      const expectedPassword = found.password || '123';
      if (password !== expectedPassword) {
        return { ok: false, error: 'Password yang Anda masukkan salah.' };
      }
      setCurrentUser(found);
      localStorage.setItem('eraport_auth_user_id', found.id);
      const allowedKelas = getAllowedKelasForUser(dbRef.current.kelasList, found);
      if (found.role === 'wali_kelas' && found.kelasId) {
        setSelectedKelasId(found.kelasId);
      } else if (allowedKelas.length > 0) {
        setSelectedKelasId((prev) =>
          allowedKelas.some((k) => k.id === prev) ? prev : allowedKelas[0].id
        );
      }
      return { ok: true };
    },
    []
  );

  const logout = useCallback(() => {
    setCurrentUser(null);
    localStorage.removeItem('eraport_auth_user_id');
  }, []);

  return (
    <AppContext.Provider
      value={{
        db,
        loading,
        saving,
        syncingSheets,
        hasPendingSync,
        lastSaved,
        currentUser,
        selectedKelasId,
        selectedTahunAjaran,
        selectedSemester,
        setSelectedKelasId,
        setSelectedTahunAjaran,
        setSelectedSemester,
        authenticate,
        logout,
        updateDb,
        resetDb,
        saveAndSyncNow,
        syncLatestData,
        pushToGoogleSheets,
        pullFromGoogleSheets,
        testGoogleSheetsConnection,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
