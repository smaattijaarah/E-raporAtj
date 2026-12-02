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

interface AppContextType {
  db: AppDatabase;
  loading: boolean;
  saving: boolean;
  syncingSheets: boolean;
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
  syncLatestData: (options?: { silent?: boolean }) => Promise<{ ok: boolean; message: string }>;
  pushToGoogleSheets: (customUrl?: string, customAutoSync?: boolean) => Promise<{ ok: boolean; message: string }>;
  pullFromGoogleSheets: (customUrl?: string) => Promise<{ ok: boolean; message: string }>;
  testGoogleSheetsConnection: (customUrl: string) => Promise<{ ok: boolean; message: string; spreadsheetUrl?: string }>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<AppDatabase>(initialDatabase);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncingSheets, setSyncingSheets] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [selectedKelasId, setSelectedKelasId] = useState<string>('kls_5');
  const [selectedTahunAjaran, setSelectedTahunAjaran] = useState<string>('2025/2026');
  const [selectedSemester, setSelectedSemester] = useState<'1 (Satu)' | '2 (Dua)'>('1 (Satu)');

  const dbRef = useRef<AppDatabase>(initialDatabase);
  const dbFlushTimerRef = useRef<NodeJS.Timeout | null>(null);
  const sheetSyncTimerRef = useRef<NodeJS.Timeout | null>(null);
  const pendingDbPatchRef = useRef<DatabasePatch>({});
  const pendingSheetPatchRef = useRef<DatabasePatch>({});
  const syncInFlightRef = useRef<boolean>(false);

  const commitLocalDb = useCallback((next: AppDatabase) => {
    dbRef.current = next;
    setDb(next);
    try {
      localStorage.setItem('eraport_cached_db', JSON.stringify(next));
    } catch {}
    // Pastikan currentUser ikut terbarui jika Admin mengubah hak akses / mapelnya
    setCurrentUser((prevUser) => {
      if (!prevUser) return null;
      const updatedUser = next.users.find((u) => u.id === prevUser.id);
      return updatedUser || prevUser;
    });
  }, []);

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

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/db');
        if (res.ok) {
          let data: AppDatabase = await res.json();

          // If Google Sheets autoSync is active and webAppUrl is configured, pull latest data from Spreadsheet on load
          if (data.spreadsheetConfig?.autoSync && data.spreadsheetConfig?.webAppUrl) {
            try {
              const pullRes = await fetch('/api/sheets', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  action: 'pull',
                  webAppUrl: data.spreadsheetConfig.webAppUrl,
                  autoSync: true,
                }),
              });
              if (pullRes.ok) {
                const pullJson = await pullRes.json();
                if (pullJson.ok && pullJson.db) {
                  data = pullJson.db;
                  setLastSaved('Tersinkron dari Spreadsheet');
                }
              }
            } catch (e) {
              console.warn('Fallback ke cache lokal karena gagal menarik data dari Spreadsheet:', e);
            }
          }

          dbRef.current = data;
          setDb(data);
          try {
            localStorage.setItem('eraport_cached_db', JSON.stringify(data));
          } catch {}
          setSelectedTahunAjaran(data.school.tahunAjaranAktif || '2025/2026');
          setSelectedSemester(data.school.semesterAktif || '1 (Satu)');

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
        }
      } catch (e) {
        console.error('Failed to fetch DB:', e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const syncLatestData = useCallback(
    async (options?: { silent?: boolean }): Promise<{ ok: boolean; message: string }> => {
      if (syncInFlightRef.current) {
        return { ok: true, message: 'Sinkronisasi sedang berjalan.' };
      }
      const silent = options?.silent ?? false;
      const latestConfig = dbRef.current.spreadsheetConfig;
      const useSheets = Boolean(latestConfig?.autoSync && latestConfig?.webAppUrl);

      syncInFlightRef.current = true;
      if (!silent) setSyncingSheets(true);

      try {
        let remoteDb: AppDatabase | null = null;
        let sourceLabel = 'Server';

        if (useSheets && latestConfig?.webAppUrl) {
          const pullRes = await fetch('/api/sheets', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'pull',
              webAppUrl: latestConfig.webAppUrl,
              autoSync: true,
            }),
          });
          if (pullRes.ok) {
            const pullJson = await pullRes.json();
            if (pullJson.ok && pullJson.db) {
              remoteDb = pullJson.db;
              sourceLabel = 'Spreadsheet';
            }
          }
        } else {
          const res = await fetch('/api/db', { cache: 'no-store' });
          if (res.ok) {
            remoteDb = await res.json();
            sourceLabel = 'Server';
          }
        }

        if (remoteDb) {
          // Pertahankan edit lokal yang masih menunggu pengiriman agar tidak hilang tertimpa
          const localPending = mergeDatabasePatches(
            pendingDbPatchRef.current,
            pendingSheetPatchRef.current
          );
          const merged = isPatchEmpty(localPending)
            ? remoteDb
            : applyDatabasePatch(remoteDb, localPending);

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
    [commitLocalDb]
  );

  // Sinkronisasi otomatis setiap 10 detik & saat jendela aplikasi aktif (baik lokal/server maupun Google Spreadsheet)
  useEffect(() => {
    let lastPullTime = 0;
    const intervalMs = 10000;

    async function pollLatest() {
      const now = Date.now();
      if (now - lastPullTime < 4000) return;
      // Jangan timpa saat user sedang mengetik dan antrean save lokal belum selesai
      if (!isPatchEmpty(pendingDbPatchRef.current)) return;

      lastPullTime = now;
      await syncLatestData({ silent: true });
    }

    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        pollLatest();
      }
    }, intervalMs);

    const handleFocus = () => {
      pollLatest();
    };

    window.addEventListener('focus', handleFocus);
    const handleVis = () => {
      if (document.visibilityState === 'visible') {
        handleFocus();
      }
    };
    document.addEventListener('visibilitychange', handleVis);

    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVis);
    };
  }, [syncLatestData]);

  const pushToGoogleSheets = useCallback(
    async (
      customUrl?: string,
      customAutoSync?: boolean
    ): Promise<{ ok: boolean; message: string }> => {
      setSyncingSheets(true);
      try {
        const res = await fetch('/api/sheets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'push',
            webAppUrl: customUrl || dbRef.current.spreadsheetConfig?.webAppUrl,
            autoSync:
              customAutoSync !== undefined
                ? customAutoSync
                : dbRef.current.spreadsheetConfig?.autoSync,
            db: dbRef.current,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          return {
            ok: false,
            message: json.error || 'Gagal menyimpan data ke Google Spreadsheet.',
          };
        }
        if (json.db) {
          pendingSheetPatchRef.current = {};
          commitLocalDb(json.db);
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
    [commitLocalDb]
  );

  const pullFromGoogleSheets = useCallback(
    async (customUrl?: string): Promise<{ ok: boolean; message: string }> => {
      setSyncingSheets(true);
      try {
        const res = await fetch('/api/sheets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'pull',
            webAppUrl: customUrl || dbRef.current.spreadsheetConfig?.webAppUrl,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          return {
            ok: false,
            message: json.error || 'Gagal memuat data dari Google Spreadsheet.',
          };
        }
        if (json.db) {
          pendingDbPatchRef.current = {};
          pendingSheetPatchRef.current = {};
          commitLocalDb(json.db);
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
    [commitLocalDb]
  );

  const testGoogleSheetsConnection = useCallback(
    async (
      customUrl: string
    ): Promise<{ ok: boolean; message: string; spreadsheetUrl?: string }> => {
      setSyncingSheets(true);
      try {
        const res = await fetch('/api/sheets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'test',
            webAppUrl: customUrl,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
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
      commitLocalDb(nextState);

      if (isPatchEmpty(patch)) return;

      pendingDbPatchRef.current = mergeDatabasePatches(pendingDbPatchRef.current, patch);
      pendingSheetPatchRef.current = mergeDatabasePatches(pendingSheetPatchRef.current, patch);

      // Debounce penyimpanan ke /api/db (300ms) menggunakan mode merge_patch agar tidak menimpa input guru lain
      if (dbFlushTimerRef.current) {
        clearTimeout(dbFlushTimerRef.current);
      }
      setSaving(true);
      dbFlushTimerRef.current = setTimeout(async () => {
        const patchToSend = pendingDbPatchRef.current;
        pendingDbPatchRef.current = {};
        try {
          const res = await fetch('/api/db', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'merge_patch', patch: patchToSend }),
          });
          if (res.ok) {
            const json = await res.json();
            if (json.db) {
              // Gabungkan data server terbaru + antrean ketikan lokal terbaru (jika ada yang baru masuk saat fetch berjalan)
              const merged = isPatchEmpty(pendingDbPatchRef.current)
                ? json.db
                : applyDatabasePatch(json.db, pendingDbPatchRef.current);
              commitLocalDb(merged);
            }
          }
          const now = new Date();
          setLastSaved(
            now.toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })
          );
        } catch (e) {
          // Kembalikan patch ke antrean jika gagal sementara
          pendingDbPatchRef.current = mergeDatabasePatches(
            patchToSend,
            pendingDbPatchRef.current
          );
          console.error('Failed to save DB patch:', e);
        } finally {
          setSaving(false);
        }
      }, 300);

      // Jika autoSync ke Google Spreadsheet aktif, debounce merge_push 1.5s agar hemat kuota & aman antar guru
      if (
        nextState.spreadsheetConfig?.autoSync &&
        nextState.spreadsheetConfig?.webAppUrl
      ) {
        if (sheetSyncTimerRef.current) {
          clearTimeout(sheetSyncTimerRef.current);
        }
        sheetSyncTimerRef.current = setTimeout(async () => {
          const sheetPatchToSend = pendingSheetPatchRef.current;
          pendingSheetPatchRef.current = {};
          setSyncingSheets(true);
          try {
            const res = await fetch('/api/sheets', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'merge_push',
                webAppUrl: dbRef.current.spreadsheetConfig?.webAppUrl,
                autoSync: true,
                patch: sheetPatchToSend,
                db: dbRef.current,
              }),
            });
            if (res.ok) {
              const json = await res.json();
              if (json.db) {
                const pendingNow = mergeDatabasePatches(
                  pendingDbPatchRef.current,
                  pendingSheetPatchRef.current
                );
                const merged = isPatchEmpty(pendingNow)
                  ? json.db
                  : applyDatabasePatch(json.db, pendingNow);
                commitLocalDb(merged);
              }
              const syncNow = new Date();
              setLastSaved(
                `Spreadsheet (${syncNow.toLocaleTimeString('id-ID', {
                  hour: '2-digit',
                  minute: '2-digit',
                })})`
              );
            }
          } catch (e) {
            pendingSheetPatchRef.current = mergeDatabasePatches(
              sheetPatchToSend,
              pendingSheetPatchRef.current
            );
            console.warn('Auto-sync ke Google Spreadsheet tertunda:', e);
          } finally {
            setSyncingSheets(false);
          }
        }, 1500);
      }
    },
    [commitLocalDb]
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
        pendingSheetPatchRef.current = {};
        commitLocalDb(json.db);
        setLastSaved('Reset ke Data Awal');
      }
    } finally {
      setSaving(false);
    }
  }, [commitLocalDb]);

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
