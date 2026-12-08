'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import {
  buildRaporSubjectRows,
  calculateSubjectGrade,
  generateKokurikulerDescriptions,
} from '@/lib/grading';
import { RaporMapelGabunganItem, Siswa } from '@/lib/types';
import { filterSiswaByKelasAndYear, normalizeDateToYMD } from '@/lib/studentUtils';
import {
  getPrintableMapelsForClass,
  getTPsForMapelAndClass,
  isMapelPilihanIncluded,
} from '@/lib/dbMerge';
import {
  Printer,
  BookOpen,
  FileCheck,
  UserCheck,
  Tag,
  ClipboardList,
  ArrowLeftRight,
  Users,
  User,
  Type,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Layers,
  Plus,
  Trash2,
} from 'lucide-react';

type PrintDocType =
  | 'rapor'
  | 'cover'
  | 'identitas'
  | 'pindah'
  | 'penerimaan'
  | 'label';

type PrintFontFamily = 'times' | 'arial' | 'calibri';

const FONT_FAMILY_MAP: Record<PrintFontFamily, string> = {
  times: '"Times New Roman", Times, serif',
  arial: 'Arial, Helvetica, sans-serif',
  calibri: 'Calibri, "Segoe UI", sans-serif',
};

function formatIndonesianDate(isoDate: string): string {
  if (!isoDate) return '-';
  const cleanYmd = normalizeDateToYMD(isoDate);
  const months = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  const parts = cleanYmd.split('-');
  if (parts.length !== 3) return isoDate;
  const year = parts[0];
  const monthIdx = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  return `${day} ${months[monthIdx] || parts[1]} ${year}`;
}

export function PrintCenterModule() {
  const {
    db,
    updateDb,
    selectedKelasId,
    selectedTahunAjaran,
    selectedSemester,
    syncLatestData,
    syncingSheets,
  } = useApp();

  useEffect(() => {
    syncLatestData({ silent: true });
  }, [syncLatestData]);

  const currentKelas = db.kelasList.find((k) => k.id === selectedKelasId) || db.kelasList[0];
  const siswaKelas = filterSiswaByKelasAndYear(db.siswaList, selectedKelasId, selectedTahunAjaran);

  const [docType, setDocType] = useState<PrintDocType>('rapor');
  const [printMode, setPrintMode] = useState<'single' | 'all'>('single');
  const [printFont, setPrintFont] = useState<PrintFontFamily>('times');
  const [selectedSiswaId, setSelectedSiswaId] = useState<string>(
    siswaKelas[0]?.id || 'sis_1'
  );
  const [showGabungPanel, setShowGabungPanel] = useState<boolean>(false);

  const allPilihanMapels = db.mapelList
    .filter(
      (m) =>
        m.aktif &&
        (!m.jenjang?.length || m.jenjang.includes(db.school.jenjang)) &&
        m.kelompok === 'Pilihan'
    )
    .sort((a, b) => a.urutan - b.urutan);

  const activeMapels = getPrintableMapelsForClass(db, selectedKelasId);

  const handleToggleMapelPilihan = (mapelId: string, checked: boolean) => {
    updateDb((prev) => ({
      ...prev,
      raporMapelPilihanConfig: {
        ...(prev.raporMapelPilihanConfig || {}),
        [selectedKelasId]: {
          ...((prev.raporMapelPilihanConfig || {})[selectedKelasId] || {}),
          [mapelId]: checked,
        },
      },
    }));
  };

  const handleSetAllPilihan = (checked: boolean) => {
    const patch: Record<string, boolean> = {};
    allPilihanMapels.forEach((m) => {
      patch[m.id] = checked;
    });
    updateDb((prev) => ({
      ...prev,
      raporMapelPilihanConfig: {
        ...(prev.raporMapelPilihanConfig || {}),
        [selectedKelasId]: {
          ...((prev.raporMapelPilihanConfig || {})[selectedKelasId] || {}),
          ...patch,
        },
      },
    }));
  };

  const allJenjangMapels = db.mapelList
    .filter((m) => m.aktif && (!m.jenjang?.length || m.jenjang.includes(db.school.jenjang)))
    .sort((a, b) => a.urutan - b.urutan);

  const kelasGabunganList: RaporMapelGabunganItem[] =
    db.raporMapelGabunganConfig?.[selectedKelasId] || [];

  const updateKelasGabungan = (nextItems: RaporMapelGabunganItem[]) => {
    updateDb((prev) => ({
      ...prev,
      raporMapelGabunganConfig: {
        ...(prev.raporMapelGabunganConfig || {}),
        [selectedKelasId]: nextItems,
      },
    }));
  };

  const handleCreatePresetIpaIps = () => {
    const ipaKeywords = ['biologi', 'fisika', 'kimia', 'matematika tingkat lanjut', 'mtk lanjut'];
    const ipsKeywords = ['ekonomi', 'geografi', 'sosiologi', 'sejarah peminatan'];

    const ipaIds = allJenjangMapels
      .filter((m) => ipaKeywords.some((kw) => m.nama.toLowerCase().includes(kw)))
      .map((m) => m.id);
    const ipsIds = allJenjangMapels
      .filter((m) => ipsKeywords.some((kw) => m.nama.toLowerCase().includes(kw)))
      .map((m) => m.id);

    const newPreset: RaporMapelGabunganItem[] = [
      {
        id: `gab_ipa_${selectedKelasId}_${Date.now()}`,
        nama: 'Ilmu Pengetahuan Alam (IPA)',
        urutan: 5,
        sourceMapelIds: ipaIds,
        aktif: true,
      },
      {
        id: `gab_ips_${selectedKelasId}_${Date.now() + 1}`,
        nama: 'Ilmu Pengetahuan Sosial (IPS)',
        urutan: 6,
        sourceMapelIds: ipsIds,
        aktif: true,
      },
    ];
    updateKelasGabungan(newPreset);
    setShowGabungPanel(true);
  };

  const handleAddGabunganGroup = () => {
    const nextItem: RaporMapelGabunganItem = {
      id: `gab_${selectedKelasId}_${Date.now()}`,
      nama: 'Mapel Gabungan Baru',
      urutan: allJenjangMapels.length + kelasGabunganList.length + 1,
      sourceMapelIds: [],
      aktif: true,
    };
    updateKelasGabungan([...kelasGabunganList, nextItem]);
    setShowGabungPanel(true);
  };

  const handleUpdateGabunganGroup = (
    id: string,
    patch: Partial<RaporMapelGabunganItem>
  ) => {
    updateKelasGabungan(
      kelasGabunganList.map((g) => (g.id === id ? { ...g, ...patch } : g))
    );
  };

  const handleToggleGabunganSource = (groupId: string, mapelId: string) => {
    const target = kelasGabunganList.find((g) => g.id === groupId);
    if (!target) return;
    const exists = target.sourceMapelIds.includes(mapelId);
    const nextIds = exists
      ? target.sourceMapelIds.filter((id) => id !== mapelId)
      : [...target.sourceMapelIds, mapelId];
    handleUpdateGabunganGroup(groupId, { sourceMapelIds: nextIds });
  };

  const handleDeleteGabunganGroup = (id: string) => {
    updateKelasGabungan(kelasGabunganList.filter((g) => g.id !== id));
  };

  const activeEkskuls = db.ekskulList
    .filter((e) => e.aktif)
    .sort((a, b) => a.urutan - b.urutan);

  const kokurikulerConfig =
    db.kokurikulerConfigs.find(
      (c) =>
        c.kelasId === selectedKelasId &&
        c.tahunAjaran === selectedTahunAjaran &&
        c.semester === selectedSemester
    ) || db.kokurikulerConfigs[0];

  const targetStudents: Siswa[] =
    printMode === 'all'
      ? siswaKelas
      : siswaKelas.filter((s) => s.id === selectedSiswaId).length > 0
      ? siswaKelas.filter((s) => s.id === selectedSiswaId)
      : siswaKelas.slice(0, 1);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Control Toolbar (Hidden when printing) */}
      <div className="no-print bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <Printer className="w-5 h-5 text-indigo-600" />
              Cetak Rapor Kelas {currentKelas?.nama}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Font Family Selector (Times New Roman, Arial, Calibri) */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-xs">
              <Type className="w-3.5 h-3.5 text-slate-600" />
              <span className="text-slate-600 font-medium">Font:</span>
              <select
                value={printFont}
                onChange={(e) => setPrintFont(e.target.value as PrintFontFamily)}
                className="bg-transparent font-bold text-slate-800 outline-none cursor-pointer"
              >
                <option value="times">Times New Roman</option>
                <option value="arial">Arial</option>
                <option value="calibri">Calibri</option>
              </select>
            </div>

            {/* Mode Single vs Bulk 1 Kelas */}
            {docType !== 'penerimaan' && docType !== 'label' && (
              <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
                <button
                  onClick={() => setPrintMode('single')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                    printMode === 'single'
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <User className="w-3.5 h-3.5" /> Per Siswa
                </button>
                <button
                  onClick={() => setPrintMode('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                    printMode === 'all'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" /> Cetak Massal 1 Kelas ({siswaKelas.length})
                </button>
              </div>
            )}

            {printMode === 'single' && docType !== 'penerimaan' && docType !== 'label' && (
              <select
                value={selectedSiswaId}
                onChange={(e) => setSelectedSiswaId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-slate-50"
              >
                {siswaKelas.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.urut}. {s.nama} ({s.nis})
                  </option>
                ))}
              </select>
            )}

            <button
              onClick={() => syncLatestData()}
              disabled={syncingSheets}
              className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              title="Tarik nilai terbaru dari Guru Mapel dan Spreadsheet"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingSheets ? 'animate-spin' : ''}`} />
              Segarkan Nilai Mapel
            </button>

            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-md"
            >
              <Printer className="w-4 h-4" />
              Cetak / Simpan PDF Sekarang
            </button>
          </div>
        </div>

        {/* Ceklis Mata Pelajaran Pilihan untuk Cetak Rapor Kelas Ini */}
        {allPilihanMapels.length > 0 && (
          <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-bold text-indigo-950">
                  Ceklis Mata Pelajaran Pilihan untuk Cetak Rapor — Kelas {currentKelas?.nama}:
                </span>
                <span className="text-[11px] text-indigo-700 block sm:inline sm:ml-2">
                  (Hilangkan ceklis jika mapel pilihan tidak dicetak di kelas ini)
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => handleSetAllPilihan(true)}
                  className="text-indigo-700 hover:underline"
                >
                  Ceklis Semua
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => handleSetAllPilihan(false)}
                  className="text-rose-600 hover:underline"
                >
                  Kosongkan Ceklis
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {allPilihanMapels.map((m) => {
                const checked = isMapelPilihanIncluded(
                  db.raporMapelPilihanConfig,
                  selectedKelasId,
                  m
                );
                return (
                  <label
                    key={m.id}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition select-none ${
                      checked
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => handleToggleMapelPilihan(m.id, e.target.checked)}
                      className="w-3.5 h-3.5 accent-white cursor-pointer"
                    />
                    <span>
                      {m.nama} ({m.kode})
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {/* Panel Pengaturan Rekap / Gabung Mapel di Cetak Rapor (contoh: IPA & IPS untuk Kelas X) */}
        {docType === 'rapor' && (
          <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-teal-700 shrink-0" />
                <div>
                  <span className="font-bold text-teal-950">
                    Rekap Gabung Mapel di Cetak Rapor (IPA / IPS) — Kelas {currentKelas?.nama}
                  </span>
                  <span className="text-[11px] text-teal-700 block sm:inline sm:ml-2">
                    (Input Nilai &amp; Leger tetap semua mapel; di rapor kelas ini dirata-ratakan)
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {kelasGabunganList.length === 0 && (
                  <button
                    type="button"
                    onClick={handleCreatePresetIpaIps}
                    className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold"
                  >
                    + Buat Paket IPA &amp; IPS (Kelas X)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowGabungPanel(!showGabungPanel)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-teal-300 text-teal-800 hover:bg-teal-100 text-[11px] font-semibold"
                >
                  {showGabungPanel
                    ? 'Tutup Pengaturan Gabung'
                    : `Atur Gabung Mapel (${kelasGabunganList.filter((g) => g.aktif).length} Aktif)`}
                </button>
              </div>
            </div>

            {showGabungPanel && (
              <div className="space-y-3 pt-2 border-t border-teal-200/80">
                {kelasGabunganList.map((grp) => (
                  <div
                    key={grp.id}
                    className="p-3 rounded-lg bg-white border border-teal-200 space-y-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2 justify-between">
                      <div className="flex flex-wrap items-center gap-2 flex-1">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-teal-900">
                          <input
                            type="checkbox"
                            checked={grp.aktif}
                            onChange={(e) =>
                              handleUpdateGabunganGroup(grp.id, { aktif: e.target.checked })
                            }
                            className="w-4 h-4 accent-teal-700 cursor-pointer"
                          />
                          <span>Aktif</span>
                        </label>
                        <input
                          type="text"
                          value={grp.nama}
                          onChange={(e) =>
                            handleUpdateGabunganGroup(grp.id, { nama: e.target.value })
                          }
                          placeholder="Nama di Rapor (mis: Ilmu Pengetahuan Alam (IPA))"
                          className="flex-1 min-w-[220px] px-2.5 py-1 rounded border border-slate-300 font-bold text-slate-800"
                        />
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] text-slate-500">Urutan:</span>
                          <input
                            type="number"
                            min={1}
                            value={grp.urutan}
                            onChange={(e) =>
                              handleUpdateGabunganGroup(grp.id, {
                                urutan: Number(e.target.value) || 1,
                              })
                            }
                            className="w-14 px-2 py-1 text-center rounded border border-slate-300 font-semibold"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteGabunganGroup(grp.id)}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded"
                        title="Hapus grup gabungan ini"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div>
                      <div className="text-[11px] font-semibold text-slate-600 mb-1.5">
                        Pilih Mapel yang Dirata-ratakan ke &ldquo;{grp.nama}&rdquo;:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {allJenjangMapels.map((m) => {
                          const selected = grp.sourceMapelIds.includes(m.id);
                          return (
                            <label
                              key={m.id}
                              className={`px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1 transition ${
                                selected
                                  ? 'bg-teal-700 text-white border-teal-700'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={() => handleToggleGabunganSource(grp.id, m.id)}
                                className="hidden"
                              />
                              <span>
                                {m.nama} ({m.kode})
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ))}

                <div className="flex justify-between items-center">
                  <button
                    type="button"
                    onClick={handleAddGabunganGroup}
                    className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Grup Gabungan Lain
                  </button>
                  {kelasGabunganList.length > 0 && (
                    <span className="text-[11px] text-teal-800">
                      Mapel yang dicentang di atas otomatis dilebur pada cetakan rapor Kelas{' '}
                      <strong>{currentKelas?.nama}</strong> saja.
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Status Kelengkapan Nilai per Mapel (otomatis tergabung dari Guru Mapel & Wali Kelas) */}
        {siswaKelas.length > 0 && activeMapels.length > 0 && (
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-700">
                Status Data Nilai Masuk — Kelas {currentKelas?.nama} ({siswaKelas.length} Siswa):
              </span>
              <span className="text-[11px] text-slate-500">
                Otomatis menggabungkan nilai inputan Guru Mapel &amp; Wali Kelas
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activeMapels.map((m) => {
                const filledCount = siswaKelas.filter((s) => {
                  const rec = db.nilaiMapel.find(
                    (n) =>
                      n.siswaId === s.id &&
                      n.mapelId === m.id &&
                      n.kelasId === selectedKelasId &&
                      n.tahunAjaran === selectedTahunAjaran &&
                      n.semester === selectedSemester
                  );
                  const tps = getTPsForMapelAndClass(db.tpList, m.id, selectedKelasId);
                  const calc = calculateSubjectGrade(rec, tps, db.scoreColumns, db.kktpList);
                  return calc.nilaiAkhir !== null;
                }).length;
                const complete = filledCount === siswaKelas.length;
                const partial = filledCount > 0 && filledCount < siswaKelas.length;
                return (
                  <span
                    key={m.id}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                      complete
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : partial
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-white text-slate-500 border-slate-200'
                    }`}
                    title={`${m.nama}: ${filledCount} dari ${siswaKelas.length} siswa sudah memiliki nilai`}
                  >
                    {complete ? (
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    ) : partial ? (
                      <AlertCircle className="w-3 h-3 text-amber-600" />
                    ) : null}
                    <span>{m.kode}</span>
                    <span className="opacity-75">
                      ({filledCount}/{siswaKelas.length})
                    </span>
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* Document Type Selector Tabs */}
        <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-100">
          <button
            onClick={() => setDocType('rapor')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
              docType === 'rapor'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <FileCheck className="w-4 h-4" />
            Rapor Hasil Belajar
          </button>
          <button
            onClick={() => setDocType('cover')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
              docType === 'cover'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Sampul Rapor
          </button>
          <button
            onClick={() => setDocType('identitas')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
              docType === 'identitas'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            Identitas Sekolah & Peserta Didik
          </button>
          <button
            onClick={() => setDocType('pindah')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
              docType === 'pindah'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <ArrowLeftRight className="w-4 h-4" />
            Keterangan Pindah Sekolah
          </button>
          <button
            onClick={() => setDocType('penerimaan')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
              docType === 'penerimaan'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            Daftar Penerimaan Rapor
          </button>
          <button
            onClick={() => setDocType('label')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
              docType === 'label'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Tag className="w-4 h-4" />
            Label Nama Map Rapor
          </button>
        </div>
      </div>

      {/* PRINTABLE AREA */}
      <div
        className="space-y-8 print:space-y-0"
        style={{ fontFamily: FONT_FAMILY_MAP[printFont] }}
      >
        {/* 1. CETAK RAPOR HASIL BELAJAR (Sesuai Sheet 'Cetak Rapor') */}
        {docType === 'rapor' &&
          targetStudents.map((siswa, sIdx) => {
            const kokuRec = db.nilaiKokurikuler.find(
              (n) =>
                n.siswaId === siswa.id &&
                n.kelasId === selectedKelasId &&
                n.tahunAjaran === selectedTahunAjaran &&
                n.semester === selectedSemester
            );
            const kokuDesc = generateKokurikulerDescriptions(kokurikulerConfig, kokuRec, {
              namaSiswa: siswa.nama,
              sapaan: db.school.sapaanDeskripsi,
            });

            const ekskulRec = db.nilaiEkskul.find(
              (e) =>
                e.siswaId === siswa.id &&
                e.kelasId === selectedKelasId &&
                e.tahunAjaran === selectedTahunAjaran &&
                e.semester === selectedSemester
            );

            const khRec = db.kehadiranCatatan.find(
              (k) =>
                k.siswaId === siswa.id &&
                k.kelasId === selectedKelasId &&
                k.tahunAjaran === selectedTahunAjaran &&
                k.semester === selectedSemester
            );

            return (
              <div
                key={siswa.id}
                className={`bg-white mx-auto max-w-[210mm] p-8 md:p-10 border border-slate-300 shadow-md print:shadow-none print:border-0 print:px-[18mm] print:py-0 text-black ${
                  sIdx < targetStudents.length - 1 ? 'page-break' : ''
                }`}
              >
                {/* Judul Rapor & Identitas + Tabel Nilai (top-level table agar tidak terpotong di Chrome multi-halaman) */}
                <table className="w-full text-xs border-collapse mb-5">
                  <thead>
                    <tr className="hidden print:table-row">
                      <th colSpan={4} className="h-[20mm] p-0 border-0 bg-white"></th>
                    </tr>
                  </thead>
                  <tfoot className="hidden print:table-footer-group">
                    <tr>
                      <td colSpan={4} className="h-[20mm] p-0 border-0"></td>
                    </tr>
                  </tfoot>
                  <tbody>
                    <tr>
                      <td colSpan={4} className="p-0 border-0">
                        {/* Judul Rapor */}
                        <div className="text-center mb-5">
                          <h1 className="text-base font-bold uppercase tracking-wide">
                            LAPORAN HASIL BELAJAR MURID
                          </h1>
                          <h2 className="text-base font-bold uppercase tracking-wide">(RAPOR)</h2>
                        </div>

                        {/* Header Identitas Murid & Kelas (2 Kolom sesuai Sheet Cetak Rapor) */}
                        <div className="grid grid-cols-12 gap-2 text-xs mb-4 pb-3 border-b-2 border-black">
                          <div className="col-span-7 space-y-1">
                            <div className="grid grid-cols-12">
                              <span className="col-span-4">Nama Murid</span>
                              <span className="col-span-1 text-center">:</span>
                              <span className="col-span-7 font-bold">{siswa.nama}</span>
                            </div>
                            <div className="grid grid-cols-12">
                              <span className="col-span-4">NIS/NISN</span>
                              <span className="col-span-1 text-center">:</span>
                              <span className="col-span-7">
                                {siswa.nis} / {siswa.nisn}
                              </span>
                            </div>
                            <div className="grid grid-cols-12">
                              <span className="col-span-4">Sekolah</span>
                              <span className="col-span-1 text-center">:</span>
                              <span className="col-span-7">{db.school.namaSekolah}</span>
                            </div>
                            <div className="grid grid-cols-12">
                              <span className="col-span-4">Alamat</span>
                              <span className="col-span-1 text-center">:</span>
                              <span className="col-span-7">{db.school.alamat}</span>
                            </div>
                          </div>

                          <div className="col-span-5 space-y-1">
                            <div className="grid grid-cols-12">
                              <span className="col-span-5">Kelas</span>
                              <span className="col-span-1 text-center">:</span>
                              <span className="col-span-6">{currentKelas?.nama}</span>
                            </div>
                            <div className="grid grid-cols-12">
                              <span className="col-span-5">Fase</span>
                              <span className="col-span-1 text-center">:</span>
                              <span className="col-span-6">{currentKelas?.fase}</span>
                            </div>
                            <div className="grid grid-cols-12">
                              <span className="col-span-5">Semester</span>
                              <span className="col-span-1 text-center">:</span>
                              <span className="col-span-6">{selectedSemester}</span>
                            </div>
                            <div className="grid grid-cols-12">
                              <span className="col-span-5">Tahun Ajaran</span>
                              <span className="col-span-1 text-center">:</span>
                              <span className="col-span-6">{selectedTahunAjaran}</span>
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                    <tr className="bg-slate-100 font-bold text-center">
                      <th className="border border-black p-2 w-10">No.</th>
                      <th className="border border-black p-2 w-56">Mata Pelajaran</th>
                      <th className="border border-black p-2 w-20">Nilai Akhir</th>
                      <th className="border border-black p-2">Capaian Kompetensi</th>
                    </tr>
                    {buildRaporSubjectRows({
                      db,
                      siswa,
                      kelasId: selectedKelasId,
                      tahunAjaran: selectedTahunAjaran,
                      semester: selectedSemester,
                      printableMapels: activeMapels,
                    }).map((row, idx) => {
                      const sameDesc =
                        row.capaianTertinggi &&
                        row.capaianTertinggi === row.capaianTerendah;

                      return (
                        <React.Fragment key={row.key}>
                          <tr className="avoid-break">
                            <td
                              rowSpan={sameDesc ? 1 : 2}
                              className="border border-black p-2 text-center align-middle"
                            >
                              {idx + 1}
                            </td>
                            <td
                              rowSpan={sameDesc ? 1 : 2}
                              className="border border-black p-2 align-middle font-medium"
                            >
                              {row.nama}
                            </td>
                            <td
                              rowSpan={sameDesc ? 1 : 2}
                              className="border border-black p-2 text-center align-middle font-bold text-sm"
                            >
                              {row.nilaiAkhir ?? '-'}
                            </td>
                            <td className="border border-black p-2 leading-snug">
                              {row.capaianTertinggi || '-'}
                            </td>
                          </tr>
                          {!sameDesc && (
                            <tr className="avoid-break">
                              <td className="border border-black p-2 leading-snug">
                                {row.capaianTerendah || '-'}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                    <tr>
                      <td colSpan={4} className="h-5 p-0 border-0"></td>
                    </tr>
                    <tr>
                      <td colSpan={4} className="p-0 border-0">
                        {/* Bagian Kokurikuler (Sesuai Sheet Cetak Rapor baris 43-47) */}
                        <div className="mb-5 avoid-break">
                  <table className="w-full text-xs border-collapse border border-black">
                    <thead>
                      <tr className="bg-slate-100 font-bold">
                        <th className="border border-black p-2 text-left">Kokurikuler</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-black p-3 leading-relaxed space-y-1">
                          <p>{kokuDesc.kalimatPembuka}</p>
                          {kokuDesc.kalimatDimensi.map((line, i) => (
                            <p key={i}>{line}</p>
                          ))}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Bagian Ekstrakurikuler (Hanya menampilkan ekstrakurikuler yang diikuti oleh siswa tersebut) */}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={4} className="p-0 border-0">
                <div className="mb-5 avoid-break">
                  <table className="w-full text-xs border-collapse border border-black">
                    <thead>
                      <tr className="bg-slate-100 font-bold">
                        <th className="border border-black p-2 w-10 text-center">No.</th>
                        <th className="border border-black p-2 w-56 text-left">Ekstrakurikuler</th>
                        <th className="border border-black p-2 text-left">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const studentEkskuls = activeEkskuls.filter((eks) => {
                          const desc = ekskulRec?.nilaiEkskul?.[eks.id] || '';
                          if (ekskulRec?.ekskulDiikuti?.[eks.id] !== undefined) {
                            return ekskulRec.ekskulDiikuti[eks.id];
                          }
                          return desc.trim().length > 0;
                        });

                        if (studentEkskuls.length === 0) {
                          return (
                            <tr>
                              <td className="border border-black p-2 text-center">1</td>
                              <td className="border border-black p-2">-</td>
                              <td className="border border-black p-2">-</td>
                            </tr>
                          );
                        }

                        return studentEkskuls.map((eks, idx) => (
                          <tr key={eks.id}>
                            <td className="border border-black p-2 text-center">{idx + 1}</td>
                            <td className="border border-black p-2">{eks.nama}</td>
                            <td className="border border-black p-2">
                              {ekskulRec?.nilaiEkskul?.[eks.id] || '-'}
                            </td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>

                {/* Ketidakhadiran & Catatan Wali Kelas berdampingan (Sesuai Sheet Cetak Rapor baris 57-60) */}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={4} className="p-0 border-0">
                <div className="grid grid-cols-12 gap-4 mb-5 avoid-break">
                  <div className="col-span-5">
                    <table className="w-full text-xs border-collapse border border-black">
                      <thead>
                        <tr className="bg-slate-100 font-bold">
                          <th colSpan={2} className="border border-black p-2 text-center">
                            Ketidakhadiran
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="border border-black p-2">Sakit</td>
                          <td className="border border-black p-2 text-center w-24">
                            {khRec?.sakit ?? 0} hari
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black p-2">Izin</td>
                          <td className="border border-black p-2 text-center">
                            {khRec?.izin ?? 0} hari
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black p-2">Tanpa Keterangan</td>
                          <td className="border border-black p-2 text-center">
                            {khRec?.tanpaKeterangan ?? 0} hari
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="col-span-7">
                    <table className="w-full h-full text-xs border-collapse border border-black">
                      <thead>
                        <tr className="bg-slate-100 font-bold">
                          <th className="border border-black p-2 text-center">
                            Catatan Wali Kelas
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="border border-black p-3 align-top leading-relaxed">
                            {khRec?.catatanWaliKelas ||
                              'Tetap semangat belajar dan terus tingkatkan prestasimu.'}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Tanggapan Orang Tua / Wali Murid */}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={4} className="p-0 border-0">
                <div className="mb-6 avoid-break">
                  <table className="w-full text-xs border-collapse border border-black">
                    <thead>
                      <tr className="bg-slate-100 font-bold">
                        <th className="border border-black p-2 text-center">
                          Tanggapan Orang Tua / Wali Murid
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-black h-14 p-2"></td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Blok Tanda Tangan (Orang Tua, Wali Kelas, Kepala Sekolah) */}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={4} className="p-0 border-0">
                <div className="text-xs avoid-break space-y-6">
                  <div className="grid grid-cols-2">
                    <div className="text-center">
                      <p className="invisible" aria-hidden="true">
                        &nbsp;
                      </p>
                      <p className="mb-14">Orang Tua Murid</p>
                      <p className="font-bold underline">
                        {siswa.namaAyah || siswa.namaIbu || '....................................'}
                      </p>
                    </div>
                    <div className="text-center">
                      <p>
                        {db.school.kabupaten ? `${db.school.kabupaten}, ` : ''}
                        {formatIndonesianDate(db.school.tanggalRapor)}
                      </p>
                      <p className="mb-14">Wali Kelas</p>
                      <p className="font-bold underline">{currentKelas?.waliKelasNama}</p>
                      <p>NUPTK {currentKelas?.waliKelasNip}</p>
                    </div>
                  </div>

                  <div className="text-center pt-2">
                    <p>Mengetahui,</p>
                    <p className="mb-14">Kepala Sekolah</p>
                    <p className="font-bold underline">{db.school.kepalaSekolah}</p>
                    <p>NUKS {db.school.nipKepalaSekolah}</p>
                  </div>
                </div>
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Footer Kecil Rapor (disembunyikan saat dicetak agar kertas bersih tanpa footer) */}
                <div className="mt-6 pt-2 border-t border-slate-300 text-[10px] text-slate-500 flex justify-between print:hidden">
                  <span>
                    Rapor Tahun Ajaran {selectedTahunAjaran} - Kelas {currentKelas?.nama} - Semester{' '}
                    {selectedSemester} - {siswa.nama}
                  </span>
                  <span>{db.school.namaSekolah}</span>
                </div>
              </div>
            );
          })}

        {/* 2. CETAK SAMPUL / COVER RAPOR (Sesuai Sheet 'Cover') */}
        {docType === 'cover' &&
          targetStudents.map((siswa, sIdx) => (
              <div
              key={siswa.id}
              className={`bg-white mx-auto max-w-[210mm] min-h-[285mm] p-12 border-4 border-double border-slate-800 shadow-md print:shadow-none print:px-[18mm] print:py-[20mm] flex flex-col justify-between text-center text-black ${
                sIdx < targetStudents.length - 1 ? 'page-break' : ''
              }`}
            >
              <div className="space-y-4 pt-6">
                {/* Logo Sekolah atau Garuda / Tut Wuri Emblem */}
                {db.school.logoSekolah ? (
                  <img
                    src={db.school.logoSekolah}
                    alt="Logo Sekolah"
                    className="w-28 h-28 mx-auto object-contain"
                  />
                ) : (
                  <div className="w-28 h-28 mx-auto rounded-full border-2 border-slate-800 flex items-center justify-center bg-slate-50">
                    <BookOpen className="w-14 h-14 text-slate-800" />
                  </div>
                )}

                <div className="pt-6 space-y-1">
                  <h1 className="text-2xl font-bold tracking-wider uppercase">RAPOR</h1>
                  <h2 className="text-2xl font-bold tracking-wider uppercase">MURID</h2>
                  <h2 className="text-2xl font-bold tracking-wider uppercase">
                    {db.school.jenjang === 'SD'
                      ? 'SEKOLAH DASAR'
                      : db.school.jenjang === 'SMP'
                      ? 'SEKOLAH MENENGAH PERTAMA'
                      : 'SEKOLAH MENENGAH ATAS'}
                  </h2>
                  <h3 className="text-xl font-bold">({db.school.jenjang})</h3>
                </div>
              </div>

              <div className="my-auto max-w-md mx-auto w-full space-y-6">
                <div>
                  <p className="text-sm font-semibold mb-2">Nama Murid:</p>
                  <div className="border-2 border-black py-3 px-4 text-lg font-bold uppercase tracking-wide">
                    {siswa.nama}
                  </div>
                </div>

                <div>
                  <p className="text-sm font-semibold mb-2">NISN / NIS:</p>
                  <div className="border-2 border-black py-2.5 px-4 text-base font-bold">
                    {siswa.nisn} / {siswa.nis}
                  </div>
                </div>
              </div>

              <div className="pb-6 space-y-1">
                <p className="text-base font-bold uppercase">{db.school.namaSekolah}</p>
                <p className="text-sm font-bold uppercase tracking-wide pt-4">
                  KEMENTERIAN PENDIDIKAN DASAR DAN MENENGAH
                </p>
                <p className="text-sm font-bold uppercase tracking-wide">REPUBLIK INDONESIA</p>
              </div>
            </div>
          ))}

        {/* 3. CETAK IDENTITAS SEKOLAH & IDENTITAS PESERTA DIDIK (Sesuai Sheet 'Identitas Rapor') */}
        {docType === 'identitas' &&
          targetStudents.map((siswa, sIdx) => (
            <div
              key={siswa.id}
              className={`bg-white mx-auto max-w-[210mm] p-10 border border-slate-300 shadow-md print:shadow-none print:border-0 print:px-[18mm] print:py-[20mm] text-black space-y-8 ${
                sIdx < targetStudents.length - 1 ? 'page-break' : ''
              }`}
            >
              {/* Bagian Atas: Identitas Sekolah */}
              <div>
                <div className="text-center mb-6">
                  <h1 className="text-lg font-bold uppercase">RAPOR</h1>
                  <h2 className="text-lg font-bold uppercase">
                    {db.school.jenjang === 'SD'
                      ? 'SEKOLAH DASAR (SD)'
                      : db.school.jenjang === 'SMP'
                      ? 'SEKOLAH MENENGAH PERTAMA (SMP)'
                      : 'SEKOLAH MENENGAH ATAS (SMA)'}
                  </h2>
                </div>

                <div className="space-y-1.5 text-xs max-w-xl mx-auto">
                  {[
                    ['Nama Sekolah', db.school.namaSekolah],
                    ['NPSN', db.school.npsn],
                    ['NIS/NSS/NDS', db.school.nisNssNds],
                    [
                      'Alamat Sekolah',
                      `${db.school.alamat} (Kode Pos: ${db.school.kodePos}, Telp: ${db.school.telepon})`,
                    ],
                    ['Kelurahan / Desa', db.school.kelurahan],
                    ['Kecamatan', db.school.kecamatan],
                    ['Kota/Kabupaten', db.school.kabupaten],
                    ['Provinsi', db.school.provinsi],
                    ['Website', db.school.website],
                    ['E-mail', db.school.email],
                  ].map(([label, val]) => (
                    <div key={label} className="grid grid-cols-12">
                      <span className="col-span-4 font-medium">{label}</span>
                      <span className="col-span-1 text-center">:</span>
                      <span className="col-span-7">{val}</span>
                    </div>
                  ))}
                </div>
              </div>

              <hr className="border-black" />

              {/* Bagian Bawah: Keterangan Diri Murid (18 Poin sesuai Sheet Identitas Rapor) */}
              <div>
                <h2 className="text-center text-base font-bold uppercase mb-5">
                  KETERANGAN DIRI MURID
                </h2>

                <div className="space-y-1.5 text-xs max-w-2xl mx-auto">
                  {[
                    ['1.', 'Nama Peserta Didik (Lengkap)', siswa.nama],
                    ['2.', 'Nomor Induk / NISN', `${siswa.nis} / ${siswa.nisn}`],
                    [
                      '3.',
                      'Tempat, Tanggal Lahir',
                      `${siswa.tempatLahir}, ${formatIndonesianDate(siswa.tanggalLahir)}`,
                    ],
                    [
                      '4.',
                      'Jenis Kelamin',
                      siswa.jk === 'L' ? 'Laki-laki (L)' : 'Perempuan (P)',
                    ],
                    ['5.', 'Agama', siswa.agama],
                    ['6.', 'Status dalam Keluarga', siswa.statusKeluarga],
                    ['7.', 'Anak ke', siswa.anakKe],
                    [
                      '8.',
                      'Alamat Peserta Didik',
                      `${siswa.dusun} RT.${siswa.rt} RW.${siswa.rw}, ${siswa.desa}`,
                    ],
                    ['9.', 'Kecamatan', siswa.kecamatan],
                    ['10.', 'Kabupaten/Kota', siswa.kabupaten],
                    ['11.', 'Nama Orang Tua', ''],
                    ['', 'a. Ayah', siswa.namaAyah],
                    ['', 'b. Ibu', siswa.namaIbu],
                    [
                      '12.',
                      'Alamat Orang Tua',
                      `${siswa.dusunOrtu} RT.${siswa.rtOrtu} RW.${siswa.rwOrtu}, ${siswa.desaOrtu}`,
                    ],
                    ['13.', 'Nomor Telepon Rumah / HP', siswa.teleponOrtu],
                    ['14.', 'Pekerjaan Orang Tua', ''],
                    ['', 'a. Ayah', siswa.pekerjaanAyah],
                    ['', 'b. Ibu', siswa.pekerjaanIbu],
                    ['15.', 'Nama Wali Siswa', siswa.namaWali || '-'],
                    ['16.', 'Alamat Wali Siswa', siswa.alamatWali || '-'],
                    ['17.', 'Nomor Telepon Wali Siswa', siswa.teleponWali || '-'],
                    ['18.', 'Pekerjaan Wali Siswa', siswa.pekerjaanWali || '-'],
                  ].map(([no, label, val], idx) => (
                    <div key={idx} className="grid grid-cols-12">
                      <span className="col-span-1">{no}</span>
                      <span className="col-span-4">{label}</span>
                      <span className="col-span-1 text-center">{val !== '' ? ':' : ''}</span>
                      <span className="col-span-6 font-medium">{val}</span>
                    </div>
                  ))}
                </div>

                {/* Pas Foto 3x4 & Tanda Tangan Kepala Sekolah */}
                <div className="grid grid-cols-12 mt-10 max-w-xl mx-auto items-end text-xs">
                  <div className="col-span-5 flex justify-center">
                    <div className="w-28 h-36 border border-black flex items-center justify-center text-center text-[10px] text-slate-500">
                      Pas Foto
                      <br />3 x 4
                    </div>
                  </div>
                  <div className="col-span-7 text-left pl-8">
                    <p>
                      {db.school.kabupaten}, {formatIndonesianDate(db.school.tanggalMasuk)}
                    </p>
                    <p className="mb-16">Kepala Sekolah,</p>
                    <p className="font-bold underline">{db.school.kepalaSekolah}</p>
                    <p>NIP {db.school.nipKepalaSekolah}</p>
                  </div>
                </div>
              </div>
            </div>
          ))}

        {/* 4. KETERANGAN PINDAH SEKOLAH (Sesuai Sheet Identitas Rapor baris 84+) */}
        {docType === 'pindah' &&
          targetStudents.map((siswa, sIdx) => (
            <div
              key={siswa.id}
              className={`bg-white mx-auto max-w-[210mm] p-10 border border-slate-300 shadow-md print:shadow-none print:border-0 print:px-[18mm] print:py-[20mm] text-black space-y-6 ${
                sIdx < targetStudents.length - 1 ? 'page-break' : ''
              }`}
            >
              <div className="text-center">
                <h1 className="text-base font-bold uppercase">KETERANGAN PINDAH SEKOLAH</h1>
                <p className="text-xs mt-1">
                  Nama Peserta Didik: <strong>{siswa.nama}</strong> ({siswa.nis} / {siswa.nisn})
                </p>
              </div>

              <table className="w-full text-xs border-collapse border border-black">
                <thead>
                  <tr className="bg-slate-100 font-bold text-center">
                    <th colSpan={4} className="border border-black p-2">
                      KELUAR
                    </th>
                  </tr>
                  <tr className="bg-slate-50 font-bold text-center">
                    <th className="border border-black p-2 w-28">Tanggal</th>
                    <th className="border border-black p-2 w-28">Kelas yang Ditinggalkan</th>
                    <th className="border border-black p-2">Sebab-sebab Keluar atau Atas Permintaan</th>
                    <th className="border border-black p-2 w-56">
                      Tanda Tangan Kepala Sekolah, Stempel, & Tanda Tangan Orang Tua/Wali
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {[1, 2, 3].map((row) => (
                    <tr key={row}>
                      <td className="border border-black p-3 h-36 align-top"></td>
                      <td className="border border-black p-3 align-top"></td>
                      <td className="border border-black p-3 align-top"></td>
                      <td className="border border-black p-3 align-top space-y-10 text-[11px]">
                        <div>
                          <p>...................................., 20....</p>
                          <p>Kepala Sekolah,</p>
                          <p className="mt-10">............................................</p>
                          <p>NIP.</p>
                        </div>
                        <div>
                          <p>Orang Tua/Wali,</p>
                          <p className="mt-10">............................................</p>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {/* 5. DAFTAR PENERIMAAN RAPOR (Sesuai Sheet 'Penerimaan Rapor') */}
        {docType === 'penerimaan' && (
          <div className="bg-white mx-auto max-w-[210mm] p-10 border border-slate-300 shadow-md print:shadow-none print:border-0 print:px-[18mm] print:py-[20mm] text-black space-y-6">
            <div className="text-center">
              <h1 className="text-base font-bold uppercase">
                DAFTAR PENERIMAAN RAPOR SEMESTER {selectedSemester}
              </h1>
              <h2 className="text-sm font-bold uppercase">KELAS {currentKelas?.nama}</h2>
              <h3 className="text-sm font-bold uppercase">
                {db.school.namaSekolah} TAHUN AJARAN {selectedTahunAjaran}
              </h3>
            </div>

            <table className="w-full text-xs border-collapse border border-black">
              <thead>
                <tr className="bg-slate-100 font-bold text-center">
                  <th className="border border-black p-2 w-10">No</th>
                  <th className="border border-black p-2 text-left">Nama Siswa</th>
                  <th className="border border-black p-2 w-48 text-left">Nama Orang Tua / Wali</th>
                  <th colSpan={2} className="border border-black p-2 w-52">
                    Tanda Tangan
                  </th>
                </tr>
              </thead>
              <tbody>
                {siswaKelas.map((s, idx) => (
                  <tr key={s.id}>
                    <td className="border border-black p-2 text-center">{s.urut}</td>
                    <td className="border border-black p-2 font-medium">{s.nama}</td>
                    <td className="border border-black p-2">{s.namaAyah || s.namaIbu || ''}</td>
                    <td className="border border-black p-2 w-26 h-9 text-left align-top text-[10px]">
                      {idx % 2 === 0 ? `${s.urut}.` : ''}
                    </td>
                    <td className="border border-black p-2 w-26 h-9 text-left align-top text-[10px]">
                      {idx % 2 === 1 ? `${s.urut}.` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="grid grid-cols-2 text-xs pt-4 avoid-break">
              <div className="text-center">
                <p>Mengetahui,</p>
                <p className="mb-14">Kepala Sekolah</p>
                <p className="font-bold underline">{db.school.kepalaSekolah}</p>
                <p>NIP {db.school.nipKepalaSekolah}</p>
              </div>
              <div className="text-center">
                <p>
                  {db.school.kabupaten}, {formatIndonesianDate(db.school.tanggalRapor)}
                </p>
                <p className="mb-14">Wali Kelas</p>
                <p className="font-bold underline">{currentKelas?.waliKelasNama}</p>
                <p>NIP {currentKelas?.waliKelasNip}</p>
              </div>
            </div>
          </div>
        )}

        {/* 6. LABEL NAMA MAP RAPOR (Sesuai Sheet 'Label') */}
        {docType === 'label' && (
          <div className="bg-white mx-auto max-w-[210mm] p-8 border border-slate-300 shadow-md print:shadow-none print:border-0 print:px-[18mm] print:py-[20mm] text-black">
            <div className="grid grid-cols-2 gap-4">
              {siswaKelas.map((s) => (
                <div
                  key={s.id}
                  className="border-2 border-black rounded-lg p-5 text-center flex flex-col justify-center items-center avoid-break">
                  <div className="text-base font-bold uppercase tracking-wide">
                    {s.nama}
                  </div>
                  <div className="w-full border-b border-black my-2"></div>
                  <div className="text-xs font-semibold tracking-wider">
                    {s.nis && s.nisn ? `${s.nis} / ${s.nisn}` : `${s.nis || s.nisn || '-'}`}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
