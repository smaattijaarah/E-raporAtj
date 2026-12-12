export const GOOGLE_APPS_SCRIPT_CODE = `/**
 * ============================================================================
 * GOOGLE APPS SCRIPT - BACKEND PENYIMPANAN e-RAPOR KMPM 2025
 * ============================================================================
 * Cara Pemasangan di Google Spreadsheet Anda:
 * 1. Buka Google Spreadsheet baru di Google Drive (https://sheets.new)
 * 2. Klik menu "Ekstensi" (Extensions) -> "Apps Script"
 * 3. Hapus semua kode yang ada, lalu Tempel (Paste) seluruh kode ini.
 * 4. Klik ikon Simpan (Ctrl+S), lalu klik tombol "Terapkan" (Deploy) -> "Deployment baru" (New deployment)
 * 5. Pilih jenis: "Aplikasi Web" (Web App)
 *    - Jalankan sebagai (Execute as): "Saya" (Me)
 *    - Siapa yang memiliki akses (Who has access): "Siapa saja" (Anyone)
 * 6. Klik "Terapkan" (Deploy), berikan izin akses (Authorize access), lalu salin "URL Aplikasi Web" (Web App URL).
 * 7. Tempelkan URL tersebut ke menu "Pengaturan & Mapel -> Integrasi Google Spreadsheet" di Aplikasi e-Rapor.
 */

function doGet(e) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'load';

    if (action === 'ping') {
      return jsonResponse({
        ok: true,
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        updatedAt: new Date().toISOString()
      });
    }

    // Ambil data JSON utama dari sheet _DB_JSON (menyimpan struktur penuh database aplikasi)
    var dbSheet = ss.getSheetByName('_DB_JSON');
    if (!dbSheet) {
      return jsonResponse({
        ok: true,
        empty: true,
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        message: 'Spreadsheet belum memiliki data e-Rapor. Silakan kirim (Push) data dari aplikasi.'
      });
    }

    var lastRow = dbSheet.getLastRow();
    if (lastRow < 2) {
      return jsonResponse({ ok: true, empty: true, spreadsheetName: ss.getName() });
    }

    var chunks = dbSheet.getRange(2, 2, lastRow - 1, 1).getValues();
    var fullJson = chunks.map(function(r) { return r[0]; }).join('');
    var parsedDb = JSON.parse(fullJson);

    // Otomatis sinkronkan perubahan yang diedit langsung oleh pengguna di sheet-sheet visual
    mergeHumanEditsFromSheets(ss, parsedDb);

    return jsonResponse({
      ok: true,
      empty: false,
      spreadsheetName: ss.getName(),
      spreadsheetUrl: ss.getUrl(),
      updatedAt: dbSheet.getRange(2, 3).getValue(),
      db: parsedDb
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.toString() });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var rawBody = e.postData ? e.postData.contents : '{}';
    var payload = JSON.parse(rawBody);
    var db = payload.db || payload;

    if (!db || !db.school) {
      return jsonResponse({ ok: false, error: 'Payload database tidak valid.' });
    }

    var nowIso = new Date().toISOString();

    // 1. Simpan JSON Utuh ke Sheet '_DB_JSON' (dipecah per 40.000 karakter agar aman dari batas sel Google Sheets)
    var jsonStr = JSON.stringify(db);
    var chunkSize = 40000;
    var chunkRows = [];
    for (var i = 0; i < jsonStr.length; i += chunkSize) {
      chunkRows.push([Math.floor(i / chunkSize) + 1, jsonStr.substring(i, i + chunkSize), nowIso]);
    }
    writeTableToSheet(ss, '_DB_JSON', ['Chunk_Index', 'JSON_Payload', 'Updated_At'], chunkRows);

    // 2. Buat / Perbarui Sheet Terbaca Manusia (Human-Readable Tabs) seperti File Excel Referensi
    syncReadableSheets(ss, db, nowIso);

    return jsonResponse({
      ok: true,
      spreadsheetName: ss.getName(),
      spreadsheetUrl: ss.getUrl(),
      updatedAt: nowIso
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.toString() });
  } finally {
    lock.releaseLock();
  }
}

function onEdit(e) {
  // Mencatat timestamp saat ada sel yang diedit di Google Spreadsheet
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var dbSheet = ss.getSheetByName('_DB_JSON');
    if (dbSheet && dbSheet.getLastRow() >= 2) {
      dbSheet.getRange(2, 3).setValue(new Date().toISOString());
    }
  } catch(err) {}
}

function mergeHumanEditsFromSheets(ss, parsedDb) {
  if (!parsedDb) return;

  // 1. Baca Perubahan pada Sheet 'Data Sekolah'
  try {
    var schoolSheet = ss.getSheetByName('Data Sekolah');
    if (schoolSheet && schoolSheet.getLastRow() > 1) {
      var schoolValues = schoolSheet.getRange(2, 1, schoolSheet.getLastRow() - 1, 2).getValues();
      var s = parsedDb.school || {};
      schoolValues.forEach(function(row) {
        var attr = String(row[0] || '').trim();
        var val = String(row[1] || '').trim();
        if (!attr) return;
        if (attr === 'NPSN') s.npsn = val;
        else if (attr === 'Nama Sekolah') s.namaSekolah = val;
        else if (attr === 'Jenjang') s.jenjang = val;
        else if (attr === 'NIS / NSS / NDS') s.nisNssNds = val;
        else if (attr === 'Alamat Sekolah') s.alamat = val;
        else if (attr === 'Kode Pos') s.kodePos = val;
        else if (attr === 'Telepon') s.telepon = val;
        else if (attr === 'Kelurahan / Desa') s.kelurahan = val;
        else if (attr === 'Kecamatan') s.kecamatan = val;
        else if (attr === 'Kabupaten / Kota') s.kabupaten = val;
        else if (attr === 'Provinsi') s.provinsi = val;
        else if (attr === 'Website') s.website = val;
        else if (attr === 'E-mail') s.email = val;
        else if (attr === 'Dinas Pendidikan') s.dinas = val;
        else if (attr === 'Kepala Sekolah') s.kepalaSekolah = val;
        else if (attr === 'NIP Kepala Sekolah') s.nipKepalaSekolah = val;
        else if (attr === 'Tahun Ajaran Aktif') s.tahunAjaranAktif = val;
        else if (attr === 'Semester Aktif') s.semesterAktif = val;
        else if (attr === 'Tanggal Masuk') s.tanggalMasuk = formatDateCell(row[1]);
        else if (attr === 'Tanggal Rapor') s.tanggalRapor = formatDateCell(row[1]);
      });
      parsedDb.school = s;
    }
  } catch(e) {}

  // 2. Baca Perubahan pada Sheet 'Data Siswa' (Termasuk Sinkronisasi Hapus Siswa & Format Tanggal)
  try {
    var siswaSheet = ss.getSheetByName('Data Siswa');
    if (siswaSheet) {
      var lastRow = siswaSheet.getLastRow();
      if (lastRow <= 1) {
        // Jika seluruh baris siswa di sheet Data Siswa dihapus
        parsedDb.siswaList = [];
      } else {
        var numCols = Math.min(siswaSheet.getLastColumn(), 25);
        var siswaValues = siswaSheet.getRange(2, 1, lastRow - 1, numCols).getValues();
        var existingMap = {};
        (parsedDb.siswaList || []).forEach(function(st) { existingMap[st.id] = st; });

        // Map nama kelas ke ID kelas
        var classNameToId = {};
        (parsedDb.kelasList || []).forEach(function(k) {
          classNameToId[k.nama.toLowerCase().trim()] = k.id;
          classNameToId[k.id.toLowerCase().trim()] = k.id;
        });

        var updatedSiswaList = [];
        siswaValues.forEach(function(r, idx) {
          var nama = r[4] ? String(r[4]).trim() : '';
          var nis = r[2] ? String(r[2]).trim() : '';
          var nisn = r[3] ? String(r[3]).trim() : '';

          // Lewati baris kosong / baris yang telah dihapus di Google Spreadsheet
          if (!nama && !nis && !nisn) {
            return;
          }

          var stId = r.length >= 25 && r[24] ? String(r[24]).trim() : '';
          var st = stId && existingMap[stId] ? existingMap[stId] : null;

          // Cocokkan kelasId dari kolom Kelas di sheet
          var rawKelas = r[1] ? String(r[1]).toLowerCase().trim() : '';
          var resolvedKelasId = (rawKelas && classNameToId[rawKelas])
            ? classNameToId[rawKelas]
            : (st ? st.kelasId : (parsedDb.kelasList && parsedDb.kelasList[0] ? parsedDb.kelasList[0].id : 'kls_5'));

          var cleanTglLahir = formatDateCell(r[8]);

          if (st) {
            st.urut = Number(r[0]) || (idx + 1);
            st.kelasId = resolvedKelasId;
            st.nis = nis;
            st.nisn = nisn;
            st.nama = nama;
            st.panggilan = String(r[5] || '');
            st.jk = String(r[6] || 'L').toUpperCase().indexOf('P') >= 0 ? 'P' : 'L';
            st.tempatLahir = String(r[7] || '');
            st.tanggalLahir = cleanTglLahir || st.tanggalLahir;
            st.agama = String(r[9] || '');
            st.statusKeluarga = String(r[10] || '');
            st.anakKe = String(r[11] || '');
            st.dusun = String(r[12] || '');
            st.rt = String(r[13] || '');
            st.rw = String(r[14] || '');
            st.desa = String(r[15] || '');
            st.kecamatan = String(r[16] || '');
            st.kabupaten = String(r[17] || '');
            st.namaAyah = String(r[18] || '');
            st.namaIbu = String(r[19] || '');
            st.pekerjaanAyah = String(r[20] || '');
            st.pekerjaanIbu = String(r[21] || '');
            st.teleponOrtu = String(r[22] || '');
            st.namaWali = String(r[23] || '');
            updatedSiswaList.push(st);
          } else if (nama) {
            var newId = stId || ('sis_' + (idx + 1) + '_' + new Date().getTime());
            var newSiswa = {
              id: newId,
              urut: Number(r[0]) || (idx + 1),
              kelasId: resolvedKelasId,
              nis: nis,
              nisn: nisn,
              nama: nama,
              panggilan: String(r[5] || ''),
              jk: String(r[6] || 'L').toUpperCase().indexOf('P') >= 0 ? 'P' : 'L',
              tempatLahir: String(r[7] || ''),
              tanggalLahir: cleanTglLahir || '2015-01-01',
              agama: String(r[9] || 'Islam'),
              statusKeluarga: String(r[10] || 'Anak Kandung'),
              anakKe: String(r[11] || '1'),
              dusun: String(r[12] || ''),
              rt: String(r[13] || ''),
              rw: String(r[14] || ''),
              desa: String(r[15] || ''),
              kecamatan: String(r[16] || ''),
              kabupaten: String(r[17] || ''),
              namaAyah: String(r[18] || ''),
              namaIbu: String(r[19] || ''),
              pekerjaanAyah: String(r[20] || ''),
              pekerjaanIbu: String(r[21] || ''),
              teleponOrtu: String(r[22] || ''),
              namaWali: String(r[23] || ''),
              alamatWali: '',
              teleponWali: '',
              pekerjaanWali: ''
            };
            updatedSiswaList.push(newSiswa);
          }
        });

        // Hanya simpan siswa yang benar-benar ada di spreadsheet (siswa yang dihapus akan ikut terhapus!)
        parsedDb.siswaList = updatedSiswaList;
      }
    }
  } catch(e) {}

  // 3. Baca Perubahan pada Sheet 'Data TP'
  try {
    var tpSheet = ss.getSheetByName('Data TP');
    if (tpSheet && tpSheet.getLastRow() > 1) {
      var tpValues = tpSheet.getRange(2, 1, tpSheet.getLastRow() - 1, 6).getValues();
      var tpMap = {};
      (parsedDb.tpList || []).forEach(function(t) { tpMap[t.id] = t; });
      tpValues.forEach(function(r) {
        var tpId = r[5] ? String(r[5]).trim() : '';
        var t = tpId && tpMap[tpId] ? tpMap[tpId] : null;
        if (t) {
          if (r[1]) t.kode = String(r[1]);
          if (r[2]) t.deskripsi = String(r[2]);
          if (r[3]) t.semester = String(r[3]);
        }
      });
    }
  } catch(e) {}
}

function syncReadableSheets(ss, db, nowIso) {
  // A. Sheet: Data Sekolah
  var s = db.school || {};
  var schoolRows = [
    ['NPSN', s.npsn || ''],
    ['Nama Sekolah', s.namaSekolah || ''],
    ['Jenjang', s.jenjang || ''],
    ['NIS / NSS / NDS', s.nisNssNds || ''],
    ['Alamat Sekolah', s.alamat || ''],
    ['Kode Pos', s.kodePos || ''],
    ['Telepon', s.telepon || ''],
    ['Kelurahan / Desa', s.kelurahan || ''],
    ['Kecamatan', s.kecamatan || ''],
    ['Kabupaten / Kota', s.kabupaten || ''],
    ['Provinsi', s.provinsi || ''],
    ['Website', s.website || ''],
    ['E-mail', s.email || ''],
    ['Dinas Pendidikan', s.dinas || ''],
    ['Kepala Sekolah', s.kepalaSekolah || ''],
    ['NIP Kepala Sekolah', s.nipKepalaSekolah || ''],
    ['Tahun Ajaran Aktif', s.tahunAjaranAktif || ''],
    ['Semester Aktif', s.semesterAktif || ''],
    ['Tanggal Masuk', s.tanggalMasuk || ''],
    ['Tanggal Rapor', s.tanggalRapor || ''],
    ['Terakhir Disinkronkan', nowIso]
  ];
  writeTableToSheet(ss, 'Data Sekolah', ['Atribut', 'Nilai'], schoolRows, [2]);

  // B. Sheet: Kelas & Akun Guru
  var userRows = (db.users || []).map(function(u) {
    return [
      u.id,
      u.name,
      u.username,
      u.password || '123',
      u.nip || '',
      u.role,
      u.kelasId || '',
      (u.mapelIds || []).join(', '),
      (u.kelasIds || []).join(', ')
    ];
  });
  writeTableToSheet(ss, 'Akun Guru', ['ID', 'Nama Lengkap', 'Username', 'Password', 'NIP', 'Role', 'Kelas ID', 'Mapel ID', 'Kelas Mengajar ID'], userRows);

  // C. Sheet: Mata Pelajaran
  var mapelRows = (db.mapelList || []).map(function(m) {
    return [m.urutan, m.kode, m.nama, m.kelompok, (m.jenjang || []).join(','), m.aktif ? 'Aktif' : 'Nonaktif', m.id];
  });
  writeTableToSheet(ss, 'Mata Pelajaran', ['Urutan', 'Kode', 'Nama Mata Pelajaran', 'Kelompok', 'Jenjang', 'Status', 'ID'], mapelRows);

  // D. Sheet: Data Siswa
  var kelasMap = {};
  (db.kelasList || []).forEach(function(k) { kelasMap[k.id] = k.nama; });
  var siswaMap = {};
  var siswaRows = (db.siswaList || []).map(function(st) {
    siswaMap[st.id] = st;
    return [
      st.urut,
      kelasMap[st.kelasId] || st.kelasId,
      st.nis,
      st.nisn,
      st.nama,
      st.panggilan,
      st.jk,
      st.tempatLahir,
      st.tanggalLahir,
      st.agama,
      st.statusKeluarga,
      st.anakKe,
      st.dusun,
      st.rt,
      st.rw,
      st.desa,
      st.kecamatan,
      st.kabupaten,
      st.namaAyah,
      st.namaIbu,
      st.pekerjaanAyah,
      st.pekerjaanIbu,
      st.teleponOrtu,
      st.namaWali,
      st.id
    ];
  });
  writeTableToSheet(
    ss,
    'Data Siswa',
    ['No', 'Kelas', 'NIS', 'NISN', 'Nama Siswa', 'Panggilan', 'L/P', 'Tempat Lahir', 'Tanggal Lahir', 'Agama', 'Status Keluarga', 'Anak Ke', 'Dusun', 'RT', 'RW', 'Desa', 'Kecamatan', 'Kabupaten', 'Nama Ayah', 'Nama Ibu', 'Pekerjaan Ayah', 'Pekerjaan Ibu', 'Telepon Ortu', 'Nama Wali', 'ID Siswa'],
    siswaRows,
    [3, 4, 14, 15, 23]
  );

  // E. Sheet: Data TP
  var mapelNameMap = {};
  (db.mapelList || []).forEach(function(m) { mapelNameMap[m.id] = m.nama; });
  var tpRows = (db.tpList || []).map(function(t) {
    return [mapelNameMap[t.mapelId] || t.mapelId, t.kode, t.deskripsi, t.semester, t.kelasId, t.id];
  });
  writeTableToSheet(ss, 'Data TP', ['Mata Pelajaran', 'Kode TP', 'Deskripsi Tujuan Pembelajaran', 'Semester', 'Kelas', 'ID TP'], tpRows);

  // F. Sheet: Nilai Mapel (Rekap seluruh nilai TP, Harian, Praktik, ASTS, ASAS, dan Rata-rata NR)
  var nilaiRows = (db.nilaiMapel || []).map(function(nm) {
    var st = siswaMap[nm.siswaId] || {};
    var allScores = [];
    var tpObj = nm.nilaiTP || {};
    var kompObj = nm.nilaiKomponen || {};
    Object.keys(tpObj).forEach(function(k) {
      if (typeof tpObj[k] === 'number') allScores.push(tpObj[k]);
    });
    Object.keys(kompObj).forEach(function(k) {
      if (typeof kompObj[k] === 'number') allScores.push(kompObj[k]);
    });
    var nr = allScores.length > 0
      ? Math.round(allScores.reduce(function(a, b) { return a + b; }, 0) / allScores.length)
      : '';
    return [
      nm.tahunAjaran,
      nm.semester,
      kelasMap[nm.kelasId] || nm.kelasId,
      st.nama || nm.siswaId,
      mapelNameMap[nm.mapelId] || nm.mapelId,
      JSON.stringify(nm.nilaiTP || {}),
      JSON.stringify(nm.nilaiKomponen || {}),
      nr
    ];
  });
  writeTableToSheet(
    ss,
    'Nilai Mapel',
    ['Tahun Ajaran', 'Semester', 'Kelas', 'Nama Siswa', 'Mata Pelajaran', 'Nilai TP (JSON)', 'Nilai Harian/Praktik/ASTS/ASAS (JSON)', 'Nilai Rapor (NR)'],
    nilaiRows
  );

  // G. Sheet: Kokurikuler
  var kokuRows = (db.nilaiKokurikuler || []).map(function(nk) {
    var st = siswaMap[nk.siswaId] || {};
    return [
      nk.tahunAjaran,
      nk.semester,
      kelasMap[nk.kelasId] || nk.kelasId,
      st.nama || nk.siswaId,
      nk.capaianUmum,
      JSON.stringify(nk.nilaiSubdimensi || {})
    ];
  });
  writeTableToSheet(
    ss,
    'Kokurikuler',
    ['Tahun Ajaran', 'Semester', 'Kelas', 'Nama Siswa', 'Capaian Umum', 'Nilai Subdimensi 8 DPL'],
    kokuRows
  );

  // H. Sheet: Kehadiran & Catatan
  var khRows = (db.kehadiranCatatan || []).map(function(kh) {
    var st = siswaMap[kh.siswaId] || {};
    return [
      kh.tahunAjaran,
      kh.semester,
      kelasMap[kh.kelasId] || kh.kelasId,
      st.nama || kh.siswaId,
      kh.sakit || 0,
      kh.izin || 0,
      kh.tanpaKeterangan || 0,
      kh.catatanWaliKelas || ''
    ];
  });
  writeTableToSheet(
    ss,
    'Kehadiran',
    ['Tahun Ajaran', 'Semester', 'Kelas', 'Nama Siswa', 'Sakit (S)', 'Izin (I)', 'Tanpa Keterangan (A)', 'Catatan Wali Kelas'],
    khRows
  );

  // I. Sheet: Ekstrakurikuler
  var eksRows = (db.nilaiEkskul || []).map(function(ne) {
    var st = siswaMap[ne.siswaId] || {};
    return [
      ne.tahunAjaran,
      ne.semester,
      kelasMap[ne.kelasId] || ne.kelasId,
      st.nama || ne.siswaId,
      JSON.stringify(ne.nilaiEkskul || {})
    ];
  });
  writeTableToSheet(
    ss,
    'Ekstrakurikuler',
    ['Tahun Ajaran', 'Semester', 'Kelas', 'Nama Siswa', 'Nilai Ekstrakurikuler'],
    eksRows
  );
}

function formatDateCell(val) {
  if (!val) return '';
  if (val instanceof Date) {
    try {
      return Utilities.formatDate(val, Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd');
    } catch(e) {
      var y = val.getFullYear();
      var m = ('0' + (val.getMonth() + 1)).slice(-2);
      var d = ('0' + val.getDate()).slice(-2);
      return y + '-' + m + '-' + d;
    }
  }
  var str = String(val).trim();
  if (!str) return '';

  // Format: YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }
  if (/^\d{4}-\d{2}-\d{2}T/.test(str)) {
    return str.substring(0, 10);
  }

  // Format: DD/MM/YYYY atau DD-MM-YYYY
  var dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmyMatch) {
    var d = ('0' + dmyMatch[1]).slice(-2);
    var m = ('0' + dmyMatch[2]).slice(-2);
    var y = dmyMatch[3];
    return y + '-' + m + '-' + d;
  }

  // Format: YYYY/MM/DD
  var ymdMatch = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (ymdMatch) {
    var y = ymdMatch[1];
    var m = ('0' + ymdMatch[2]).slice(-2);
    var d = ('0' + ymdMatch[3]).slice(-2);
    return y + '-' + m + '-' + d;
  }

  // Parse text date
  var parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    var y = parsed.getFullYear();
    var m = ('0' + (parsed.getMonth() + 1)).slice(-2);
    var d = ('0' + parsed.getDate()).slice(-2);
    return y + '-' + m + '-' + d;
  }

  return str;
}

function writeTableToSheet(ss, sheetName, headers, rows, textCols) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  sheet.clearContents();
  var allData = [headers].concat(rows.length > 0 ? rows : [headers.map(function() { return ''; })]);
  var range = sheet.getRange(1, 1, allData.length, headers.length);
  if (textCols && textCols.length && allData.length > 1) {
    textCols.forEach(function(colIdx) {
      if (colIdx >= 1 && colIdx <= headers.length) {
        sheet.getRange(2, colIdx, allData.length - 1, 1).setNumberFormat('@');
      }
    });
  }
  range.setValues(allData);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#d9e1f2');
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
`;
