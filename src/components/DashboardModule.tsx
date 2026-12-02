'use client';

import React from 'react';
import { useApp } from '@/context/AppContext';
import { calculateSubjectGrade } from '@/lib/grading';
import { filterSiswaByKelasAndYear } from '@/lib/studentUtils';
import { getPrintableMapelsForClass } from '@/lib/dbMerge';
import {
  Users,
  BookOpen,
  Printer,
  FileSpreadsheet,
  ListChecks,
  Award,
  CalendarCheck,
  Table2,
  Settings,
} from 'lucide-react';

export function DashboardModule({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const { db, selectedKelasId, selectedTahunAjaran, selectedSemester, currentUser } = useApp();

  const currentKelas = db.kelasList.find((k) => k.id === selectedKelasId) || db.kelasList[0];
  const siswaKelas = filterSiswaByKelasAndYear(db.siswaList, selectedKelasId, selectedTahunAjaran);

  const activeMapels = getPrintableMapelsForClass(db, selectedKelasId);

  // 1. Data Siswa Completeness
  const totalSiswaFields = siswaKelas.length * 8;
  const filledSiswaFields = siswaKelas.reduce((acc, s) => {
    let count = 0;
    if (s.nis) count++;
    if (s.nisn) count++;
    if (s.nama) count++;
    if (s.tempatLahir) count++;
    if (s.tanggalLahir) count++;
    if (s.jk) count++;
    if (s.agama) count++;
    if (s.namaAyah || s.namaIbu) count++;
    return acc + count;
  }, 0);
  const pctSiswa =
    totalSiswaFields > 0 ? Math.round((filledSiswaFields / totalSiswaFields) * 100) : 0;

  // 2. Pencocokan TP Completeness
  const mapelsWithTP = activeMapels.filter((m) =>
    db.tpList.some(
      (tp) =>
        tp.mapelId === m.id &&
        (tp.kelasId === 'ALL' || tp.kelasId === selectedKelasId) &&
        tp.deskripsi.trim().length > 0
    )
  ).length;
  const pctTP =
    activeMapels.length > 0 ? Math.round((mapelsWithTP / activeMapels.length) * 100) : 0;

  // 3. Entry Nilai & Ranking Calculation
  let filledGradeSlots = 0;
  const totalGradeSlots = siswaKelas.length * activeMapels.length;

  const studentTotals = siswaKelas.map((s) => {
    let jumlah = 0;
    let mapelTerisi = 0;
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
      const calc = calculateSubjectGrade(rec, tps, db.scoreColumns, db.kktpList);
      if (calc.nilaiAkhir !== null) {
        jumlah += calc.nilaiAkhir;
        mapelTerisi++;
        filledGradeSlots++;
      }
    }
    const rata = activeMapels.length > 0 ? jumlah / activeMapels.length : 0;
    return {
      siswa: s,
      jumlah,
      rata: Math.round(rata * 100) / 100,
      mapelTerisi,
    };
  });

  const pctNilai =
    totalGradeSlots > 0 ? Math.round((filledGradeSlots / totalGradeSlots) * 100) : 0;

  const rankedStudents = [...studentTotals]
    .filter((st) => st.jumlah > 0)
    .sort((a, b) => b.jumlah - a.jumlah);

  const top5 = rankedStudents.slice(0, 5);
  const lowest = rankedStudents.length > 0 ? rankedStudents[rankedStudents.length - 1] : null;

  return (
    <div className="space-y-4">
      {/* Top Summary Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded p-4">
          <div className="text-xs text-slate-500 font-medium">Peserta Didik ({currentKelas?.nama})</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-800">{siswaKelas.length} Siswa</span>
            <span className="text-xs text-slate-500">
              L: {siswaKelas.filter((s) => s.jk === 'L').length} • P:{' '}
              {siswaKelas.filter((s) => s.jk === 'P').length}
            </span>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-600">
            <span>Kelengkapan Biodata</span>
            <span className="font-semibold">{pctSiswa}%</span>
          </div>
          <div className="mt-1 w-full h-1.5 bg-slate-100 rounded overflow-hidden">
            <div className="h-full bg-[#2b579a]" style={{ width: `${pctSiswa}%` }} />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded p-4">
          <div className="text-xs text-slate-500 font-medium">Mata Pelajaran & TP</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-800">{activeMapels.length} Mapel</span>
            <span className="text-xs text-slate-500">{db.tpList.length} Butir TP</span>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-600">
            <span>Pencocokan TP</span>
            <span className="font-semibold">{pctTP}%</span>
          </div>
          <div className="mt-1 w-full h-1.5 bg-slate-100 rounded overflow-hidden">
            <div className="h-full bg-emerald-600" style={{ width: `${pctTP}%` }} />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded p-4">
          <div className="text-xs text-slate-500 font-medium">Progres Pengisian Nilai</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-800">{pctNilai}%</span>
            <span className="text-xs text-slate-500">
              {filledGradeSlots} / {totalGradeSlots} Nilai
            </span>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-600">
            <span>Kategori Nilai Aktif</span>
            <span className="font-semibold">
              TP + {db.scoreColumns.filter((c) => c.aktif).length} Kolom
            </span>
          </div>
          <div className="mt-1 w-full h-1.5 bg-slate-100 rounded overflow-hidden">
            <div className="h-full bg-amber-600" style={{ width: `${pctNilai}%` }} />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded p-4 flex flex-col justify-between">
          <div>
            <div className="text-xs text-slate-500 font-medium">Kegiatan Kokurikuler Aktif</div>
            <div className="mt-1 text-base font-bold text-slate-800 truncate">
              {db.kokurikulerConfigs.find((c) => c.kelasId === selectedKelasId)?.namaKegiatan ||
                'Gerakan 7KAIH'}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Tema:{' '}
              {db.kokurikulerConfigs.find((c) => c.kelasId === selectedKelasId)?.tema ||
                'Hidup Sehat'}
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">8 Dimensi Profil Lulusan</span>
            <button
              onClick={() => onNavigate('kokurikuler')}
              className="font-semibold text-[#2b579a] hover:underline"
            >
              Buka Modul →
            </button>
          </div>
        </div>
      </div>

      {/* Three-column operational panel mirroring Excel MENU sheet */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Column 1: Data Sekolah & Periodik (Tabel Formal) */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Data Identitas Sekolah & Periodik
            </h2>
            {currentUser?.role !== 'guru_mapel' && (
              <button
                onClick={() => onNavigate('pengaturan')}
                className="text-xs font-semibold text-[#2b579a] hover:underline"
              >
                Edit Data
              </button>
            )}
          </div>
          <div className="p-4">
            <table className="w-full text-xs border-collapse">
              <tbody>
                {[
                  { label: 'NPSN', val: db.school.npsn },
                  { label: 'Nama Sekolah', val: db.school.namaSekolah },
                  { label: 'NIS / NSS / NDS', val: db.school.nisNssNds },
                  { label: 'Alamat Sekolah', val: db.school.alamat },
                  { label: 'Kelurahan / Desa', val: db.school.kelurahan },
                  { label: 'Kecamatan', val: db.school.kecamatan },
                  { label: 'Kabupaten / Kota', val: db.school.kabupaten },
                  { label: 'Provinsi', val: db.school.provinsi },
                  { label: 'Tahun Pelajaran', val: selectedTahunAjaran },
                  { label: 'Kelas / Fase', val: `${currentKelas?.nama} / Fase ${currentKelas?.fase}` },
                  { label: 'Semester', val: selectedSemester },
                  {
                    label: 'Wali Kelas',
                    val: (
                      <>
                        {currentKelas?.waliKelasNama}
                        <br />
                        NUPTK. {currentKelas?.waliKelasNip}
                      </>
                    ),
                  },
                  {
                    label: 'Kepala Sekolah',
                    val: (
                      <>
                        {db.school.kepalaSekolah}
                        <br />
                        NUKS. {db.school.nipKepalaSekolah}
                      </>
                    ),
                  },
                  { label: 'Tanggal Rapor', val: db.school.tanggalRapor },
                ].map(({ label, val }) => (
                  <tr key={label} className="border-b border-slate-100 last:border-0">
                    <td className="py-1.5 pr-3 text-slate-500 w-36">{label}</td>
                    <td className="py-1.5 pr-2 text-slate-400 w-3">:</td>
                    <td className="py-1.5 font-medium text-slate-800">{val}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Column 2: Peringkat Nilai Kelas */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Rekap Jumlah Nilai Tertinggi & Terendah
            </h2>
            <button
              onClick={() => onNavigate('leger')}
              className="text-xs font-semibold text-[#2b579a] hover:underline"
            >
              Buka Leger
            </button>
          </div>
          <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
            {top5.length === 0 ? (
              <div className="text-xs text-slate-500 py-8 text-center">
                Belum ada nilai yang diinput pada kelas ini.
              </div>
            ) : (
              <>
                <div>
                  <div className="text-[11px] font-bold text-slate-600 uppercase mb-2">
                    5 Jumlah Nilai Tertinggi
                  </div>
                  <table className="w-full text-xs border-collapse border border-slate-200">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700">
                        <th className="p-1.5 border border-slate-200 w-10 text-center">Rank</th>
                        <th className="p-1.5 border border-slate-200 text-left">Nama Siswa</th>
                        <th className="p-1.5 border border-slate-200 w-16 text-center">Jumlah</th>
                        <th className="p-1.5 border border-slate-200 w-14 text-center">Rata</th>
                      </tr>
                    </thead>
                    <tbody>
                      {top5.map((item, idx) => (
                        <tr key={item.siswa.id} className="hover:bg-slate-50">
                          <td className="p-1.5 border border-slate-200 text-center font-bold">
                            {idx + 1}
                          </td>
                          <td className="p-1.5 border border-slate-200 font-medium text-slate-800">
                            {item.siswa.nama}
                          </td>
                          <td className="p-1.5 border border-slate-200 text-center font-bold text-slate-900">
                            {item.jumlah}
                          </td>
                          <td className="p-1.5 border border-slate-200 text-center text-slate-600">
                            {item.rata}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {lowest && (
                  <div>
                    <div className="text-[11px] font-bold text-slate-600 uppercase mb-1.5">
                      Jumlah Nilai Terendah
                    </div>
                    <div className="p-2.5 rounded border border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">{lowest.siswa.nama}</span>
                      <span className="font-bold text-slate-900">
                        Jumlah: {lowest.jumlah} (Rata: {lowest.rata})
                      </span>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Column 3: Tombol Akses Modul & Pedoman */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Menu Operasional & Pedoman
            </h2>
          </div>
          <div className="p-4 space-y-3">
            <div className="space-y-1.5">
              {[
                {
                  id: 'siswa',
                  label: 'Kelola Data Siswa',
                  icon: Users,
                  roles: ['admin', 'wali_kelas'],
                },
                {
                  id: 'tp',
                  label: 'Kelola Data TP',
                  icon: ListChecks,
                  roles: ['admin', 'wali_kelas', 'guru_mapel'],
                },
                {
                  id: 'nilai-mapel',
                  label: 'Input Nilai Mata Pelajaran',
                  icon: FileSpreadsheet,
                  roles: ['admin', 'wali_kelas', 'guru_mapel'],
                },
                {
                  id: 'kokurikuler',
                  label: 'Input Nilai Kokurikuler',
                  icon: Award,
                  roles: ['admin', 'wali_kelas'],
                },
                {
                  id: 'kehadiran-ekskul',
                  label: 'Input Kehadiran & Ekskul',
                  icon: CalendarCheck,
                  roles: ['admin', 'wali_kelas'],
                },
                {
                  id: 'leger',
                  label: 'Lihat Leger & Grafik Nilai',
                  icon: Table2,
                  roles: ['admin', 'wali_kelas', 'guru_mapel'],
                },
                {
                  id: 'cetak',
                  label: 'Cetak Rapor & Dokumen PDF',
                  icon: Printer,
                  roles: ['admin', 'wali_kelas'],
                },
              ]
                .filter((btn) => !currentUser || btn.roles.includes(currentUser.role))
                .map((btn) => {
                const Icon = btn.icon;
                return (
                  <button
                    key={btn.id}
                    onClick={() => onNavigate(btn.id)}
                    className="w-full px-3 py-2 rounded border border-slate-200 hover:border-[#2b579a] hover:bg-slate-50 text-left text-xs font-semibold text-slate-700 hover:text-[#2b579a] flex items-center gap-2 transition-colors"
                  >
                    <Icon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>{btn.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-200 text-[11px] text-slate-600 space-y-1 leading-relaxed">
              <div className="font-bold text-slate-700">Acuan Regulasi:</div>
              <p>• Panduan Pembelajaran dan Asesmen (PPA) Tahun 2025</p>
              <p>• Panduan Kokurikuler 8 DPL Tahun 2025</p>
              <p>• Kepka BSKAP Kemendikdasmen No. 058/H/KR/2025</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
