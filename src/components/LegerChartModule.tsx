'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { calculateSubjectGrade } from '@/lib/grading';
import { filterSiswaByKelasAndYear } from '@/lib/studentUtils';
import { getPrintableMapelsForClass } from '@/lib/dbMerge';
import { BarChart3, Download, Table2, FileText, RefreshCw } from 'lucide-react';
import * as XLSX from 'xlsx';

export function LegerChartModule() {
  const {
    db,
    selectedKelasId,
    selectedTahunAjaran,
    selectedSemester,
    syncLatestData,
    syncingSheets,
  } = useApp();
  const [subTab, setSubTab] = useState<'leger' | 'rekap' | 'grafik'>('leger');

  useEffect(() => {
    syncLatestData({ silent: true });
  }, [syncLatestData]);

  const currentKelas = db.kelasList.find((k) => k.id === selectedKelasId);
  const siswaKelas = filterSiswaByKelasAndYear(db.siswaList, selectedKelasId, selectedTahunAjaran);

  const [selectedSiswaId, setSelectedSiswaId] = useState<string>(
    siswaKelas[0]?.id || 'sis_1'
  );

  const activeMapels = getPrintableMapelsForClass(db, selectedKelasId);

  // Compute all grades & totals
  const rawRows = siswaKelas.map((s) => {
    const scoresByMapel: Record<
      string,
      { nilaiAkhir: number | null; tertinggi: string; terendah: string }
    > = {};
    let jumlah = 0;
    let countFilled = 0;

    for (const m of activeMapels) {
      const rec = db.nilaiMapel.find(
        (n) =>
          n.siswaId === s.id &&
          n.mapelId === m.id &&
          n.kelasId === selectedKelasId &&
          n.tahunAjaran === selectedTahunAjaran &&
          n.semester === selectedSemester
      );
      const tps = db.tpList.filter(
        (t) => t.mapelId === m.id && (t.kelasId === 'ALL' || t.kelasId === selectedKelasId)
      );
      const calc = calculateSubjectGrade(rec, tps, db.scoreColumns, db.kktpList, {
        namaSiswa: s.nama,
        sapaan: db.school.sapaanDeskripsi,
      });
      scoresByMapel[m.id] = {
        nilaiAkhir: calc.nilaiAkhir,
        tertinggi: calc.capaianTertinggi,
        terendah: calc.capaianTerendah,
      };
      if (calc.nilaiAkhir !== null) {
        jumlah += calc.nilaiAkhir;
        countFilled++;
      }
    }

    const rata = countFilled > 0 ? Math.round((jumlah / countFilled) * 100) / 100 : 0;
    return {
      siswa: s,
      scoresByMapel,
      jumlah,
      rata,
    };
  });

  // Compute ranks based on jumlah descending
  const sortedSums = [...rawRows].map((r) => r.jumlah).sort((a, b) => b - a);
  const legerRows = rawRows.map((r) => ({
    ...r,
    rank: r.jumlah > 0 ? sortedSums.indexOf(r.jumlah) + 1 : '-',
  }));

  const handleExportLegerExcel = () => {
    const data = legerRows.map((row) => {
      const obj: Record<string, any> = {
        NO: row.siswa.urut,
        'NAMA SISWA': row.siswa.nama,
      };
      activeMapels.forEach((m) => {
        obj[m.kode] = row.scoresByMapel[m.id]?.nilaiAkhir ?? 0;
      });
      obj['JMLH'] = row.jumlah;
      obj['RT'] = row.rata;
      obj['RANK'] = row.rank;
      return obj;
    });
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Leger');
    XLSX.writeFile(
      wb,
      `Leger_Kelas_${currentKelas?.nama || 'V'}_Sem_${selectedSemester}.xlsx`
    );
  };

  const activeSiswaForChart =
    legerRows.find((r) => r.siswa.id === selectedSiswaId) || legerRows[0];

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setSubTab('leger')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition ${
              subTab === 'leger'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Table2 className="w-4 h-4" />
            Leger Nilai & Peringkat Kelas
          </button>
          <button
            onClick={() => setSubTab('rekap')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition ${
              subTab === 'rekap'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <FileText className="w-4 h-4" />
            Rekap Nilai & Deskripsi Semua Mapel
          </button>
          <button
            onClick={() => setSubTab('grafik')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition ${
              subTab === 'grafik'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            Grafik Profil Nilai Siswa
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => syncLatestData()}
            disabled={syncingSheets}
            className="px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingSheets ? 'animate-spin' : ''}`} />
            Segarkan Nilai
          </button>
          <button
            onClick={handleExportLegerExcel}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <Download className="w-4 h-4" /> Export Leger ke Excel (.xlsx)
          </button>
        </div>
      </div>

      {/* TAB 1: LEGER NILAI */}
      {subTab === 'leger' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="text-center border-b border-slate-100 pb-3">
            <h3 className="font-bold text-slate-900 uppercase">
              DAFTAR NILAI RAPOR SEMESTER {selectedSemester}
            </h3>
            <p className="text-xs font-semibold text-slate-600 uppercase">
              KELAS {currentKelas?.nama} {db.school.namaSekolah} TAHUN AJARAN{' '}
              {selectedTahunAjaran}
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 uppercase font-bold">
                  <th rowSpan={2} className="p-2 border border-slate-200 w-10 text-center">
                    No
                  </th>
                  <th rowSpan={2} className="p-2 border border-slate-200 min-w-[200px] text-left">
                    Nama Siswa
                  </th>
                  <th
                    colSpan={activeMapels.length}
                    className="p-1.5 border border-slate-200 text-center bg-indigo-50 text-indigo-950"
                  >
                    Mata Pelajaran
                  </th>
                  <th
                    rowSpan={2}
                    className="p-2 border border-slate-200 w-16 text-center bg-emerald-50 text-emerald-900"
                  >
                    JMLH
                  </th>
                  <th
                    rowSpan={2}
                    className="p-2 border border-slate-200 w-16 text-center bg-blue-50 text-blue-900"
                  >
                    RT
                  </th>
                  <th
                    rowSpan={2}
                    className="p-2 border border-slate-200 w-16 text-center bg-amber-50 text-amber-900"
                  >
                    RANK
                  </th>
                </tr>
                <tr className="bg-slate-50 text-slate-700 font-bold">
                  {activeMapels.map((m) => (
                    <th
                      key={m.id}
                      className="p-1.5 border border-slate-200 w-14 text-center"
                      title={m.nama}
                    >
                      {m.kode}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {legerRows.map((row) => (
                  <tr key={row.siswa.id} className="hover:bg-slate-50">
                    <td className="p-2 border border-slate-200 text-center font-semibold">
                      {row.siswa.urut}
                    </td>
                    <td className="p-2 border border-slate-200 font-semibold text-slate-900">
                      {row.siswa.nama}
                    </td>
                    {activeMapels.map((m) => {
                      const val = row.scoresByMapel[m.id]?.nilaiAkhir;
                      return (
                        <td
                          key={m.id}
                          className={`p-2 border border-slate-200 text-center font-medium ${
                            val !== null && val < 65 ? 'text-rose-600 font-bold' : 'text-slate-800'
                          }`}
                        >
                          {val ?? 0}
                        </td>
                      );
                    })}
                    <td className="p-2 border border-slate-200 text-center font-bold bg-emerald-50/40 text-emerald-900">
                      {row.jumlah}
                    </td>
                    <td className="p-2 border border-slate-200 text-center font-bold bg-blue-50/40 text-blue-900">
                      {row.rata}
                    </td>
                    <td className="p-2 border border-slate-200 text-center font-bold bg-amber-50/40 text-amber-900">
                      {row.rank}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: REKAP NILAI & DESKRIPSI (Sesuai Sheet Rekap Nilai) */}
      {subTab === 'rekap' && (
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
                {activeMapels.map((m) => (
                  <th
                    key={m.id}
                    colSpan={3}
                    className="p-2 border border-slate-200 text-center bg-indigo-50 text-indigo-950"
                  >
                    {m.urutan}. {m.nama}
                  </th>
                ))}
              </tr>
              <tr className="bg-slate-50 text-slate-700 font-semibold">
                {activeMapels.map((m) => (
                  <React.Fragment key={m.id}>
                    <th className="p-1.5 border border-slate-200 w-14 text-center">Nilai</th>
                    <th className="p-1.5 border border-slate-200 min-w-[200px] text-left">
                      Capaian Tertinggi
                    </th>
                    <th className="p-1.5 border border-slate-200 min-w-[200px] text-left">
                      Capaian Terendah
                    </th>
                  </React.Fragment>
                ))}
              </tr>
            </thead>
            <tbody>
              {legerRows.map((row) => (
                <tr key={row.siswa.id} className="hover:bg-slate-50">
                  <td className="p-2 border border-slate-200 text-center font-semibold">
                    {row.siswa.urut}
                  </td>
                  <td className="p-2 border border-slate-200 font-semibold text-slate-900">
                    {row.siswa.nama}
                  </td>
                  {activeMapels.map((m) => {
                    const info = row.scoresByMapel[m.id];
                    return (
                      <React.Fragment key={m.id}>
                        <td className="p-2 border border-slate-200 text-center font-bold bg-indigo-50/30">
                          {info?.nilaiAkhir ?? '-'}
                        </td>
                        <td className="p-2 border border-slate-200 text-[11px] text-slate-700">
                          {info?.tertinggi || '-'}
                        </td>
                        <td className="p-2 border border-slate-200 text-[11px] text-slate-700">
                          {info?.terendah || '-'}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: GRAFIK NILAI SISWA (Sesuai Sheet Grafik) */}
      {subTab === 'grafik' && activeSiswaForChart && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-800">
                Grafik Profil Capaian Nilai Rapor Siswa
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-600">Pilih Siswa:</label>
              <select
                value={activeSiswaForChart.siswa.id}
                onChange={(e) => setSelectedSiswaId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold bg-slate-50"
              >
                {siswaKelas.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.urut}. {s.nama}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Visual Bar Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            <div className="lg:col-span-2 bg-slate-50 rounded-2xl p-6 border border-slate-200 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-base font-bold text-slate-900">
                    {activeSiswaForChart.siswa.nama}
                  </div>
                  <div className="text-xs text-slate-500">
                    NIS/NISN: {activeSiswaForChart.siswa.nis} / {activeSiswaForChart.siswa.nisn}
                  </div>
                </div>
                <div className="flex gap-3 text-right">
                  <div className="px-3 py-1.5 bg-white rounded-lg border border-slate-200">
                    <span className="block text-[10px] text-slate-400 uppercase">Rata-Rata</span>
                    <span className="text-base font-bold text-indigo-700">
                      {activeSiswaForChart.rata}
                    </span>
                  </div>
                  <div className="px-3 py-1.5 bg-white rounded-lg border border-slate-200">
                    <span className="block text-[10px] text-slate-400 uppercase">Peringkat</span>
                    <span className="text-base font-bold text-amber-600">
                      #{activeSiswaForChart.rank}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                {activeMapels.map((m) => {
                  const score = activeSiswaForChart.scoresByMapel[m.id]?.nilaiAkhir ?? 0;
                  const barColor =
                    score >= 91
                      ? 'bg-emerald-500'
                      : score >= 76
                      ? 'bg-indigo-600'
                      : score >= 61
                      ? 'bg-amber-500'
                      : 'bg-rose-500';
                  return (
                    <div key={m.id} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-slate-700">
                          {m.urutan}. {m.nama} ({m.kode})
                        </span>
                        <span className="font-bold text-slate-900">{score}</span>
                      </div>
                      <div className="w-full h-3.5 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${barColor} rounded-full transition-all duration-300`}
                          style={{ width: `${Math.min(100, Math.max(0, score))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Tabel Ringkas Nilai Siswa */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-bold">
                    <th className="p-2 border border-slate-200 text-center w-10">No</th>
                    <th className="p-2 border border-slate-200 text-left">Mata Pelajaran</th>
                    <th className="p-2 border border-slate-200 text-center w-16">Nilai</th>
                  </tr>
                </thead>
                <tbody>
                  {activeMapels.map((m, idx) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="p-2 border border-slate-200 text-center">{idx + 1}</td>
                      <td className="p-2 border border-slate-200 font-medium">{m.nama}</td>
                      <td className="p-2 border border-slate-200 text-center font-bold">
                        {activeSiswaForChart.scoresByMapel[m.id]?.nilaiAkhir ?? 0}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold">
                    <td colSpan={2} className="p-2 border border-slate-200 text-right">
                      Jumlah / Rata-Rata
                    </td>
                    <td className="p-2 border border-slate-200 text-center text-indigo-700">
                      {activeSiswaForChart.jumlah} ({activeSiswaForChart.rata})
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
