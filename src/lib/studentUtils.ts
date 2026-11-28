import { Siswa, SchoolProfile } from './types';

/**
 * Mendapatkan ID kelas siswa pada tahun ajaran tertentu berdasarkan riwayat penempatan.
 * Jika tidak ditemukan riwayat pada tahun tersebut, fallback ke siswa.kelasId saat ini.
 */
export function getStudentClassForYear(siswa: Siswa, tahunAjaran?: string): string {
  if (tahunAjaran && siswa.riwayatKelas && siswa.riwayatKelas.length > 0) {
    const entry = siswa.riwayatKelas.find((r) => r.tahunAjaran === tahunAjaran);
    if (entry && entry.kelasId) {
      return entry.kelasId;
    }
  }
  return siswa.kelasId;
}

/**
 * Mendapatkan status siswa pada tahun ajaran tertentu (aktif, lulus, pindah, tinggal, naik).
 */
export function getStudentStatusForYear(
  siswa: Siswa,
  tahunAjaran?: string
): 'aktif' | 'naik' | 'tinggal' | 'lulus' | 'pindah' | 'keluar' {
  if (tahunAjaran && siswa.riwayatKelas && siswa.riwayatKelas.length > 0) {
    const entry = siswa.riwayatKelas.find((r) => r.tahunAjaran === tahunAjaran);
    if (entry && entry.status) {
      return entry.status;
    }
  }
  if (siswa.status === 'lulus') return 'lulus';
  if (siswa.status === 'mutasi' || siswa.status === 'keluar') return 'keluar';
  return 'aktif';
}

/**
 * Memfilter daftar siswa berdasarkan kelas dan tahun ajaran yang dipilih.
 * Siswa yang berstatus 'keluar' atau 'pindah' di tahun tersebut tidak akan dimunculkan di kelas aktif.
 */
export function filterSiswaByKelasAndYear(
  siswaList: Siswa[],
  kelasId: string,
  tahunAjaran?: string
): Siswa[] {
  if (!siswaList) return [];
  return siswaList
    .filter((s) => {
      const sKelasId = getStudentClassForYear(s, tahunAjaran);
      const sStatus = getStudentStatusForYear(s, tahunAjaran);
      const isActiveInClass = sStatus !== 'keluar' && sStatus !== 'pindah';
      return sKelasId === kelasId && isActiveInClass;
    })
    .sort((a, b) => (a.urut || 0) - (b.urut || 0));
}

/**
 * Mengambil daftar tahun ajaran yang tersedia di database atau default.
 */
export function getAvailableTahunAjaran(school?: Partial<SchoolProfile>): string[] {
  const defaults = ['2023/2024', '2024/2025', '2025/2026', '2026/2027', '2027/2028'];
  if (school?.daftarTahunAjaran && school.daftarTahunAjaran.length > 0) {
    const combined = Array.from(new Set([...school.daftarTahunAjaran, ...defaults]));
    return combined.sort();
  }
  if (school?.tahunAjaranAktif && !defaults.includes(school.tahunAjaranAktif)) {
    return [school.tahunAjaranAktif, ...defaults].sort();
  }
  return defaults;
}
