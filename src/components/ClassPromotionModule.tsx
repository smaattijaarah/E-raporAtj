'use client';

import React, { useState, useMemo } from 'react';
import { useApp } from '@/context/AppContext';
import { Siswa, RiwayatKelasSiswa } from '@/lib/types';
import {
  getStudentClassForYear,
  getStudentStatusForYear,
  getAvailableTahunAjaran,
} from '@/lib/studentUtils';
import * as XLSX from 'xlsx';
import {
  GraduationCap,
  ArrowRight,
  History,
  Download,
  Search,
  CheckCircle2,
  AlertCircle,
  Filter,
  Users,
  Check,
  RotateCcw,
  Plus,
  ArrowUpRight,
  Award,
  Calendar,
  Layers,
  FileSpreadsheet,
} from 'lucide-react';

interface PromotionDraftRow {
  siswaId: string;
  nama: string;
  nis: string;
  nisn: string;
  jk: 'L' | 'P';
  status: 'naik' | 'tinggal' | 'lulus' | 'pindah';
  targetKelasId: string;
  catatan: string;
}

export function ClassPromotionModule() {
  const {
    db,
    updateDb,
    selectedKelasId,
    selectedTahunAjaran,
    setSelectedKelasId,
    setSelectedTahunAjaran,
    currentUser,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'promosi' | 'riwayat' | 'cadangan'>('promosi');

  // Multi-Year promotion state
  const availableTahunList = useMemo(() => getAvailableTahunAjaran(db.school), [db.school]);

  const [tahunAsal, setTahunAsal] = useState<string>(selectedTahunAjaran || '2024/2025');
  const [kelasAsalId, setKelasAsalId] = useState<string>(selectedKelasId || db.kelasList[0]?.id || '');
  
  // Calculate next academic year suggestion (e.g. 2024/2025 -> 2025/2026)
  const defaultTahunTujuan = useMemo(() => {
    const parts = (tahunAsal || '').split('/');
    if (parts.length === 2 && !isNaN(Number(parts[0])) && !isNaN(Number(parts[1]))) {
      const start = Number(parts[0]) + 1;
      const end = Number(parts[1]) + 1;
      return `${start}/${end}`;
    }
    return '2025/2026';
  }, [tahunAsal]);

  const [tahunTujuan, setTahunTujuan] = useState<string>(defaultTahunTujuan);
  const [isCustomYear, setIsCustomYear] = useState(false);
  const [customYearInput, setCustomYearInput] = useState('');

  // Bulk action selector
  const [bulkTargetClass, setBulkTargetClass] = useState<string>(db.kelasList[1]?.id || db.kelasList[0]?.id || '');

  // Students in origin class for origin year
  const originStudents = useMemo(() => {
    return db.siswaList
      .filter((s) => {
        const sKls = getStudentClassForYear(s, tahunAsal);
        const sStatus = getStudentStatusForYear(s, tahunAsal);
        return sKls === kelasAsalId && sStatus !== 'keluar' && sStatus !== 'pindah';
      })
      .sort((a, b) => (a.urut || 0) - (b.urut || 0));
  }, [db.siswaList, kelasAsalId, tahunAsal]);

  // Current promotion draft map: siswaId -> PromotionDraftRow
  const [draftRows, setDraftRows] = useState<Record<string, PromotionDraftRow>>({});

  // Initialize/refresh draft rows when originStudents or target defaults change
  React.useEffect(() => {
    const defaultNextClass = db.kelasList.find((k) => k.id !== kelasAsalId)?.id || kelasAsalId;
    const initialDraft: Record<string, PromotionDraftRow> = {};

    originStudents.forEach((s) => {
      // Check if student already has a recorded target year placement
      const existingNextPlacement = s.riwayatKelas?.find((r) => r.tahunAjaran === tahunTujuan);

      initialDraft[s.id] = {
        siswaId: s.id,
        nama: s.nama,
        nis: s.nis,
        nisn: s.nisn,
        jk: s.jk,
        status: (existingNextPlacement?.status as any) || 'naik',
        targetKelasId: existingNextPlacement?.kelasId || defaultNextClass,
        catatan: existingNextPlacement?.catatan || '',
      };
    });

    setDraftRows(initialDraft);
  }, [originStudents, tahunTujuan, kelasAsalId, db.kelasList]);

  // Feedback toast
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Bulk apply helpers
  const handleBulkSetClass = () => {
    setDraftRows((prev) => {
      const updated = { ...prev };
      Object.keys(updated).forEach((id) => {
        if (updated[id].status === 'naik') {
          updated[id].targetKelasId = bulkTargetClass;
        }
      });
      return updated;
    });
    const targetClassName = db.kelasList.find((k) => k.id === bulkTargetClass)?.nama || bulkTargetClass;
    showToast(`Semua siswa yang berstatus 'Naik' disetel ke kelas: ${targetClassName}`);
  };

  const handleBulkSetStatus = (status: 'naik' | 'tinggal' | 'lulus') => {
    setDraftRows((prev) => {
      const updated = { ...prev };
      Object.keys(updated).forEach((id) => {
        updated[id].status = status;
        if (status === 'tinggal') {
          updated[id].targetKelasId = kelasAsalId; // Stay in origin class
        }
      });
      return updated;
    });
    showToast(`Status semua siswa diubah menjadi: ${status.toUpperCase()}`);
  };

  // Row update helpers
  const handleRowChange = (siswaId: string, field: keyof PromotionDraftRow, value: any) => {
    setDraftRows((prev) => {
      const row = prev[siswaId];
      if (!row) return prev;
      const updatedRow = { ...row, [field]: value };

      // Auto update target class if 'tinggal'
      if (field === 'status' && value === 'tinggal') {
        updatedRow.targetKelasId = kelasAsalId;
      }
      return { ...prev, [siswaId]: updatedRow };
    });
  };

  // Submit and apply promotion
  const handleApplyPromotion = async () => {
    if (originStudents.length === 0) {
      showToast('Tidak ada siswa pada kelas asal yang dipilih.', 'error');
      return;
    }

    const finalTahunTujuan = isCustomYear && customYearInput.trim() ? customYearInput.trim() : tahunTujuan;
    if (!finalTahunTujuan) {
      showToast('Tahun ajaran tujuan belum ditentukan!', 'error');
      return;
    }

    // Confirmation
    const count = originStudents.length;
    const confirmMessage = `Apakah Anda yakin ingin memproses kenaikan kelas untuk ${count} siswa dari ${
      db.kelasList.find((k) => k.id === kelasAsalId)?.nama
    } (${tahunAsal}) ke Tahun Ajaran ${finalTahunTujuan}?`;

    if (!window.confirm(confirmMessage)) return;

    try {
      await updateDb((prev) => {
        // Ensure new school year is added to available list
        const existingYears = prev.school.daftarTahunAjaran || getAvailableTahunAjaran(prev.school);
        const updatedYears = Array.from(new Set([...existingYears, tahunAsal, finalTahunTujuan])).sort();

        const updatedSiswaList = prev.siswaList.map((siswa) => {
          const draft = draftRows[siswa.id];
          if (!draft) return siswa; // Not in this class promotion batch

          const existingHistory = [...(siswa.riwayatKelas || [])];

          // 1. Ensure origin year history exists
          const originHistoryIndex = existingHistory.findIndex((r) => r.tahunAjaran === tahunAsal);
          const originEntry: RiwayatKelasSiswa = {
            tahunAjaran: tahunAsal,
            kelasId: kelasAsalId,
            status: draft.status === 'lulus' ? 'lulus' : draft.status === 'tinggal' ? 'tinggal' : 'naik',
            catatan: draft.catatan || (draft.status === 'tinggal' ? 'Tinggal Kelas' : 'Selesai Tahun Ajaran'),
            tanggal: new Date().toISOString().split('T')[0],
          };

          if (originHistoryIndex >= 0) {
            existingHistory[originHistoryIndex] = { ...existingHistory[originHistoryIndex], ...originEntry };
          } else {
            existingHistory.push(originEntry);
          }

          // 2. Add or update target year placement
          const targetHistoryIndex = existingHistory.findIndex((r) => r.tahunAjaran === finalTahunTujuan);
          const targetEntry: RiwayatKelasSiswa = {
            tahunAjaran: finalTahunTujuan,
            kelasId: draft.targetKelasId,
            status: draft.status === 'lulus' ? 'lulus' : 'aktif',
            catatan: draft.catatan || (draft.status === 'lulus' ? 'Lulus / Alumni' : `Diterima dari kelas ${kelasAsalId}`),
            tanggal: new Date().toISOString().split('T')[0],
          };

          if (targetHistoryIndex >= 0) {
            existingHistory[targetHistoryIndex] = { ...existingHistory[targetHistoryIndex], ...targetEntry };
          } else {
            existingHistory.push(targetEntry);
          }

          // If finalTahunTujuan matches school's active year, update main kelasId and status
          const isActiveYear = prev.school.tahunAjaranAktif === finalTahunTujuan;
          const nextMainKelas = isActiveYear ? draft.targetKelasId : siswa.kelasId;
          const nextMainStatus = draft.status === 'lulus' ? 'lulus' : siswa.status || 'aktif';

          return {
            ...siswa,
            kelasId: nextMainKelas,
            status: nextMainStatus,
            riwayatKelas: existingHistory,
          };
        });

        return {
          ...prev,
          school: {
            ...prev.school,
            daftarTahunAjaran: updatedYears,
          },
          siswaList: updatedSiswaList,
        };
      });

      showToast(`Berhasil menerapkan kenaikan kelas untuk ${count} siswa ke Tahun Ajaran ${finalTahunTujuan}!`);
    } catch (err) {
      console.error(err);
      showToast('Gagal menyimpan kenaikan kelas.', 'error');
    }
  };

  // Tab 2: History Search & Filter State
  const [historyTahun, setHistoryTahun] = useState<string>(selectedTahunAjaran || availableTahunList[0]);
  const [historyKelas, setHistoryKelas] = useState<string>('all');
  const [historySearch, setHistorySearch] = useState<string>('');

  const historyFilteredStudents = useMemo(() => {
    return db.siswaList.filter((s) => {
      const matchSearch =
        s.nama.toLowerCase().includes(historySearch.toLowerCase()) ||
        s.nis.includes(historySearch) ||
        s.nisn.includes(historySearch);

      if (!matchSearch) return false;

      const sKelasId = getStudentClassForYear(s, historyTahun);
      const sStatus = getStudentStatusForYear(s, historyTahun);

      if (historyKelas !== 'all' && sKelasId !== historyKelas) {
        return false;
      }

      return true;
    });
  }, [db.siswaList, historyTahun, historyKelas, historySearch]);

  // Tab 3: Export to Excel
  const handleExportHistoryToExcel = () => {
    const dataToExport = db.siswaList.map((s, idx) => {
      const currentClass = db.kelasList.find((k) => k.id === s.kelasId)?.nama || s.kelasId;
      const historyStr = (s.riwayatKelas || [])
        .map((r) => {
          const kName = db.kelasList.find((k) => k.id === r.kelasId)?.nama || r.kelasId;
          return `[${r.tahunAjaran}: ${kName} (${r.status})]`;
        })
        .join('; ');

      return {
        'No.': idx + 1,
        'NIS': s.nis,
        'NISN': s.nisn,
        'Nama Siswa': s.nama,
        'Jenis Kelamin': s.jk,
        'Kelas Saat Ini': currentClass,
        'Status Siswa': s.status || 'aktif',
        'Riwayat Perjalanan Kelas': historyStr || '-',
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Riwayat Siswa');
    XLSX.writeFile(workbook, `Arsip_Riwayat_Siswa_${db.school.namaSekolah || 'Sekolah'}.xlsx`);
    showToast('File Excel Riwayat Siswa berhasil diunduh!');
  };

  const handleDownloadBackupJson = () => {
    const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(db, null, 2))}`;
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', jsonString);
    downloadAnchor.setAttribute(
      'download',
      `Backup_Database_ERaport_${db.school.namaSekolah || 'Sekolah'}_${new Date().toISOString().split('T')[0]}.json`
    );
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showToast('File Backup Database (.json) berhasil diunduh!');
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg text-white text-sm font-medium transition-all ${
            toastMessage.type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'
          }`}
        >
          {toastMessage.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-800">Kenaikan Kelas & Arsip Riwayat Siswa</h1>
            <p className="text-xs text-slate-500">
              Kelola penempatan siswa dinamis antar kelas per tahun ajaran, status kelulusan, dan arsip riwayat belajar.
            </p>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-lg border border-slate-200 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('promosi')}
            className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 transition ${
              activeTab === 'promosi' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>Proses Kenaikan Kelas</span>
          </button>
          <button
            onClick={() => setActiveTab('riwayat')}
            className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 transition ${
              activeTab === 'riwayat' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Riwayat & Arsip Penempatan</span>
          </button>
          <button
            onClick={() => setActiveTab('cadangan')}
            className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 transition ${
              activeTab === 'cadangan' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Download className="w-4 h-4" />
            <span>Cadangan & Ekspor</span>
          </button>
        </div>
      </div>

      {/* TAB 1: PROSES KENAIKAN KELAS */}
      {activeTab === 'promosi' && (
        <div className="space-y-6">
          {/* Transition Configuration Card */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-sm space-y-4">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600" />
              <span>Tentukan Alur Kenaikan Kelas</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              {/* Origin Year & Class */}
              <div className="md:col-span-5 bg-slate-50 p-4 rounded-lg border border-slate-200 space-y-3">
                <span className="text-xs font-bold text-slate-700 block">1. KELAS & TAHUN ASAL</span>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-500 block mb-1">Tahun Asal</label>
                    <select
                      value={tahunAsal}
                      onChange={(e) => setTahunAsal(e.target.value)}
                      className="w-full text-xs font-bold border border-slate-300 rounded px-2.5 py-1.5 bg-white text-slate-800 outline-none"
                    >
                      {availableTahunList.map((ta) => (
                        <option key={ta} value={ta}>
                          {ta}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-500 block mb-1">Kelas Asal</label>
                    <select
                      value={kelasAsalId}
                      onChange={(e) => setKelasAsalId(e.target.value)}
                      className="w-full text-xs font-bold border border-slate-300 rounded px-2.5 py-1.5 bg-white text-slate-800 outline-none"
                    >
                      {db.kelasList.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="text-[11px] text-slate-500">
                  Jumlah Siswa Terdaftar: <strong className="text-slate-800">{originStudents.length} siswa</strong>
                </div>
              </div>

              {/* Arrow */}
              <div className="md:col-span-2 flex flex-col items-center justify-center text-indigo-600 py-2">
                <div className="w-10 h-10 rounded-full bg-indigo-50 border border-indigo-200 flex items-center justify-center">
                  <ArrowRight className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">Dinaikkan Ke</span>
              </div>

              {/* Target Year */}
              <div className="md:col-span-5 bg-indigo-50/50 p-4 rounded-lg border border-indigo-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-900 block">2. TAHUN AJARAN TUJUAN (BARU)</span>
                  <button
                    onClick={() => setIsCustomYear(!isCustomYear)}
                    className="text-[11px] font-semibold text-indigo-600 hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    {isCustomYear ? 'Pilih Dari Daftar' : 'Tahun Ajaran Baru'}
                  </button>
                </div>

                {isCustomYear ? (
                  <div>
                    <label className="text-[11px] font-semibold text-indigo-800 block mb-1">Ketik Tahun Ajaran Baru</label>
                    <input
                      type="text"
                      placeholder="Contoh: 2026/2027"
                      value={customYearInput}
                      onChange={(e) => setCustomYearInput(e.target.value)}
                      className="w-full text-xs font-bold border border-indigo-300 rounded px-2.5 py-1.5 bg-white text-slate-800 outline-none"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="text-[11px] font-semibold text-indigo-800 block mb-1">Pilih Tahun Ajaran Tujuan</label>
                    <select
                      value={tahunTujuan}
                      onChange={(e) => setTahunTujuan(e.target.value)}
                      className="w-full text-xs font-bold border border-indigo-300 rounded px-2.5 py-1.5 bg-white text-slate-800 outline-none"
                    >
                      {availableTahunList.map((ta) => (
                        <option key={ta} value={ta}>
                          {ta}
                        </option>
                      ))}
                      {!availableTahunList.includes(defaultTahunTujuan) && (
                        <option value={defaultTahunTujuan}>{defaultTahunTujuan} (Rekomendasi Berikutnya)</option>
                      )}
                    </select>
                  </div>
                )}
                <div className="text-[11px] text-indigo-700">
                  Target Tahun:{' '}
                  <strong>{isCustomYear && customYearInput ? customYearInput : tahunTujuan}</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Bulk Fast Action Toolbar */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-700 mr-1">Aksi Cepat:</span>
              <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded px-2 py-1">
                <span className="text-slate-500">Set Semua Naik ke Kelas:</span>
                <select
                  value={bulkTargetClass}
                  onChange={(e) => setBulkTargetClass(e.target.value)}
                  className="font-bold text-indigo-700 bg-transparent outline-none cursor-pointer"
                >
                  {db.kelasList.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nama}
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleBulkSetClass}
                  className="px-2 py-0.5 rounded bg-indigo-600 text-white font-semibold hover:bg-indigo-700 transition"
                >
                  Terapkan
                </button>
              </div>

              <button
                onClick={() => handleBulkSetStatus('tinggal')}
                className="px-2.5 py-1 rounded bg-amber-50 border border-amber-200 text-amber-800 font-semibold hover:bg-amber-100 transition"
              >
                Set Semua Tinggal Kelas
              </button>

              <button
                onClick={() => handleBulkSetStatus('lulus')}
                className="px-2.5 py-1 rounded bg-blue-50 border border-blue-200 text-blue-800 font-semibold hover:bg-blue-100 transition"
              >
                Set Semua Lulus / Alumni
              </button>
            </div>

            <button
              onClick={handleApplyPromotion}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-2 shadow-sm transition"
            >
              <Check className="w-4 h-4" />
              <span>Simpan & Terapkan Kenaikan</span>
            </button>
          </div>

          {/* Student Table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm">
            <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Daftar Siswa Kelas Asal ({originStudents.length} Siswa)
              </span>
              <span className="text-xs text-slate-500">
                Tentukan kelas tujuan untuk setiap siswa secara individual
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-700 uppercase font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 w-10 text-center">No.</th>
                    <th className="py-2.5 px-3 w-28">NIS / NISN</th>
                    <th className="py-2.5 px-4">Nama Siswa</th>
                    <th className="py-2.5 px-3 w-12 text-center">JK</th>
                    <th className="py-2.5 px-4 w-44">Tindakan / Status</th>
                    <th className="py-2.5 px-4 w-52">Kelas Tujuan ({isCustomYear && customYearInput ? customYearInput : tahunTujuan})</th>
                    <th className="py-2.5 px-4 w-48">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {originStudents.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-8 text-slate-400">
                        Tidak ada siswa pada kelas {db.kelasList.find((k) => k.id === kelasAsalId)?.nama} di tahun{' '}
                        {tahunAsal}.
                      </td>
                    </tr>
                  ) : (
                    originStudents.map((s, idx) => {
                      const row = draftRows[s.id] || {
                        status: 'naik',
                        targetKelasId: db.kelasList[0]?.id || '',
                        catatan: '',
                      };

                      return (
                        <tr key={s.id} className="hover:bg-slate-50 transition">
                          <td className="py-2.5 px-3 text-center font-semibold text-slate-500">{idx + 1}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-700">
                            {s.nis} / {s.nisn}
                          </td>
                          <td className="py-2.5 px-4 font-bold text-slate-800">{s.nama}</td>
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                s.jk === 'L' ? 'bg-blue-100 text-blue-700' : 'bg-pink-100 text-pink-700'
                              }`}
                            >
                              {s.jk}
                            </span>
                          </td>

                          {/* Action Selector */}
                          <td className="py-2 px-4">
                            <select
                              value={row.status}
                              onChange={(e) => handleRowChange(s.id, 'status', e.target.value)}
                              className={`w-full font-bold px-2.5 py-1.5 rounded border text-xs outline-none cursor-pointer ${
                                row.status === 'naik'
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                  : row.status === 'tinggal'
                                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                                  : row.status === 'lulus'
                                  ? 'bg-blue-50 border-blue-300 text-blue-800'
                                  : 'bg-slate-100 border-slate-300 text-slate-700'
                              }`}
                            >
                              <option value="naik">Naik Kelas</option>
                              <option value="tinggal">Tinggal Kelas</option>
                              <option value="lulus">Lulus / Tamat</option>
                              <option value="pindah">Pindah / Mutasi</option>
                            </select>
                          </td>

                          {/* Target Class Selector */}
                          <td className="py-2 px-4">
                            {row.status === 'lulus' || row.status === 'pindah' ? (
                              <span className="text-slate-400 italic text-[11px] block py-1.5">
                                {row.status === 'lulus' ? 'Telah Lulus (Alumni)' : 'Pindah Sekolah'}
                              </span>
                            ) : (
                              <select
                                value={row.targetKelasId}
                                onChange={(e) => handleRowChange(s.id, 'targetKelasId', e.target.value)}
                                className="w-full font-semibold px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-800 text-xs outline-none focus:border-indigo-500"
                              >
                                {db.kelasList.map((k) => (
                                  <option key={k.id} value={k.id}>
                                    {k.nama} {k.id === kelasAsalId ? '(Kelas Asal)' : ''}
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>

                          {/* Notes */}
                          <td className="py-2 px-4">
                            <input
                              type="text"
                              placeholder="Keterangan..."
                              value={row.catatan}
                              onChange={(e) => handleRowChange(s.id, 'catatan', e.target.value)}
                              className="w-full text-xs px-2 py-1 rounded border border-slate-200 outline-none text-slate-700 focus:border-indigo-400"
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Bottom Footer Actions */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Setelah disimpan, riwayat penempatan siswa akan otomatis dicatat dan rapor tahun lama tetap tersimpan.
              </span>
              <button
                onClick={handleApplyPromotion}
                className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-2 shadow-sm transition"
              >
                <Check className="w-4 h-4" />
                <span>Simpan & Terapkan Kenaikan Kelas</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: RIWAYAT & ARSIP PENEMPATAN */}
      {activeTab === 'riwayat' && (
        <div className="space-y-5">
          {/* Filter Bar */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-500">Tahun Ajaran:</span>
                <select
                  value={historyTahun}
                  onChange={(e) => setHistoryTahun(e.target.value)}
                  className="font-bold border border-slate-300 rounded px-3 py-1.5 bg-white text-slate-800 outline-none"
                >
                  {availableTahunList.map((ta) => (
                    <option key={ta} value={ta}>
                      {ta}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-500">Kelas:</span>
                <select
                  value={historyKelas}
                  onChange={(e) => setHistoryKelas(e.target.value)}
                  className="font-bold border border-slate-300 rounded px-3 py-1.5 bg-white text-slate-800 outline-none"
                >
                  <option value="all">Semua Kelas</option>
                  {db.kelasList.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nama}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Search Input */}
            <div className="relative w-full md:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Cari Nama / NIS..."
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* History Results Table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm">
            <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Arsip Siswa Tahun {historyTahun} ({historyFilteredStudents.length} Siswa Ditemukan)
              </span>
              <button
                onClick={handleExportHistoryToExcel}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Download Excel Riwayat</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-700 uppercase font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 w-10 text-center">No.</th>
                    <th className="py-2.5 px-3 w-28">NIS / NISN</th>
                    <th className="py-2.5 px-4">Nama Siswa</th>
                    <th className="py-2.5 px-3 w-28">Kelas Saat Itu</th>
                    <th className="py-2.5 px-3 w-24">Status</th>
                    <th className="py-2.5 px-4">Riwayat Lengkap Perjalanan Kelas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {historyFilteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-slate-400">
                        Tidak ada data siswa yang cocok dengan filter tahun {historyTahun}.
                      </td>
                    </tr>
                  ) : (
                    historyFilteredStudents.map((s, idx) => {
                      const pastKelasId = getStudentClassForYear(s, historyTahun);
                      const pastKelasName = db.kelasList.find((k) => k.id === pastKelasId)?.nama || pastKelasId;
                      const pastStatus = getStudentStatusForYear(s, historyTahun);

                      return (
                        <tr key={s.id} className="hover:bg-slate-50 transition">
                          <td className="py-2.5 px-3 text-center text-slate-500 font-semibold">{idx + 1}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-700">
                            {s.nis} / {s.nisn}
                          </td>
                          <td className="py-2.5 px-4 font-bold text-slate-800">{s.nama}</td>
                          <td className="py-2.5 px-3 font-semibold text-indigo-700">{pastKelasName}</td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                pastStatus === 'naik' || pastStatus === 'aktif'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : pastStatus === 'lulus'
                                  ? 'bg-blue-100 text-blue-800'
                                  : pastStatus === 'tinggal'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {pastStatus.toUpperCase()}
                            </span>
                          </td>
                          <td className="py-2.5 px-4">
                            {s.riwayatKelas && s.riwayatKelas.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5 items-center">
                                {s.riwayatKelas.map((r, rIdx) => {
                                  const kName = db.kelasList.find((k) => k.id === r.kelasId)?.nama || r.kelasId;
                                  return (
                                    <span
                                      key={rIdx}
                                      className={`px-2 py-0.5 rounded text-[11px] border ${
                                        r.tahunAjaran === historyTahun
                                          ? 'bg-indigo-50 border-indigo-300 text-indigo-800 font-bold'
                                          : 'bg-slate-50 border-slate-200 text-slate-600'
                                      }`}
                                    >
                                      {r.tahunAjaran}: <strong>{kName}</strong> ({r.status})
                                    </span>
                                  );
                                })}
                              </div>
                            ) : (
                              <span className="text-slate-400 italic text-[11px]">
                                Terdaftar di kelas {pastKelasName}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CADANGAN & EKSPOR */}
      {activeTab === 'cadangan' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* JSON Backup Card */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                <Download className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-800">Unduh Cadangan Lengkap (.json)</h3>
                <p className="text-xs text-slate-500">
                  Menyimpan seluruh data nilai, profil sekolah, TP, dan riwayat siswa dalam format file cadangan.
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded border border-slate-200 leading-relaxed">
              Disarankan untuk mengunduh cadangan ini di setiap akhir semester/tahun ajaran sebagai arsip permanen
              sekolah yang bisa dipulihkan kapan saja.
            </p>

            <button
              onClick={handleDownloadBackupJson}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition"
            >
              <Download className="w-4 h-4" />
              <span>Unduh File Cadangan Database (.json)</span>
            </button>
          </div>

          {/* Excel Export Card */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-800">Ekspor Arsip Riwayat Siswa (.xlsx)</h3>
                <p className="text-xs text-slate-500">
                  Unduh seluruh daftar siswa beserta perjalanan kelas dan status kelulusannya dalam format Excel.
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded border border-slate-200 leading-relaxed">
              File Excel ini cocok untuk laporan berkala administrasi sekolah, dinas pendidikan, atau data buku induk
              siswa.
            </p>

            <button
              onClick={handleExportHistoryToExcel}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Ekspor Riwayat ke Excel (.xlsx)</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
