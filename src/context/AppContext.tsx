'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { AppDatabase, User } from '@/lib/types';
import { initialDatabase } from '@/lib/seed';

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
  const syncTimerRef = useRef<NodeJS.Timeout | null>(null);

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
            if (foundUser?.role === 'wali_kelas' && foundUser.kelasId) {
              setSelectedKelasId(foundUser.kelasId);
            } else if (data.kelasList.length > 0) {
              const defaultKls = data.kelasList.find((k) => k.id === 'kls_5') || data.kelasList[0];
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

  // Sinkronisasi otomatis saat kembali ke tab aplikasi & polling latar belakang berkala
  useEffect(() => {
    let lastPullTime = 0;
    const intervalMs = 20000; // Cek setiap 20 detik jika autoSync aktif

    async function checkAndPullFromSheets() {
      const now = Date.now();
      if (now - lastPullTime < 7000) return;
      if (!db.spreadsheetConfig?.autoSync || !db.spreadsheetConfig?.webAppUrl) return;

      lastPullTime = now;
      try {
        const pullRes = await fetch('/api/sheets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'pull',
            webAppUrl: db.spreadsheetConfig.webAppUrl,
            autoSync: true,
          }),
        });
        if (pullRes.ok) {
          const pullJson = await pullRes.json();
          if (pullJson.ok && pullJson.db) {
            setDb(pullJson.db);
            try {
              localStorage.setItem('eraport_cached_db', JSON.stringify(pullJson.db));
            } catch {}
            const syncTime = new Date().toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
            });
            setLastSaved(`Spreadsheet (${syncTime})`);
          }
        }
      } catch (err) {
        // Abaikan kegagalan jaringan saat polling latar belakang
      }
    }

    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        checkAndPullFromSheets();
      }
    }, intervalMs);

    const handleFocus = () => {
      checkAndPullFromSheets();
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
  }, [db.spreadsheetConfig?.autoSync, db.spreadsheetConfig?.webAppUrl]);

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
            webAppUrl: customUrl || db.spreadsheetConfig?.webAppUrl,
            autoSync:
              customAutoSync !== undefined
                ? customAutoSync
                : db.spreadsheetConfig?.autoSync,
            db,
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
          setDb(json.db);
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
    [db]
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
            webAppUrl: customUrl || db.spreadsheetConfig?.webAppUrl,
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
          setDb(json.db);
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
    [db.spreadsheetConfig?.webAppUrl]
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

  const updateDb = useCallback(async (updater: (prev: AppDatabase) => AppDatabase) => {
    setSaving(true);
    let nextState: AppDatabase | null = null;
    setDb((prev) => {
      nextState = updater(prev);
      return nextState;
    });

    await new Promise((r) => setTimeout(r, 10));
    if (nextState) {
      const stateToSave: AppDatabase = nextState;
      try {
        localStorage.setItem('eraport_cached_db', JSON.stringify(stateToSave));
      } catch {}
      try {
        await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: stateToSave }),
        });
        const now = new Date();
        setLastSaved(
          now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        );

        // If autoSync to Google Spreadsheet is enabled, debounce push by 1.5s so rapid typing doesn't spam Google
        if (
          stateToSave.spreadsheetConfig?.autoSync &&
          stateToSave.spreadsheetConfig?.webAppUrl
        ) {
          if (syncTimerRef.current) {
            clearTimeout(syncTimerRef.current);
          }
          syncTimerRef.current = setTimeout(async () => {
            setSyncingSheets(true);
            try {
              const res = await fetch('/api/sheets', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  action: 'push',
                  webAppUrl: stateToSave.spreadsheetConfig?.webAppUrl,
                  autoSync: true,
                  db: stateToSave,
                }),
              });
              if (res.ok) {
                const syncNow = new Date();
                setLastSaved(
                  `Spreadsheet (${syncNow.toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })})`
                );
              }
            } catch (e) {
              console.warn('Auto-sync ke Google Spreadsheet tertunda:', e);
            } finally {
              setSyncingSheets(false);
            }
          }, 1500);
        }
      } catch (e) {
        console.error('Failed to save DB:', e);
      }
    }
    setSaving(false);
  }, []);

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
        setDb(json.db);
        setLastSaved('Reset ke Data Awal');
      }
    } finally {
      setSaving(false);
    }
  }, []);

  const authenticate = useCallback(
    (username: string, password: string): { ok: boolean; error?: string } => {
      const cleanUser = username.trim().toLowerCase();
      const found = db.users.find((u) => u.username.trim().toLowerCase() === cleanUser);
      if (!found) {
        return { ok: false, error: 'Username tidak ditemukan.' };
      }
      const expectedPassword = found.password || '123';
      if (password !== expectedPassword) {
        return { ok: false, error: 'Password yang Anda masukkan salah.' };
      }
      setCurrentUser(found);
      localStorage.setItem('eraport_auth_user_id', found.id);
      if (found.role === 'wali_kelas' && found.kelasId) {
        setSelectedKelasId(found.kelasId);
      }
      return { ok: true };
    },
    [db.users]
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
