'use client';

import React, { useMemo, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { KehadiranCatatanSiswa, NilaiEkskulSiswa } from '@/lib/types';
import { filterSiswaByKelasAndYear } from '@/lib/studentUtils';
import {
  calculateSubjectGrade,
  generateCatatanWaliKelasByNilai,
  StudentSubjectFinalScore,
} from '@/lib/grading';
import { getPrintableMapelsForClass, getTPsForMapelAndClass } from '@/lib/dbMerge';
import {
  CalendarCheck,
  Trophy,
  Plus,
  Trash2,
  Sparkles,
  ArrowLeft,
  ArrowRight,
  Lock,
} from 'lucide-react';

export function EkskulAttendanceModule() {
  const { db, updateDb, selectedKelasId, selectedTahunAjaran, selectedSemester } = useApp();
  const [subTab, setSubTab] = useState<'kehadiran' | 'ekskul'>('kehadiran');
  const [newEkskulName, setNewEkskulName] = useState('');

  const siswaKelas = filterSiswaByKelasAndYear(db.siswaList, selectedKelasId, selectedTahunAjaran);

  const activeMapels = useMemo(
    () => getPrintableMapelsForClass(db, selectedKelasId),
    [db, selectedKelasId]
  );

  // Hitung nilai akhir tiap mapel dan rata-ratanya untuk setiap siswa di kelas & periode aktif
  const studentScoresSummary = useMemo(() => {
    const map = new Map<
      string,
      { scores: StudentSubjectFinalScore[]; rataRata: number | null }
    >();
    siswaKelas.forEach((s) => {
      const scores: StudentSubjectFinalScore[] = [];
      for (const m of activeMapels) {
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
        if (calc.nilaiAkhir !== null) {
          scores.push({ mapelNama: m.nama, nilaiAkhir: calc.nilaiAkhir });
        }
      }
      const rataRata =
        scores.length > 0
          ? Math.round((scores.reduce((sum, x) => sum + x.nilaiAkhir, 0) / scores.length) * 10) /
            10
          : null;
      map.set(s.id, { scores, rataRata });
    });
    return map;
  }, [
    siswaKelas,
    activeMapels,
    db.nilaiMapel,
    db.tpList,
    db.scoreColumns,
    db.kktpList,
    selectedKelasId,
    selectedTahunAjaran,
    selectedSemester,
  ]);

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
        id: `kh_${siswaId}_${selectedKelasId}_${selectedTahunAjaran}_${selectedSemester}`,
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

  const handleFillCatatanByNilai = (overwriteExisting: boolean) => {
    if (
      overwriteExisting &&
      !confirm(
        'Perbarui semua Catatan Wali Kelas di kelas ini sesuai nilai akhir terbaru siswa? Catatan yang sudah ada akan diganti.'
      )
    ) {
      return;
    }

    updateDb((prev) => {
      const nextList = [...prev.kehadiranCatatan];
      siswaKelas.forEach((s) => {
        const existingIdx = nextList.findIndex(
          (k) =>
            k.siswaId === s.id &&
            k.kelasId === selectedKelasId &&
            k.tahunAjaran === selectedTahunAjaran &&
            k.semester === selectedSemester
        );
        const alpaCount = existingIdx >= 0 ? nextList[existingIdx].tanpaKeterangan : 0;
        const summary = studentScoresSummary.get(s.id);
        const generatedNote = generateCatatanWaliKelasByNilai({
          scores: summary?.scores || [],
          kktpList: prev.kktpList,
          personalization: {
            namaSiswa: s.nama,
            sapaan: prev.school.sapaanDeskripsi,
          },
          tanpaKeterangan: alpaCount,
        });

        if (existingIdx >= 0) {
          if (overwriteExisting || !nextList[existingIdx].catatanWaliKelas.trim()) {
            nextList[existingIdx] = {
              ...nextList[existingIdx],
              catatanWaliKelas: generatedNote,
            };
          }
        } else {
          nextList.push({
            id: `kh_${s.id}_${selectedKelasId}_${selectedTahunAjaran}_${selectedSemester}`,
            siswaId: s.id,
            kelasId: selectedKelasId,
            tahunAjaran: selectedTahunAjaran,
            semester: selectedSemester,
            sakit: 0,
            izin: 0,
            tanpaKeterangan: 0,
            catatanWaliKelas: generatedNote,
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
        id: `ne_${siswaId}_${selectedKelasId}_${selectedTahunAjaran}_${selectedSemester}`,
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
        id: `ne_${siswaId}_${selectedKelasId}_${selectedTahunAjaran}_${selectedSemester}`,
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
    updateDb((prev) => {
      const maxUrutan = prev.ekskulList.reduce(
        (max, item) => Math.max(max, Number(item.urutan) || 0),
        0
      );
      return {
        ...prev,
        ekskulList: [
          ...prev.ekskulList,
          {
            id: `eks_${Date.now()}`,
            urutan: maxUrutan + 1,
            nama: newEkskulName.trim(),
            aktif: true,
          },
        ],
      };
    });
    setNewEkskulName('');
  };

  const handleMoveEkskul = (eksId: string, direction: 'prev' | 'next') => {
    updateDb((prev) => {
      const sortedActive = [...prev.ekskulList]
        .filter((e) => e.aktif)
        .sort((a, b) => a.urutan - b.urutan);
      const idx = sortedActive.findIndex((e) => e.id === eksId);
      if (idx < 0) return prev;
      const targetIdx = direction === 'prev' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= sortedActive.length) return prev;

      const swapped = [...sortedActive];
      const temp = swapped[idx];
      swapped[idx] = swapped[targetIdx];
      swapped[targetIdx] = temp;

      const urutanMap = new Map<string, number>();
      swapped.forEach((item, i) => urutanMap.set(item.id, i + 1));

      return {
        ...prev,
        ekskulList: prev.ekskulList.map((item) =>
          urutanMap.has(item.id) ? { ...item, urutan: urutanMap.get(item.id)! } : item
        ),
      };
    });
  };

  const handleSetEkskulUrutan = (eksId: string, targetUrutan: number) => {
    const cleanPos = Math.max(1, Math.round(targetUrutan) || 1);
    updateDb((prev) => {
      const sortedActive = [...prev.ekskulList]
        .filter((e) => e.aktif)
        .sort((a, b) => a.urutan - b.urutan);
      const moving = sortedActive.find((e) => e.id === eksId);
      if (!moving) return prev;
      const without = sortedActive.filter((e) => e.id !== eksId);
      const insertIdx = Math.min(without.length, Math.max(0, cleanPos - 1));
      without.splice(insertIdx, 0, moving);

      const urutanMap = new Map<string, number>();
      without.forEach((item, i) => urutanMap.set(item.id, i + 1));

      return {
        ...prev,
        ekskulList: prev.ekskulList.map((item) =>
          urutanMap.has(item.id) ? { ...item, urutan: urutanMap.get(item.id)! } : item
        ),
      };
    });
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
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => handleFillCatatanByNilai(false)}
              className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-semibold flex items-center gap-1.5"
              title="Mengisi otomatis catatan yang masih kosong berdasarkan nilai akhir masing-masing siswa"
            >
              <Sparkles className="w-4 h-4 text-amber-600" />
              Isi Otomatis Catatan Sesuai Nilai (Kosong)
            </button>
            <button
              onClick={() => handleFillCatatanByNilai(true)}
              className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-xl text-xs font-semibold flex items-center gap-1.5"
              title="Buat ulang seluruh catatan wali kelas berdasarkan rata-rata nilai akhir dan mapel tertinggi/terendah siswa"
            >
              <Sparkles className="w-4 h-4 text-indigo-600" />
              Perbarui Semua Sesuai Nilai Akhir
            </button>
          </div>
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
                <th className="p-2.5 border border-slate-200 w-24 text-center bg-indigo-50 text-indigo-900">
                  Rata-Rata NR
                </th>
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
                const summary = studentScoresSummary.get(s.id);
                return (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="p-2 border border-slate-200 text-center font-semibold">
                      {s.urut}
                    </td>
                    <td className="p-2 border border-slate-200 font-semibold text-slate-900">
                      {s.nama}
                    </td>
                    <td className="p-2 border border-slate-200 text-center bg-indigo-50/40 font-bold text-indigo-900">
                      {summary?.rataRata !== null && summary?.rataRata !== undefined ? (
                        <div>
                          <span>{summary.rataRata}</span>
                          <div className="text-[10px] font-normal text-slate-500">
                            ({summary.scores.length} mapel)
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400 font-normal">-</span>
                      )}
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
          {/* Panel Pengunci Urutan Ekstrakurikuler di Rapor */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-slate-800">
                <Lock className="w-3.5 h-3.5 text-indigo-600" />
                <span>Urutan Cetak Ekstrakurikuler di Rapor (Terkunci dari Kiri ke Kanan):</span>
              </div>
              <span className="text-[11px] text-slate-500">
                Geser atau ubah nomor urutan agar ekskul yang diinginkan selalu tercetak lebih dulu
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {activeEkskuls.map((eks, idx) => (
                <div
                  key={eks.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-50/70 border border-indigo-200 text-xs"
                >
                  <span className="text-[11px] font-bold text-indigo-700">#</span>
                  <input
                    type="number"
                    min={1}
                    max={activeEkskuls.length}
                    value={idx + 1}
                    onChange={(e) => handleSetEkskulUrutan(eks.id, Number(e.target.value))}
                    className="w-10 text-center px-1 py-0.5 rounded border border-indigo-300 bg-white font-bold text-indigo-900 text-xs"
                    title="Ubah nomor urutan ekskul ini"
                  />
                  <span className="font-semibold text-slate-800">{eks.nama}</span>
                  <div className="inline-flex items-center gap-0.5 ml-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveEkskul(eks.id, 'prev')}
                      className="p-0.5 rounded hover:bg-indigo-200/70 text-indigo-700 disabled:opacity-30"
                      title="Geser lebih dulu"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === activeEkskuls.length - 1}
                      onClick={() => handleMoveEkskul(eks.id, 'next')}
                      className="p-0.5 rounded hover:bg-indigo-200/70 text-indigo-700 disabled:opacity-30"
                      title="Geser lebih belakang"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 uppercase font-bold">
                  <th className="p-2.5 border border-slate-200 w-10 text-center">No</th>
                  <th className="p-2.5 border border-slate-200 w-52 text-left">Nama Siswa</th>
                  {activeEkskuls.map((eks, idx) => (
                    <th
                      key={eks.id}
                      className="p-2 border border-slate-200 min-w-[240px] text-left bg-indigo-50/50 text-indigo-950"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold shrink-0"
                          title={`Urutan cetak ke-${idx + 1}`}
                        >
                          #{idx + 1}
                        </span>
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
                        <div className="inline-flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveEkskul(eks.id, 'prev')}
                            className="p-1 rounded text-indigo-700 hover:bg-indigo-100 disabled:opacity-30"
                            title="Geser ke kiri (tulis lebih dulu)"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === activeEkskuls.length - 1}
                            onClick={() => handleMoveEkskul(eks.id, 'next')}
                            className="p-1 rounded text-indigo-700 hover:bg-indigo-100 disabled:opacity-30"
                            title="Geser ke kanan"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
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
