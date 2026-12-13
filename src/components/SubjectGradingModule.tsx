'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { calculateSubjectGrade } from '@/lib/grading';
import { filterSiswaByKelasAndYear } from '@/lib/studentUtils';
import {
  filterActiveMapelsForUser,
  getAllowedKelasForUser,
  getTPsForMapelAndClass,
  isMapelPilihanIncluded,
} from '@/lib/dbMerge';
import { NilaiMapelSiswa } from '@/lib/types';
import {
  FileSpreadsheet,
  Info,
  Plus,
  Edit3,
  X,
  CheckCircle2,
  SlidersHorizontal,
  RefreshCw,
  Download,
  Upload,
  AlertCircle,
  Save,
} from 'lucide-react';
import * as XLSX from 'xlsx';

export function SubjectGradingModule() {
  const {
    db,
    updateDb,
    selectedKelasId,
    setSelectedKelasId,
    selectedTahunAjaran,
    setSelectedTahunAjaran,
    selectedSemester,
    setSelectedSemester,
    currentUser,
    syncLatestData,
    syncingSheets,
    hasPendingSync,
    saveAndSyncNow,
    saving,
    lastSaved,
    pushToGoogleSheets,
  } = useApp();

  const availableMapels = filterActiveMapelsForUser(
    db.mapelList,
    db.school.jenjang,
    currentUser
  );
  const allowedKelasList = getAllowedKelasForUser(db.kelasList, currentUser);
  const currentKelas =
    allowedKelasList.find((k) => k.id === selectedKelasId) || allowedKelasList[0];

  const [selectedMapelId, setSelectedMapelId] = useState<string>(
    availableMapels[0]?.id || 'mp_paibp'
  );
  const [showTPColumns, setShowTPColumns] = useState(true);
  const [showHarianColumns, setShowHarianColumns] = useState(true);
  const [showPraktikColumns, setShowPraktikColumns] = useState(true);
  const [showAstsAsasColumns, setShowAstsAsasColumns] = useState(true);
  const [editingDescSiswaId, setEditingDescSiswaId] = useState<string | null>(null);
  const [importStatus, setImportStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const excelInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (availableMapels.length > 0 && !availableMapels.some((m) => m.id === selectedMapelId)) {
      setSelectedMapelId(availableMapels[0].id);
    }
  }, [availableMapels, selectedMapelId]);

  const activeMapel =
    availableMapels.find((m) => m.id === selectedMapelId) || availableMapels[0];

  const siswaKelas = filterSiswaByKelasAndYear(db.siswaList, selectedKelasId, selectedTahunAjaran);

  const tpForMapel = getTPsForMapelAndClass(db.tpList, activeMapel?.id, selectedKelasId);

  // Deteksi jika nilai mapel & kelas ini sebenarnya tersimpan di Tahun Ajaran / Semester lain
  const hasCurrentPeriodGrades =
    activeMapel &&
    siswaKelas.some((s) =>
      db.nilaiMapel.some(
        (n) =>
          n.siswaId === s.id &&
          n.mapelId === activeMapel.id &&
          n.kelasId === selectedKelasId &&
          n.tahunAjaran === selectedTahunAjaran &&
          n.semester === selectedSemester &&
          (Object.values(n.nilaiTP || {}).some((v) => typeof v === 'number') ||
            Object.values(n.nilaiKomponen || {}).some((v) => typeof v === 'number'))
      )
    );

  const otherPeriodWithGrades =
    !hasCurrentPeriodGrades && activeMapel
      ? db.nilaiMapel.find(
          (n) =>
            n.mapelId === activeMapel.id &&
            n.kelasId === selectedKelasId &&
            (n.tahunAjaran !== selectedTahunAjaran || n.semester !== selectedSemester) &&
            (Object.values(n.nilaiTP || {}).some((v) => typeof v === 'number') ||
              Object.values(n.nilaiKomponen || {}).some((v) => typeof v === 'number'))
        )
      : undefined;

  const activeScoreCols = db.scoreColumns.filter((c) => c.aktif);
  const harianCols = activeScoreCols.filter((c) => c.kategori === 'harian' || c.kategori === 'lainnya');
  const praktikCols = activeScoreCols.filter((c) => c.kategori === 'praktik');
  const astsAsasCols = activeScoreCols.filter(
    (c) => c.kategori === 'asts' || c.kategori === 'asas'
  );

  const getOrCreateRecord = (
    list: NilaiMapelSiswa[],
    siswaId: string,
    mapelId: string
  ): { list: NilaiMapelSiswa[]; record: NilaiMapelSiswa } => {
    const existing = list.find(
      (n) =>
        n.siswaId === siswaId &&
        n.mapelId === mapelId &&
        n.kelasId === selectedKelasId &&
        n.tahunAjaran === selectedTahunAjaran &&
        n.semester === selectedSemester
    );
    if (existing) return { list, record: existing };
    const created: NilaiMapelSiswa = {
      id: `nm_${siswaId}_${mapelId}_${selectedKelasId}_${selectedTahunAjaran}_${selectedSemester}`,
      siswaId,
      mapelId,
      kelasId: selectedKelasId,
      tahunAjaran: selectedTahunAjaran,
      semester: selectedSemester,
      nilaiTP: {},
      nilaiKomponen: {},
    };
    return { list: [...list, created], record: created };
  };

  const handleTPScoreChange = (siswaId: string, tpKode: string, rawVal: string) => {
    if (!activeMapel) return;
    const parsed = rawVal.trim() === '' ? null : Math.min(100, Math.max(0, Number(rawVal)));
    updateDb((prev) => {
      const { list, record } = getOrCreateRecord(prev.nilaiMapel, siswaId, activeMapel.id);
      const updated: NilaiMapelSiswa = {
        ...record,
        nilaiTP: {
          ...record.nilaiTP,
          [tpKode]: parsed !== null && !isNaN(parsed) ? parsed : null,
        },
      };
      return {
        ...prev,
        nilaiMapel: list.map((item) => (item.id === record.id ? updated : item)),
      };
    });
  };

  const handleKomponenScoreChange = (siswaId: string, colId: string, rawVal: string) => {
    if (!activeMapel) return;
    const parsed = rawVal.trim() === '' ? null : Math.min(100, Math.max(0, Number(rawVal)));
    updateDb((prev) => {
      const { list, record } = getOrCreateRecord(prev.nilaiMapel, siswaId, activeMapel.id);
      const updated: NilaiMapelSiswa = {
        ...record,
        nilaiKomponen: {
          ...record.nilaiKomponen,
          [colId]: parsed !== null && !isNaN(parsed) ? parsed : null,
        },
      };
      return {
        ...prev,
        nilaiMapel: list.map((item) => (item.id === record.id ? updated : item)),
      };
    });
  };

  const handleOverrideChange = (
    siswaId: string,
    patch: Partial<
      Pick<
        NilaiMapelSiswa,
        | 'tpTertinggiKode'
        | 'tpTerendahKode'
        | 'deskripsiTertinggiManual'
        | 'deskripsiTerendahManual'
        | 'nilaiRaporManual'
      >
    >
  ) => {
    if (!activeMapel) return;
    updateDb((prev) => {
      const { list, record } = getOrCreateRecord(prev.nilaiMapel, siswaId, activeMapel.id);
      const updated: NilaiMapelSiswa = {
        ...record,
        ...patch,
      };
      return {
        ...prev,
        nilaiMapel: list.map((item) => (item.id === record.id ? updated : item)),
      };
    });
  };

  const handleAddQuickScoreCol = (kategori: 'harian' | 'praktik') => {
    const count = db.scoreColumns.filter((c) => c.kategori === kategori).length + 1;
    const kode = kategori === 'harian' ? `NH${count}` : `PR${count}`;
    const nama = kategori === 'harian' ? `Nilai Harian ${count}` : `Nilai Praktik ${count}`;
    updateDb((prev) => ({
      ...prev,
      scoreColumns: [
        ...prev.scoreColumns,
        {
          id: `${kategori}${count}_${Date.now()}`,
          kode,
          nama,
          kategori,
          aktif: true,
        },
      ],
    }));
  };

  const handleDownloadTemplateExcel = () => {
    if (!activeMapel) return;
    if (siswaKelas.length === 0) {
      setImportStatus({
        type: 'error',
        message: 'Belum ada peserta didik di kelas ini untuk dibuatkan template Excel.',
      });
      return;
    }

    const orderedCols = [...harianCols, ...praktikCols, ...astsAsasCols];
    const rows = siswaKelas.map((s) => {
      const rec = db.nilaiMapel.find(
        (n) =>
          n.siswaId === s.id &&
          n.mapelId === activeMapel.id &&
          n.kelasId === selectedKelasId &&
          n.tahunAjaran === selectedTahunAjaran &&
          n.semester === selectedSemester
      );
      const rowObj: Record<string, string | number> = {
        No: s.urut,
        NIS: s.nis || '',
        NISN: s.nisn || '',
        'Nama Siswa': s.nama,
      };
      tpForMapel.forEach((tp) => {
        const val = rec?.nilaiTP?.[tp.kode];
        rowObj[tp.kode] = val !== null && val !== undefined ? val : '';
      });
      orderedCols.forEach((col) => {
        const val = rec?.nilaiKomponen?.[col.id];
        rowObj[col.kode] = val !== null && val !== undefined ? val : '';
      });
      return rowObj;
    });

    const wsNilai = XLSX.utils.json_to_sheet(rows);
    wsNilai['!cols'] = [
      { wch: 5 },
      { wch: 14 },
      { wch: 15 },
      { wch: 30 },
      ...tpForMapel.map(() => ({ wch: 9 })),
      ...orderedCols.map(() => ({ wch: 10 })),
    ];

    const guideRows: Record<string, string>[] = [
      { Kode: 'Mata Pelajaran', Keterangan: `${activeMapel.nama} (${activeMapel.kode})` },
      { Kode: 'Kelas', Keterangan: currentKelas?.nama || selectedKelasId },
      { Kode: 'Tahun Ajaran', Keterangan: selectedTahunAjaran },
      { Kode: 'Semester', Keterangan: selectedSemester },
      {
        Kode: 'Petunjuk Pengisian',
        Keterangan:
          'Isi angka nilai 0-100 pada kolom TP / NH / PR / ASTS / ASAS. Kosongkan sel yang tidak dinilai (jangan ubah NIS/NISN/Nama Siswa).',
      },
      { Kode: '', Keterangan: '' },
      ...tpForMapel.map((tp) => ({
        Kode: tp.kode,
        Keterangan: `Tujuan Pembelajaran: ${tp.deskripsi}`,
      })),
      ...orderedCols.map((col) => ({
        Kode: col.kode,
        Keterangan: `${col.nama} (${col.kategori.toUpperCase()})`,
      })),
    ];
    const wsGuide = XLSX.utils.json_to_sheet(guideRows);
    wsGuide['!cols'] = [{ wch: 22 }, { wch: 75 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, wsNilai, 'Input Nilai');
    XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan & TP');

    const safeName = (str: string) => str.replace(/[\\/:*?"<>|\s]+/g, '_');
    const filename = `Template_Nilai_${safeName(activeMapel.kode)}_Kelas_${safeName(
      currentKelas?.nama || selectedKelasId
    )}.xlsx`;
    XLSX.writeFile(wb, filename);
    setImportStatus({
      type: 'success',
      message: `Template Excel "${filename}" berhasil diunduh.`,
    });
  };

  const handleImportExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeMapel) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const buffer = evt.target?.result;
        if (!buffer) return;
        const wb = XLSX.read(buffer, { type: 'array' });
        const sheetName = wb.SheetNames.includes('Input Nilai')
          ? 'Input Nilai'
          : wb.SheetNames[0];
        const ws = wb.Sheets[sheetName];
        const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });

        if (!rawRows || rawRows.length === 0) {
          setImportStatus({
            type: 'error',
            message: 'File Excel kosong atau tidak memiliki baris data.',
          });
          return;
        }

        // Petakan header kolom di Excel (case-insensitive) ke kode asli
        const headerKeys = Object.keys(rawRows[0] || {});
        const findHeaderKey = (candidates: string[]): string | undefined => {
          const normalized = candidates.map((c) => c.trim().toLowerCase());
          return headerKeys.find((hk) => normalized.includes(hk.trim().toLowerCase()));
        };

        const nisnHeader = findHeaderKey(['NISN']);
        const nisHeader = findHeaderKey(['NIS']);
        const namaHeader = findHeaderKey(['Nama Siswa', 'Nama', 'Nama Murid', 'Nama Peserta Didik']);

        if (!nisnHeader && !nisHeader && !namaHeader) {
          setImportStatus({
            type: 'error',
            message:
              'Format Excel tidak dikenali. Pastikan terdapat kolom "Nama Siswa", "NIS", atau "NISN". Gunakan tombol Template Excel untuk format resmi.',
          });
          return;
        }

        const tpHeaderMap = new Map<string, string>();
        tpForMapel.forEach((tp) => {
          const hk = findHeaderKey([tp.kode]);
          if (hk) tpHeaderMap.set(tp.kode, hk);
        });

        const colHeaderMap = new Map<string, string>();
        activeScoreCols.forEach((col) => {
          const hk = findHeaderKey([col.kode, col.nama]);
          if (hk) colHeaderMap.set(col.id, hk);
        });

        if (tpHeaderMap.size === 0 && colHeaderMap.size === 0) {
          setImportStatus({
            type: 'error',
            message:
              'Tidak ada kolom nilai (TP1.., NH1.., PR1.., ASTS, ASAS) yang cocok di file Excel.',
          });
          return;
        }

        const parseCellScore = (raw: any): number | null => {
          if (raw === null || raw === undefined) return null;
          const str = String(raw).trim().replace(',', '.');
          if (str === '' || str === '-') return null;
          const num = Number(str);
          if (isNaN(num)) return null;
          return Math.min(100, Math.max(0, Math.round(num * 100) / 100));
        };

        const siswaByNisn = new Map<string, string>();
        const siswaByNis = new Map<string, string>();
        const siswaByNama = new Map<string, string>();
        siswaKelas.forEach((s) => {
          if (s.nisn?.trim()) siswaByNisn.set(s.nisn.trim(), s.id);
          if (s.nis?.trim()) siswaByNis.set(s.nis.trim(), s.id);
          if (s.nama?.trim()) siswaByNama.set(s.nama.trim().toLowerCase(), s.id);
        });

        const updatesBySiswa = new Map<
          string,
          { tpPatch: Record<string, number | null>; kompPatch: Record<string, number | null> }
        >();
        let unmatchedCount = 0;

        rawRows.forEach((row) => {
          const rawNisn = nisnHeader ? String(row[nisnHeader] ?? '').trim() : '';
          const rawNis = nisHeader ? String(row[nisHeader] ?? '').trim() : '';
          const rawNama = namaHeader ? String(row[namaHeader] ?? '').trim() : '';

          if (!rawNisn && !rawNis && !rawNama) return;

          const matchedSiswaId =
            (rawNisn && siswaByNisn.get(rawNisn)) ||
            (rawNis && siswaByNis.get(rawNis)) ||
            (rawNama && siswaByNama.get(rawNama.toLowerCase())) ||
            undefined;

          if (!matchedSiswaId) {
            unmatchedCount++;
            return;
          }

          const tpPatch: Record<string, number | null> = {};
          tpHeaderMap.forEach((hk, tpKode) => {
            tpPatch[tpKode] = parseCellScore(row[hk]);
          });

          const kompPatch: Record<string, number | null> = {};
          colHeaderMap.forEach((hk, colId) => {
            kompPatch[colId] = parseCellScore(row[hk]);
          });

          updatesBySiswa.set(matchedSiswaId, { tpPatch, kompPatch });
        });

        if (updatesBySiswa.size === 0) {
          setImportStatus({
            type: 'error',
            message: `Tidak ada data siswa dari Excel yang cocok dengan daftar siswa Kelas ${
              currentKelas?.nama || ''
            }.`,
          });
          return;
        }

        updateDb((prev) => {
          let nextList = [...prev.nilaiMapel];
          updatesBySiswa.forEach(({ tpPatch, kompPatch }, siswaId) => {
            const { list, record } = getOrCreateRecord(nextList, siswaId, activeMapel.id);
            const updated: NilaiMapelSiswa = {
              ...record,
              nilaiTP: { ...record.nilaiTP, ...tpPatch },
              nilaiKomponen: { ...record.nilaiKomponen, ...kompPatch },
            };
            nextList = list.map((item) => (item.id === record.id ? updated : item));
          });
          return {
            ...prev,
            nilaiMapel: nextList,
          };
        });

        setImportStatus({
          type: 'success',
          message: `Berhasil mengimpor nilai Excel untuk ${updatesBySiswa.size} siswa pada mapel ${activeMapel.nama} (Kelas ${
            currentKelas?.nama || ''
          }).${unmatchedCount > 0 ? ` (${unmatchedCount} baris tidak cocok dengan siswa di kelas ini)` : ''}`,
        });
      } catch (err: any) {
        setImportStatus({
          type: 'error',
          message: `Gagal membaca file Excel: ${err?.message || 'Format file tidak valid.'}`,
        });
      }
    };
    reader.readAsArrayBuffer(file);
  };

  return (
    <div className="space-y-4">
      {/* Header & Mapel Selector */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
              Input Nilai Mata Pelajaran {activeMapel?.nama}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              <strong>
                Nilai langsung tersimpan ke Kelas {currentKelas?.nama || '-'} dan otomatis muncul di
                Leger serta Cetak Rapor Wali Kelas.
              </strong>{' '}
              (Sistem rata-rata dihitung dari kolom yang terisi saja)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
                saving || syncingSheets
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <Save className="w-3.5 h-3.5" />
              {saving
                ? 'Menyimpan...'
                : syncingSheets
                ? 'Sinkron Spreadsheet...'
                : lastSaved || 'Tersimpan Otomatis'}
            </span>
            <input
              ref={excelInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleImportExcel}
              className="hidden"
            />
            <button
              type="button"
              onClick={handleDownloadTemplateExcel}
              className="px-2.5 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-lg text-xs font-semibold flex items-center gap-1"
              title="Unduh template format Excel untuk pengisian nilai mapel ini"
            >
              <Download className="w-3.5 h-3.5" /> Template Excel
            </button>
            <button
              type="button"
              onClick={() => excelInputRef.current?.click()}
              className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1 shadow-xs"
              title="Import nilai dari file Excel (.xlsx / .xls)"
            >
              <Upload className="w-3.5 h-3.5" /> Import Excel
            </button>
            {hasPendingSync && db.spreadsheetConfig?.webAppUrl && (
              <button
                type="button"
                onClick={() => saveAndSyncNow()}
                disabled={syncingSheets}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs disabled:opacity-50"
                title="Simpan & kirim nilai yang baru diinput ke Google Spreadsheet sekarang"
              >
                <Save className="w-3.5 h-3.5" />
                {syncingSheets ? 'Menyinkronkan...' : 'Simpan ke Spreadsheet'}
              </button>
            )}
            <button
              onClick={() => syncLatestData()}
              disabled={syncingSheets}
              className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold flex items-center gap-1 disabled:opacity-50"
              title="Muat ulang nilai terbaru dari server / Spreadsheet"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingSheets ? 'animate-spin' : ''}`} />
              Segarkan Nilai
            </button>
            <button
              onClick={() => handleAddQuickScoreCol('harian')}
              className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-semibold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> + Kolom Harian
            </button>
            <button
              onClick={() => handleAddQuickScoreCol('praktik')}
              className="px-2.5 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-lg text-xs font-semibold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> + Kolom Praktik
            </button>
          </div>
        </div>

        {importStatus && (
          <div
            className={`px-3.5 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
              importStatus.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            <div className="flex items-center gap-2">
              {importStatus.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              )}
            <span>{importStatus.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setImportStatus(null)}
              className="p-0.5 rounded hover:bg-black/5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {otherPeriodWithGrades && (
          <div className="px-3.5 py-2.5 rounded-lg border bg-amber-50 border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
              <span>
                Ditemukan data nilai untuk mapel <strong>{activeMapel?.nama}</strong> di{' '}
                <strong>
                  Tahun {otherPeriodWithGrades.tahunAjaran} • Semester{' '}
                  {otherPeriodWithGrades.semester}
                </strong>{' '}
                (saat ini Anda membuka Tahun {selectedTahunAjaran} • Semester {selectedSemester}).
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedTahunAjaran(otherPeriodWithGrades.tahunAjaran);
                  setSelectedSemester(
                    otherPeriodWithGrades.semester as '1 (Satu)' | '2 (Dua)'
                  );
                }}
                className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold"
              >
                Buka Periode Tersebut
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!activeMapel) return;
                  const fromTahun = otherPeriodWithGrades.tahunAjaran;
                  const fromSem = otherPeriodWithGrades.semester;
                  if (
                    !confirm(
                      `Pindahkan semua nilai mapel ${activeMapel.nama} di kelas ini dari Tahun ${fromTahun} (${fromSem}) ke Tahun ${selectedTahunAjaran} (${selectedSemester})?\n\nData di periode lama akan dipindahkan ke periode aktif saat ini.`
                    )
                  ) {
                    return;
                  }
                  updateDb((prev) => {
                    const nextList = [...prev.nilaiMapel];
                    const toMove = nextList.filter(
                      (n) =>
                        n.mapelId === activeMapel.id &&
                        n.kelasId === selectedKelasId &&
                        n.tahunAjaran === fromTahun &&
                        n.semester === fromSem
                    );
                    const remaining = nextList.filter(
                      (n) =>
                        !(
                          n.mapelId === activeMapel.id &&
                          n.kelasId === selectedKelasId &&
                          n.tahunAjaran === fromTahun &&
                          n.semester === fromSem
                        )
                    );
                    for (const item of toMove) {
                      const targetIdx = remaining.findIndex(
                        (n) =>
                          n.siswaId === item.siswaId &&
                          n.mapelId === item.mapelId &&
                          n.kelasId === item.kelasId &&
                          n.tahunAjaran === selectedTahunAjaran &&
                          n.semester === selectedSemester
                      );
                      const movedItem = {
                        ...item,
                        tahunAjaran: selectedTahunAjaran,
                        semester: selectedSemester,
                      };
                      if (targetIdx >= 0) {
                        const existing = remaining[targetIdx];
                        remaining[targetIdx] = {
                          ...existing,
                          ...movedItem,
                          nilaiTP: { ...existing.nilaiTP, ...movedItem.nilaiTP },
                          nilaiKomponen: { ...existing.nilaiKomponen, ...movedItem.nilaiKomponen },
                        };
                      } else {
                        remaining.push(movedItem);
                      }
                    }
                    return { ...prev, nilaiMapel: remaining };
                  });
                  if (db.spreadsheetConfig?.autoSync && db.spreadsheetConfig?.webAppUrl) {
                    setTimeout(() => {
                      pushToGoogleSheets();
                    }, 450);
                  }
                }}
                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                Pindahkan Nilai ke {selectedTahunAjaran}
              </button>
            </div>
          </div>
        )}

        {/* Pilihan Kelas Langsung untuk Guru Mapel, Wali Kelas, & Admin */}
        {allowedKelasList.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            <span className="text-xs font-semibold text-slate-600 mr-1">Target Kelas:</span>
            {allowedKelasList.map((k) => {
              const isOwnWaliClass =
                currentUser?.role === 'wali_kelas' && currentUser.kelasId === k.id;
              return (
                <button
                  key={k.id}
                  onClick={() => setSelectedKelasId(k.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                    selectedKelasId === k.id
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Kelas {k.nama}
                  {isOwnWaliClass ? ' (Kelas Wali)' : ''}
                </button>
              );
            })}
          </div>
        )}

        {/* Info Mapel yang Diampu */}
        {(currentUser?.role === 'wali_kelas' || currentUser?.role === 'guru_mapel') &&
          currentUser.mapelIds &&
          currentUser.mapelIds.length > 0 && (
            <div className="px-3 py-2 rounded-lg bg-indigo-50/70 border border-indigo-200 text-xs text-indigo-900 flex flex-wrap items-center justify-between gap-2">
              <span>
                {currentUser.role === 'wali_kelas' ? (
                  <>
                    Anda mengampu <strong>{availableMapels.length} mata pelajaran</strong>. Anda
                    dapat menginput nilai ke kelas perwalian maupun <strong>kelas lain</strong> di
                    atas; nilai otomatis masuk ke rapor masing-masing kelas.
                  </>
                ) : (
                  <>
                    Anda login sebagai <strong>Guru Mapel</strong> ({availableMapels.length} mapel
                    diampu). Nilai yang Anda input pada <strong>Kelas {currentKelas?.nama}</strong>{' '}
                    langsung masuk ke data rapor Wali Kelas.
                  </>
                )}
              </span>
            </div>
          )}

        {/* Mapel Tabs */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
          {availableMapels.map((m) => {
            const isPilihan = m.kelompok === 'Pilihan';
            const isPrintedInClass = isMapelPilihanIncluded(
              db.raporMapelPilihanConfig,
              selectedKelasId,
              m
            );
            return (
              <button
                key={m.id}
                onClick={() => setSelectedMapelId(m.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 ${
                  activeMapel?.id === m.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <span>
                  {m.urutan}. {m.nama}
                </span>
                {isPilihan && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      activeMapel?.id === m.id
                        ? 'bg-white/20 text-white'
                        : isPrintedInClass
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                    title={
                      isPrintedInClass
                        ? 'Mapel Pilihan ini diceklis masuk ke cetak rapor kelas ini'
                        : 'Mapel Pilihan ini tidak diceklis di cetak rapor kelas ini (tetap bisa diinput nilainya)'
                    }
                  >
                    {isPrintedInClass ? 'Pilihan ✓' : 'Pilihan (Off Cetak)'}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Toggle Filter Kolom agar tabel nyaman dilihat */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold text-slate-600 flex items-center gap-1">
              <SlidersHorizontal className="w-3.5 h-3.5" /> Tampilkan Grup Kolom:
            </span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showTPColumns}
                onChange={(e) => setShowTPColumns(e.target.checked)}
                className="accent-emerald-600"
              />
              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-semibold">
                Nilai TP ({tpForMapel.length})
              </span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showHarianColumns}
                onChange={(e) => setShowHarianColumns(e.target.checked)}
                className="accent-blue-600"
              />
              <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 font-semibold">
                Nilai Harian ({harianCols.length})
              </span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showPraktikColumns}
                onChange={(e) => setShowPraktikColumns(e.target.checked)}
                className="accent-purple-600"
              />
              <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-800 font-semibold">
                Nilai Praktik ({praktikCols.length})
              </span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showAstsAsasColumns}
                onChange={(e) => setShowAstsAsasColumns(e.target.checked)}
                className="accent-amber-600"
              />
              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-semibold">
                ASTS & ASAS ({astsAsasCols.length})
              </span>
            </label>
          </div>
          <span className="text-[11px] text-slate-500">
            Tip: Kosongkan sel yang tidak dinilai (jangan diisi 0 agar tidak menurunkan rata-rata).
          </span>
        </div>
      </div>

      {/* Spreadsheet Input Nilai */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-slate-100 text-slate-700 uppercase font-bold">
              <th rowSpan={2} className="p-2 border border-slate-200 w-10 text-center">
                No
              </th>
              <th rowSpan={2} className="p-2 border border-slate-200 min-w-[180px] text-left">
                Nama Siswa
              </th>
              {showTPColumns && tpForMapel.length > 0 && (
                <th
                  colSpan={tpForMapel.length}
                  className="p-1.5 border border-slate-200 bg-emerald-50 text-emerald-900 text-center"
                >
                  Nilai Tujuan Pembelajaran
                </th>
              )}
              {showHarianColumns && harianCols.length > 0 && (
                <th
                  colSpan={harianCols.length}
                  className="p-1.5 border border-slate-200 bg-blue-50 text-blue-900 text-center"
                >
                  Nilai Harian
                </th>
              )}
              {showPraktikColumns && praktikCols.length > 0 && (
                <th
                  colSpan={praktikCols.length}
                  className="p-1.5 border border-slate-200 bg-purple-50 text-purple-900 text-center"
                >
                  Nilai Praktik
                </th>
              )}
              {showAstsAsasColumns && astsAsasCols.length > 0 && (
                <th
                  colSpan={astsAsasCols.length}
                  className="p-1.5 border border-slate-200 bg-amber-50 text-amber-900 text-center"
                >
                  Sumatif
                </th>
              )}
              <th
                rowSpan={2}
                className="p-2 border border-slate-200 w-16 bg-indigo-50 text-indigo-950 text-center"
                title="Rata-rata dibulatkan dari semua kolom yang diisi"
              >
                NR
              </th>
              <th rowSpan={2} className="p-2 border border-slate-200 min-w-[230px] text-left">
                Capaian Kompetensi Tertinggi (Maksimal)
              </th>
              <th rowSpan={2} className="p-2 border border-slate-200 min-w-[230px] text-left">
                Capaian Kompetensi Terendah (Minimum)
              </th>
              <th rowSpan={2} className="p-2 border border-slate-200 w-16 text-center">
                Kustom
              </th>
            </tr>
            <tr className="bg-slate-50 text-slate-700 font-bold">
              {showTPColumns &&
                tpForMapel.map((tp) => (
                  <th
                    key={tp.id}
                    className="p-1.5 border border-slate-200 w-14 text-center bg-emerald-50/60 text-emerald-900 cursor-help"
                    title={`${tp.kode}: ${tp.deskripsi}`}
                  >
                    {tp.kode}
                  </th>
                ))}
              {showHarianColumns &&
                harianCols.map((col) => (
                  <th
                    key={col.id}
                    className="p-1.5 border border-slate-200 w-14 text-center bg-blue-50/60 text-blue-900"
                    title={col.nama}
                  >
                    {col.kode}
                  </th>
                ))}
              {showPraktikColumns &&
                praktikCols.map((col) => (
                  <th
                    key={col.id}
                    className="p-1.5 border border-slate-200 w-14 text-center bg-purple-50/60 text-purple-900"
                    title={col.nama}
                  >
                    {col.kode}
                  </th>
                ))}
              {showAstsAsasColumns &&
                astsAsasCols.map((col) => (
                  <th
                    key={col.id}
                    className="p-1.5 border border-slate-200 w-14 text-center bg-amber-50/60 text-amber-900"
                    title={col.nama}
                  >
                    {col.kode}
                  </th>
                ))}
            </tr>
          </thead>
          <tbody>
            {siswaKelas.map((s) => {
              const rec = db.nilaiMapel.find(
                (n) =>
                  n.siswaId === s.id &&
                  n.mapelId === activeMapel?.id &&
                  n.kelasId === selectedKelasId &&
                  n.tahunAjaran === selectedTahunAjaran &&
                  n.semester === selectedSemester
              );
              const calc = calculateSubjectGrade(rec, tpForMapel, db.scoreColumns, db.kktpList, {
                namaSiswa: s.nama,
                sapaan: db.school.sapaanDeskripsi,
              });

              return (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="p-1.5 border border-slate-200 text-center font-semibold text-slate-600">
                    {s.urut}
                  </td>
                  <td className="p-1.5 border border-slate-200 font-semibold text-slate-900">
                    {s.nama}
                  </td>

                  {/* TP Score Cells */}
                  {showTPColumns &&
                    tpForMapel.map((tp) => {
                      const val = rec?.nilaiTP?.[tp.kode];
                      return (
                        <td key={tp.id} className="p-1 border border-slate-200 text-center">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={val ?? ''}
                            placeholder="-"
                            onChange={(e) => handleTPScoreChange(s.id, tp.kode, e.target.value)}
                            className="w-12 py-1 text-center rounded border border-transparent hover:border-emerald-300 focus:border-emerald-600 focus:bg-emerald-50/30 outline-none font-medium"
                          />
                        </td>
                      );
                    })}

                  {/* Nilai Harian Cells */}
                  {showHarianColumns &&
                    harianCols.map((col) => {
                      const val = rec?.nilaiKomponen?.[col.id];
                      return (
                        <td key={col.id} className="p-1 border border-slate-200 text-center">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={val ?? ''}
                            placeholder="-"
                            onChange={(e) =>
                              handleKomponenScoreChange(s.id, col.id, e.target.value)
                            }
                            className="w-12 py-1 text-center rounded border border-transparent hover:border-blue-300 focus:border-blue-600 focus:bg-blue-50/30 outline-none font-medium"
                          />
                        </td>
                      );
                    })}

                  {/* Nilai Praktik Cells */}
                  {showPraktikColumns &&
                    praktikCols.map((col) => {
                      const val = rec?.nilaiKomponen?.[col.id];
                      return (
                        <td key={col.id} className="p-1 border border-slate-200 text-center">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={val ?? ''}
                            placeholder="-"
                            onChange={(e) =>
                              handleKomponenScoreChange(s.id, col.id, e.target.value)
                            }
                            className="w-12 py-1 text-center rounded border border-transparent hover:border-purple-300 focus:border-purple-600 focus:bg-purple-50/30 outline-none font-medium"
                          />
                        </td>
                      );
                    })}

                  {/* ASTS & ASAS Cells */}
                  {showAstsAsasColumns &&
                    astsAsasCols.map((col) => {
                      const val = rec?.nilaiKomponen?.[col.id];
                      return (
                        <td key={col.id} className="p-1 border border-slate-200 text-center">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={val ?? ''}
                            placeholder="-"
                            onChange={(e) =>
                              handleKomponenScoreChange(s.id, col.id, e.target.value)
                            }
                            className="w-12 py-1 text-center rounded border border-transparent hover:border-amber-300 focus:border-amber-600 focus:bg-amber-50/30 outline-none font-semibold"
                          />
                        </td>
                      );
                    })}

                  {/* NR (Nilai Rapor) */}
                  <td className="p-1.5 border border-slate-200 text-center bg-indigo-50/60">
                    <div className="font-bold text-sm text-indigo-900">
                      {calc.nilaiAkhir ?? '-'}
                    </div>
                    {calc.jumlahKomponenTerisi > 0 && (
                      <div className="text-[10px] text-slate-500">
                        ({calc.jumlahKomponenTerisi} nilai)
                      </div>
                    )}
                  </td>

                  {/* Capaian Tertinggi */}
                  <td className="p-2 border border-slate-200 text-[11px] text-slate-700 leading-snug">
                    {calc.capaianTertinggi || (
                      <span className="text-slate-400 italic">Belum ada nilai</span>
                    )}
                  </td>

                  {/* Capaian Terendah */}
                  <td className="p-2 border border-slate-200 text-[11px] text-slate-700 leading-snug">
                    {calc.capaianTerendah || (
                      <span className="text-slate-400 italic">Belum ada nilai</span>
                    )}
                  </td>

                  {/* Button Edit Manual / Pilih TP */}
                  <td className="p-1.5 border border-slate-200 text-center">
                    <button
                      onClick={() => setEditingDescSiswaId(s.id)}
                      className="px-2 py-1 rounded bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-700 font-semibold inline-flex items-center gap-1"
                      title="Pilih TP atau Edit Deskripsi Manual"
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Reference Box for TP Descriptions */}
      <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 text-xs space-y-2">
        <div className="font-bold text-slate-700 flex items-center gap-1.5">
          <Info className="w-4 h-4 text-indigo-600" />
          Referensi Kode Tujuan Pembelajaran ({activeMapel?.nama}):
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
          {tpForMapel.map((tp) => (
            <div key={tp.id} className="text-slate-600">
              <span className="font-mono font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded mr-1.5">
                {tp.kode}
              </span>
              {tp.deskripsi}
            </div>
          ))}
        </div>
      </div>

      {/* Modal Kustomisasi TP / Deskripsi Manual (Berguna bila guru hanya mengisi Nilai Harian/Praktik/ASAS tanpa nilai TP) */}
      {editingDescSiswaId && activeMapel && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4">
            {(() => {
              const siswa = siswaKelas.find((s) => s.id === editingDescSiswaId);
              const rec = db.nilaiMapel.find(
                (n) =>
                  n.siswaId === editingDescSiswaId &&
                  n.mapelId === activeMapel.id &&
                  n.kelasId === selectedKelasId &&
                  n.tahunAjaran === selectedTahunAjaran &&
                  n.semester === selectedSemester
              );
              const calc = calculateSubjectGrade(rec, tpForMapel, db.scoreColumns, db.kktpList, {
                namaSiswa: siswa?.nama,
                sapaan: db.school.sapaanDeskripsi,
              });

              return (
                <>
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        Kustomisasi Capaian Rapor — {siswa?.nama}
                      </h3>
                      <p className="text-xs text-slate-500">
                        Mata Pelajaran: <strong>{activeMapel.nama}</strong> (Nilai Akhir:{' '}
                        <strong>{calc.nilaiAkhir ?? '-'}</strong>)
                      </p>
                    </div>
                    <button
                      onClick={() => setEditingDescSiswaId(null)}
                      className="p-1 rounded-lg hover:bg-slate-100"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Pilih TP untuk Capaian Tertinggi (Opsional jika tidak mengisi nilai per TP)
                      </label>
                      <select
                        value={rec?.tpTertinggiKode || ''}
                        onChange={(e) =>
                          handleOverrideChange(editingDescSiswaId, {
                            tpTertinggiKode: e.target.value || undefined,
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
                      >
                        <option value="">-- Otomatis dari Nilai TP Tertinggi --</option>
                        {tpForMapel.map((tp) => (
                          <option key={tp.id} value={tp.kode}>
                            {tp.kode} — {tp.deskripsi}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Pilih TP untuk Capaian Terendah (Opsional jika tidak mengisi nilai per TP)
                      </label>
                      <select
                        value={rec?.tpTerendahKode || ''}
                        onChange={(e) =>
                          handleOverrideChange(editingDescSiswaId, {
                            tpTerendahKode: e.target.value || undefined,
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
                      >
                        <option value="">-- Otomatis dari Nilai TP Terendah --</option>
                        {tpForMapel.map((tp) => (
                          <option key={tp.id} value={tp.kode}>
                            {tp.kode} — {tp.deskripsi}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Override Deskripsi Capaian Tertinggi Manual (Kosongkan untuk otomatis)
                      </label>
                      <textarea
                        rows={2}
                        placeholder={calc.capaianTertinggi}
                        value={rec?.deskripsiTertinggiManual || ''}
                        onChange={(e) =>
                          handleOverrideChange(editingDescSiswaId, {
                            deskripsiTertinggiManual: e.target.value,
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Override Deskripsi Capaian Terendah Manual (Kosongkan untuk otomatis)
                      </label>
                      <textarea
                        rows={2}
                        placeholder={calc.capaianTerendah}
                        value={rec?.deskripsiTerendahManual || ''}
                        onChange={(e) =>
                          handleOverrideChange(editingDescSiswaId, {
                            deskripsiTerendahManual: e.target.value,
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end pt-3 border-t border-slate-200">
                    <button
                      onClick={() => setEditingDescSiswaId(null)}
                      className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-xs font-semibold flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Simpan & Tutup
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
