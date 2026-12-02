'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { filterActiveMapelsForUser } from '@/lib/dbMerge';
import { TujuanPembelajaran } from '@/lib/types';
import { ListChecks, Plus, Trash2 } from 'lucide-react';

export function TPModule() {
  const { db, updateDb, selectedKelasId, selectedSemester, currentUser } = useApp();

  const availableMapels = filterActiveMapelsForUser(
    db.mapelList,
    db.school.jenjang,
    currentUser
  );

  const [selectedMapelId, setSelectedMapelId] = useState<string>(
    availableMapels[0]?.id || 'mp_paibp'
  );
  const [newDeskripsi, setNewDeskripsi] = useState('');

  useEffect(() => {
    if (availableMapels.length > 0 && !availableMapels.some((m) => m.id === selectedMapelId)) {
      setSelectedMapelId(availableMapels[0].id);
    }
  }, [availableMapels, selectedMapelId]);

  const activeMapel =
    availableMapels.find((m) => m.id === selectedMapelId) || availableMapels[0];

  const tpForMapel = db.tpList
    .filter(
      (tp) =>
        tp.mapelId === activeMapel?.id &&
        (tp.kelasId === 'ALL' || tp.kelasId === selectedKelasId)
    )
    .sort((a, b) => {
      const numA = parseInt(a.kode.replace(/\D/g, ''), 10) || 0;
      const numB = parseInt(b.kode.replace(/\D/g, ''), 10) || 0;
      return numA - numB;
    });

  const handleAddTP = () => {
    if (!activeMapel || !newDeskripsi.trim()) return;
    const nextNum = tpForMapel.length + 1;
    const newItem: TujuanPembelajaran = {
      id: `tp_${activeMapel.id}_${Date.now()}`,
      mapelId: activeMapel.id,
      kelasId: 'ALL',
      semester: selectedSemester,
      kode: `TP${nextNum}`,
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

  return (
    <div className="space-y-4">
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <ListChecks className="w-5 h-5 text-emerald-600" />
              Data Tujuan Pembelajaran (TP)
            </h2>
          </div>
        </div>

        {/* Mapel Selector Pills */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
          {availableMapels.map((m) => {
            const count = db.tpList.filter((t) => t.mapelId === m.id).length;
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

      {/* TP List & Form */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex flex-col md:flex-row gap-2">
          <input
            type="text"
            placeholder={`Tambah Tujuan Pembelajaran (TP${tpForMapel.length + 1}) untuk ${
              activeMapel?.nama || ''
            } (awali huruf kecil)`}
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
            <Plus className="w-4 h-4" /> Tambah TP{tpForMapel.length + 1}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-700 text-xs uppercase">
                <th className="p-2.5 border border-slate-200 w-24 text-center">Kode TP</th>
                <th className="p-2.5 border border-slate-200 text-left">
                  Deskripsi Tujuan Pembelajaran ({activeMapel?.nama})
                </th>
                <th className="p-2.5 border border-slate-200 w-20 text-center">Hapus</th>
              </tr>
            </thead>
            <tbody>
              {tpForMapel.length === 0 ? (
                <tr>
                  <td colSpan={3} className="p-6 text-center text-slate-400 text-xs">
                    Belum ada Tujuan Pembelajaran untuk mata pelajaran ini. Silakan tambahkan di
                    atas.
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
