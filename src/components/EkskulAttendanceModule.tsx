'use client';

import React, { useState } from 'react';
import { useApp } from '@/context/AppContext';
import { KehadiranCatatanSiswa, NilaiEkskulSiswa } from '@/lib/types';
import { filterSiswaByKelasAndYear } from '@/lib/studentUtils';
import { CalendarCheck, Trophy, Plus, Trash2, Sparkles } from 'lucide-react';

export function EkskulAttendanceModule() {
  const { db, updateDb, selectedKelasId, selectedTahunAjaran, selectedSemester } = useApp();
  const [subTab, setSubTab] = useState<'kehadiran' | 'ekskul'>('kehadiran');
  const [newEkskulName, setNewEkskulName] = useState('');

  const siswaKelas = filterSiswaByKelasAndYear(db.siswaList, selectedKelasId, selectedTahunAjaran);

  const activeEkskuls = db.ekskulList
    .filter((e) => e.aktif)
    .sort((a, b) => a.urutan - b.urutan);

  const handleAttendanceChange = (
    siswaId: string,
    patch: Partial<Pick<KehadiranCatatanSiswa, 'sakit' | 'izin' | 'tanpaKeterangan' | 'catatanWaliKelas' | 'statusNaikKelas'>>
  ) => {
    updateDb((prev) => {
      const existing = prev.kehadiranCatatan.find(
        (k) =>
          k.siswaId === siswaId &&
          k.kelasId === selectedKelasId &&
          k.tahunAjaran === selectedTahunAjaran &&
          k.semester === selectedSemester
      );
      const base: KehadiranCatatanSiswa = existing || {
        id: `kh_${siswaId}_${Date.now()}`,
        siswaId,
        kelasId: selectedKelasId,
        tahunAjaran: selectedTahunAjaran,
        semester: selectedSemester,
        sakit: 0,
        izin: 0,
        tanpaKeterangan: 0,
        catatanWaliKelas: '',
        statusNaikKelas: '',
      };
      const updated = { ...base, ...patch };
      return {
        ...prev,
        kehadiranCatatan: existing
          ? prev.kehadiranCatatan.map((k) => (k.id === existing.id ? updated : k))
          : [...prev.kehadiranCatatan, updated],
      };
    });
  };

  const handleFillDefaultCatatan = () => {
    const templates = [
      'Ibu/Bapak guru bangga, kamu selalu datang ke sekolah dengan rajin dan penuh semangat. Teruslah giat belajar dan raih cita-citamu.',
      'Pertahankan semangat belajarmu dan terus tingkatkan kepercayaan diri serta keaktifan saat berdiskusi di kelas.',
      'Selamat atas capaian belajarmu semester ini. Tetaplah rendah hati, disiplin, dan gemar membantu teman.',
    ];
    updateDb((prev) => {
      const nextList = [...prev.kehadiranCatatan];
      siswaKelas.forEach((s, idx) => {
        const existingIdx = nextList.findIndex(
          (k) =>
            k.siswaId === s.id &&
            k.kelasId === selectedKelasId &&
            k.tahunAjaran === selectedTahunAjaran &&
            k.semester === selectedSemester
        );
        if (existingIdx >= 0) {
          if (!nextList[existingIdx].catatanWaliKelas.trim()) {
            nextList[existingIdx] = {
              ...nextList[existingIdx],
              catatanWaliKelas: templates[idx % templates.length],
            };
          }
        } else {
          nextList.push({
            id: `kh_${s.id}_${Date.now()}_${idx}`,
            siswaId: s.id,
            kelasId: selectedKelasId,
            tahunAjaran: selectedTahunAjaran,
            semester: selectedSemester,
            sakit: 0,
            izin: 0,
            tanpaKeterangan: 0,
            catatanWaliKelas: templates[idx % templates.length],
          });
        }
      });
      return { ...prev, kehadiranCatatan: nextList };
    });
  };

  const handleEkskulScoreChange = (siswaId: string, ekskulId: string, desc: string) => {
    updateDb((prev) => {
      const existing = prev.nilaiEkskul.find(
        (e) =>
          e.siswaId === siswaId &&
          e.kelasId === selectedKelasId &&
          e.tahunAjaran === selectedTahunAjaran &&
          e.semester === selectedSemester
      );
      const base: NilaiEkskulSiswa = existing || {
        id: `ne_${siswaId}_${Date.now()}`,
        siswaId,
        kelasId: selectedKelasId,
        tahunAjaran: selectedTahunAjaran,
        semester: selectedSemester,
        nilaiEkskul: {},
        ekskulDiikuti: {},
      };
      const hasContent = desc.trim().length > 0;
      const updated: NilaiEkskulSiswa = {
        ...base,
        nilaiEkskul: {
          ...base.nilaiEkskul,
          [ekskulId]: desc,
        },
        ekskulDiikuti: {
          ...(base.ekskulDiikuti || {}),
          [ekskulId]:
            base.ekskulDiikuti?.[ekskulId] !== undefined
              ? base.ekskulDiikuti[ekskulId]
              : hasContent,
        },
      };
      return {
        ...prev,
        nilaiEkskul: existing
          ? prev.nilaiEkskul.map((e) => (e.id === existing.id ? updated : e))
          : [...prev.nilaiEkskul, updated],
      };
    });
  };

  const handleToggleEkskulDiikuti = (siswaId: string, ekskulId: string, diikuti: boolean) => {
    updateDb((prev) => {
      const existing = prev.nilaiEkskul.find(
        (e) =>
          e.siswaId === siswaId &&
          e.kelasId === selectedKelasId &&
          e.tahunAjaran === selectedTahunAjaran &&
          e.semester === selectedSemester
      );
      const base: NilaiEkskulSiswa = existing || {
        id: `ne_${siswaId}_${Date.now()}`,
        siswaId,
        kelasId: selectedKelasId,
        tahunAjaran: selectedTahunAjaran,
        semester: selectedSemester,
        nilaiEkskul: {},
        ekskulDiikuti: {},
      };
      const updated: NilaiEkskulSiswa = {
        ...base,
        ekskulDiikuti: {
          ...(base.ekskulDiikuti || {}),
          [ekskulId]: diikuti,
        },
      };
      return {
        ...prev,
        nilaiEkskul: existing
          ? prev.nilaiEkskul.map((e) => (e.id === existing.id ? updated : e))
          : [...prev.nilaiEkskul, updated],
      };
    });
  };

  const handleAddEkskul = () => {
    if (!newEkskulName.trim()) return;
    updateDb((prev) => ({
      ...prev,
      ekskulList: [
        ...prev.ekskulList,
        {
          id: `eks_${Date.now()}`,
          urutan: prev.ekskulList.length + 1,
          nama: newEkskulName.trim(),
          aktif: true,
        },
      ],
    }));
    setNewEkskulName('');
  };

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2">
          <button
            onClick={() => setSubTab('kehadiran')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition ${
              subTab === 'kehadiran'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <CalendarCheck className="w-4 h-4" />
            Kehadiran & Catatan Wali Kelas
          </button>
          <button
            onClick={() => setSubTab('ekskul')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition ${
              subTab === 'ekskul'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Trophy className="w-4 h-4" />
            Penilaian Ekstrakurikuler
          </button>
        </div>

        {subTab === 'kehadiran' && (
          <button
            onClick={handleFillDefaultCatatan}
            className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-semibold flex items-center gap-1.5"
          >
            <Sparkles className="w-4 h-4 text-amber-600" />
            Isi Otomatis Catatan Wali Kelas yang Kosong
          </button>
        )}

        {subTab === 'ekskul' && (
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Nama Ekstrakurikuler Baru..."
              value={newEkskulName}
              onChange={(e) => setNewEkskulName(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
            />
            <button
              onClick={handleAddEkskul}
              className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-semibold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Ekskul
            </button>
          </div>
        )}
      </div>

      {/* TAB KEHADIRAN & CATATAN WALI KELAS */}
      {subTab === 'kehadiran' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-700 uppercase font-bold">
                <th className="p-2.5 border border-slate-200 w-10 text-center">No</th>
                <th className="p-2.5 border border-slate-200 w-56 text-left">Nama Siswa</th>
                <th className="p-2.5 border border-slate-200 w-20 text-center bg-amber-50 text-amber-900">
                  Sakit
                </th>
                <th className="p-2.5 border border-slate-200 w-20 text-center bg-blue-50 text-blue-900">
                  Izin
                </th>
                <th className="p-2.5 border border-slate-200 w-24 text-center bg-rose-50 text-rose-900">
                  Alpa
                </th>
                <th className="p-2.5 border border-slate-200 text-left">
                  Catatan Wali Kelas
                </th>
              </tr>
            </thead>
            <tbody>
              {siswaKelas.map((s) => {
                const rec = db.kehadiranCatatan.find(
                  (k) =>
                    k.siswaId === s.id &&
                    k.kelasId === selectedKelasId &&
                    k.tahunAjaran === selectedTahunAjaran &&
                    k.semester === selectedSemester
                );
                return (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="p-2 border border-slate-200 text-center font-semibold">
                      {s.urut}
                    </td>
                    <td className="p-2 border border-slate-200 font-semibold text-slate-900">
                      {s.nama}
                    </td>
                    <td className="p-1.5 border border-slate-200 text-center">
                      <input
                        type="number"
                        min={0}
                        value={rec?.sakit ?? 0}
                        onChange={(e) =>
                          handleAttendanceChange(s.id, {
                            sakit: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-14 py-1 text-center rounded border border-slate-300 font-semibold"
                      />
                    </td>
                    <td className="p-1.5 border border-slate-200 text-center">
                      <input
                        type="number"
                        min={0}
                        value={rec?.izin ?? 0}
                        onChange={(e) =>
                          handleAttendanceChange(s.id, {
                            izin: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-14 py-1 text-center rounded border border-slate-300 font-semibold"
                      />
                    </td>
                    <td className="p-1.5 border border-slate-200 text-center">
                      <input
                        type="number"
                        min={0}
                        value={rec?.tanpaKeterangan ?? 0}
                        onChange={(e) =>
                          handleAttendanceChange(s.id, {
                            tanpaKeterangan: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-14 py-1 text-center rounded border border-slate-300 font-semibold"
                      />
                    </td>
                    <td className="p-1.5 border border-slate-200">
                      <input
                        type="text"
                        placeholder="Catatan motivasi wali kelas untuk siswa"
                        value={rec?.catatanWaliKelas || ''}
                        onChange={(e) =>
                          handleAttendanceChange(s.id, { catatanWaliKelas: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 rounded border border-slate-200 focus:border-indigo-500 outline-none"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB EKSTRAKURIKULER */}
      {subTab === 'ekskul' && (
        <div className="space-y-3">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 uppercase font-bold">
                  <th className="p-2.5 border border-slate-200 w-10 text-center">No</th>
                  <th className="p-2.5 border border-slate-200 w-52 text-left">Nama Siswa</th>
                  {activeEkskuls.map((eks) => (
                    <th
                      key={eks.id}
                      className="p-2 border border-slate-200 min-w-[240px] text-left bg-indigo-50/50 text-indigo-950"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={eks.nama}
                          onChange={(e) =>
                            updateDb((prev) => ({
                              ...prev,
                              ekskulList: prev.ekskulList.map((item) =>
                                item.id === eks.id ? { ...item, nama: e.target.value } : item
                              ),
                            }))
                          }
                          className="bg-transparent font-bold text-indigo-950 border-b border-transparent hover:border-indigo-300 focus:border-indigo-600 outline-none w-full"
                        />
                        {activeEkskuls.length > 1 && (
                          <button
                            onClick={() =>
                              updateDb((prev) => ({
                                ...prev,
                                ekskulList: prev.ekskulList.filter((item) => item.id !== eks.id),
                              }))
                            }
                            className="text-rose-500 hover:bg-rose-50 p-1 rounded"
                            title="Hapus Ekskul"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {siswaKelas.map((s) => {
                  const rec = db.nilaiEkskul.find(
                    (e) =>
                      e.siswaId === s.id &&
                      e.kelasId === selectedKelasId &&
                      e.tahunAjaran === selectedTahunAjaran &&
                      e.semester === selectedSemester
                  );
                  return (
                    <tr key={s.id} className="hover:bg-slate-50 align-top">
                      <td className="p-2 border border-slate-200 text-center font-semibold">
                        {s.urut}
                      </td>
                      <td className="p-2 border border-slate-200 font-semibold text-slate-900">
                        {s.nama}
                      </td>
                      {activeEkskuls.map((eks) => {
                        const descVal = rec?.nilaiEkskul?.[eks.id] || '';
                        const isFollowed =
                          rec?.ekskulDiikuti?.[eks.id] !== undefined
                            ? rec.ekskulDiikuti[eks.id]
                            : descVal.trim().length > 0;

                        return (
                          <td
                            key={eks.id}
                            className={`p-2 border border-slate-200 transition-colors ${
                              isFollowed ? 'bg-white' : 'bg-slate-50/80'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-1.5">
                              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={isFollowed}
                                  onChange={(e) =>
                                    handleToggleEkskulDiikuti(s.id, eks.id, e.target.checked)
                                  }
                                  className="w-3.5 h-3.5 accent-[#2b579a] rounded cursor-pointer"
                                />
                                <span
                                  className={`text-[11px] font-semibold ${
                                    isFollowed ? 'text-[#2b579a]' : 'text-slate-400'
                                  }`}
                                >
                                  {isFollowed ? 'Tampil di Rapor' : 'Tidak Mengikuti'}
                                </span>
                              </label>
                            </div>

                            {isFollowed ? (
                              <textarea
                                rows={2}
                                placeholder={`Keterangan capaian ${eks.nama}...`}
                                value={descVal}
                                onChange={(e) =>
                                  handleEkskulScoreChange(s.id, eks.id, e.target.value)
                                }
                                className="w-full px-2 py-1 rounded border border-slate-300 focus:border-[#2b579a] outline-none text-xs bg-white"
                              />
                            ) : (
                              <div className="text-[11px] text-slate-400 italic py-2 px-1">
                                Tidak tertera di rapor siswa ini
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
