import {
  AppDatabase,
  KKTPRange,
  MataPelajaran,
  NilaiMapelSiswa,
  ScoreColumnConfig,
  Siswa,
  TujuanPembelajaran,
  KegiatanKokurikuler,
  NilaiKokurikulerSiswa,
} from './types';
import { getTPsForMapelAndClass } from './dbMerge';

export function getPredikatKKTP(score: number, kktpList: KKTPRange[]): KKTPRange {
  const sorted = [...kktpList].sort((a, b) => b.min - a.min);
  for (const item of sorted) {
    if (score >= item.min && score <= item.max) {
      return item;
    }
  }
  // Fallback if score > 100 or < 0
  if (score >= (sorted[0]?.min ?? 91)) return sorted[0];
  return sorted[sorted.length - 1] || {
    id: 'default',
    predikat: 'Perlu bimbingan',
    awalanDeskripsi: 'Perlu bimbingan dalam ',
    min: 0,
    max: 60,
  };
}

export interface CalculatedSubjectGrade {
  nilaiAkhir: number | null;
  jumlahKomponenTerisi: number;
  rataRataTP: number | null;
  rataRataHarian: number | null;
  rataRataPraktik: number | null;
  nilaiASTS: number | null;
  nilaiASAS: number | null;
  predikat: string;
  capaianTertinggi: string;
  capaianTerendah: string;
  tpMaxKode: string | null;
  tpMinKode: string | null;
  tpMaxScore: number | null;
  tpMinScore: number | null;
}

/**
 * Menghitung Nilai Rapor (NR) dan Deskripsi Capaian Kompetensi (Tertinggi & Terendah)
 * Sesuai permintaan user & rumus Excel:
 * - Semua kategori nilai (TP1..TPn, Nilai Harian 1..n, Praktik 1..n, ASTS, ASAS) bersifat OPSIONAL.
 * - Berapapun nilai yang dimasukkan akan dihitung rata-ratanya dan dibulatkan (ROUND(AVERAGE(...), 0)).
 * - Capaian Maksimal & Minimum otomatis diambil dari TP tertinggi & terendah, atau dari pilihan TP/manual.
 */
/** Ubah nama menjadi Proper Case, contoh: "AHMAD fauzi" -> "Ahmad Fauzi" */
export function toProperCase(name: string): string {
  return (name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/(^|[\s\-'.])([a-z\u00C0-\u024F])/g, (_m, p1, p2) => p1 + p2.toUpperCase());
}

export interface DescriptionPersonalization {
  namaSiswa?: string;
  sapaan?: string; // kosong -> "Ananda"
}

/** Menghasilkan subjek kalimat, contoh: "Ananda Ahmad Fauzi" */
export function buildSubjekDeskripsi(opts?: DescriptionPersonalization): string {
  const sapaan = opts?.sapaan?.trim() || 'Ananda';
  const nama = toProperCase(opts?.namaSiswa || '');
  return nama ? `${sapaan} ${nama}` : sapaan;
}

/** "Sangat baik dalam X" -> "Ananda Ahmad Fauzi sangat baik dalam X" */
function personalizeCapaian(text: string, opts?: DescriptionPersonalization): string {
  if (!text || !opts) return text;
  const lowered = text.charAt(0).toLowerCase() + text.slice(1);
  return `${buildSubjekDeskripsi(opts)} ${lowered}`;
}

export function calculateSubjectGrade(
  nilaiRecord: NilaiMapelSiswa | undefined,
  tpForMapel: TujuanPembelajaran[],
  activeScoreColumns: ScoreColumnConfig[],
  kktpList: KKTPRange[],
  personalization?: DescriptionPersonalization
): CalculatedSubjectGrade {
  if (!nilaiRecord) {
    return {
      nilaiAkhir: null,
      jumlahKomponenTerisi: 0,
      rataRataTP: null,
      rataRataHarian: null,
      rataRataPraktik: null,
      nilaiASTS: null,
      nilaiASAS: null,
      predikat: '-',
      capaianTertinggi: '',
      capaianTerendah: '',
      tpMaxKode: null,
      tpMinKode: null,
      tpMaxScore: null,
      tpMinScore: null,
    };
  }

  const allScores: number[] = [];
  const tpScores: { kode: string; score: number; deskripsi: string }[] = [];

  for (const tp of tpForMapel) {
    const val = nilaiRecord.nilaiTP?.[tp.kode];
    if (typeof val === 'number' && !isNaN(val)) {
      allScores.push(val);
      tpScores.push({ kode: tp.kode, score: val, deskripsi: tp.deskripsi });
    }
  }

  const harianScores: number[] = [];
  const praktikScores: number[] = [];
  let nilaiASTS: number | null = null;
  let nilaiASAS: number | null = null;

  for (const col of activeScoreColumns) {
    if (!col.aktif) continue;
    const val = nilaiRecord.nilaiKomponen?.[col.id];
    if (typeof val === 'number' && !isNaN(val)) {
      allScores.push(val);
      if (col.kategori === 'harian') harianScores.push(val);
      else if (col.kategori === 'praktik') praktikScores.push(val);
      else if (col.kategori === 'asts') nilaiASTS = val;
      else if (col.kategori === 'asas') nilaiASAS = val;
    }
  }

  const avg = (arr: number[]) =>
    arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : null;

  const rataRataTP = avg(tpScores.map((t) => t.score));
  const rataRataHarian = avg(harianScores);
  const rataRataPraktik = avg(praktikScores);

  let nilaiAkhir: number | null = null;
  if (typeof nilaiRecord.nilaiRaporManual === 'number' && !isNaN(nilaiRecord.nilaiRaporManual)) {
    nilaiAkhir = Math.round(nilaiRecord.nilaiRaporManual);
  } else if (allScores.length > 0) {
    nilaiAkhir = Math.round(allScores.reduce((a, b) => a + b, 0) / allScores.length);
  }

  const predikatObj = nilaiAkhir !== null ? getPredikatKKTP(nilaiAkhir, kktpList) : null;

  // Determine Highest and Lowest TP
  let tpMax: { kode: string; score: number; deskripsi: string } | null = null;
  let tpMin: { kode: string; score: number; deskripsi: string } | null = null;

  if (tpScores.length > 0) {
    let maxVal = -Infinity;
    let minVal = Infinity;
    for (const item of tpScores) {
      if (item.score > maxVal) {
        maxVal = item.score;
        tpMax = item;
      }
      if (item.score < minVal) {
        minVal = item.score;
        tpMin = item;
      }
    }
  }

  // Check if teacher selected explicit TP codes (useful when only Harian/Praktik/ASTS/ASAS were filled)
  if (nilaiRecord.tpTertinggiKode) {
    const found = tpForMapel.find((t) => t.kode === nilaiRecord.tpTertinggiKode);
    if (found) {
      const s = nilaiRecord.nilaiTP?.[found.kode] ?? nilaiAkhir ?? 85;
      tpMax = { kode: found.kode, score: s, deskripsi: found.deskripsi };
    }
  }
  if (nilaiRecord.tpTerendahKode) {
    const found = tpForMapel.find((t) => t.kode === nilaiRecord.tpTerendahKode);
    if (found) {
      const s = nilaiRecord.nilaiTP?.[found.kode] ?? nilaiAkhir ?? 75;
      tpMin = { kode: found.kode, score: s, deskripsi: found.deskripsi };
    }
  }

  let capaianTertinggi = '';
  if (nilaiRecord.deskripsiTertinggiManual?.trim()) {
    capaianTertinggi = nilaiRecord.deskripsiTertinggiManual.trim();
  } else if (tpMax) {
    const kktpMax = getPredikatKKTP(tpMax.score, kktpList);
    capaianTertinggi = `${kktpMax.awalanDeskripsi}${tpMax.deskripsi}`;
  } else if (nilaiAkhir !== null && tpForMapel.length > 0) {
    // Fallback if teacher only entered Harian/Praktik/ASTS/ASAS without TP scores: use TP1
    const kktp = getPredikatKKTP(nilaiAkhir, kktpList);
    capaianTertinggi = `${kktp.awalanDeskripsi}${tpForMapel[0].deskripsi}`;
  }

  let capaianTerendah = '';
  if (nilaiRecord.deskripsiTerendahManual?.trim()) {
    capaianTerendah = nilaiRecord.deskripsiTerendahManual.trim();
  } else if (tpMin) {
    const kktpMin = getPredikatKKTP(tpMin.score, kktpList);
    capaianTerendah = `${kktpMin.awalanDeskripsi}${tpMin.deskripsi}`;
  } else if (nilaiAkhir !== null && tpForMapel.length > 1) {
    const kktp = getPredikatKKTP(nilaiAkhir, kktpList);
    capaianTerendah = `${kktp.awalanDeskripsi}${tpForMapel[1].deskripsi}`;
  } else if (nilaiAkhir !== null && tpForMapel.length === 1) {
    const kktp = getPredikatKKTP(nilaiAkhir, kktpList);
    capaianTerendah = `${kktp.awalanDeskripsi}${tpForMapel[0].deskripsi}`;
  }

  // Tambahkan sapaan + nama siswa pada deskripsi otomatis (deskripsi manual tidak diubah)
  if (personalization) {
    if (!nilaiRecord.deskripsiTertinggiManual?.trim()) {
      capaianTertinggi = personalizeCapaian(capaianTertinggi, personalization);
    }
    if (!nilaiRecord.deskripsiTerendahManual?.trim()) {
      capaianTerendah = personalizeCapaian(capaianTerendah, personalization);
    }
  }

  return {
    nilaiAkhir,
    jumlahKomponenTerisi: allScores.length,
    rataRataTP: rataRataTP !== null ? Math.round(rataRataTP * 10) / 10 : null,
    rataRataHarian: rataRataHarian !== null ? Math.round(rataRataHarian * 10) / 10 : null,
    rataRataPraktik: rataRataPraktik !== null ? Math.round(rataRataPraktik * 10) / 10 : null,
    nilaiASTS,
    nilaiASAS,
    predikat: predikatObj ? predikatObj.predikat : '-',
    capaianTertinggi,
    capaianTerendah,
    tpMaxKode: tpMax?.kode ?? null,
    tpMinKode: tpMin?.kode ?? null,
    tpMaxScore: tpMax?.score ?? null,
    tpMinScore: tpMin?.score ?? null,
  };
}

/**
 * Menyusun deskripsi otomatis Kokurikuler berdasarkan 8 Dimensi Profil Lulusan (DPL)
 * Sesuai rumus di Sheet 'Kokurikuler' dan 'Cetak Rapor'
 */
export function generateKokurikulerDescriptions(
  config: KegiatanKokurikuler | undefined,
  nilai: NilaiKokurikulerSiswa | undefined,
  personalization?: DescriptionPersonalization
): {
  kalimatPembuka: string;
  kalimatDimensi: string[];
  paragrafLengkap: string;
} {
  if (!config) {
    return {
      kalimatPembuka: '',
      kalimatDimensi: [],
      paragrafLengkap: '',
    };
  }

  if (nilai?.deskripsiManual?.trim()) {
    return {
      kalimatPembuka: nilai.deskripsiManual.trim(),
      kalimatDimensi: [],
      paragrafLengkap: nilai.deskripsiManual.trim(),
    };
  }

  const capaian = nilai?.capaianUmum || 'baik';
  const subjek = buildSubjekDeskripsi(personalization);
  const sapaanKecil = (personalization?.sapaan?.trim() || 'Ananda').toLowerCase();
  const kalimatPembuka = `${subjek} menunjukkan capaian yang ${capaian} dalam penguatan profil lulusan, yang ditunjukkan melalui kegiatan kokurikuler: ${config.namaKegiatan}.`;

  const kalimatDimensi: string[] = [];
  for (const dim of config.dimensiTerpilih) {
    if (!dim.dimensiNama || dim.subdimensi.length === 0) continue;
    const parts: string[] = [];
    for (const sub of dim.subdimensi) {
      if (!sub) continue;
      const key = `${dim.dimensiKode}__${sub}`;
      const pred = nilai?.nilaiSubdimensi?.[key];
      if (pred) {
        parts.push(`${pred} dalam subdimensi ${sub}`);
      }
    }
    if (parts.length > 0) {
      kalimatDimensi.push(`Pada dimensi ${dim.dimensiNama}, ${sapaanKecil} ${parts.join(', ')}.`);
    }
  }

  return {
    kalimatPembuka,
    kalimatDimensi,
    paragrafLengkap: [kalimatPembuka, ...kalimatDimensi].join(' '),
  };
}

export interface StudentSubjectFinalScore {
  mapelNama: string;
  nilaiAkhir: number;
}

/**
 * Menghasilkan Catatan Wali Kelas otomatis berdasarkan nilai akhir seluruh mata pelajaran yang didapat siswa
 * (deterministik sesuai KKTP dan capaian mapel tertinggi/terendah, bukan acak).
 */
export function generateCatatanWaliKelasByNilai(params: {
  scores: StudentSubjectFinalScore[];
  kktpList: KKTPRange[];
  personalization?: DescriptionPersonalization;
  tanpaKeterangan?: number;
}): string {
  const { scores, kktpList, personalization, tanpaKeterangan = 0 } = params;
  const subjek = buildSubjekDeskripsi(personalization);

  if (scores.length === 0) {
    const absNote =
      tanpaKeterangan >= 3
        ? ' Diharapkan dapat meningkatkan kedisiplinan kehadiran di sekolah.'
        : '';
    return `${subjek} diharapkan terus menjaga semangat belajar, kedisiplinan, serta aktif dalam kegiatan pembelajaran di kelas pada semester ini.${absNote}`;
  }

  const total = scores.reduce((acc, s) => acc + s.nilaiAkhir, 0);
  const rataRata = Math.round((total / scores.length) * 10) / 10;
  const sortedDesc = [...scores].sort((a, b) => b.nilaiAkhir - a.nilaiAkhir);
  const highest = sortedDesc[0];
  const lowest = sortedDesc[sortedDesc.length - 1];

  // Tentukan kategori predikat KKTP berdasarkan nilai rata-rata siswa
  const sortedKktp = [...kktpList].sort((a, b) => b.min - a.min);
  const tierIdx = sortedKktp.findIndex(
    (k) => rataRata >= k.min && rataRata <= k.max
  );
  const matchedKktp = getPredikatKKTP(Math.round(rataRata), kktpList);
  const predLower = matchedKktp.predikat.toLowerCase();

  let catatan = '';

  if (tierIdx === 0 || predLower.includes('sangat baik')) {
    catatan = `${subjek} menunjukkan capaian belajar yang sangat baik pada semester ini dengan rata-rata nilai akhir ${rataRata}, terutama menonjol pada mata pelajaran ${highest.mapelNama} (${highest.nilaiAkhir}). Pertahankan prestasi, kerendahan hati, dan jadilah teladan bagi teman-teman.`;
  } else if (tierIdx === 1 || predLower.includes('baik')) {
    const focusPart =
      lowest.mapelNama !== highest.mapelNama && highest.nilaiAkhir - lowest.nilaiAkhir >= 5
        ? ` Terus tingkatkan ketekunan belajar khususnya pada mata pelajaran ${lowest.mapelNama} (${lowest.nilaiAkhir}) agar hasilnya semakin optimal.`
        : ' Terus pertahankan konsistensi belajar dan keaktifan di kelas.';
    catatan = `Capaian belajar ${subjek} sudah baik pada semester ini dengan rata-rata nilai akhir ${rataRata}, terutama pada mata pelajaran ${highest.mapelNama} (${highest.nilaiAkhir}).${focusPart}`;
  } else if (tierIdx === 2 || predLower.includes('cukup')) {
    const strengthPart =
      highest.nilaiAkhir >= (sortedKktp[1]?.min ?? 75)
        ? ` yang terlihat baik pada mata pelajaran ${highest.mapelNama} (${highest.nilaiAkhir}),`
        : '';
    const improveTarget =
      lowest.mapelNama !== highest.mapelNama
        ? ` terutama pada mata pelajaran ${lowest.mapelNama} (${lowest.nilaiAkhir})`
        : '';
    catatan = `${subjek} memiliki potensi yang terus berkembang${strengthPart} dengan rata-rata nilai akhir ${rataRata}. Tingkatkan disiplin belajar, kerjakan tugas tepat waktu, dan perbanyak latihan${improveTarget} agar capaian kompetensi semakin meningkat.`;
  } else {
    const improveTarget =
      scores.length > 1
        ? ` terutama pada mata pelajaran ${lowest.mapelNama} (${lowest.nilaiAkhir})`
        : ` pada mata pelajaran ${lowest.mapelNama} (${lowest.nilaiAkhir})`;
    catatan = `${subjek} memerlukan bimbingan dan pendampingan belajar lebih intensif pada semester ini (rata-rata nilai akhir ${rataRata}),${improveTarget}. Diharapkan kerja sama antara orang tua dan guru serta semangat berlatih lebih rutin agar hasilnya meningkat.`;
  }

  if (tanpaKeterangan >= 3) {
    catatan += ` Selain itu, perlu perhatian khusus untuk meningkatkan kedisiplinan kehadiran di sekolah.`;
  }

  return catatan;
}

export interface PrintableRaporSubjectRow {
  key: string;
  nama: string;
  urutan: number;
  nilaiAkhir: number | null;
  capaianTertinggi: string;
  capaianTerendah: string;
  isGabungan?: boolean;
  sourceCount?: number;
}

/**
 * Menyusun baris tabel Mata Pelajaran untuk Cetak Rapor satu siswa pada kelas tertentu.
 * Jika kelas memiliki konfigurasi `raporMapelGabunganConfig` yang aktif (misal IPA & IPS di Kelas X),
 * mapel komponennya dirata-ratakan nilainya dan digabung ke 1 baris IPA / IPS,
 * sedangkan nilai inputan & Leger tetap tersimpan lengkap per mapel.
 */
export function buildRaporSubjectRows(params: {
  db: AppDatabase;
  siswa: Siswa;
  kelasId: string;
  tahunAjaran: string;
  semester: string;
  printableMapels: MataPelajaran[];
}): PrintableRaporSubjectRow[] {
  const { db, siswa, kelasId, tahunAjaran, semester, printableMapels } = params;
  const gabunganConfigs = (db.raporMapelGabunganConfig?.[kelasId] || []).filter(
    (g) => g.aktif && g.sourceMapelIds.length > 0
  );

  const absorbedIds = new Set<string>();
  gabunganConfigs.forEach((g) => {
    g.sourceMapelIds.forEach((id) => absorbedIds.add(id));
  });

  const rows: PrintableRaporSubjectRow[] = [];

  // 1. Mapel reguler (yang tidak dilebur ke gabungan IPA/IPS)
  for (const m of printableMapels) {
    if (absorbedIds.has(m.id)) continue;
    const rec = db.nilaiMapel.find(
      (n) =>
        n.siswaId === siswa.id &&
        n.mapelId === m.id &&
        n.kelasId === kelasId &&
        n.tahunAjaran === tahunAjaran &&
        n.semester === semester
    );
    const tps = getTPsForMapelAndClass(db.tpList, m.id, kelasId);
    const calc = calculateSubjectGrade(rec, tps, db.scoreColumns, db.kktpList, {
      namaSiswa: siswa.nama,
      sapaan: db.school.sapaanDeskripsi,
    });
    rows.push({
      key: m.id,
      nama: m.nama,
      urutan: m.urutan,
      nilaiAkhir: calc.nilaiAkhir,
      capaianTertinggi: calc.capaianTertinggi,
      capaianTerendah: calc.capaianTerendah,
    });
  }

  // 2. Baris gabungan (mis. Ilmu Pengetahuan Alam (IPA) & Ilmu Pengetahuan Sosial (IPS))
  for (const g of gabunganConfigs) {
    const sourceMapels = db.mapelList.filter(
      (m) => m.aktif && g.sourceMapelIds.includes(m.id)
    );
    const filledCalcs: { mapel: MataPelajaran; calc: CalculatedSubjectGrade; score: number }[] = [];

    for (const sm of sourceMapels) {
      const rec = db.nilaiMapel.find(
        (n) =>
          n.siswaId === siswa.id &&
          n.mapelId === sm.id &&
          n.kelasId === kelasId &&
          n.tahunAjaran === tahunAjaran &&
          n.semester === semester
      );
      const tps = getTPsForMapelAndClass(db.tpList, sm.id, kelasId);
      const calc = calculateSubjectGrade(rec, tps, db.scoreColumns, db.kktpList, {
        namaSiswa: siswa.nama,
        sapaan: db.school.sapaanDeskripsi,
      });
      if (calc.nilaiAkhir !== null) {
        filledCalcs.push({ mapel: sm, calc, score: calc.nilaiAkhir });
      }
    }

    let nilaiAkhir: number | null = null;
    let capaianTertinggi = '';
    let capaianTerendah = '';

    if (filledCalcs.length > 0) {
      const sum = filledCalcs.reduce((acc, item) => acc + item.score, 0);
      nilaiAkhir = Math.round(sum / filledCalcs.length);

      const sortedDesc = [...filledCalcs].sort((a, b) => b.score - a.score);
      const bestWithDesc =
        sortedDesc.find((item) => item.calc.capaianTertinggi.trim().length > 0) || sortedDesc[0];
      const worstWithDesc =
        [...sortedDesc]
          .reverse()
          .find((item) => item.calc.capaianTerendah.trim().length > 0) ||
        sortedDesc[sortedDesc.length - 1];

      capaianTertinggi = bestWithDesc?.calc.capaianTertinggi || '';
      capaianTerendah = worstWithDesc?.calc.capaianTerendah || '';
    }

    rows.push({
      key: g.id,
      nama: g.nama,
      urutan: g.urutan,
      nilaiAkhir,
      capaianTertinggi,
      capaianTerendah,
      isGabungan: true,
      sourceCount: sourceMapels.length,
    });
  }

  return rows.sort((a, b) => a.urutan - b.urutan);
}
