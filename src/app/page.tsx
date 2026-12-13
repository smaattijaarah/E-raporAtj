'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { LoginScreen } from '@/components/LoginScreen';
import { DashboardModule } from '@/components/DashboardModule';
import { SettingsModule } from '@/components/SettingsModule';
import { SpreadsheetSyncPanel } from '@/components/SpreadsheetSyncPanel';
import { StudentsModule } from '@/components/StudentsModule';
import { TPModule } from '@/components/TPModule';
import { SubjectGradingModule } from '@/components/SubjectGradingModule';
import { KokurikulerModule } from '@/components/KokurikulerModule';
import { EkskulAttendanceModule } from '@/components/EkskulAttendanceModule';
import { LegerChartModule } from '@/components/LegerChartModule';
import { PrintCenterModule } from '@/components/PrintCenterModule';
import { ClassPromotionModule } from '@/components/ClassPromotionModule';
import { getAvailableTahunAjaran } from '@/lib/studentUtils';
import { getAllowedKelasForUser } from '@/lib/dbMerge';
import {
  LayoutDashboard,
  Settings,
  Users,
  ListChecks,
  FileSpreadsheet,
  Award,
  CalendarCheck,
  Table2,
  Printer,
  CheckCircle2,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  LogOut,
  CloudUpload,
  GraduationCap,
  RefreshCw,
  Save,
} from 'lucide-react';

interface NavItem {
  id: string;
  label: string;
  group: 'Utama' | 'Data Master' | 'Input Penilaian' | 'Laporan & Cetak';
  icon: React.ComponentType<{ className?: string }>;
  roles: ('admin' | 'wali_kelas' | 'guru_mapel')[];
}

export default function HomePage() {
  const {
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
    logout,
    saveAndSyncNow,
    syncLatestData,
  } = useApp();

  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const HOMEROOM_ONLY_TABS = new Set([
    'siswa',
    'kenaikan-kelas',
    'kokurikuler',
    'kehadiran-ekskul',
    'cetak',
  ]);
  const isHomeroomLocked =
    currentUser?.role === 'wali_kelas' &&
    Boolean(currentUser.kelasId) &&
    HOMEROOM_ONLY_TABS.has(activeTab);

  const allowedKelasList = getAllowedKelasForUser(
    db.kelasList,
    currentUser,
    isHomeroomLocked ? 'homeroom' : 'teaching'
  );

  // Pastikan kelas terpilih selalu sesuai dengan izin akses akun & tab aktif
  useEffect(() => {
    if (!currentUser || allowedKelasList.length === 0) return;
    if (isHomeroomLocked && currentUser.kelasId) {
      if (selectedKelasId !== currentUser.kelasId) {
        setSelectedKelasId(currentUser.kelasId);
      }
    } else if (!allowedKelasList.some((k) => k.id === selectedKelasId)) {
      if (currentUser.role === 'wali_kelas' && currentUser.kelasId) {
        setSelectedKelasId(currentUser.kelasId);
      } else {
        setSelectedKelasId(allowedKelasList[0].id);
      }
    }
  }, [
    currentUser,
    allowedKelasList,
    selectedKelasId,
    setSelectedKelasId,
    isHomeroomLocked,
  ]);

  // Tarik nilai terbaru otomatis saat membuka tab laporan / cetak / input nilai / dashboard
  useEffect(() => {
    if (!currentUser) return;
    if (['cetak', 'leger', 'dashboard', 'nilai-mapel'].includes(activeTab)) {
      syncLatestData({ silent: true });
    }
  }, [activeTab, currentUser, syncLatestData]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#f4f6f8] text-slate-700 gap-2.5">
        <Loader2 className="w-6 h-6 animate-spin text-[#1e3a5f]" />
        <p className="text-xs font-medium">Memuat data aplikasi e-Rapor...</p>
      </div>
    );
  }

  // Require authentication before accessing any module
  if (!currentUser) {
    return <LoginScreen />;
  }

  const navItems: NavItem[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      group: 'Utama',
      icon: LayoutDashboard,
      roles: ['admin', 'wali_kelas', 'guru_mapel'],
    },
    {
      id: 'pengaturan',
      label: 'Manajemen Data',
      group: 'Data Master',
      icon: Settings,
      roles: ['admin'],
    },
    {
      id: 'spreadsheet',
      label: 'Google Spreadsheet',
      group: 'Data Master',
      icon: CloudUpload,
      roles: ['admin'],
    },
    {
      id: 'siswa',
      label: 'Data Peserta Didik',
      group: 'Data Master',
      icon: Users,
      roles: ['admin', 'wali_kelas'],
    },
    {
      id: 'kenaikan-kelas',
      label: 'Kenaikan & Arsip Kelas',
      group: 'Data Master',
      icon: GraduationCap,
      roles: ['admin', 'wali_kelas'],
    },
    {
      id: 'tp',
      label: 'Tujuan Pembelajaran (TP)',
      group: 'Data Master',
      icon: ListChecks,
      roles: ['admin', 'wali_kelas', 'guru_mapel'],
    },
    {
      id: 'nilai-mapel',
      label: 'Input Nilai',
      group: 'Input Penilaian',
      icon: FileSpreadsheet,
      roles: ['admin', 'wali_kelas', 'guru_mapel'],
    },
    {
      id: 'kokurikuler',
      label: 'Nilai Kokurikuler',
      group: 'Input Penilaian',
      icon: Award,
      roles: ['admin', 'wali_kelas'],
    },
    {
      id: 'kehadiran-ekskul',
      label: 'Ekstrakurikuler',
      group: 'Input Penilaian',
      icon: CalendarCheck,
      roles: ['admin', 'wali_kelas'],
    },
    {
      id: 'leger',
      label: 'Leger & Rekap Nilai',
      group: 'Laporan & Cetak',
      icon: Table2,
      roles: ['admin', 'wali_kelas', 'guru_mapel'],
    },
    {
      id: 'cetak',
      label: 'Cetak Rapor',
      group: 'Laporan & Cetak',
      icon: Printer,
      roles: ['admin', 'wali_kelas'],
    },
  ];

  const visibleNavItems = navItems.filter((item) => item.roles.includes(currentUser.role));

  // If the current activeTab is not permitted for the newly logged-in user, fallback to 'dashboard'
  const effectiveTab = visibleNavItems.some((i) => i.id === activeTab)
    ? activeTab
    : 'dashboard';

  const groups: NavItem['group'][] = [
    'Utama',
    'Data Master',
    'Input Penilaian',
    'Laporan & Cetak',
  ];

  const currentNav = navItems.find((i) => i.id === effectiveTab) || navItems[0];
  const currentKelas = db.kelasList.find((k) => k.id === selectedKelasId);
  const homeroomKelas =
    currentUser.role === 'wali_kelas' && currentUser.kelasId
      ? db.kelasList.find((k) => k.id === currentUser.kelasId)
      : currentKelas;

  return (
    <div className="min-h-screen flex bg-[#f4f6f8] text-slate-800 print:block print:min-h-0 print:bg-white">
      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar (Slidebar) */}
      <aside
        className={`no-print fixed lg:static inset-y-0 left-0 z-50 flex flex-col bg-[#1b2a41] text-slate-200 border-r border-[#131f31] transition-all duration-200 ${
          sidebarCollapsed ? 'w-[68px]' : 'w-64'
        } ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Top School Identity in Sidebar */}
        <div className="h-14 px-3.5 flex items-center justify-between border-b border-white/10 bg-[#152235]">
          {!sidebarCollapsed ? (
            <div className="flex items-center gap-2.5 overflow-hidden">
              {db.school.logoSekolah ? (
                <img
                  src={db.school.logoSekolah}
                  alt="Logo"
                  className="w-8 h-8 rounded bg-white object-contain p-0.5 shrink-0 border border-white/15"
                />
              ) : (
                <div className="w-8 h-8 rounded bg-[#2b4c7e] flex items-center justify-center text-white shrink-0 font-bold text-xs border border-white/15">
                  ER
                </div>
              )}
              <div className="truncate">
                <div className="text-xs font-bold text-white tracking-wide leading-tight truncate">
                  {db.school.appTitle || 'e-RAPOR'}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {db.school.namaSekolah || db.school.appSubtitle || 'Kurikulum Merdeka'}
                </div>
              </div>
            </div>
          ) : db.school.logoSekolah ? (
            <img
              src={db.school.logoSekolah}
              alt="Logo"
              className="w-8 h-8 mx-auto rounded bg-white object-contain p-0.5 border border-white/15"
            />
          ) : (
            <div className="w-8 h-8 mx-auto rounded bg-[#2b4c7e] flex items-center justify-center text-white font-bold text-xs border border-white/15">
              ER
            </div>
          )}

          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="hidden lg:flex p-1.5 rounded text-slate-400 hover:text-white hover:bg-white/10"
            title={sidebarCollapsed ? 'Perlebar Menu' : 'Kecilkan Menu'}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>

          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links Grouped Cleanly */}
        <div className="flex-1 overflow-y-auto py-3 px-2.5 space-y-4">
          {groups.map((grp) => {
            const items = visibleNavItems.filter((i) => i.group === grp);
            if (items.length === 0) return null;
            return (
              <div key={grp}>
                {!sidebarCollapsed && (
                  <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {grp}
                  </div>
                )}
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active = effectiveTab === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          setActiveTab(item.id);
                          setMobileMenuOpen(false);
                        }}
                        title={sidebarCollapsed ? item.label : undefined}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-xs font-medium transition-colors ${
                          active
                            ? 'bg-[#2b579a] text-white font-semibold'
                            : 'text-slate-300 hover:bg-white/10 hover:text-white'
                        } ${sidebarCollapsed ? 'justify-center' : ''}`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Active User Info & Logout Button */}
        <div className="p-3 border-t border-white/10 bg-[#152235] text-xs">
          {!sidebarCollapsed ? (
            <div className="space-y-2.5">
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-0.5">
                  <span>Login Sebagai:</span>
                  <span className="px-1.5 py-0.5 rounded bg-white/10 text-slate-200 text-[10px] font-semibold">
                    {currentUser.role === 'admin'
                      ? 'Administrator'
                      : currentUser.role === 'wali_kelas'
                      ? `Wali Kelas ${homeroomKelas?.nama || ''}`
                      : 'Guru Mapel'}
                  </span>
                </div>
                <div className="font-bold text-white truncate">{currentUser.name}</div>
                <div className="text-[11px] text-slate-400 truncate">
                  NIP: {currentUser.nip || '-'}
                </div>
              </div>

              <button
                onClick={logout}
                className="w-full py-1.5 px-2.5 rounded bg-rose-600/90 hover:bg-rose-600 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar / Ganti Akun</span>
              </button>
            </div>
          ) : (
            <button
              onClick={logout}
              className="w-8 h-8 mx-auto rounded bg-rose-600/90 hover:bg-rose-600 flex items-center justify-center text-white"
              title={`Keluar (${currentUser.name})`}
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </aside>

      {/* Right Workspace Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Operational Bar */}
        <header className="no-print h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-sm font-bold text-slate-800 leading-tight">
                {currentNav.label}
              </h1>
              <p className="text-[11px] text-slate-500 hidden sm:block">
                {db.school.namaSekolah} • Kelas {currentKelas?.nama} (Fase {currentKelas?.fase})
              </p>
            </div>
          </div>

          {/* Period & Class Selectors */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Kelas Selector: Locked only on homeroom-specific tabs for Wali Kelas, open for Input Nilai / TP / Leger */}
            <div className="flex items-center border border-slate-300 rounded bg-white px-2 py-1">
              <span className="text-slate-500 mr-1.5">Kelas:</span>
              {isHomeroomLocked ? (
                <span
                  className="font-bold text-slate-800"
                  title="Terkunci ke kelas perwalian Anda pada menu ini"
                >
                  {currentKelas?.nama} (Fase {currentKelas?.fase})
                </span>
              ) : (
                <select
                  value={selectedKelasId}
                  onChange={(e) => setSelectedKelasId(e.target.value)}
                  className="font-semibold text-slate-800 bg-transparent outline-none cursor-pointer"
                >
                  {allowedKelasList.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nama} (Fase {k.fase})
                      {currentUser.role === 'wali_kelas' && currentUser.kelasId === k.id
                        ? ' ★ Kelas Wali'
                        : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex items-center border border-slate-300 rounded bg-white px-2 py-1">
              <span className="text-slate-500 mr-1.5">Semester:</span>
              <select
                value={selectedSemester}
                onChange={(e) => setSelectedSemester(e.target.value as any)}
                className="font-semibold text-slate-800 bg-transparent outline-none cursor-pointer"
              >
                <option value="1 (Satu)">1 (Satu)</option>
                <option value="2 (Dua)">2 (Dua)</option>
              </select>
            </div>

            <div className="flex items-center border border-slate-300 rounded bg-white px-2 py-1">
              <span className="text-slate-500 mr-1.5">Tahun:</span>
              <select
                value={selectedTahunAjaran}
                onChange={(e) => setSelectedTahunAjaran(e.target.value)}
                className="font-semibold text-slate-800 bg-transparent outline-none cursor-pointer"
              >
                {getAvailableTahunAjaran(db.school).map((ta) => (
                  <option key={ta} value={ta}>
                    {ta}
                  </option>
                ))}
              </select>
            </div>

            {hasPendingSync && db.spreadsheetConfig?.webAppUrl && (
              <button
                onClick={() => {
                  saveAndSyncNow();
                }}
                disabled={syncingSheets}
                title="Kirim semua perubahan yang baru diinput ke Google Spreadsheet sekarang"
                className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-[11px] font-bold transition active:scale-95 cursor-pointer shadow-xs"
              >
                {syncingSheets ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{syncingSheets ? 'Menyinkronkan...' : 'Simpan & Sinkronkan'}</span>
              </button>
            )}

            <button
              onClick={() => {
                syncLatestData();
              }}
              disabled={syncingSheets || saving}
              title="Klik untuk memuat nilai dan data terbaru dari server / Google Spreadsheet"
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold transition active:scale-95 cursor-pointer shadow-xs"
            >
              {saving || syncingSheets ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2b579a]" />
                  <span>{syncingSheets ? 'Menyinkronkan...' : 'Menyimpan...'}</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{lastSaved ? `${lastSaved}` : 'Segarkan Data'}</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Bar Pengingat Simpan & Sinkronkan (Opsi 2: Simpan Manual + Auto-Sync Cadangan 30 detik) */}
        {hasPendingSync && db.spreadsheetConfig?.webAppUrl && (
          <div className="print:hidden bg-amber-50 border-b border-amber-200 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
              <span>
                <strong>Perubahan belum dikirim ke Spreadsheet</strong> (sudah tersimpan aman di browser; cadangan otomatis berjalan setelah 30 detik jeda).
              </span>
            </div>
            <button
              type="button"
              onClick={() => saveAndSyncNow()}
              disabled={syncingSheets}
              className="px-3 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              {syncingSheets ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{syncingSheets ? 'Menyinkronkan...' : 'Simpan & Sinkronkan Sekarang'}</span>
            </button>
          </div>
        )}

        {/* Main Content Workspace */}
        <main className="flex-1 p-4 md:p-5 overflow-x-hidden print:p-0 print:overflow-visible">
          {effectiveTab === 'dashboard' && <DashboardModule onNavigate={setActiveTab} />}
          {effectiveTab === 'pengaturan' && <SettingsModule />}
          {effectiveTab === 'spreadsheet' && <SpreadsheetSyncPanel />}
          {effectiveTab === 'siswa' && <StudentsModule />}
          {effectiveTab === 'kenaikan-kelas' && <ClassPromotionModule />}
          {effectiveTab === 'tp' && <TPModule />}
          {effectiveTab === 'nilai-mapel' && <SubjectGradingModule />}
          {effectiveTab === 'kokurikuler' && <KokurikulerModule />}
          {effectiveTab === 'kehadiran-ekskul' && <EkskulAttendanceModule />}
          {effectiveTab === 'leger' && <LegerChartModule />}
          {effectiveTab === 'cetak' && <PrintCenterModule />}
        </main>
      </div>
    </div>
  );
}
