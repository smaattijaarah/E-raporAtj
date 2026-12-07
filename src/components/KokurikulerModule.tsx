'use client';

import React, { useState } from 'react';
import { useApp } from '@/context/AppContext';
import { generateKokurikulerDescriptions } from '@/lib/grading';
import { KegiatanKokurikuler, NilaiKokurikulerSiswa } from '@/lib/types';
import { filterSiswaByKelasAndYear } from '@/lib/studentUtils';
import { Award, Plus, Trash2, Sparkles, Sliders, RefreshCw } from 'lucide-react';

export function KokurikulerModule() {
  const {
    db,
    updateDb,
    selectedKelasId,
    selectedTahunAjaran,
    selectedSemester,
    syncLatestData,
    syncingSheets,
  } = useApp();
  const [showConfig, setShowConfig] = useState(true);

  const currentKelas = db.kelasList.find((k) => k.id === selectedKelasId);
  const siswaKelas = filterSiswaByKelasAndYear(db.siswaList, selectedKelasId, selectedTahunAjaran);

  const matchedConfig = db.kokurikulerConfigs.find(
    (c) =>
      c.kelasId === selectedKelasId &&
      c.tahunAjaran === selectedTahunAjaran &&
      c.semester === selectedSemester
  );

  const currentConfig: KegiatanKokurikuler =
    matchedConfig ||
    db.kokurikulerConfigs[0] || {
      id: `koku_${selectedKelasId}_${selectedTahunAjaran}_${selectedSemester}`,
      kelasId: selectedKelasId,
      tahunAjaran: selectedTahunAjaran,
      semester: selectedSemester,
      tema: 'Hidup Sehat',
      namaKegiatan: 'Gerakan 7KAIH',
      bentukKegiatan: 'Pembiasaan & Projek Kokurikuler',
      tujuanRingkas: 'memahami manfaat berolahraga bagi tubuh dan pembiasaan berolahraga',
      dimensiTerpilih: [
        {
          dimensiKode: 'dpl_7',
          dimensiNama: 'kesehatan',
          subdimensi: [
            'hidup bersih dan sehat',
            'kebugaran, kesehatan fisik, dan kesehatan mental',
          ],
        },
        {
          dimensiKode: 'dpl_6',
          dimensiNama: 'kemandirian',
          subdimensi: ['bertanggung jawab'],
        },
        {
          dimensiKode: 'dpl_3',
          dimensiNama: 'penalaran kritis',
          subdimensi: ['penyampaian argumentasi'],
        },
      ],
    };

  const handleUpdateConfig = (patch: Partial<KegiatanKokurikuler>) => {
    updateDb((prev) => {
      const existingCfg = prev.kokurikulerConfigs.find(
        (c) =>
          c.kelasId === selectedKelasId &&
          c.tahunAjaran === selectedTahunAjaran &&
          c.semester === selectedSemester
      );
      const baseCfg = existingCfg || prev.kokurikulerConfigs[0] || currentConfig;
      const updatedConfig: KegiatanKokurikuler = {
        ...baseCfg,
        id:
          existingCfg?.id ||
          `koku_${selectedKelasId}_${selectedTahunAjaran}_${selectedSemester}`,
        kelasId: selectedKelasId,
        tahunAjaran: selectedTahunAjaran,
        semester: selectedSemester,
        ...patch,
      };
      return {
        ...prev,
        kokurikulerConfigs: existingCfg
          ? prev.kokurikulerConfigs.map((c) =>
              c.kelasId === selectedKelasId &&
              c.tahunAjaran === selectedTahunAjaran &&
              c.semester === selectedSemester
                ? updatedConfig
                : c
            )
          : [...prev.kokurikulerConfigs, updatedConfig],
      };
    });
  };

  const handleChangeDimensiSlot = (slotIdx: number, dimensiKode: string) => {
    const ref = db.dplReference.find((d) => d.kode === dimensiKode);
    if (!ref) return;
    const nextDimensi = [...currentConfig.dimensiTerpilih];
    nextDimensi[slotIdx] = {
      dimensiKode: ref.kode,
      dimensiNama: ref.nama,
      subdimensi: [ref.subdimensi[0] || ''],
    };
    handleUpdateConfig({ dimensiTerpilih: nextDimensi });
  };

  const handleToggleSubdimensi = (slotIdx: number, subName: string) => {
    const nextDimensi = [...currentConfig.dimensiTerpilih];
    const slot = nextDimensi[slotIdx];
    if (!slot) return;
    const exists = slot.subdimensi.includes(subName);
    const updatedSubs = exists
      ? slot.subdimensi.filter((s) => s !== subName)
      : [...slot.subdimensi, subName];
    nextDimensi[slotIdx] = { ...slot, subdimensi: updatedSubs };
    handleUpdateConfig({ dimensiTerpilih: nextDimensi });
  };

  const handleAddDimensiSlot = () => {
    const usedCodes = currentConfig.dimensiTerpilih.map((d) => d.dimensiKode);
    const available = db.dplReference.find((d) => !usedCodes.includes(d.kode)) || db.dplReference[0];
    handleUpdateConfig({
      dimensiTerpilih: [
        ...currentConfig.dimensiTerpilih,
        {
          dimensiKode: available.kode,
          dimensiNama: available.nama,
          subdimensi: [available.subdimensi[0]],
        },
      ],
    });
  };

  const handleRemoveDimensiSlot = (slotIdx: number) => {
    handleUpdateConfig({
      dimensiTerpilih: currentConfig.dimensiTerpilih.filter((_, idx) => idx !== slotIdx),
    });
  };

  const handleNilaiChange = (
    siswaId: string,
    patch: { capaianUmum?: string; subKey?: string; subVal?: string; deskripsiManual?: string }
  ) => {
    updateDb((prev) => {
      const existing = prev.nilaiKokurikuler.find(
        (n) =>
          n.siswaId === siswaId &&
          n.kelasId === selectedKelasId &&
          n.tahunAjaran === selectedTahunAjaran &&
          n.semester === selectedSemester
      );
      const base: NilaiKokurikulerSiswa = existing || {
        id: `nk_${siswaId}_${selectedKelasId}_${selectedTahunAjaran}_${selectedSemester}`,
        siswaId,
        kelasId: selectedKelasId,
        tahunAjaran: selectedTahunAjaran,
        semester: selectedSemester,
        capaianUmum: 'baik',
        nilaiSubdimensi: {},
      };

      const nextRecord: NilaiKokurikulerSiswa = {
        ...base,
        capaianUmum: patch.capaianUmum !== undefined ? patch.capaianUmum : base.capaianUmum,
        deskripsiManual:
          patch.deskripsiManual !== undefined ? patch.deskripsiManual : base.deskripsiManual,
        nilaiSubdimensi:
          patch.subKey !== undefined
            ? {
                ...base.nilaiSubdimensi,
                [patch.subKey]: patch.subVal || '',
              }
            : base.nilaiSubdimensi,
      };

      return {
        ...prev,
        nilaiKokurikuler: existing
          ? prev.nilaiKokurikuler.map((n) => (n.id === existing.id ? nextRecord : n))
          : [...prev.nilaiKokurikuler, nextRecord],
      };
    });
  };

  // Flatten all active subdimensions across selected dimensions
  const allSubColumns = currentConfig.dimensiTerpilih.flatMap((dim) =>
    dim.subdimensi.map((sub) => ({
      dimensiKode: dim.dimensiKode,
      dimensiNama: dim.dimensiNama,
      subdimensi: sub,
      key: `${dim.dimensiKode}__${sub}`,
    }))
  );

  return (
    <div className="space-y-5">
      {/* Header & Toggle Setup DPL */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <Award className="w-5 h-5 text-purple-600" />
              Kokurikuler 8 Dimensi Profil Lulusan
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Kelas <strong>{currentKelas?.nama || selectedKelasId}</strong> • Semester{' '}
              <strong>{selectedSemester}</strong> • Tahun Pelajaran{' '}
              <strong>{selectedTahunAjaran}</strong> •{' '}
              <span className="text-purple-700 font-semibold">
                {
                  siswaKelas.filter((s) =>
                    db.nilaiKokurikuler.some(
                      (n) =>
                        n.siswaId === s.id &&
                        n.kelasId === selectedKelasId &&
                        n.tahunAjaran === selectedTahunAjaran &&
                        n.semester === selectedSemester
                    )
                  ).length
                }
                /{siswaKelas.length} siswa tersimpan
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => syncLatestData()}
              disabled={syncingSheets}
              className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingSheets ? 'animate-spin' : ''}`} />
              Segarkan Data
            </button>
            <button
              onClick={() => setShowConfig(!showConfig)}
              className="px-3.5 py-2 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-xl text-xs font-semibold flex items-center gap-1.5"
            >
              <Sliders className="w-4 h-4" />
              {showConfig ? 'Sembunyikan Setup DPL' : 'Tampilkan Setup Kegiatan & 8 DPL'}
            </button>
          </div>
        </div>

        {showConfig && (
          <div className="pt-4 border-t border-slate-100 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="font-semibold text-slate-600">Tema Kokurikuler</label>
                <input
                  type="text"
                  value={currentConfig.tema}
                  onChange={(e) => handleUpdateConfig({ tema: e.target.value })}
                  className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 font-semibold"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">
                  Nama Kegiatan (Muncul di Deskripsi Rapor)
                </label>
                <input
                  type="text"
                  value={currentConfig.namaKegiatan}
                  onChange={(e) => handleUpdateConfig({ namaKegiatan: e.target.value })}
                  className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 font-semibold text-purple-900 bg-purple-50/40"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Bentuk Kegiatan</label>
                <input
                  type="text"
                  value={currentConfig.bentukKegiatan}
                  onChange={(e) => handleUpdateConfig({ bentukKegiatan: e.target.value })}
                  className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Tujuan Ringkas</label>
                <input
                  type="text"
                  value={currentConfig.tujuanRingkas}
                  onChange={(e) => handleUpdateConfig({ tujuanRingkas: e.target.value })}
                  className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
            </div>

            {/* Pilihan Dimensi & Subdimensi (8 DPL) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 uppercase">
                  Dimensi Profil Lulusan & Subdimensi yang Dinilai:
                </span>
                <button
                  onClick={handleAddDimensiSlot}
                  className="px-2.5 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Dimensi DPL
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {currentConfig.dimensiTerpilih.map((slot, idx) => {
                  const refDpl = db.dplReference.find((d) => d.kode === slot.dimensiKode);
                  return (
                    <div
                      key={`${slot.dimensiKode}_${idx}`}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-purple-800">
                          Dimensi #{idx + 1} ({slot.dimensiKode})
                        </span>
                        {currentConfig.dimensiTerpilih.length > 1 && (
                          <button
                            onClick={() => handleRemoveDimensiSlot(idx)}
                            className="text-rose-500 hover:bg-rose-50 p-1 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <select
                        value={slot.dimensiKode}
                        onChange={(e) => handleChangeDimensiSlot(idx, e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
                      >
                        {db.dplReference.map((d) => (
                          <option key={d.kode} value={d.kode}>
                            {d.label}
                          </option>
                        ))}
                      </select>

                      <div className="space-y-1 pt-1">
                        <div className="text-[11px] font-semibold text-slate-500">
                          Pilih Subdimensi:
                        </div>
                        {refDpl?.subdimensi.map((sub) => (
                          <label
                            key={sub}
                            className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer py-0.5"
                          >
                            <input
                              type="checkbox"
                              checked={slot.subdimensi.includes(sub)}
                              onChange={() => handleToggleSubdimensi(idx, sub)}
                              className="accent-purple-600"
                            />
                            <span>{sub}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Tabel Penilaian Kokurikuler Siswa */}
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
              <th
                rowSpan={2}
                className="p-2 border border-slate-200 w-28 bg-amber-50 text-amber-900 text-center"
              >
                Capaian Umum
              </th>
              {currentConfig.dimensiTerpilih.map((dim, idx) =>
                dim.subdimensi.length > 0 ? (
                  <th
                    key={`${dim.dimensiKode}_${idx}`}
                    colSpan={dim.subdimensi.length}
                    className="p-1.5 border border-slate-200 bg-purple-50 text-purple-900 text-center"
                  >
                    Dimensi: {dim.dimensiNama}
                  </th>
                ) : null
              )}
              <th rowSpan={2} className="p-2 border border-slate-200 min-w-[340px] text-left">
                Deskripsi Otomatis Rapor Kokurikuler
              </th>
            </tr>
            <tr className="bg-slate-50 text-slate-700 font-semibold">
              {allSubColumns.map((col) => (
                <th
                  key={col.key}
                  className="p-1.5 border border-slate-200 w-32 text-center bg-purple-50/50 text-purple-950"
                >
                  {col.subdimensi}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {siswaKelas.map((s) => {
              const rec = db.nilaiKokurikuler.find(
                (n) =>
                  n.siswaId === s.id &&
                  n.kelasId === selectedKelasId &&
                  n.tahunAjaran === selectedTahunAjaran &&
                  n.semester === selectedSemester
              );
              const desc = generateKokurikulerDescriptions(currentConfig, rec, {
                namaSiswa: s.nama,
                sapaan: db.school.sapaanDeskripsi,
              });

              return (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="p-2 border border-slate-200 text-center font-semibold">
                    {s.urut}
                  </td>
                  <td className="p-2 border border-slate-200 font-semibold text-slate-900">
                    {s.nama}
                  </td>
                  <td className="p-1.5 border border-slate-200 text-center bg-amber-50/30">
                    <select
                      value={rec?.capaianUmum || 'baik'}
                      onChange={(e) =>
                        handleNilaiChange(s.id, { capaianUmum: e.target.value })
                      }
                      className="w-full px-1.5 py-1 rounded border border-slate-300 text-xs font-semibold"
                    >
                      <option value="sangat baik">sangat baik</option>
                      <option value="baik">baik</option>
                      <option value="cukup">cukup</option>
                      <option value="perlu bimbingan">perlu bimbingan</option>
                    </select>
                  </td>
                  {allSubColumns.map((col) => {
                    const val = rec?.nilaiSubdimensi?.[col.key] || '';
                    return (
                      <td key={col.key} className="p-1.5 border border-slate-200 text-center">
                        <select
                          value={val}
                          onChange={(e) =>
                            handleNilaiChange(s.id, {
                              subKey: col.key,
                              subVal: e.target.value,
                            })
                          }
                          className={`w-full px-1.5 py-1 rounded border text-xs font-semibold ${
                            val === 'mahir'
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                              : val === 'cakap'
                              ? 'border-blue-300 bg-blue-50 text-blue-800'
                              : val === 'layak'
                              ? 'border-amber-300 bg-amber-50 text-amber-800'
                              : val === 'berkembang'
                              ? 'border-rose-300 bg-rose-50 text-rose-800'
                              : 'border-slate-300 text-slate-500'
                          }`}
                        >
                          <option value="">- Pilih -</option>
                          <option value="mahir">mahir</option>
                          <option value="cakap">cakap</option>
                          <option value="layak">layak</option>
                          <option value="berkembang">berkembang</option>
                        </select>
                      </td>
                    );
                  })}
                  <td className="p-2 border border-slate-200 text-[11px] text-slate-700 leading-relaxed space-y-1">
                    <div className="font-medium text-slate-900">{desc.kalimatPembuka}</div>
                    {desc.kalimatDimensi.map((kd, i) => (
                      <div key={i} className="text-slate-600">
                        {kd}
                      </div>
                    ))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
