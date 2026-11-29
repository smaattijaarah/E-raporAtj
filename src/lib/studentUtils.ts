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

/**
 * Menormalkan tanggal dari berbagai format (Google Sheet Date object, ISO, DD/MM/YYYY, dsb.)
 * ke format standar HTML5 & database: 'YYYY-MM-DD'
 */
export function normalizeDateToYMD(val: any): string {
  if (!val) return '';
  const str = String(val).trim();
  if (!str) return '';

  // 1. Sudah format YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }

  // 2. Format ISO Timestamp: 2012-05-12T...
  if (/^\d{4}-\d{2}-\d{2}T/.test(str)) {
    return str.substring(0, 10);
  }

  // 3. Format DD/MM/YYYY atau DD-MM-YYYY (Indonesia)
  const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmyMatch) {
    const d = dmyMatch[1].padStart(2, '0');
    const m = dmyMatch[2].padStart(2, '0');
    const y = dmyMatch[3];
    return `${y}-${m}-${d}`;
  }

  // 4. Format YYYY/MM/DD
  const ymdMatch = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (ymdMatch) {
    const y = ymdMatch[1];
    const m = ymdMatch[2].padStart(2, '0');
    const d = ymdMatch[3].padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // 5. Excel Serial Number (misal 41041)
  if (/^\d{5}$/.test(str)) {
    const serial = Number(str);
    const date = new Date((serial - 25569) * 86400 * 1000);
    if (!isNaN(date.getTime())) {
      const y = date.getFullYear();
      const m = String(date.getMonth() + 1).padStart(2, '0');
      const d = String(date.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }

  // 6. Tanggal teks bahasa Indonesia (contoh: "12 Mei 2012")
  const idMonths: Record<string, string> = {
    januari: '01', jan: '01',
    februari: '02', feb: '02',
    maret: '03', mar: '03',
    april: '04', apr: '04',
    mei: '05',
    juni: '06', jun: '06',
    juli: '07', jul: '07',
    agustus: '08', agu: '08', ags: '08',
    september: '09', sep: '09',
    oktober: '10', okt: '10',
    november: '11', nov: '11',
    desember: '12', des: '12',
  };
  const parts = str.toLowerCase().split(/[\s,]+/);
  if (parts.length >= 3) {
    const d = parts[0].padStart(2, '0');
    const m = idMonths[parts[1]];
    const y = parts[2];
    if (m && /^\d{4}$/.test(y)) {
      return `${y}-${m}-${d}`;
    }
  }

  // 7. Fallback coba Date constructor
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return str;
}
