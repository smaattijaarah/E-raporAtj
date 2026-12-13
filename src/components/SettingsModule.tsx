'use client';

import React, { useState } from 'react';
import { useApp } from '@/context/AppContext';
import {
  School,
  BookOpen,
  Award,
  Users,
  Plus,
  Trash2,
  Sliders,
  RotateCcw,
  FileSpreadsheet,
  Sparkles,
  Edit3,
  ArrowRightLeft,
} from 'lucide-react';
import { Kelas, KKTPRange, MataPelajaran, ScoreColumnConfig, User } from '@/lib/types';
import { getAvailableTahunAjaran } from '@/lib/studentUtils';
import { SpreadsheetSyncPanel } from '@/components/SpreadsheetSyncPanel';

export function SettingsModule() {
  const {
    db,
    updateDb,
    resetDb,
    selectedTahunAjaran,
    setSelectedTahunAjaran,
    selectedSemester,
    setSelectedSemester,
    pushToGoogleSheets,
  } = useApp();
  const [subTab, setSubTab] = useState<
    'sekolah' | 'mapel' | 'komponen' | 'kktp' | 'kelas-user' | 'spreadsheet'
  >('sekolah');

  const allTahunOptions = Array.from(
    new Set([
      ...getAvailableTahunAjaran(db.school),
      ...db.nilaiMapel.map((n) => n.tahunAjaran),
      ...db.nilaiKokurikuler.map((n) => n.tahunAjaran),
      ...db.nilaiEkskul.map((n) => n.tahunAjaran),
      ...db.kehadiranCatatan.map((n) => n.tahunAjaran),
      ...db.kokurikulerConfigs.map((n) => n.tahunAjaran),
    ])
  )
    .filter(Boolean)
    .sort();

  const [migFromTahun, setMigFromTahun] = useState<string>(
    allTahunOptions.find((t) => t !== selectedTahunAjaran) || selectedTahunAjaran || '2024/2025'
  );
  const [migFromSem, setMigFromSem] = useState<'1 (Satu)' | '2 (Dua)'>(
    selectedSemester || '1 (Satu)'
  );
  const [migToTahun, setMigToTahun] = useState<string>(
    selectedTahunAjaran || db.school.tahunAjaranAktif || '2025/2026'
  );
  const [migToSem, setMigToSem] = useState<'1 (Satu)' | '2 (Dua)'>(
    selectedSemester || '1 (Satu)'
  );
  const [migKelasId, setMigKelasId] = useState<string>('ALL');
  const [migStatus, setMigStatus] = useState<string>('');
  const [schoolSaveStatus, setSchoolSaveStatus] = useState<string>('');
  const [savingSchoolNow, setSavingSchoolNow] = useState(false);
  const [newMapel, setNewMapel] = useState({
    kode: '',
    nama: '',
    kelompok: 'Wajib' as 'Wajib' | 'Pilihan' | 'Mulok',
  });
  const [newScoreCol, setNewScoreCol] = useState({
    kode: '',
    nama: '',
    kategori: 'harian' as 'harian' | 'praktik' | 'asts' | 'asas' | 'lainnya',
  });
  const [newKelas, setNewKelas] = useState({
    nama: '',
    tingkat: 5,
    fase: 'C' as 'A' | 'B' | 'C' | 'D' | 'E' | 'F',
    waliKelasNama: '',
    waliKelasNip: '',
  });
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [newUser, setNewUser] = useState<{
    name: string;
    username: string;
    password: string;
    nip: string;
    role: 'admin' | 'wali_kelas' | 'guru_mapel';
    kelasId: string;
    kelasIds: string[];
    mapelIds: string[];
  }>({
    name: '',
    username: '',
    password: '123',
    nip: '',
    role: 'guru_mapel',
    kelasId: 'kls_5',
    kelasIds: [],
    mapelIds: ['mp_paibp'],
  });

  const activeJenjangMapels = db.mapelList
    .filter((m) => m.aktif && (!m.jenjang?.length || m.jenjang.includes(db.school.jenjang)))
    .sort((a, b) => a.urutan - b.urutan);

  const toggleIdInArray = (arr: string[] | undefined, id: string): string[] => {
    const list = arr || [];
    return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
  };

  const handleSchoolChange = (field: string, value: string) => {
    updateDb((prev) => ({
      ...prev,
      school: {
        ...prev.school,
        [field]: value,
      },
    }));
  };

  const handleAddMapel = () => {
    if (!newMapel.kode.trim() || !newMapel.nama.trim()) return;
    const item: MataPelajaran = {
      id: `mp_${Date.now()}`,
      urutan: db.mapelList.length + 1,
      kode: newMapel.kode.trim().toUpperCase(),
      nama: newMapel.nama.trim(),
      kelompok: newMapel.kelompok,
      jenjang: ['SD', 'SMP', 'SMA'],
      aktif: true,
    };
    updateDb((prev) => ({
      ...prev,
      mapelList: [...prev.mapelList, item],
    }));
    setNewMapel({ kode: '', nama: '', kelompok: 'Wajib' });
  };

  const handleUpdateMapel = (id: string, patch: Partial<MataPelajaran>) => {
    updateDb((prev) => ({
      ...prev,
      mapelList: prev.mapelList.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
  };

  const handleDeleteMapel = (id: string) => {
    updateDb((prev) => ({
      ...prev,
      mapelList: prev.mapelList.filter((m) => m.id !== id),
    }));
  };

  const handleAddScoreColumn = () => {
    if (!newScoreCol.kode.trim() || !newScoreCol.nama.trim()) return;
    const col: ScoreColumnConfig = {
      id: `col_${Date.now()}`,
      kode: newScoreCol.kode.trim().toUpperCase(),
      nama: newScoreCol.nama.trim(),
      kategori: newScoreCol.kategori,
      aktif: true,
    };
    updateDb((prev) => ({
      ...prev,
      scoreColumns: [...prev.scoreColumns, col],
    }));
    setNewScoreCol({ kode: '', nama: '', kategori: 'harian' });
  };

  const handleUpdateScoreCol = (id: string, patch: Partial<ScoreColumnConfig>) => {
    updateDb((prev) => ({
      ...prev,
      scoreColumns: prev.scoreColumns.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const handleDeleteScoreCol = (id: string) => {
    updateDb((prev) => ({
      ...prev,
      scoreColumns: prev.scoreColumns.filter((c) => c.id !== id),
    }));
  };

  const handleUpdateKKTP = (id: string, patch: Partial<KKTPRange>) => {
    updateDb((prev) => ({
      ...prev,
      kktpList: prev.kktpList.map((k) => (k.id === id ? { ...k, ...patch } : k)),
    }));
  };

  const handleAddKelas = () => {
    if (!newKelas.nama.trim()) return;
    const kls: Kelas = {
      id: `kls_${Date.now()}`,
      nama: newKelas.nama.trim(),
      tingkat: Number(newKelas.tingkat) || 1,
      fase: newKelas.fase,
      waliKelasNama: newKelas.waliKelasNama.trim() || 'Nama Wali Kelas, S.Pd.',
      waliKelasNip: newKelas.waliKelasNip.trim() || '-',
    };
    updateDb((prev) => ({
      ...prev,
      kelasList: [...prev.kelasList, kls],
    }));
    setNewKelas({ nama: '', tingkat: 5, fase: 'C', waliKelasNama: '', waliKelasNip: '' });
  };

  const handleAddUser = () => {
    if (!newUser.name.trim() || !newUser.username.trim()) return;
    const u: User = {
      id: `u_${Date.now()}`,
      name: newUser.name.trim(),
      username: newUser.username.trim(),
      password: newUser.password || '123',
      nip: newUser.nip.trim(),
      role: newUser.role,
      kelasId: newUser.role === 'wali_kelas' ? newUser.kelasId : undefined,
      kelasIds:
        (newUser.role === 'guru_mapel' || newUser.role === 'wali_kelas') &&
        newUser.kelasIds.length > 0
          ? newUser.kelasIds
          : undefined,
      mapelIds:
        newUser.role === 'guru_mapel' || newUser.role === 'wali_kelas'
          ? newUser.mapelIds.length > 0
            ? newUser.mapelIds
            : undefined
          : undefined,
    };
    updateDb((prev) => ({
      ...prev,
      users: [...prev.users, u],
    }));
    setNewUser({
      name: '',
      username: '',
      password: '123',
      nip: '',
      role: 'guru_mapel',
      kelasId: db.kelasList[0]?.id || 'kls_5',
      kelasIds: [],
      mapelIds: activeJenjangMapels[0]?.id ? [activeJenjangMapels[0].id] : [],
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setSubTab('sekolah')}
            className={`px-3.5 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition ${
              subTab === 'sekolah'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <School className="w-4 h-4" />
            Identitas Sekolah
          </button>
          <button
            onClick={() => setSubTab('mapel')}
            className={`px-3.5 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition ${
              subTab === 'mapel'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Mata Pelajaran
          </button>
          <button
            onClick={() => setSubTab('komponen')}
            className={`px-3.5 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition ${
              subTab === 'komponen'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Sliders className="w-4 h-4" />
            Kategori Nilai
          </button>
          <button
            onClick={() => setSubTab('kktp')}
            className={`px-3.5 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition ${
              subTab === 'kktp'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Award className="w-4 h-4" />
            Rentang Predikat KKTP
          </button>
          <button
            onClick={() => setSubTab('kelas-user')}
            className={`px-3.5 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition ${
              subTab === 'kelas-user'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Users className="w-4 h-4" />
            Manajemen Kelas & Pengguna
          </button>
          <button
            onClick={() => setSubTab('spreadsheet')}
            className={`px-3.5 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition ${
              subTab === 'spreadsheet'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            Integrasi Google Spreadsheet
          </button>
        </div>

        <button
          onClick={() => {
            if (
              confirm(
                'Bersihkan dan reset data aplikasi ke kondisi awal yang kosong (hanya menyisakan akun Admin)?'
              )
            ) {
              resetDb();
            }
          }}
          className="px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Data
        </button>
      </div>

      {/* TAB 1: IDENTITAS SEKOLAH */}
      {subTab === 'sekolah' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
          <h2 className="text-lg font-bold text-slate-800 mb-4">
            Identitas Sekolah
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Judul Aplikasi
                </label>
                <input
                  type="text"
                  placeholder="Mis: e-RAPOR ATJ"
                  value={db.school.appTitle ?? 'e-RAPOR ATJ'}
                  onChange={(e) => handleSchoolChange('appTitle', e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-bold text-[#1b2a41] focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Subjudul
                </label>
                <input
                  type="text"
                  placeholder="Mis: Sistem Informasi Penilaian & Rapor Kurikulum Merdeka"
                  value={
                    db.school.appSubtitle ??
                    'Sistem Informasi Penilaian & Rapor Kurikulum Merdeka'
                  }
                  onChange={(e) => handleSchoolChange('appSubtitle', e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Jenjang Pendidikan
              </label>
              <select
                value={db.school.jenjang}
                onChange={(e) => handleSchoolChange('jenjang', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
              >
                <option value="SD">SD / MI (Sekolah Dasar)</option>
                <option value="SMP">SMP / MTs (Sekolah Menengah Pertama)</option>
                <option value="SMA">SMA / SMK / MA (Sekolah Menengah Atas)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Nama Sekolah
              </label>
              <input
                type="text"
                value={db.school.namaSekolah}
                onChange={(e) => handleSchoolChange('namaSekolah', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">NPSN</label>
              <input
                type="text"
                value={db.school.npsn}
                onChange={(e) => handleSchoolChange('npsn', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                NSS
              </label>
              <input
                type="text"
                value={db.school.nisNssNds}
                onChange={(e) => handleSchoolChange('nisNssNds', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Alamat Sekolah
              </label>
              <input
                type="text"
                value={db.school.alamat}
                onChange={(e) => handleSchoolChange('alamat', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Kode Pos</label>
              <input
                type="text"
                value={db.school.kodePos}
                onChange={(e) => handleSchoolChange('kodePos', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Nomor Telepon
              </label>
              <input
                type="text"
                value={db.school.telepon}
                onChange={(e) => handleSchoolChange('telepon', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Kelurahan / Desa
              </label>
              <input
                type="text"
                value={db.school.kelurahan}
                onChange={(e) => handleSchoolChange('kelurahan', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Kecamatan</label>
              <input
                type="text"
                value={db.school.kecamatan}
                onChange={(e) => handleSchoolChange('kecamatan', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Kota / Kabupaten
              </label>
              <input
                type="text"
                value={db.school.kabupaten}
                onChange={(e) => handleSchoolChange('kabupaten', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Provinsi</label>
              <input
                type="text"
                value={db.school.provinsi}
                onChange={(e) => handleSchoolChange('provinsi', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Website</label>
              <input
                type="text"
                value={db.school.website}
                onChange={(e) => handleSchoolChange('website', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">E-mail</label>
              <input
                type="text"
                value={db.school.email}
                onChange={(e) => handleSchoolChange('email', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Nama Dinas</label>
              <input
                type="text"
                value={db.school.dinas}
                onChange={(e) => handleSchoolChange('dinas', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Nama Kepala Sekolah
              </label>
              <input
                type="text"
                value={db.school.kepalaSekolah}
                onChange={(e) => handleSchoolChange('kepalaSekolah', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                NIP / NIY / NUKS Kepala Sekolah
              </label>
              <input
                type="text"
                value={db.school.nipKepalaSekolah}
                onChange={(e) => handleSchoolChange('nipKepalaSekolah', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Tanggal Diterima / Masuk Sekolah
              </label>
              <input
                type="date"
                value={db.school.tanggalMasuk}
                onChange={(e) => handleSchoolChange('tanggalMasuk', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Tanggal Pembagian Rapor
              </label>
              <input
                type="date"
                value={db.school.tanggalRapor}
                onChange={(e) => handleSchoolChange('tanggalRapor', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Tahun Pelajaran Aktif (Default)
              </label>
              <select
                value={db.school.tahunAjaranAktif || '2025/2026'}
                onChange={(e) => {
                  handleSchoolChange('tahunAjaranAktif', e.target.value);
                  setSelectedTahunAjaran(e.target.value);
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
              >
                {getAvailableTahunAjaran(db.school).map((ta) => (
                  <option key={ta} value={ta}>
                    {ta}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Semester Aktif (Default)
              </label>
              <select
                value={db.school.semesterAktif || '1 (Satu)'}
                onChange={(e) => {
                  const sem = e.target.value as '1 (Satu)' | '2 (Dua)';
                  handleSchoolChange('semesterAktif', sem);
                  setSelectedSemester(sem);
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
              >
                <option value="1 (Satu)">1 (Satu)</option>
                <option value="2 (Dua)">2 (Dua)</option>
              </select>
            </div>
            {(() => {
              const matchPeriod = (item: {
                kelasId: string;
                tahunAjaran: string;
                semester: string;
              }) =>
                item.tahunAjaran === migFromTahun &&
                item.semester === migFromSem &&
                (migKelasId === 'ALL' || item.kelasId === migKelasId);

              const cntMapel = db.nilaiMapel.filter(matchPeriod).length;
              const cntKoku = db.nilaiKokurikuler.filter(matchPeriod).length;
              const cntEkskul = db.nilaiEkskul.filter(matchPeriod).length;
              const cntKehadiran = db.kehadiranCatatan.filter(matchPeriod).length;
              const cntKokuCfg = db.kokurikulerConfigs.filter(matchPeriod).length;
              const totalMatch = cntMapel + cntKoku + cntEkskul + cntKehadiran + cntKokuCfg;
              const samePeriod = migFromTahun === migToTahun && migFromSem === migToSem;

              const handleMigratePeriod = () => {
                if (samePeriod || totalMatch === 0) return;
                const kelasLabel =
                  migKelasId === 'ALL'
                    ? 'SEMUA KELAS'
                    : db.kelasList.find((k) => k.id === migKelasId)?.nama || migKelasId;
                if (
                  !confirm(
                    `Pindahkan ${totalMatch} data penilaian (${kelasLabel}) dari Tahun ${migFromTahun} Semester ${migFromSem} ke Tahun ${migToTahun} Semester ${migToSem}?\n\nRincian:\n• Nilai Mapel: ${cntMapel}\n• Kokurikuler: ${cntKoku + cntKokuCfg}\n• Ekstrakurikuler: ${cntEkskul}\n• Kehadiran & Catatan: ${cntKehadiran}\n\nData di periode asal akan dipindahkan ke periode tujuan.`
                  )
                ) {
                  return;
                }

                const migrateCollection = <
                  T extends { kelasId: string; tahunAjaran: string; semester: string },
                >(
                  list: T[],
                  getKey: (item: T) => string,
                  mergeItems: (existing: T, moved: T) => T
                ): T[] => {
                  const toMove = list.filter(matchPeriod);
                  const remaining = list.filter((item) => !matchPeriod(item));
                  for (const item of toMove) {
                    const moved = {
                      ...item,
                      tahunAjaran: migToTahun,
                      semester: migToSem,
                    };
                    const movedKey = getKey(moved);
                    const idx = remaining.findIndex((r) => getKey(r) === movedKey);
                    if (idx >= 0) {
                      remaining[idx] = mergeItems(remaining[idx], moved);
                    } else {
                      remaining.push(moved);
                    }
                  }
                  return remaining;
                };

                updateDb((prev) => ({
                  ...prev,
                  nilaiMapel: migrateCollection(
                    prev.nilaiMapel,
                    (n) => `${n.siswaId}__${n.mapelId}__${n.kelasId}__${n.tahunAjaran}__${n.semester}`,
                    (existing, moved) => ({
                      ...existing,
                      ...moved,
                      nilaiTP: { ...existing.nilaiTP, ...moved.nilaiTP },
                      nilaiKomponen: { ...existing.nilaiKomponen, ...moved.nilaiKomponen },
                    })
                  ),
                  nilaiKokurikuler: migrateCollection(
                    prev.nilaiKokurikuler,
                    (n) => `${n.siswaId}__${n.kelasId}__${n.tahunAjaran}__${n.semester}`,
                    (existing, moved) => ({
                      ...existing,
                      ...moved,
                      nilaiSubdimensi: { ...existing.nilaiSubdimensi, ...moved.nilaiSubdimensi },
                    })
                  ),
                  nilaiEkskul: migrateCollection(
                    prev.nilaiEkskul,
                    (n) => `${n.siswaId}__${n.kelasId}__${n.tahunAjaran}__${n.semester}`,
                    (existing, moved) => ({
                      ...existing,
                      ...moved,
                      nilaiEkskul: { ...existing.nilaiEkskul, ...moved.nilaiEkskul },
                      ekskulDiikuti: { ...existing.ekskulDiikuti, ...moved.ekskulDiikuti },
                    })
                  ),
                  kehadiranCatatan: migrateCollection(
                    prev.kehadiranCatatan,
                    (n) => `${n.siswaId}__${n.kelasId}__${n.tahunAjaran}__${n.semester}`,
                    (existing, moved) => ({ ...existing, ...moved })
                  ),
                  kokurikulerConfigs: migrateCollection(
                    prev.kokurikulerConfigs,
                    (n) => `${n.kelasId}__${n.tahunAjaran}__${n.semester}`,
                    (existing, moved) => ({ ...existing, ...moved })
                  ),
                }));

                setSelectedTahunAjaran(migToTahun);
                setSelectedSemester(migToSem);
                setMigStatus(
                  `Berhasil memindahkan ${totalMatch} data ke Tahun ${migToTahun} (${migToSem}).`
                );

                if (db.spreadsheetConfig?.autoSync && db.spreadsheetConfig?.webAppUrl) {
                  setTimeout(() => {
                    pushToGoogleSheets();
                  }, 450);
                }
              };

              return (
                <div className="md:col-span-3 p-4 rounded-xl bg-amber-50/80 border border-amber-200 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <ArrowRightLeft className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-bold text-amber-950">
                        Perbaiki / Pindahkan Tahun Ajaran &amp; Semester Data Nilai
                      </h4>
                      <p className="text-xs text-amber-800 mt-0.5">
                        Gunakan fitur ini jika Anda atau guru terlanjur menginput nilai di Tahun Ajaran / Semester yang salah. Mengubah kolom Tahun Ajaran langsung di Google Spreadsheet tidak mengubah data aplikasi — gunakan alat ini agar aplikasi &amp; Spreadsheet ikut berpindah dengan rapi.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
                    <div>
                      <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                        Dari Tahun Ajaran
                      </label>
                      <select
                        value={migFromTahun}
                        onChange={(e) => {
                          setMigFromTahun(e.target.value);
                          setMigStatus('');
                        }}
                        className="w-full px-2.5 py-2 rounded-lg border border-amber-300 bg-white text-xs font-semibold"
                      >
                        {allTahunOptions.map((ta) => (
                          <option key={ta} value={ta}>
                            {ta}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                        Dari Semester
                      </label>
                      <select
                        value={migFromSem}
                        onChange={(e) => {
                          setMigFromSem(e.target.value as '1 (Satu)' | '2 (Dua)');
                          setMigStatus('');
                        }}
                        className="w-full px-2.5 py-2 rounded-lg border border-amber-300 bg-white text-xs font-semibold"
                      >
                        <option value="1 (Satu)">1 (Satu)</option>
                        <option value="2 (Dua)">2 (Dua)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                        Ke Tahun Ajaran
                      </label>
                      <select
                        value={migToTahun}
                        onChange={(e) => {
                          setMigToTahun(e.target.value);
                          setMigStatus('');
                        }}
                        className="w-full px-2.5 py-2 rounded-lg border border-amber-300 bg-white text-xs font-semibold"
                      >
                        {allTahunOptions.map((ta) => (
                          <option key={ta} value={ta}>
                            {ta}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                        Ke Semester
                      </label>
                      <select
                        value={migToSem}
                        onChange={(e) => {
                          setMigToSem(e.target.value as '1 (Satu)' | '2 (Dua)');
                          setMigStatus('');
                        }}
                        className="w-full px-2.5 py-2 rounded-lg border border-amber-300 bg-white text-xs font-semibold"
                      >
                        <option value="1 (Satu)">1 (Satu)</option>
                        <option value="2 (Dua)">2 (Dua)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                        Filter Kelas
                      </label>
                      <select
                        value={migKelasId}
                        onChange={(e) => {
                          setMigKelasId(e.target.value);
                          setMigStatus('');
                        }}
                        className="w-full px-2.5 py-2 rounded-lg border border-amber-300 bg-white text-xs font-semibold"
                      >
                        <option value="ALL">Semua Kelas</option>
                        {db.kelasList.map((k) => (
                          <option key={k.id} value={k.id}>
                            {k.nama}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="text-xs text-amber-900">
                      Ditemukan <strong>{totalMatch}</strong> data di periode asal (Mapel: {cntMapel}, Kokurikuler: {cntKoku + cntKokuCfg}, Ekskul: {cntEkskul}, Kehadiran: {cntKehadiran}).
                      {migStatus && (
                        <span className="ml-2 font-semibold text-emerald-700">{migStatus}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={samePeriod || totalMatch === 0}
                      onClick={handleMigratePeriod}
                      className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      Pindahkan Semua Data Periode Ini
                    </button>
                  </div>
                </div>
              );
            })()}
            <div className="md:col-span-3 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {db.school.logoSekolah ? (
                  <img
                    src={db.school.logoSekolah}
                    alt="Logo Sekolah"
                    className="w-14 h-14 rounded-lg border border-slate-300 object-contain p-1 bg-white"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-lg border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400 bg-slate-50">
                    Logo
                  </div>
                )}
                <div>
                  <div className="text-xs font-bold text-slate-700">
                    Logo Sekolah
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <label className="px-3.5 py-2 rounded-lg bg-[#2b579a] hover:bg-[#1f4277] text-white text-xs font-semibold cursor-pointer">
                  <span>Unggah Logo Sekolah</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        const rawUrl = reader.result as string;
                        const img = new Image();
                        img.onload = () => {
                          const maxDim = 240;
                          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
                          const w = Math.max(1, Math.round(img.width * scale));
                          const h = Math.max(1, Math.round(img.height * scale));
                          const canvas = document.createElement('canvas');
                          canvas.width = w;
                          canvas.height = h;
                          const ctx = canvas.getContext('2d');
                          if (ctx) {
                            ctx.drawImage(img, 0, 0, w, h);
                            const compressedPng = canvas.toDataURL('image/png');
                            const compressedWebp = canvas.toDataURL('image/webp', 0.8);
                            const chosen =
                              compressedWebp.startsWith('data:image/webp') &&
                              compressedWebp.length < compressedPng.length
                                ? compressedWebp
                                : compressedPng;
                            handleSchoolChange('logoSekolah', chosen);
                          } else {
                            handleSchoolChange('logoSekolah', rawUrl);
                          }
                        };
                        img.onerror = () => handleSchoolChange('logoSekolah', rawUrl);
                        img.src = rawUrl;
                      };
                      reader.readAsDataURL(file);
                    }}
                    className="hidden"
                  />
                </label>
                {db.school.logoSekolah && (
                  <button
                    type="button"
                    onClick={() => handleSchoolChange('logoSekolah', '')}
                    className="px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 text-xs font-semibold hover:bg-rose-100"
                  >
                    Hapus Logo
                  </button>
                )}
              </div>
            </div>
            <div className="md:col-span-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-500">
                {schoolSaveStatus ? (
                  <span className="font-semibold text-emerald-700">{schoolSaveStatus}</span>
                ) : (
                  <span>
                    Perubahan identitas sekolah (termasuk gelar kepala sekolah &amp; nomor telepon) tersimpan otomatis. Klik tombol di kanan untuk langsung mengirim ke Google Spreadsheet.
                  </span>
                )}
              </div>
              <button
                type="button"
                disabled={savingSchoolNow}
                onClick={async () => {
                  setSavingSchoolNow(true);
                  setSchoolSaveStatus('');
                  try {
                    if (db.spreadsheetConfig?.webAppUrl) {
                      const res = await pushToGoogleSheets();
                      setSchoolSaveStatus(
                        res.ok
                          ? 'Identitas sekolah berhasil disimpan & disinkronkan ke Spreadsheet!'
                          : `Tersimpan lokal (${res.message})`
                      );
                    } else {
                      setSchoolSaveStatus('Identitas sekolah tersimpan di aplikasi!');
                    }
                  } finally {
                    setSavingSchoolNow(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-bold transition"
              >
                {savingSchoolNow ? 'Menyimpan...' : 'Simpan & Sinkronkan Identitas Sekolah'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: KUSTOMISASI MATA PELAJARAN */}
      {subTab === 'mapel' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-800">
                Mata Pelajaran ({db.school.jenjang})
              </h2>
            
            </div>
            <div className="flex flex-wrap items-center gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
              <input
                type="text"
                placeholder="Kode Mapel"
                value={newMapel.kode}
                onChange={(e) => setNewMapel({ ...newMapel, kode: e.target.value })}
                className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
              <input
                type="text"
                placeholder="Mata Pelajaran"
                value={newMapel.nama}
                onChange={(e) => setNewMapel({ ...newMapel, nama: e.target.value })}
                className="w-52 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
              <select
                value={newMapel.kelompok}
                onChange={(e) =>
                  setNewMapel({
                    ...newMapel,
                    kelompok: e.target.value as 'Wajib' | 'Pilihan' | 'Mulok',
                  })
                }
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              >
                <option value="Wajib">Wajib</option>
                <option value="Pilihan">Pilihan</option>
                <option value="Mulok">Muatan Lokal</option>
              </select>
              <button
                onClick={handleAddMapel}
                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Mapel
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-xs uppercase">
                  <th className="p-2.5 border border-slate-200 w-16 text-center">Urutan</th>
                  <th className="p-2.5 border border-slate-200 w-24 text-left">Kode</th>
                  <th className="p-2.5 border border-slate-200 text-left">
                    Nama Mata Pelajaran (Tampil di Rapor)
                  </th>
                  <th className="p-2.5 border border-slate-200 w-36 text-left">Kelompok</th>
                  <th className="p-2.5 border border-slate-200 w-28 text-center">Tampil / Aktif</th>
                  <th className="p-2.5 border border-slate-200 w-16 text-center">Hapus</th>
                </tr>
              </thead>
              <tbody>
                {[...db.mapelList]
                  .sort((a, b) => a.urutan - b.urutan)
                  .map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="p-2 border border-slate-200 text-center">
                        <input
                          type="number"
                          value={m.urutan}
                          onChange={(e) =>
                            handleUpdateMapel(m.id, { urutan: Number(e.target.value) || 1 })
                          }
                          className="w-14 px-2 py-1 text-center rounded border border-slate-300 text-xs font-semibold"
                        />
                      </td>
                      <td className="p-2 border border-slate-200">
                        <input
                          type="text"
                          value={m.kode}
                          onChange={(e) =>
                            handleUpdateMapel(m.id, { kode: e.target.value.toUpperCase() })
                          }
                          className="w-20 px-2 py-1 rounded border border-slate-300 text-xs font-mono font-bold"
                        />
                      </td>
                      <td className="p-2 border border-slate-200 space-y-1.5">
                        <input
                          type="text"
                          value={m.nama}
                          onChange={(e) => handleUpdateMapel(m.id, { nama: e.target.value })}
                          className="w-full px-2.5 py-1 rounded border border-slate-300 text-sm font-medium"
                        />
                        {m.kelompok === 'Pilihan' && m.aktif && (
                          <div className="flex flex-wrap items-center gap-1 pt-0.5">
                            <span className="text-[10px] font-bold text-indigo-700 mr-1">
                              Cetak di Kelas:
                            </span>
                            {db.kelasList.map((k) => {
                              const kCfg = db.raporMapelPilihanConfig?.[k.id];
                              const checked =
                                !kCfg || kCfg[m.id] === undefined ? true : Boolean(kCfg[m.id]);
                              return (
                                <label
                                  key={k.id}
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold cursor-pointer inline-flex items-center gap-1 ${
                                    checked
                                      ? 'bg-indigo-50 text-indigo-800 border-indigo-300'
                                      : 'bg-slate-50 text-slate-400 border-slate-200 line-through'
                                  }`}
                                  title="Centang jika mapel pilihan ini dicetak di rapor kelas ini"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) =>
                                      updateDb((prev) => ({
                                        ...prev,
                                        raporMapelPilihanConfig: {
                                          ...(prev.raporMapelPilihanConfig || {}),
                                          [k.id]: {
                                            ...((prev.raporMapelPilihanConfig || {})[k.id] || {}),
                                            [m.id]: e.target.checked,
                                          },
                                        },
                                      }))
                                    }
                                    className="w-3 h-3 accent-indigo-600 cursor-pointer"
                                  />
                                  {k.nama}
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </td>
                      <td className="p-2 border border-slate-200">
                        <select
                          value={m.kelompok}
                          onChange={(e) =>
                            handleUpdateMapel(m.id, {
                              kelompok: e.target.value as 'Wajib' | 'Pilihan' | 'Mulok',
                            })
                          }
                          className="w-full px-2 py-1 rounded border border-slate-300 text-xs"
                        >
                          <option value="Wajib">Wajib</option>
                          <option value="Pilihan">Pilihan</option>
                          <option value="Mulok">Muatan Lokal</option>
                        </select>
                      </td>
                      <td className="p-2 border border-slate-200 text-center">
                        <input
                          type="checkbox"
                          checked={m.aktif}
                          onChange={(e) => handleUpdateMapel(m.id, { aktif: e.target.checked })}
                          className="w-4 h-4 accent-indigo-600 cursor-pointer"
                        />
                      </td>
                      <td className="p-2 border border-slate-200 text-center">
                        <button
                          onClick={() => handleDeleteMapel(m.id)}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded"
                          title="Hapus Mapel"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: KOMPONEN PENILAIAN FLEKSIBEL */}
      {subTab === 'komponen' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-800">
                Kategori Nilai
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
              <input
                type="text"
                placeholder="Kode Kolom"
                value={newScoreCol.kode}
                onChange={(e) => setNewScoreCol({ ...newScoreCol, kode: e.target.value })}
                className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
              <input
                type="text"
                placeholder="Nama Kolom"
                value={newScoreCol.nama}
                onChange={(e) => setNewScoreCol({ ...newScoreCol, nama: e.target.value })}
                className="w-48 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
              <select
                value={newScoreCol.kategori}
                onChange={(e) =>
                  setNewScoreCol({
                    ...newScoreCol,
                    kategori: e.target.value as any,
                  })
                }
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              >
                <option value="harian">Nilai Harian</option>
                <option value="praktik">Nilai Praktik</option>
                <option value="asts">ASTS</option>
                <option value="asas">ASAS</option>
                <option value="lainnya">Lainnya / Tugas</option>
              </select>
              <button
                onClick={handleAddScoreColumn}
                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Kolom Nilai
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-xs uppercase">
                  <th className="p-2.5 border border-slate-200 w-28 text-left">Kode Kolom</th>
                  <th className="p-2.5 border border-slate-200 text-left">Nama Komponen Nilai</th>
                  <th className="p-2.5 border border-slate-200 w-44 text-left">Kategori</th>
                  <th className="p-2.5 border border-slate-200 w-32 text-center">
                    Tampilkan Kolom
                  </th>
                  <th className="p-2.5 border border-slate-200 w-16 text-center">Hapus</th>
                </tr>
              </thead>
              <tbody>
                {db.scoreColumns.map((col) => (
                  <tr key={col.id} className="hover:bg-slate-50">
                    <td className="p-2 border border-slate-200">
                      <input
                        type="text"
                        value={col.kode}
                        onChange={(e) =>
                          handleUpdateScoreCol(col.id, { kode: e.target.value.toUpperCase() })
                        }
                        className="w-24 px-2 py-1 rounded border border-slate-300 text-xs font-mono font-bold"
                      />
                    </td>
                    <td className="p-2 border border-slate-200">
                      <input
                        type="text"
                        value={col.nama}
                        onChange={(e) => handleUpdateScoreCol(col.id, { nama: e.target.value })}
                        className="w-full px-2.5 py-1 rounded border border-slate-300 text-sm"
                      />
                    </td>
                    <td className="p-2 border border-slate-200">
                      <select
                        value={col.kategori}
                        onChange={(e) =>
                          handleUpdateScoreCol(col.id, { kategori: e.target.value as any })
                        }
                        className="w-full px-2 py-1 rounded border border-slate-300 text-xs"
                      >
                        <option value="harian">Nilai Harian</option>
                        <option value="praktik">Nilai Praktik</option>
                        <option value="asts">ASTS</option>
                        <option value="asas">ASAS</option>
                        <option value="lainnya">Lainnya / Tugas</option>
                      </select>
                    </td>
                    <td className="p-2 border border-slate-200 text-center">
                      <input
                        type="checkbox"
                        checked={col.aktif}
                        onChange={(e) => handleUpdateScoreCol(col.id, { aktif: e.target.checked })}
                        className="w-4 h-4 accent-indigo-600 cursor-pointer"
                      />
                    </td>
                    <td className="p-2 border border-slate-200 text-center">
                      <button
                        onClick={() => handleDeleteScoreCol(col.id)}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: RENTANG PREDIKAT KKTP */}
      {subTab === 'kktp' && (
        <div className="space-y-6">
          {/* KARTU PENGATURAN KATA SAPAAN & FORMAT NAMA SISWA DI DESKRIPSI RAPOR */}
          <div className="bg-gradient-to-r from-indigo-50 via-white to-blue-50 rounded-xl border-2 border-indigo-200 shadow-sm p-5">
            <div className="flex items-center gap-2 mb-2 text-indigo-900 font-bold text-base">
              <Sparkles className="w-5 h-5 text-indigo-600" />
              Kata Sapaan & Format Nama Siswa di Deskripsi Rapor
            </div>
            <p className="text-xs text-slate-600 mb-4 leading-relaxed">
              Atur kata sapaan yang akan otomatis disematkan di awal deskripsi capaian kompetensi nilai akademik dan kokurikuler siswa.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Kata Sapaan
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Ananda (default)"
                    value={db.school.sapaanDeskripsi ?? ''}
                    onChange={(e) => handleSchoolChange('sapaanDeskripsi', e.target.value)}
                    className="flex-1 px-3.5 py-2.5 rounded-lg border-2 border-indigo-200 bg-white text-sm font-semibold text-slate-800 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
                  />
                  {db.school.sapaanDeskripsi && (
                    <button
                      type="button"
                      onClick={() => handleSchoolChange('sapaanDeskripsi', '')}
                      className="px-3 py-2 text-xs font-semibold text-slate-500 hover:text-rose-600 bg-white border border-slate-200 rounded-lg"
                      title="Reset ke default Ananda"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
              <div className="p-3.5 rounded-lg bg-indigo-50/70 border border-indigo-100">
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 block mb-1">
                  Pratinjau Hasil Cetak Rapor:
                </span>
                <p className="text-xs text-slate-700 italic font-medium leading-relaxed">
                  &ldquo;{(db.school.sapaanDeskripsi?.trim() || 'Ananda')} Ahmad Fauzi menunjukkan penguasaan yang sangat baik dalam memahami konsep...&rdquo;
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-800">
              Kriteria Ketercapaian Tujuan Pembelajaran (KKTP)
            </h2>
            <p className="text-xs text-slate-500">
              Digunakan untuk menyusun kalimat otomatis Capaian Kompetensi Tertinggi dan Terendah di rapor.
            </p>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-xs uppercase">
                  <th className="p-2.5 border border-slate-200 text-left">Predikat</th>
                  <th className="p-2.5 border border-slate-200 text-left">
                    Awalan Kalimat Deskripsi Rapor
                  </th>
                  <th className="p-2.5 border border-slate-200 w-36 text-center">Nilai Minimal</th>
                  <th className="p-2.5 border border-slate-200 w-36 text-center">Nilai Maksimal</th>
                </tr>
              </thead>
              <tbody>
                {db.kktpList.map((k) => (
                  <tr key={k.id} className="hover:bg-slate-50">
                    <td className="p-2 border border-slate-200">
                      <input
                        type="text"
                        value={k.predikat}
                        onChange={(e) => handleUpdateKKTP(k.id, { predikat: e.target.value })}
                        className="w-full px-2.5 py-1 rounded border border-slate-300 font-semibold"
                      />
                    </td>
                    <td className="p-2 border border-slate-200">
                      <input
                        type="text"
                        value={k.awalanDeskripsi}
                        onChange={(e) =>
                          handleUpdateKKTP(k.id, { awalanDeskripsi: e.target.value })
                        }
                        className="w-full px-2.5 py-1 rounded border border-slate-300"
                      />
                    </td>
                    <td className="p-2 border border-slate-200 text-center">
                      <input
                        type="number"
                        value={k.min}
                        onChange={(e) =>
                          handleUpdateKKTP(k.id, { min: Number(e.target.value) || 0 })
                        }
                        className="w-24 px-2 py-1 text-center rounded border border-slate-300 font-bold"
                      />
                    </td>
                    <td className="p-2 border border-slate-200 text-center">
                      <input
                        type="number"
                        value={k.max}
                        onChange={(e) =>
                          handleUpdateKKTP(k.id, { max: Number(e.target.value) || 100 })
                        }
                        className="w-24 px-2 py-1 text-center rounded border border-slate-300 font-bold"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        </div>
      )}

      {/* TAB 5: MANAJEMEN KELAS & PENGGUNA */}
      {subTab === 'kelas-user' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Daftar Kelas / Rombel */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
            <h3 className="font-bold text-slate-800 text-base">Daftar Kelas / Rombel & Wali Kelas</h3>
            <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
              <input
                type="text"
                placeholder="Nama Kelas"
                value={newKelas.nama}
                onChange={(e) => setNewKelas({ ...newKelas, nama: e.target.value })}
                className="px-2.5 py-1.5 rounded border border-slate-300 text-xs"
              />
              <select
                value={newKelas.fase}
                onChange={(e) => setNewKelas({ ...newKelas, fase: e.target.value as any })}
                className="px-2.5 py-1.5 rounded border border-slate-300 text-xs"
              >
                <option value="A">Fase A (Kelas 1-2 SD)</option>
                <option value="B">Fase B (Kelas 3-4 SD)</option>
                <option value="C">Fase C (Kelas 5-6 SD)</option>
                <option value="D">Fase D (Kelas 7-9 SMP)</option>
                <option value="E">Fase E (Kelas 10 SMA)</option>
                <option value="F">Fase F (Kelas 11-12 SMA)</option>
              </select>
              <input
                type="text"
                placeholder="Nama Wali Kelas"
                value={newKelas.waliKelasNama}
                onChange={(e) => setNewKelas({ ...newKelas, waliKelasNama: e.target.value })}
                className="px-2.5 py-1.5 rounded border border-slate-300 text-xs"
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  placeholder="NUPTK Wali Kelas"
                  value={newKelas.waliKelasNip}
                  onChange={(e) => setNewKelas({ ...newKelas, waliKelasNip: e.target.value })}
                  className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                />
                <button
                  onClick={handleAddKelas}
                  className="px-3 py-1.5 bg-indigo-600 text-white rounded text-xs font-semibold"
                >
                  + Kelas
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700">
                    <th className="p-2 border border-slate-200 text-left">Kelas</th>
                    <th className="p-2 border border-slate-200 text-center">Fase</th>
                    <th className="p-2 border border-slate-200 text-left">Nama Wali Kelas</th>
                    <th className="p-2 border border-slate-200 text-left">NUPTK</th>
                  </tr>
                </thead>
                <tbody>
                  {db.kelasList.map((k) => (
                    <tr key={k.id} className="hover:bg-slate-50">
                      <td className="p-2 border border-slate-200">
                        <input
                          type="text"
                          value={k.nama}
                          onChange={(e) =>
                            updateDb((prev) => ({
                              ...prev,
                              kelasList: prev.kelasList.map((item) =>
                                item.id === k.id ? { ...item, nama: e.target.value } : item
                              ),
                            }))
                          }
                          className="w-24 px-1.5 py-1 rounded border border-slate-300 font-semibold"
                        />
                      </td>
                      <td className="p-2 border border-slate-200 text-center">
                        <select
                          value={k.fase}
                          onChange={(e) =>
                            updateDb((prev) => ({
                              ...prev,
                              kelasList: prev.kelasList.map((item) =>
                                item.id === k.id ? { ...item, fase: e.target.value as any } : item
                              ),
                            }))
                          }
                          className="px-1.5 py-1 rounded border border-slate-300 font-bold"
                        >
                          {['A', 'B', 'C', 'D', 'E', 'F'].map((f) => (
                            <option key={f} value={f}>
                              {f}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-2 border border-slate-200">
                        <input
                          type="text"
                          value={k.waliKelasNama}
                          onChange={(e) =>
                            updateDb((prev) => ({
                              ...prev,
                              kelasList: prev.kelasList.map((item) =>
                                item.id === k.id ? { ...item, waliKelasNama: e.target.value } : item
                              ),
                            }))
                          }
                          className="w-full px-1.5 py-1 rounded border border-slate-300"
                        />
                      </td>
                      <td className="p-2 border border-slate-200">
                        <input
                          type="text"
                          value={k.waliKelasNip}
                          onChange={(e) =>
                            updateDb((prev) => ({
                              ...prev,
                              kelasList: prev.kelasList.map((item) =>
                                item.id === k.id ? { ...item, waliKelasNip: e.target.value } : item
                              ),
                            }))
                          }
                          className="w-full px-1.5 py-1 rounded border border-slate-300"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Daftar Akun Pengguna (Multi-User) */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div>
              <h3 className="font-bold text-slate-800 text-base">
                Manajemen Akun Pengguna, Kelas &amp; Mapel Guru
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Atur peran <strong>Wali Kelas</strong> maupun <strong>Guru Mapel</strong> beserta daftar mata pelajaran yang diampu masing-masing.
              </p>
            </div>

            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Nama Lengkap Guru"
                  value={newUser.name}
                  onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                  className="px-2.5 py-1.5 rounded border border-slate-300 text-xs bg-white"
                />
                <input
                  type="text"
                  placeholder="NIP / NUPTK"
                  value={newUser.nip}
                  onChange={(e) => setNewUser({ ...newUser, nip: e.target.value })}
                  className="px-2.5 py-1.5 rounded border border-slate-300 text-xs bg-white"
                />
                <input
                  type="text"
                  placeholder="Username Login"
                  value={newUser.username}
                  onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                  className="px-2.5 py-1.5 rounded border border-slate-300 text-xs bg-white"
                />
                <input
                  type="text"
                  placeholder="Password Login"
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  className="px-2.5 py-1.5 rounded border border-slate-300 text-xs bg-white"
                />
                <select
                  value={newUser.role}
                  onChange={(e) =>
                    setNewUser({
                      ...newUser,
                      role: e.target.value as any,
                      mapelIds:
                        e.target.value === 'wali_kelas'
                          ? []
                          : e.target.value === 'guru_mapel' && activeJenjangMapels[0]
                          ? [activeJenjangMapels[0].id]
                          : [],
                    })
                  }
                  className="px-2.5 py-1.5 rounded border border-slate-300 text-xs bg-white font-semibold"
                >
                  <option value="admin">Admin Sekolah</option>
                  <option value="wali_kelas">Wali Kelas</option>
                  <option value="guru_mapel">Guru Mata Pelajaran</option>
                </select>
                {newUser.role === 'wali_kelas' ? (
                  <select
                    value={newUser.kelasId}
                    onChange={(e) => setNewUser({ ...newUser, kelasId: e.target.value })}
                    className="px-2 py-1.5 rounded border border-slate-300 text-xs bg-white font-semibold"
                  >
                    {db.kelasList.map((k) => (
                      <option key={k.id} value={k.id}>
                        Wali Kelas {k.nama}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleAddUser}
                      className="w-full px-3 py-1.5 bg-[#2b579a] hover:bg-[#1f4277] text-white rounded text-xs font-semibold"
                    >
                      + Tambah Akun Pengguna
                    </button>
                  </div>
                )}
              </div>

              {/* Pilihan Kelas Mengajar (untuk Guru Mapel maupun Wali Kelas yang mengajar di kelas lain) */}
              {(newUser.role === 'guru_mapel' || newUser.role === 'wali_kelas') && (
                <div className="pt-2 border-t border-slate-200/80">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-bold text-slate-700">
                      {newUser.role === 'wali_kelas'
                        ? 'Kelas Lain untuk Input Nilai Mapel (Kosongkan = Boleh Input ke Semua Kelas):'
                        : 'Kelas yang Diajar (Kosongkan = Bisa Mengajar Semua Kelas):'}
                    </span>
                    {newUser.kelasIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setNewUser({ ...newUser, kelasIds: [] })}
                        className="text-[11px] text-indigo-600 hover:underline font-semibold"
                      >
                        Semua Kelas
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {db.kelasList.map((k) => {
                      const checked = newUser.kelasIds.includes(k.id);
                      return (
                        <label
                          key={k.id}
                          className={`px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1 transition ${
                            checked
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setNewUser({
                                ...newUser,
                                kelasIds: toggleIdInArray(newUser.kelasIds, k.id),
                              })
                            }
                            className="hidden"
                          />
                          <span>{k.nama}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Pilihan Mata Pelajaran (berlaku untuk Guru Mapel maupun Wali Kelas) */}
              {(newUser.role === 'guru_mapel' || newUser.role === 'wali_kelas') && (
                <div className="pt-2 border-t border-slate-200/80">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <span className="text-[11px] font-bold text-slate-700">
                      {newUser.role === 'wali_kelas'
                        ? 'Mata Pelajaran yang Diampu Wali Kelas (Kosongkan = Semua Mapel):'
                        : 'Mata Pelajaran yang Diampu Guru Mapel:'}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setNewUser({
                            ...newUser,
                            mapelIds: activeJenjangMapels.map((m) => m.id),
                          })
                        }
                        className="text-[11px] text-indigo-600 hover:underline font-semibold"
                      >
                        Pilih Semua
                      </button>
                      {newUser.mapelIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setNewUser({ ...newUser, mapelIds: [] })}
                          className="text-[11px] text-rose-600 hover:underline font-semibold"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeJenjangMapels.map((m) => {
                      const checked = newUser.mapelIds.includes(m.id);
                      return (
                        <label
                          key={m.id}
                          className={`px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1 transition ${
                            checked
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setNewUser({
                                ...newUser,
                                mapelIds: toggleIdInArray(newUser.mapelIds, m.id),
                              })
                            }
                            className="hidden"
                          />
                          <span>
                            {m.kode} ({m.nama})
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {newUser.role === 'wali_kelas' && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={handleAddUser}
                    className="px-4 py-1.5 bg-[#2b579a] hover:bg-[#1f4277] text-white rounded text-xs font-semibold"
                  >
                    + Tambah Akun Wali Kelas
                  </button>
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700">
                    <th className="p-2 border border-slate-200 text-left">Nama Guru / Pengguna</th>
                    <th className="p-2 border border-slate-200 text-left">Username</th>
                    <th className="p-2 border border-slate-200 text-left">Password</th>
                    <th className="p-2 border border-slate-200 text-left">Peran, Kelas &amp; Mapel</th>
                    <th className="p-2 border border-slate-200 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {db.users.map((u) => {
                    const isEditing = editingUserId === u.id;
                    const userMapelCodes = db.mapelList
                      .filter((m) => u.mapelIds?.includes(m.id))
                      .map((m) => m.kode)
                      .join(', ');
                    const userKelasNames = db.kelasList
                      .filter((k) => u.kelasIds?.includes(k.id))
                      .map((k) => k.nama)
                      .join(', ');

                    return (
                      <React.Fragment key={u.id}>
                        <tr className="hover:bg-slate-50">
                          <td className="p-2 border border-slate-200">
                            <input
                              type="text"
                              value={u.name}
                              onChange={(e) =>
                                updateDb((prev) => ({
                                  ...prev,
                                  users: prev.users.map((item) =>
                                    item.id === u.id ? { ...item, name: e.target.value } : item
                                  ),
                                }))
                              }
                              className="w-full px-1.5 py-1 rounded border border-slate-300 font-semibold"
                            />
                          </td>
                          <td className="p-2 border border-slate-200">
                            <input
                              type="text"
                              value={u.username}
                              onChange={(e) =>
                                updateDb((prev) => ({
                                  ...prev,
                                  users: prev.users.map((item) =>
                                    item.id === u.id ? { ...item, username: e.target.value } : item
                                  ),
                                }))
                              }
                              className="w-24 px-1.5 py-1 rounded border border-slate-300 font-mono"
                            />
                          </td>
                          <td className="p-2 border border-slate-200">
                            <input
                              type="text"
                              value={u.password || '123'}
                              onChange={(e) =>
                                updateDb((prev) => ({
                                  ...prev,
                                  users: prev.users.map((item) =>
                                    item.id === u.id ? { ...item, password: e.target.value } : item
                                  ),
                                }))
                              }
                              className="w-20 px-1.5 py-1 rounded border border-slate-300 font-mono"
                            />
                          </td>
                          <td className="p-2 border border-slate-200">
                            <div className="flex flex-wrap items-center gap-1">
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                  u.role === 'admin'
                                    ? 'bg-indigo-100 text-indigo-800'
                                    : u.role === 'wali_kelas'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {u.role === 'admin'
                                  ? 'Admin Sekolah'
                                  : u.role === 'wali_kelas'
                                  ? `Wali Kelas ${
                                      db.kelasList.find((k) => k.id === u.kelasId)?.nama || '-'
                                    }`
                                  : `Guru Mapel (${userMapelCodes || 'Belum pilih mapel'})`}
                              </span>
                              {u.role === 'wali_kelas' && (
                                <>
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-medium">
                                    Mapel: {userMapelCodes || 'Semua Mapel'}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-medium">
                                    Input Mapel: {userKelasNames ? `Wali + ${userKelasNames}` : 'Semua Kelas'}
                                  </span>
                                </>
                              )}
                              {u.role === 'guru_mapel' && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-medium">
                                  Kelas: {userKelasNames || 'Semua Kelas'}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-2 border border-slate-200 text-center">
                            <div className="inline-flex items-center gap-1">
                              {u.id !== 'u_admin' && (
                                <button
                                  type="button"
                                  onClick={() => setEditingUserId(isEditing ? null : u.id)}
                                  className={`px-2 py-1 rounded text-[11px] font-semibold inline-flex items-center gap-1 ${
                                    isEditing
                                      ? 'bg-indigo-600 text-white'
                                      : 'bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700'
                                  }`}
                                  title="Atur Kelas dan Mata Pelajaran yang Diampu"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  {isEditing ? 'Tutup' : 'Atur'}
                                </button>
                              )}
                              {u.id !== 'u_admin' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDb((prev) => ({
                                      ...prev,
                                      users: prev.users.filter((item) => item.id !== u.id),
                                    }))
                                  }
                                  className="text-rose-500 hover:bg-rose-50 p-1 rounded"
                                  title="Hapus Akun"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>

                        {/* Panel Edit Kelas & Mapel per Guru */}
                        {isEditing && (
                          <tr className="bg-indigo-50/40">
                            <td colSpan={5} className="p-3 border border-slate-200 space-y-3">
                              <div className="flex flex-wrap items-center gap-3">
                                <div>
                                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                    Peran Akun
                                  </label>
                                  <select
                                    value={u.role}
                                    onChange={(e) =>
                                      updateDb((prev) => ({
                                        ...prev,
                                        users: prev.users.map((item) =>
                                          item.id === u.id
                                            ? {
                                                ...item,
                                                role: e.target.value as any,
                                                kelasId:
                                                  e.target.value === 'wali_kelas'
                                                    ? item.kelasId || db.kelasList[0]?.id
                                                    : undefined,
                                              }
                                            : item
                                        ),
                                      }))
                                    }
                                    className="px-2 py-1 rounded border border-slate-300 text-xs bg-white font-semibold"
                                  >
                                    <option value="admin">Admin Sekolah</option>
                                    <option value="wali_kelas">Wali Kelas</option>
                                    <option value="guru_mapel">Guru Mata Pelajaran</option>
                                  </select>
                                </div>

                                {u.role === 'wali_kelas' && (
                                  <div>
                                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                      Kelas yang Diwalikan
                                    </label>
                                    <select
                                      value={u.kelasId || db.kelasList[0]?.id || ''}
                                      onChange={(e) =>
                                        updateDb((prev) => ({
                                          ...prev,
                                          users: prev.users.map((item) =>
                                            item.id === u.id
                                              ? { ...item, kelasId: e.target.value }
                                              : item
                                          ),
                                        }))
                                      }
                                      className="px-2 py-1 rounded border border-slate-300 text-xs bg-white font-semibold"
                                    >
                                      {db.kelasList.map((k) => (
                                        <option key={k.id} value={k.id}>
                                          Kelas {k.nama}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                              </div>

                              {(u.role === 'guru_mapel' || u.role === 'wali_kelas') && (
                                <div>
                                  <div className="flex items-center justify-between mb-1">
                                    <span className="text-[11px] font-bold text-slate-700">
                                      {u.role === 'wali_kelas'
                                        ? 'Kelas Lain untuk Input Mapel (Kosongkan = Boleh Input ke Semua Kelas):'
                                        : 'Kelas yang Diajar (Kosongkan = Semua Kelas):'}
                                    </span>
                                    {u.kelasIds && u.kelasIds.length > 0 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateDb((prev) => ({
                                            ...prev,
                                            users: prev.users.map((item) =>
                                              item.id === u.id
                                                ? { ...item, kelasIds: undefined }
                                                : item
                                            ),
                                          }))
                                        }
                                        className="text-[11px] text-indigo-600 hover:underline font-semibold"
                                      >
                                        Set Semua Kelas
                                      </button>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {db.kelasList.map((k) => {
                                      const checked = Boolean(u.kelasIds?.includes(k.id));
                                      return (
                                        <label
                                          key={k.id}
                                          className={`px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                                            checked
                                              ? 'bg-emerald-600 text-white border-emerald-600'
                                              : 'bg-white text-slate-700 border-slate-300'
                                          }`}
                                        >
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => {
                                              const next = toggleIdInArray(u.kelasIds, k.id);
                                              updateDb((prev) => ({
                                                ...prev,
                                                users: prev.users.map((item) =>
                                                  item.id === u.id
                                                    ? {
                                                        ...item,
                                                        kelasIds: next.length > 0 ? next : undefined,
                                                      }
                                                    : item
                                                ),
                                              }));
                                            }}
                                            className="hidden"
                                          />
                                          {k.nama}
                                        </label>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {(u.role === 'wali_kelas' || u.role === 'guru_mapel') && (
                                <div>
                                  <div className="flex items-center justify-between mb-1">
                                    <span className="text-[11px] font-bold text-slate-700">
                                      {u.role === 'wali_kelas'
                                        ? 'Mata Pelajaran yang Diampu Wali Kelas Ini (Kosongkan = Semua Mapel):'
                                        : 'Mata Pelajaran yang Diampu Guru Mapel Ini:'}
                                    </span>
                                    <div className="flex gap-2">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateDb((prev) => ({
                                            ...prev,
                                            users: prev.users.map((item) =>
                                              item.id === u.id
                                                ? {
                                                    ...item,
                                                    mapelIds: activeJenjangMapels.map((m) => m.id),
                                                  }
                                                : item
                                            ),
                                          }))
                                        }
                                        className="text-[11px] text-indigo-600 hover:underline font-semibold"
                                      >
                                        Pilih Semua
                                      </button>
                                      {u.mapelIds && u.mapelIds.length > 0 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            updateDb((prev) => ({
                                              ...prev,
                                              users: prev.users.map((item) =>
                                                item.id === u.id
                                                  ? { ...item, mapelIds: undefined }
                                                  : item
                                              ),
                                            }))
                                          }
                                          className="text-[11px] text-rose-600 hover:underline font-semibold"
                                        >
                                          Reset (Semua)
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {activeJenjangMapels.map((m) => {
                                      const checked = Boolean(u.mapelIds?.includes(m.id));
                                      return (
                                        <label
                                          key={m.id}
                                          className={`px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                                            checked
                                              ? 'bg-indigo-600 text-white border-indigo-600'
                                              : 'bg-white text-slate-700 border-slate-300'
                                          }`}
                                        >
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => {
                                              const next = toggleIdInArray(u.mapelIds, m.id);
                                              updateDb((prev) => ({
                                                ...prev,
                                                users: prev.users.map((item) =>
                                                  item.id === u.id
                                                    ? {
                                                        ...item,
                                                        mapelIds: next.length > 0 ? next : undefined,
                                                      }
                                                    : item
                                                ),
                                              }));
                                            }}
                                            className="hidden"
                                          />
                                          {m.kode} ({m.nama})
                                        </label>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: INTEGRASI GOOGLE SPREADSHEET */}
      {subTab === 'spreadsheet' && <SpreadsheetSyncPanel />}
    </div>
  );
}
