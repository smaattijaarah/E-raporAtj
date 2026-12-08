import {
  AppDatabase,
  KehadiranCatatanSiswa,
  KegiatanKokurikuler,
  Kelas,
  MataPelajaran,
  NilaiEkskulSiswa,
  NilaiKokurikulerSiswa,
  NilaiMapelSiswa,
  TujuanPembelajaran,
  User,
} from './types';

export interface DatabasePatch {
  changedSections?: Partial<AppDatabase>;
  upsertKokurikulerConfigs?: KegiatanKokurikuler[];
  upsertNilaiMapel?: NilaiMapelSiswa[];
  upsertNilaiKokurikuler?: NilaiKokurikulerSiswa[];
  upsertNilaiEkskul?: NilaiEkskulSiswa[];
  upsertKehadiran?: KehadiranCatatanSiswa[];
}

const SECTION_KEYS: (keyof AppDatabase)[] = [
  'spreadsheetConfig',
  'school',
  'users',
  'kelasList',
  'kktpList',
  'scoreColumns',
  'mapelList',
  'tpList',
  'dplReference',
  'ekskulList',
  'siswaList',
  'mutasiList',
  'raporMapelPilihanConfig',
  'raporMapelGabunganConfig',
];

function kokuConfigKey(c: KegiatanKokurikuler): string {
  return `${c.kelasId}__${c.tahunAjaran}__${c.semester}`;
}

function nilaiMapelKey(r: NilaiMapelSiswa): string {
  return `${r.siswaId}__${r.mapelId}__${r.kelasId}__${r.tahunAjaran}__${r.semester}`;
}

function periodStudentKey(r: {
  siswaId: string;
  kelasId: string;
  tahunAjaran: string;
  semester: string;
}): string {
  return `${r.siswaId}__${r.kelasId}__${r.tahunAjaran}__${r.semester}`;
}

function mergeByKey<T>(
  existing: T[],
  incoming: T[] | undefined,
  getKey: (item: T) => string
): T[] {
  if (!incoming || incoming.length === 0) return existing;
  const result = [...existing];
  const indexMap = new Map<string, number>();
  result.forEach((item, idx) => {
    indexMap.set(getKey(item), idx);
  });

  for (const inc of incoming) {
    const key = getKey(inc);
    const idx = indexMap.get(key);
    if (idx !== undefined) {
      result[idx] = inc;
    } else {
      indexMap.set(key, result.length);
      result.push(inc);
    }
  }
  return result;
}

/**
 * Mengekstrak bagian database yang berubah antara state sebelum dan sesudah edit,
 * agar update satu guru/modul tidak menimpa data guru/modul lain.
 */
export function extractDatabasePatch(prev: AppDatabase, next: AppDatabase): DatabasePatch {
  const patch: DatabasePatch = {};
  const changedSections: Partial<AppDatabase> = {};
  let hasSectionChange = false;

  for (const key of SECTION_KEYS) {
    if (prev[key] !== next[key]) {
      (changedSections as Record<string, unknown>)[key] = next[key];
      hasSectionChange = true;
    }
  }
  if (hasSectionChange) {
    patch.changedSections = changedSections;
  }

  if (prev.nilaiMapel !== next.nilaiMapel) {
    const prevByKey = new Map<string, NilaiMapelSiswa>();
    prev.nilaiMapel.forEach((r) => prevByKey.set(nilaiMapelKey(r), r));
    const changed = next.nilaiMapel.filter((r) => prevByKey.get(nilaiMapelKey(r)) !== r);
    if (changed.length > 0) {
      patch.upsertNilaiMapel = changed;
    } else if (next.nilaiMapel.length === 0 && prev.nilaiMapel.length > 0) {
      changedSections.nilaiMapel = [];
      patch.changedSections = changedSections;
    }
  }

  if (prev.kokurikulerConfigs !== next.kokurikulerConfigs) {
    const prevByKey = new Map<string, KegiatanKokurikuler>();
    prev.kokurikulerConfigs.forEach((c) => prevByKey.set(kokuConfigKey(c), c));
    const changed = next.kokurikulerConfigs.filter((c) => prevByKey.get(kokuConfigKey(c)) !== c);
    if (changed.length > 0) {
      patch.upsertKokurikulerConfigs = changed;
    }
  }

  if (prev.nilaiKokurikuler !== next.nilaiKokurikuler) {
    const prevByKey = new Map<string, NilaiKokurikulerSiswa>();
    prev.nilaiKokurikuler.forEach((r) => prevByKey.set(periodStudentKey(r), r));
    const changed = next.nilaiKokurikuler.filter((r) => prevByKey.get(periodStudentKey(r)) !== r);
    if (changed.length > 0) {
      patch.upsertNilaiKokurikuler = changed;
    }
  }

  if (prev.nilaiEkskul !== next.nilaiEkskul) {
    const prevByKey = new Map<string, NilaiEkskulSiswa>();
    prev.nilaiEkskul.forEach((r) => prevByKey.set(periodStudentKey(r), r));
    const changed = next.nilaiEkskul.filter((r) => prevByKey.get(periodStudentKey(r)) !== r);
    if (changed.length > 0) {
      patch.upsertNilaiEkskul = changed;
    }
  }

  if (prev.kehadiranCatatan !== next.kehadiranCatatan) {
    const prevByKey = new Map<string, KehadiranCatatanSiswa>();
    prev.kehadiranCatatan.forEach((r) => prevByKey.set(periodStudentKey(r), r));
    const changed = next.kehadiranCatatan.filter((r) => prevByKey.get(periodStudentKey(r)) !== r);
    if (changed.length > 0) {
      patch.upsertKehadiran = changed;
    }
  }

  return patch;
}

/**
 * Menggabungkan dua DatabasePatch agar antrean perubahan lokal tidak saling menimpa.
 */
export function mergeDatabasePatches(a: DatabasePatch, b: DatabasePatch): DatabasePatch {
  const merged: DatabasePatch = {};

  if (a.changedSections || b.changedSections) {
    merged.changedSections = {
      ...(a.changedSections || {}),
      ...(b.changedSections || {}),
    };
  }

  if (a.upsertKokurikulerConfigs || b.upsertKokurikulerConfigs) {
    merged.upsertKokurikulerConfigs = mergeByKey(
      a.upsertKokurikulerConfigs || [],
      b.upsertKokurikulerConfigs,
      kokuConfigKey
    );
  }
  if (a.upsertNilaiMapel || b.upsertNilaiMapel) {
    merged.upsertNilaiMapel = mergeByKey(
      a.upsertNilaiMapel || [],
      b.upsertNilaiMapel,
      nilaiMapelKey
    );
  }
  if (a.upsertNilaiKokurikuler || b.upsertNilaiKokurikuler) {
    merged.upsertNilaiKokurikuler = mergeByKey(
      a.upsertNilaiKokurikuler || [],
      b.upsertNilaiKokurikuler,
      periodStudentKey
    );
  }
  if (a.upsertNilaiEkskul || b.upsertNilaiEkskul) {
    merged.upsertNilaiEkskul = mergeByKey(
      a.upsertNilaiEkskul || [],
      b.upsertNilaiEkskul,
      periodStudentKey
    );
  }
  if (a.upsertKehadiran || b.upsertKehadiran) {
    merged.upsertKehadiran = mergeByKey(
      a.upsertKehadiran || [],
      b.upsertKehadiran,
      periodStudentKey
    );
  }

  return merged;
}

export function isPatchEmpty(patch: DatabasePatch): boolean {
  return (
    (!patch.changedSections || Object.keys(patch.changedSections).length === 0) &&
    (!patch.upsertKokurikulerConfigs || patch.upsertKokurikulerConfigs.length === 0) &&
    (!patch.upsertNilaiMapel || patch.upsertNilaiMapel.length === 0) &&
    (!patch.upsertNilaiKokurikuler || patch.upsertNilaiKokurikuler.length === 0) &&
    (!patch.upsertNilaiEkskul || patch.upsertNilaiEkskul.length === 0) &&
    (!patch.upsertKehadiran || patch.upsertKehadiran.length === 0)
  );
}

/**
 * Menerapkan patch inkremental ke database yang ada tanpa menimpa data nilai guru lain.
 */
export function applyDatabasePatch(baseDb: AppDatabase, patch?: DatabasePatch | null): AppDatabase {
  if (!patch || isPatchEmpty(patch)) return baseDb;

  const next: AppDatabase = {
    ...baseDb,
    ...(patch.changedSections || {}),
  };

  if (patch.upsertKokurikulerConfigs && patch.upsertKokurikulerConfigs.length > 0) {
    next.kokurikulerConfigs = mergeByKey(
      next.kokurikulerConfigs || [],
      patch.upsertKokurikulerConfigs,
      kokuConfigKey
    );
  }
  if (patch.upsertNilaiMapel && patch.upsertNilaiMapel.length > 0) {
    next.nilaiMapel = mergeByKey(next.nilaiMapel || [], patch.upsertNilaiMapel, nilaiMapelKey);
  }
  if (patch.upsertNilaiKokurikuler && patch.upsertNilaiKokurikuler.length > 0) {
    next.nilaiKokurikuler = mergeByKey(
      next.nilaiKokurikuler || [],
      patch.upsertNilaiKokurikuler,
      periodStudentKey
    );
  }
  if (patch.upsertNilaiEkskul && patch.upsertNilaiEkskul.length > 0) {
    next.nilaiEkskul = mergeByKey(next.nilaiEkskul || [], patch.upsertNilaiEkskul, periodStudentKey);
  }
  if (patch.upsertKehadiran && patch.upsertKehadiran.length > 0) {
    next.kehadiranCatatan = mergeByKey(
      next.kehadiranCatatan || [],
      patch.upsertKehadiran,
      periodStudentKey
    );
  }

  return next;
}

/**
 * Mengambil daftar mata pelajaran yang aktif dan sesuai peran guru (guru_mapel & wali_kelas).
 */
export function filterActiveMapelsForUser(
  mapelList: MataPelajaran[],
  jenjang: 'SD' | 'SMP' | 'SMA',
  user?: User | null
): MataPelajaran[] {
  return mapelList
    .filter((m) => {
      if (!m.aktif) return false;
      if (m.jenjang && m.jenjang.length > 0 && !m.jenjang.includes(jenjang)) return false;

      if (user && (user.role === 'guru_mapel' || user.role === 'wali_kelas')) {
        if (user.mapelIds && user.mapelIds.length > 0) {
          return user.mapelIds.includes(m.id);
        }
      }
      return true;
    })
    .sort((a, b) => a.urutan - b.urutan);
}

/**
 * Mengambil daftar kelas yang dapat diakses oleh pengguna aktif.
 * - mode 'teaching' (default): Admin = semua kelas; Guru Mapel = kelasIds (atau semua);
 *   Wali Kelas = kelas perwalian + kelasIds lain (atau semua kelas jika kelasIds kosong) agar bisa menginput mapelnya ke kelas lain.
 * - mode 'homeroom': Untuk menu perwalian khusus Wali Kelas (Siswa, Kokurikuler, Ekskul, Cetak Rapor), terkunci ke kelasId miliknya.
 */
export function getAllowedKelasForUser(
  kelasList: Kelas[],
  user?: User | null,
  mode: 'teaching' | 'homeroom' = 'teaching'
): Kelas[] {
  if (!user) return kelasList;
  if (user.role === 'wali_kelas') {
    if (mode === 'homeroom' && user.kelasId) {
      const match = kelasList.filter((k) => k.id === user.kelasId);
      return match.length > 0 ? match : kelasList;
    }
    if (user.kelasIds && user.kelasIds.length > 0) {
      const allowedIds = new Set<string>(user.kelasIds);
      if (user.kelasId) allowedIds.add(user.kelasId);
      const match = kelasList.filter((k) => allowedIds.has(k.id));
      return match.length > 0 ? match : kelasList;
    }
    return kelasList;
  }
  if (user.role === 'guru_mapel' && user.kelasIds && user.kelasIds.length > 0) {
    const match = kelasList.filter((k) => user.kelasIds!.includes(k.id));
    return match.length > 0 ? match : kelasList;
  }
  return kelasList;
}

/**
 * Mengecek apakah sebuah mata pelajaran (khususnya kelompok 'Pilihan') dicentang untuk masuk rapor kelas tertentu.
 * Mapel 'Wajib' dan 'Mulok' selalu mengembalikan true; mapel 'Pilihan' default true kecuali di-uncheck wali kelas/admin.
 */
export function isMapelPilihanIncluded(
  config: Record<string, Record<string, boolean>> | undefined,
  kelasId: string,
  mapel: MataPelajaran
): boolean {
  if (mapel.kelompok !== 'Pilihan') return true;
  const kelasCfg = config?.[kelasId];
  if (!kelasCfg || kelasCfg[mapel.id] === undefined) return true;
  return Boolean(kelasCfg[mapel.id]);
}

/**
 * Mengambil daftar mata pelajaran yang aktif untuk jenjang sekolah dan dicentang untuk kelas tertentu.
 */
export function getPrintableMapelsForClass(
  db: AppDatabase,
  kelasId: string
): MataPelajaran[] {
  return db.mapelList
    .filter(
      (m) =>
        m.aktif &&
        (!m.jenjang?.length || m.jenjang.includes(db.school.jenjang)) &&
        isMapelPilihanIncluded(db.raporMapelPilihanConfig, kelasId, m)
    )
    .sort((a, b) => a.urutan - b.urutan);
}

/**
 * Mengambil daftar Tujuan Pembelajaran (TP) khusus untuk mata pelajaran dan kelas tertentu,
 * diurutkan berdasarkan nomor kode TP (TP1, TP2, dst.).
 */
export function getTPsForMapelAndClass(
  tpList: TujuanPembelajaran[],
  mapelId: string | undefined,
  kelasId: string
): TujuanPembelajaran[] {
  if (!mapelId) return [];
  return tpList
    .filter((tp) => tp.mapelId === mapelId && tp.kelasId === kelasId)
    .sort((a, b) => {
      const numA = parseInt(a.kode.replace(/\D/g, ''), 10) || 0;
      const numB = parseInt(b.kode.replace(/\D/g, ''), 10) || 0;
      return numA - numB;
    });
}
