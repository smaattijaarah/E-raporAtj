'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import {
  filterActiveMapelsForUser,
  getAllowedKelasForUser,
  getTPsForMapelAndClass,
} from '@/lib/dbMerge';
import { TujuanPembelajaran } from '@/lib/types';
import { Copy, Info, ListChecks, Plus, Trash2 } from 'lucide-react';

export function TPModule() {
  const {
    db,
    updateDb,
    selectedKelasId,
    setSelectedKelasId,
    selectedSemester,
    currentUser,
  } = useApp();

  const availableMapels = filterActiveMapelsForUser(
    db.mapelList,
    db.school.jenjang,
    currentUser
  );
  const allowedKelasList = getAllowedKelasForUser(db.kelasList, currentUser);
  const currentKelas =
    allowedKelasList.find((k) => k.id === selectedKelasId) || allowedKelasList[0];

  const [selectedMapelId, setSelectedMapelId] = useState<string>(
    availableMapels[0]?.id || 'mp_paibp'
  );
  const [newDeskripsi, setNewDeskripsi] = useState('');
  const [copySourceKelasId, setCopySourceKelasId] = useState<string>('');

  useEffect(() => {
    if (availableMapels.length > 0 && !availableMapels.some((m) => m.id === selectedMapelId)) {
      setSelectedMapelId(availableMapels[0].id);
    }
  }, [availableMapels, selectedMapelId]);

  const activeMapel =
    availableMapels.find((m) => m.id === selectedMapelId) || availableMapels[0];

  // TP khusus untuk mapel dan kelas yang dipilih saja (terpisah antar kelas)
  const tpForMapel = getTPsForMapelAndClass(db.tpList, activeMapel?.id, selectedKelasId);

  // TP lama/bawaan yang masih bertanda 'ALL' (jika ada dari versi sebelumnya / seed)
  const legacyAllTPs = activeMapel
    ? db.tpList.filter((tp) => tp.mapelId === activeMapel.id && tp.kelasId === 'ALL')
    : [];

  const getNextTPKode = (existingList: TujuanPembelajaran[]) => {
    const maxNum = existingList.reduce((max, t) => {
      const n = parseInt(t.kode.replace(/\D/g, ''), 10) || 0;
      return n > max ? n : max;
    }, 0);
    return `TP${maxNum + 1}`;
  };

  const handleAddTP = () => {
    if (!activeMapel || !newDeskripsi.trim()) return;
    const newItem: TujuanPembelajaran = {
      id: `tp_${activeMapel.id}_${selectedKelasId}_${Date.now()}`,
      mapelId: activeMapel.id,
      kelasId: selectedKelasId,
      semester: selectedSemester,
      kode: getNextTPKode(tpForMapel),
      deskripsi: newDeskripsi.trim(),
    };
    updateDb((prev) => ({
      ...prev,
      tpList: [...prev.tpList, newItem],
    }));
    setNewDeskripsi('');
  };

  const handleUpdateTP = (id: string, patch: Partial<TujuanPembelajaran>) => {
    updateDb((prev) => ({
      ...prev,
      tpList: prev.tpList.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
  };

  const handleDeleteTP = (id: string) => {
    updateDb((prev) => ({
      ...prev,
      tpList: prev.tpList.filter((t) => t.id !== id),
    }));
  };

  const handleCopyFromKelas = (sourceKelasId: string) => {
    if (!activeMapel || !sourceKelasId) return;
    const sourceList = db.tpList
      .filter((t) => t.mapelId === activeMapel.id && t.kelasId === sourceKelasId)
      .sort((a, b) => {
        const numA = parseInt(a.kode.replace(/\D/g, ''), 10) || 0;
        const numB = parseInt(b.kode.replace(/\D/g, ''), 10) || 0;
        return numA - numB;
      });
    if (sourceList.length === 0) return;

    const existingKodes = new Set(tpForMapel.map((t) => t.kode.toUpperCase()));
    let nextCounter =
      tpForMapel.reduce((max, t) => {
        const n = parseInt(t.kode.replace(/\D/g, ''), 10) || 0;
        return n > max ? n : max;
      }, 0) + 1;

    const clones: TujuanPembelajaran[] = sourceList.map((src, idx) => {
      let kode = src.kode;
      if (existingKodes.has(kode.toUpperCase())) {
        kode = `TP${nextCounter++}`;
      }
      existingKodes.add(kode.toUpperCase());
      return {
        id: `tp_${activeMapel.id}_${selectedKelasId}_${Date.now()}_${idx}`,
        mapelId: activeMapel.id,
        kelasId: selectedKelasId,
        semester: selectedSemester,
        kode,
        deskripsi: src.deskripsi,
      };
    });

    updateDb((prev) => ({
      ...prev,
      tpList: [...prev.tpList, ...clones],
    }));
    setCopySourceKelasId('');
  };

  const handleClearLegacyAllTPs = () => {
    if (!activeMapel) return;
    updateDb((prev) => ({
      ...prev,
      tpList: prev.tpList.filter(
        (t) => !(t.mapelId === activeMapel.id && t.kelasId === 'ALL')
      ),
    }));
  };

  const otherKelasWithTPs = db.kelasList.filter(
    (k) =>
      k.id !== selectedKelasId &&
      activeMapel &&
      db.tpList.some((t) => t.mapelId === activeMapel.id && t.kelasId === k.id)
  );

  return (
    <div className="space-y-4">
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <ListChecks className="w-5 h-5 text-emerald-600" />
              Data Tujuan Pembelajaran (TP) — Kelas {currentKelas?.nama}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Setiap kelas memiliki daftar Tujuan Pembelajaran masing-masing secara terpisah.
            </p>
          </div>

          {otherKelasWithTPs.length > 0 && (
            <div className="flex items-center gap-2">
              <select
                value={copySourceKelasId}
                onChange={(e) => setCopySourceKelasId(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-slate-50"
              >
                <option value="">-- Salin TP dari kelas lain --</option>
                {otherKelasWithTPs.map((k) => {
                  const cnt = db.tpList.filter(
                    (t) => t.mapelId === activeMapel?.id && t.kelasId === k.id
                  ).length;
                  return (
                    <option key={k.id} value={k.id}>
                      Kelas {k.nama} ({cnt} TP)
                    </option>
                  );
                })}
              </select>
              <button
                type="button"
                disabled={!copySourceKelasId}
                onClick={() => handleCopyFromKelas(copySourceKelasId)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40"
              >
                <Copy className="w-3.5 h-3.5" /> Salin
              </button>
            </div>
          )}
        </div>

        {/* Pilihan Kelas Langsung */}
        {allowedKelasList.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            <span className="text-xs font-semibold text-slate-600 mr-1">Pilih Kelas:</span>
            {allowedKelasList.map((k) => {
              const isOwnWaliClass =
                currentUser?.role === 'wali_kelas' && currentUser.kelasId === k.id;
              return (
                <button
                  key={k.id}
                  onClick={() => setSelectedKelasId(k.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                    selectedKelasId === k.id
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Kelas {k.nama}
                  {isOwnWaliClass ? ' (Kelas Wali)' : ''}
                </button>
              );
            })}
          </div>
        )}

        {/* Mapel Selector Pills */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
          {availableMapels.map((m) => {
            const count = getTPsForMapelAndClass(db.tpList, m.id, selectedKelasId).length;
            return (
              <button
                key={m.id}
                onClick={() => setSelectedMapelId(m.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
                  activeMapel?.id === m.id
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <span>{m.nama}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                    activeMapel?.id === m.id
                      ? 'bg-emerald-800 text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {count} TP
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Info TP Bawaan/Lama (ALL) bila ada */}
      {legacyAllTPs.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Terdapat <strong>{legacyAllTPs.length} butir TP bawaan/lama</strong> (berlaku umum)
              untuk mapel <strong>{activeMapel?.nama}</strong>. Anda dapat menyalinnya ke{' '}
              <strong>Kelas {currentKelas?.nama}</strong> atau mengisinya terpisah.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopyFromKelas('ALL')}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold"
            >
              Salin ke Kelas {currentKelas?.nama}
            </button>
            <button
              type="button"
              onClick={handleClearLegacyAllTPs}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-800 hover:bg-amber-100 font-semibold"
            >
              Hapus TP Lama
            </button>
          </div>
        </div>
      )}

      {/* TP List & Form */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex flex-col md:flex-row gap-2">
          <input
            type="text"
            placeholder={`Tambah Tujuan Pembelajaran (${getNextTPKode(tpForMapel)}) untuk ${
              activeMapel?.nama || ''
            } Kelas ${currentKelas?.nama || ''} (awali huruf kecil)`}
            value={newDeskripsi}
            onChange={(e) => setNewDeskripsi(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAddTP();
            }}
            className="flex-1 px-3.5 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
          />
          <button
            onClick={handleAddTP}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" /> Tambah {getNextTPKode(tpForMapel)}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-700 text-xs uppercase">
                <th className="p-2.5 border border-slate-200 w-24 text-center">Kode TP</th>
                <th className="p-2.5 border border-slate-200 text-left">
                  Deskripsi Tujuan Pembelajaran ({activeMapel?.nama} — Kelas {currentKelas?.nama})
                </th>
                <th className="p-2.5 border border-slate-200 w-20 text-center">Hapus</th>
              </tr>
            </thead>
            <tbody>
              {tpForMapel.length === 0 ? (
                <tr>
                  <td colSpan={3} className="p-6 text-center text-slate-400 text-xs">
                    Belum ada Tujuan Pembelajaran untuk <strong>{activeMapel?.nama}</strong> di{' '}
                    <strong>Kelas {currentKelas?.nama}</strong>. Silakan tambahkan di atas.
                  </td>
                </tr>
              ) : (
                tpForMapel.map((tp) => (
                  <tr key={tp.id} className="hover:bg-slate-50">
                    <td className="p-2 border border-slate-200 text-center">
                      <input
                        type="text"
                        value={tp.kode}
                        onChange={(e) =>
                          handleUpdateTP(tp.id, { kode: e.target.value.toUpperCase() })
                        }
                        className="w-16 px-2 py-1 text-center rounded border border-slate-300 font-mono text-xs font-bold bg-slate-50"
                      />
                    </td>
                    <td className="p-2 border border-slate-200">
                      <input
                        type="text"
                        value={tp.deskripsi}
                        onChange={(e) => handleUpdateTP(tp.id, { deskripsi: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded border border-transparent hover:border-slate-300 focus:border-emerald-500 outline-none text-sm"
                      />
                    </td>
                    <td className="p-2 border border-slate-200 text-center">
                      <button
                        onClick={() => handleDeleteTP(tp.id)}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
