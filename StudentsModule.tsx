'use client';

import React, { useState, useRef } from 'react';
import { useApp } from '@/context/AppContext';
import { Siswa } from '@/lib/types';
import { filterSiswaByKelasAndYear, normalizeDateToYMD } from '@/lib/studentUtils';
import {
  Users,
  Plus,
  Trash2,
  Upload,
  Download,
  Search,
  Edit3,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';

export function StudentsModule() {
  const { db, updateDb, selectedKelasId, selectedTahunAjaran } = useApp();
  const [search, setSearch] = useState('');
  const [editingStudent, setEditingStudent] = useState<Siswa | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const currentKelas = db.kelasList.find((k) => k.id === selectedKelasId);
  const siswaKelas = filterSiswaByKelasAndYear(db.siswaList, selectedKelasId, selectedTahunAjaran);

  const filteredSiswa = siswaKelas.filter(
    (s) =>
      s.nama.toLowerCase().includes(search.toLowerCase()) ||
      s.nis.includes(search) ||
      s.nisn.includes(search)
  );

  const handleAddSiswa = () => {
    if (siswaKelas.length >= 50) {
      alert('Kapasitas maksimal peserta didik per kelas adalah 50 orang.');
      return;
    }
    const nextUrut = siswaKelas.length + 1;
    const newItem: Siswa = {
      id: `sis_${Date.now()}`,
      urut: nextUrut,
      kelasId: selectedKelasId,
      nis: '',
      nisn: '',
      nama: '',
      panggilan: '',
      tempatLahir: db.school.kabupaten || '',
      tanggalLahir: '2015-01-01',
      jk: 'L',
      agama: 'Islam',
      statusKeluarga: 'Kandung',
      anakKe: '1',
      dusun: '',
      rt: '01',
      rw: '01',
      desa: db.school.kelurahan || '',
      kecamatan: db.school.kecamatan || '',
      kabupaten: db.school.kabupaten || '',
      namaAyah: '',
      namaIbu: '',
      dusunOrtu: '',
      rtOrtu: '01',
      rwOrtu: '01',
      desaOrtu: db.school.kelurahan || '',
      kecamatanOrtu: db.school.kecamatan || '',
      kabupatenOrtu: db.school.kabupaten || '',
      teleponOrtu: '',
      pekerjaanAyah: '',
      pekerjaanIbu: '',
      namaWali: '',
      alamatWali: '',
      teleponWali: '',
      pekerjaanWali: '',
    };
    updateDb((prev) => ({
      ...prev,
      siswaList: [...prev.siswaList, newItem],
    }));
  };

  const handleGenerate50Rows = () => {
    const currentCount = siswaKelas.length;
    if (currentCount >= 50) {
      alert('Kelas ini sudah memiliki 50 baris peserta didik.');
      return;
    }
    const needed = 50 - currentCount;
    const newRows: Siswa[] = Array.from({ length: needed }, (_, idx) => {
      const no = currentCount + idx + 1;
      return {
        id: `sis_${Date.now()}_${no}`,
        urut: no,
        kelasId: selectedKelasId,
        nis: '',
        nisn: '',
        nama: '',
        panggilan: '',
        tempatLahir: db.school.kabupaten || '',
        tanggalLahir: '2015-01-01',
        jk: 'L',
        agama: 'Islam',
        statusKeluarga: 'Kandung',
        anakKe: '1',
        dusun: '',
        rt: '01',
        rw: '01',
        desa: db.school.kelurahan || '',
        kecamatan: db.school.kecamatan || '',
        kabupaten: db.school.kabupaten || '',
        namaAyah: '',
        namaIbu: '',
        dusunOrtu: '',
        rtOrtu: '01',
        rwOrtu: '01',
        desaOrtu: db.school.kelurahan || '',
        kecamatanOrtu: db.school.kecamatan || '',
        kabupatenOrtu: db.school.kabupaten || '',
        teleponOrtu: '',
        pekerjaanAyah: '',
        pekerjaanIbu: '',
        namaWali: '',
        alamatWali: '',
        teleponWali: '',
        pekerjaanWali: '',
      };
    });
    updateDb((prev) => ({
      ...prev,
      siswaList: [...prev.siswaList, ...newRows],
    }));
  };

  const handleUpdateField = (id: string, field: keyof Siswa, value: any) => {
    updateDb((prev) => ({
      ...prev,
      siswaList: prev.siswaList.map((s) => (s.id === id ? { ...s, [field]: value } : s)),
    }));
  };

  const handleDeleteSiswa = (id: string) => {
    if (!confirm('Hapus data siswa ini?')) return;
    updateDb((prev) => ({
      ...prev,
      siswaList: prev.siswaList.filter((s) => s.id !== id),
    }));
  };

  const handleExportExcel = () => {
    const rows = siswaKelas.map((s) => ({
      No: s.urut,
      NIS: s.nis,
      NISN: s.nisn,
      'Nama Siswa': s.nama,
      'Nama Panggilan': s.panggilan,
      'Tempat Lahir': s.tempatLahir,
      'Tanggal Lahir': s.tanggalLahir,
      'L/P': s.jk,
      Agama: s.agama,
      'Status dalam Keluarga': s.statusKeluarga,
      'Anak ke': s.anakKe,
      Dusun: s.dusun,
      RT: s.rt,
      RW: s.rw,
      Desa: s.desa,
      Kecamatan: s.kecamatan,
      'Kab./Kota': s.kabupaten,
      'Nama Ayah': s.namaAyah,
      'Nama Ibu': s.namaIbu,
      'Dusun Ortu': s.dusunOrtu,
      'RT Ortu': s.rtOrtu,
      'RW Ortu': s.rwOrtu,
      'Desa Ortu': s.desaOrtu,
      'Kecamatan Ortu': s.kecamatanOrtu,
      'Kab./Kota Ortu': s.kabupatenOrtu,
      'Telepon Ortu': s.teleponOrtu,
      'Pekerjaan Ayah': s.pekerjaanAyah,
      'Pekerjaan Ibu': s.pekerjaanIbu,
      'Nama Wali': s.namaWali,
      'Alamat Wali': s.alamatWali,
      'Telepon Wali': s.teleponWali,
      'Pekerjaan Wali': s.pekerjaanWali,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data Siswa');
    XLSX.writeFile(wb, `Data_Siswa_Kelas_${currentKelas?.nama || 'V'}.xlsx`);
  };

  const handleImportExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const sheetName = wb.SheetNames.includes('Data Siswa')
          ? 'Data Siswa'
          : wb.SheetNames[0];
        const ws = wb.Sheets[sheetName];
        const json: any[] = XLSX.utils.sheet_to_json(ws);
        if (json.length === 0) return;

        const imported: Siswa[] = json
          .map((row, idx) => {
            const nama =
              row['Nama Siswa'] ||
              row['Nama'] ||
              row['NAMA SISWA'] ||
              row['4'] ||
              '';
            if (!nama || String(nama).toLowerCase() === 'nama siswa') return null;
            return {
              id: `sis_imp_${Date.now()}_${idx}`,
              urut: Number(row['No'] || row['1'] || idx + 1),
              kelasId: selectedKelasId,
              nis: String(row['NIS'] || row['2'] || ''),
              nisn: String(row['NISN'] || row['3'] || ''),
              nama: String(nama),
              panggilan: String(row['Nama Panggilan'] || row['5'] || ''),
              tempatLahir: String(row['Tempat Lahir'] || row['Tempat'] || row['6'] || ''),
              tanggalLahir: normalizeDateToYMD(row['Tanggal Lahir'] || row['7'] || '2015-01-01'),
              jk: (String(row['L/P'] || row['8'] || 'L').toUpperCase() === 'P' ? 'P' : 'L') as
                | 'L'
                | 'P',
              agama: String(row['Agama'] || row['9'] || 'Islam'),
              statusKeluarga: String(row['Status dalam Keluarga'] || row['10'] || 'Kandung'),
              anakKe: String(row['Anak ke'] || row['11'] || '1'),
              dusun: String(row['Dusun'] || row['12'] || ''),
              rt: String(row['RT'] || row['13'] || '01'),
              rw: String(row['RW'] || row['14'] || '01'),
              desa: String(row['Desa'] || row['15'] || ''),
              kecamatan: String(row['Kecamatan'] || row['16'] || ''),
              kabupaten: String(row['Kab./Kota'] || row['17'] || ''),
              namaAyah: String(row['Nama Ayah'] || row['Ayah'] || row['18'] || ''),
              namaIbu: String(row['Nama Ibu'] || row['Ibu'] || row['19'] || ''),
              dusunOrtu: String(row['Dusun Ortu'] || row['20'] || ''),
              rtOrtu: String(row['RT Ortu'] || row['21'] || '01'),
              rwOrtu: String(row['RW Ortu'] || row['22'] || '01'),
              desaOrtu: String(row['Desa Ortu'] || row['23'] || ''),
              kecamatanOrtu: String(row['Kecamatan Ortu'] || row['24'] || ''),
              kabupatenOrtu: String(row['Kab./Kota Ortu'] || row['25'] || ''),
              teleponOrtu: String(row['Telepon Ortu'] || row['26'] || ''),
              pekerjaanAyah: String(row['Pekerjaan Ayah'] || row['27'] || ''),
              pekerjaanIbu: String(row['Pekerjaan Ibu'] || row['28'] || ''),
              namaWali: String(row['Nama Wali'] || row['29'] || ''),
              alamatWali: String(row['Alamat Wali'] || ''),
              teleponWali: String(row['Telepon Wali'] || ''),
              pekerjaanWali: String(row['Pekerjaan Wali'] || ''),
            };
          })
          .filter(Boolean) as Siswa[];

        if (imported.length > 0) {
          updateDb((prev) => ({
            ...prev,
            siswaList: [
              ...prev.siswaList.filter((s) => s.kelasId !== selectedKelasId),
              ...imported,
            ],
          }));
          alert(`Berhasil mengimpor ${imported.length} data siswa!`);
        }
      } catch (err) {
        alert('Gagal membaca file Excel. Pastikan format sesuai.');
      }
    };
    reader.readAsBinaryString(file);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-600" />
            Data Peserta Didik Kelas {currentKelas?.nama}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cari nama / NIS / NISN..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.xlsm"
            onChange={handleImportExcel}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" /> Import Excel
          </button>
          <button
            onClick={handleExportExcel}
            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export Excel
          </button>
          {siswaKelas.length < 50 && (
            <button
              onClick={handleGenerate50Rows}
              className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-[#2b579a] border border-blue-200 rounded-lg text-xs font-semibold flex items-center gap-1.5"
              title="Siapkan langsung 50 baris nomor urut siswa untuk kelas ini"
            >
              <Plus className="w-3.5 h-3.5" /> Siapkan 50 Baris Siswa
            </button>
          )}
          <button
            onClick={handleAddSiswa}
            disabled={siswaKelas.length >= 50}
            className="px-3.5 py-1.5 bg-[#2b579a] hover:bg-[#1f4277] disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah 1 Baris
          </button>
        </div>
      </div>

      {/* Spreadsheet Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-slate-100 text-slate-700 uppercase font-bold">
              <th className="p-2 border border-slate-200 w-12 text-center">No</th>
              <th className="p-2 border border-slate-200 w-24 text-left">NIS</th>
              <th className="p-2 border border-slate-200 w-32 text-left">NISN</th>
              <th className="p-2 border border-slate-200 min-w-[200px] text-left">
                Nama Lengkap Siswa
              </th>
              <th className="p-2 border border-slate-200 w-16 text-center">L/P</th>
              <th className="p-2 border border-slate-200 w-32 text-left">Tempat Lahir</th>
              <th className="p-2 border border-slate-200 w-32 text-left">Tgl Lahir</th>
              <th className="p-2 border border-slate-200 w-24 text-left">Agama</th>
              <th className="p-2 border border-slate-200 w-36 text-left">Nama Ayah</th>
              <th className="p-2 border border-slate-200 w-36 text-left">Nama Ibu</th>
              <th className="p-2 border border-slate-200 w-32 text-center">Biodata Lengkap</th>
            </tr>
          </thead>
          <tbody>
            {filteredSiswa.map((s) => (
              <tr key={s.id} className="hover:bg-indigo-50/30">
                <td className="p-1.5 border border-slate-200 text-center">
                  <input
                    type="number"
                    value={s.urut}
                    onChange={(e) => handleUpdateField(s.id, 'urut', Number(e.target.value) || 1)}
                    className="w-10 text-center py-1 rounded border border-transparent hover:border-slate-300 focus:border-indigo-500 outline-none font-bold"
                  />
                </td>
                <td className="p-1.5 border border-slate-200">
                  <input
                    type="text"
                    value={s.nis}
                    onChange={(e) => handleUpdateField(s.id, 'nis', e.target.value)}
                    className="w-full px-1.5 py-1 rounded border border-transparent hover:border-slate-300 focus:border-indigo-500 outline-none font-mono"
                  />
                </td>
                <td className="p-1.5 border border-slate-200">
                  <input
                    type="text"
                    value={s.nisn}
                    onChange={(e) => handleUpdateField(s.id, 'nisn', e.target.value)}
                    className="w-full px-1.5 py-1 rounded border border-transparent hover:border-slate-300 focus:border-indigo-500 outline-none font-mono"
                  />
                </td>
                <td className="p-1.5 border border-slate-200">
                  <input
                    type="text"
                    value={s.nama}
                    onChange={(e) => handleUpdateField(s.id, 'nama', e.target.value)}
                    className="w-full px-1.5 py-1 rounded border border-transparent hover:border-slate-300 focus:border-indigo-500 outline-none font-semibold text-slate-900"
                  />
                </td>
                <td className="p-1.5 border border-slate-200 text-center">
                  <select
                    value={s.jk}
                    onChange={(e) => handleUpdateField(s.id, 'jk', e.target.value)}
                    className="px-1 py-1 rounded border border-transparent hover:border-slate-300 focus:border-indigo-500 outline-none font-bold"
                  >
                    <option value="L">L</option>
                    <option value="P">P</option>
                  </select>
                </td>
                <td className="p-1.5 border border-slate-200">
                  <input
                    type="text"
                    value={s.tempatLahir}
                    onChange={(e) => handleUpdateField(s.id, 'tempatLahir', e.target.value)}
                    className="w-full px-1.5 py-1 rounded border border-transparent hover:border-slate-300 focus:border-indigo-500 outline-none"
                  />
                </td>
                <td className="p-1.5 border border-slate-200">
                  <input
                    type="date"
                    value={normalizeDateToYMD(s.tanggalLahir)}
                    onChange={(e) => handleUpdateField(s.id, 'tanggalLahir', e.target.value)}
                    className="w-full px-1 py-1 rounded border border-transparent hover:border-slate-300 focus:border-indigo-500 outline-none"
                  />
                </td>
                <td className="p-1.5 border border-slate-200">
                  <select
                    value={s.agama}
                    onChange={(e) => handleUpdateField(s.id, 'agama', e.target.value)}
                    className="w-full px-1 py-1 rounded border border-transparent hover:border-slate-300 focus:border-indigo-500 outline-none"
                  >
                    {['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu'].map((ag) => (
                      <option key={ag} value={ag}>
                        {ag}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="p-1.5 border border-slate-200">
                  <input
                    type="text"
                    value={s.namaAyah}
                    onChange={(e) => handleUpdateField(s.id, 'namaAyah', e.target.value)}
                    className="w-full px-1.5 py-1 rounded border border-transparent hover:border-slate-300 focus:border-indigo-500 outline-none"
                  />
                </td>
                <td className="p-1.5 border border-slate-200">
                  <input
                    type="text"
                    value={s.namaIbu}
                    onChange={(e) => handleUpdateField(s.id, 'namaIbu', e.target.value)}
                    className="w-full px-1.5 py-1 rounded border border-transparent hover:border-slate-300 focus:border-indigo-500 outline-none"
                  />
                </td>
                <td className="p-1.5 border border-slate-200 text-center">
                  <div className="flex items-center justify-center gap-1">
                    <button
                      onClick={() => setEditingStudent(s)}
                      className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded font-semibold flex items-center gap-1"
                    >
                      <Edit3 className="w-3 h-3" /> Detail
                    </button>
                    <button
                      onClick={() => handleDeleteSiswa(s.id)}
                      className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modal Detail 29 Kolom Biodata Siswa (Untuk Lembar Identitas Rapor) */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Biodata Lengkap Peserta Didik — {editingStudent.nama}
                </h3>
                <p className="text-xs text-slate-500">
                  Digunakan untuk mencetak halaman <strong>Identitas Peserta Didik</strong> pada
                  buku rapor.
                </p>
              </div>
              <button
                onClick={() => setEditingStudent(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(() => {
              const live =
                db.siswaList.find((item) => item.id === editingStudent.id) || editingStudent;
              const setField = (k: keyof Siswa, v: string) => handleUpdateField(live.id, k, v);
              return (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="font-semibold text-slate-600">Nama Lengkap</label>
                    <input
                      type="text"
                      value={live.nama}
                      onChange={(e) => setField('nama', e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">NIS / Nomor Induk</label>
                    <input
                      type="text"
                      value={live.nis}
                      onChange={(e) => setField('nis', e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">NISN</label>
                    <input
                      type="text"
                      value={live.nisn}
                      onChange={(e) => setField('nisn', e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Status dalam Keluarga</label>
                    <input
                      type="text"
                      value={live.statusKeluarga}
                      onChange={(e) => setField('statusKeluarga', e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Anak Ke-</label>
                    <input
                      type="text"
                      value={live.anakKe}
                      onChange={(e) => setField('anakKe', e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Dusun / Jalan Siswa</label>
                    <input
                      type="text"
                      value={live.dusun}
                      onChange={(e) => setField('dusun', e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="font-semibold text-slate-600">RT</label>
                      <input
                        type="text"
                        value={live.rt}
                        onChange={(e) => setField('rt', e.target.value)}
                        className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-600">RW</label>
                      <input
                        type="text"
                        value={live.rw}
                        onChange={(e) => setField('rw', e.target.value)}
                        className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Desa / Kelurahan Siswa</label>
                    <input
                      type="text"
                      value={live.desa}
                      onChange={(e) => setField('desa', e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Kecamatan Siswa</label>
                    <input
                      type="text"
                      value={live.kecamatan}
                      onChange={(e) => setField('kecamatan', e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Kabupaten/Kota Siswa</label>
                    <input
                      type="text"
                      value={live.kabupaten}
                      onChange={(e) => setField('kabupaten', e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Nama Ayah</label>
                    <input
                      type="text"
                      value={live.namaAyah}
                      onChange={(e) => setField('namaAyah', e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Nama Ibu</label>
                    <input
                      type="text"
                      value={live.namaIbu}
                      onChange={(e) => setField('namaIbu', e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Pekerjaan Ayah</label>
                    <input
                      type="text"
                      value={live.pekerjaanAyah}
                      onChange={(e) => setField('pekerjaanAyah', e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Pekerjaan Ibu</label>
                    <input
                      type="text"
                      value={live.pekerjaanIbu}
                      onChange={(e) => setField('pekerjaanIbu', e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">No. Telepon Orang Tua</label>
                    <input
                      type="text"
                      value={live.teleponOrtu}
                      onChange={(e) => setField('teleponOrtu', e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Dusun / Jalan Orang Tua</label>
                    <input
                      type="text"
                      value={live.dusunOrtu}
                      onChange={(e) => setField('dusunOrtu', e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Desa / Kelurahan Ortu</label>
                    <input
                      type="text"
                      value={live.desaOrtu}
                      onChange={(e) => setField('desaOrtu', e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Nama Wali (Opsional)</label>
                    <input
                      type="text"
                      value={live.namaWali}
                      onChange={(e) => setField('namaWali', e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Alamat Wali</label>
                    <input
                      type="text"
                      value={live.alamatWali}
                      onChange={(e) => setField('alamatWali', e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Pekerjaan Wali</label>
                    <input
                      type="text"
                      value={live.pekerjaanWali}
                      onChange={(e) => setField('pekerjaanWali', e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                </div>
              );
            })()}

            <div className="flex justify-end pt-3 border-t border-slate-200">
              <button
                onClick={() => setEditingStudent(null)}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-xs font-semibold"
              >
                Selesai & Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
