export type UserRole = 'admin' | 'wali_kelas' | 'guru_mapel';

export interface User {
  id: string;
  name: string;
  username: string;
  password?: string;
  nip: string;
  role: UserRole;
  kelasId?: string; // If wali_kelas, which class they manage
  kelasIds?: string[]; // If guru_mapel, optional list of classes they teach (empty/undefined = all classes)
  mapelIds?: string[]; // Subjects taught by guru_mapel OR wali_kelas (empty/undefined on wali_kelas = all subjects unless configured)
}

export interface SchoolProfile {
  appTitle?: string; // Judul aplikasi di Sidebar & Login (e.g. "e-RAPOR KMPM")
  appSubtitle?: string; // Subjudul aplikasi / Browser Title (e.g. "Sistem Informasi Penilaian Kurikulum Merdeka")
  npsn: string;
  namaSekolah: string;
  jenjang: 'SD' | 'SMP' | 'SMA';
  nisNssNds: string;
  alamat: string;
  kodePos: string;
  telepon: string;
  kelurahan: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  website: string;
  email: string;
  dinas: string;
  kementerian: string;
  kepalaSekolah: string;
  nipKepalaSekolah: string;
  tahunAjaranAktif: string;
  daftarTahunAjaran?: string[];
  sapaanDeskripsi?: string; // Kata sapaan di deskripsi rapor (kosong = "Ananda")
  semesterAktif: '1 (Satu)' | '2 (Dua)';
  tanggalMasuk: string;
  tanggalRapor: string;
  logoSekolah?: string;
  logoPemda?: string;
}

export interface Kelas {
  id: string;
  nama: string; // e.g., "V (Lima)" or "VI A"
  tingkat: number; // 1-12
  fase: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
  waliKelasNama: string;
  waliKelasNip: string;
}

export interface KKTPRange {
  id: string;
  predikat: string; // e.g. "Sangat Baik", "Baik", "Cukup", "Perlu Bimbingan"
  awalanDeskripsi: string; // e.g. "Sangat baik dalam ", "Baik dalam ", "Cukup dalam ", "Perlu bimbingan dalam "
  min: number;
  max: number;
}

export interface ScoreColumnConfig {
  id: string; // e.g. "nh1", "nh2", "praktik1", "asts", "asas"
  kode: string; // e.g. "NH1", "NH2", "PR1", "ASTS", "ASAS"
  nama: string; // e.g. "Nilai Harian 1", "Nilai Praktik 1", "ASTS", "ASAS"
  kategori: 'harian' | 'praktik' | 'asts' | 'asas' | 'lainnya';
  aktif: boolean;
}

export interface MataPelajaran {
  id: string;
  urutan: number;
  kode: string; // e.g. "PABP", "PANC", "BIND", "MTK"
  nama: string; // e.g. "Pendidikan Agama dan Budi Pekerti"
  kelompok: 'Wajib' | 'Pilihan' | 'Mulok';
  jenjang: ('SD' | 'SMP' | 'SMA')[];
  aktif: boolean;
}

export interface TujuanPembelajaran {
  id: string;
  mapelId: string;
  kelasId: string; // Or 'ALL' if shared across the class level
  semester: string;
  kode: string; // e.g. "TP1", "TP2"
  deskripsi: string;
}

export interface RiwayatKelasSiswa {
  tahunAjaran: string; // e.g. "2024/2025"
  kelasId: string;     // e.g. "kls_5" or "kls_6"
  urut?: number;
  status: 'aktif' | 'naik' | 'tinggal' | 'lulus' | 'pindah' | 'keluar';
  catatan?: string;
  tanggal?: string;
}

export interface Siswa {
  id: string;
  urut: number;
  kelasId: string;
  status?: 'aktif' | 'lulus' | 'mutasi' | 'keluar';
  riwayatKelas?: RiwayatKelasSiswa[];
  nis: string;
  nisn: string;
  nama: string;
  panggilan: string;
  tempatLahir: string;
  tanggalLahir: string;
  jk: 'L' | 'P';
  agama: string;
  statusKeluarga: string;
  anakKe: string;
  dusun: string;
  rt: string;
  rw: string;
  desa: string;
  kecamatan: string;
  kabupaten: string;
  namaAyah: string;
  namaIbu: string;
  dusunOrtu: string;
  rtOrtu: string;
  rwOrtu: string;
  desaOrtu: string;
  kecamatanOrtu: string;
  kabupatenOrtu: string;
  teleponOrtu: string;
  pekerjaanAyah: string;
  pekerjaanIbu: string;
  namaWali: string;
  alamatWali: string;
  teleponWali: string;
  pekerjaanWali: string;
}

export interface NilaiMapelSiswa {
  id: string;
  siswaId: string;
  mapelId: string;
  kelasId: string;
  tahunAjaran: string;
  semester: string;
  // TP scores keyed by TP kode (e.g. { "TP1": 90, "TP2": 95 }) - all optional
  nilaiTP: Record<string, number | null>;
  // Extra flexible score columns (e.g. { "nh1": 85, "nh2": 90, "praktik1": 88, "asts": 79, "asas": 85 }) - all optional
  nilaiKomponen: Record<string, number | null>;
  // Optional manual override for highest/lowest TP or custom description
  tpTertinggiKode?: string;
  tpTerendahKode?: string;
  deskripsiTertinggiManual?: string;
  deskripsiTerendahManual?: string;
  nilaiRaporManual?: number | null;
}

export interface DimensiDPL {
  kode: string; // dpl_1 .. dpl_8
  nama: string; // e.g. "kesehatan"
  label: string; // e.g. "7. Kesehatan"
  subdimensi: string[];
}

export interface KegiatanKokurikuler {
  id: string;
  kelasId: string;
  tahunAjaran: string;
  semester: string;
  tema: string;
  namaKegiatan: string;
  bentukKegiatan: string;
  tujuanRingkas: string;
  dimensiTerpilih: {
    dimensiKode: string;
    dimensiNama: string;
    subdimensi: string[];
  }[];
}

export interface NilaiKokurikulerSiswa {
  id: string;
  siswaId: string;
  kelasId: string;
  tahunAjaran: string;
  semester: string;
  capaianUmum: string; // e.g. "sangat baik", "baik", "cukup", "kurang"
  // Keyed by `${dimensiKode}__${subdimensi}` -> "mahir" | "cakap" | "layak" | "berkembang" | ""
  nilaiSubdimensi: Record<string, string>;
  deskripsiManual?: string;
}

export interface EkstrakurikulerMaster {
  id: string;
  urutan: number;
  nama: string;
  aktif: boolean;
}

export interface NilaiEkskulSiswa {
  id: string;
  siswaId: string;
  kelasId: string;
  tahunAjaran: string;
  semester: string;
  // Keyed by ekskulId -> description (e.g., "Baik, mampu menerapkan Dwi Darma...")
  nilaiEkskul: Record<string, string>;
  // Keyed by ekskulId -> boolean (true = tampilkan di rapor, false = tidak mengikuti / sembunyikan di rapor)
  ekskulDiikuti?: Record<string, boolean>;
}

export interface KehadiranCatatanSiswa {
  id: string;
  siswaId: string;
  kelasId: string;
  tahunAjaran: string;
  semester: string;
  sakit: number;
  izin: number;
  tanpaKeterangan: number;
  catatanWaliKelas: string;
  statusNaikKelas?: 'Naik Kelas' | 'Tinggal Kelas' | 'Lulus' | 'Tidak Lulus' | '';
}

export interface MutasiSiswa {
  id: string;
  siswaId: string;
  jenis: 'keluar' | 'masuk';
  tanggal: string;
  kelas: string;
  sebabAlasan: string;
  sekolahTujuanAsal: string;
}

export interface SpreadsheetConfig {
  webAppUrl: string;
  spreadsheetUrl?: string;
  autoSync: boolean;
  lastSyncedAt?: string;
  lastSyncStatus?: 'success' | 'error' | 'idle';
  lastSyncMessage?: string;
}

export interface RaporMapelGabunganItem {
  id: string;
  nama: string; // e.g. "Ilmu Pengetahuan Alam (IPA)" atau "Ilmu Pengetahuan Sosial (IPS)"
  urutan: number;
  sourceMapelIds: string[];
  aktif: boolean;
}

export interface AppDatabase {
  spreadsheetConfig?: SpreadsheetConfig;
  school: SchoolProfile;
  users: User[];
  kelasList: Kelas[];
  kktpList: KKTPRange[];
  scoreColumns: ScoreColumnConfig[];
  mapelList: MataPelajaran[];
  tpList: TujuanPembelajaran[];
  dplReference: DimensiDPL[];
  kokurikulerConfigs: KegiatanKokurikuler[];
  ekskulList: EkstrakurikulerMaster[];
  siswaList: Siswa[];
  nilaiMapel: NilaiMapelSiswa[];
  nilaiKokurikuler: NilaiKokurikulerSiswa[];
  nilaiEkskul: NilaiEkskulSiswa[];
  kehadiranCatatan: KehadiranCatatanSiswa[];
  mutasiList: MutasiSiswa[];
  // Konfigurasi ceklis Mapel Pilihan yang dimasukkan ke cetak rapor per kelas: { [kelasId]: { [mapelId]: boolean } }
  raporMapelPilihanConfig?: Record<string, Record<string, boolean>>;
  // Konfigurasi gabung/rekap beberapa mapel menjadi 1 baris di Cetak Rapor per kelas (mis. IPA & IPS untuk Kelas X)
  raporMapelGabunganConfig?: Record<string, RaporMapelGabunganItem[]>;
}
