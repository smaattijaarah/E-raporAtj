'use client';

import React, { useState } from 'react';
import { useApp } from '@/context/AppContext';
import { GOOGLE_APPS_SCRIPT_CODE } from '@/lib/googleAppsScriptTemplate';
import {
  FileSpreadsheet,
  UploadCloud,
  DownloadCloud,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  Link2,
} from 'lucide-react';

export function SpreadsheetSyncPanel() {
  const {
    db,
    updateDb,
    syncingSheets,
    pushToGoogleSheets,
    pullFromGoogleSheets,
    testGoogleSheetsConnection,
  } = useApp();

  const [webAppUrl, setWebAppUrl] = useState(db.spreadsheetConfig?.webAppUrl || '');
  const [autoSync, setAutoSync] = useState(
    db.spreadsheetConfig?.autoSync !== undefined ? db.spreadsheetConfig.autoSync : true
  );
  const [statusMsg, setStatusMsg] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [copiedScript, setCopiedScript] = useState(false);

  const handleSaveConfig = async (nextUrl: string, nextAuto: boolean) => {
    await updateDb((prev) => ({
      ...prev,
      spreadsheetConfig: {
        ...prev.spreadsheetConfig,
        webAppUrl: nextUrl.trim(),
        autoSync: nextAuto,
      },
    }));
  };

  const handleTestConnection = async () => {
    if (!webAppUrl.trim()) {
      setStatusMsg({
        type: 'error',
        text: 'Masukkan URL Web App Google Apps Script terlebih dahulu.',
      });
      return;
    }
    setStatusMsg({ type: 'info', text: 'Menguji koneksi ke Google Spreadsheet...' });
    await handleSaveConfig(webAppUrl, autoSync);
    const res = await testGoogleSheetsConnection(webAppUrl.trim());
    setStatusMsg({
      type: res.ok ? 'success' : 'error',
      text: res.message,
    });
  };

  const handlePushNow = async () => {
    if (!webAppUrl.trim()) {
      setStatusMsg({
        type: 'error',
        text: 'Masukkan URL Web App Google Apps Script terlebih dahulu.',
      });
      return;
    }
    setStatusMsg({
      type: 'info',
      text: 'Mengirim seluruh data aplikasi & membuat sheet di Google Spreadsheet...',
    });
    await handleSaveConfig(webAppUrl, autoSync);
    const res = await pushToGoogleSheets(webAppUrl.trim(), autoSync);
    setStatusMsg({
      type: res.ok ? 'success' : 'error',
      text: res.message,
    });
  };

  const handlePullNow = async () => {
    if (!webAppUrl.trim()) {
      setStatusMsg({
        type: 'error',
        text: 'Masukkan URL Web App Google Apps Script terlebih dahulu.',
      });
      return;
    }
    setStatusMsg({
      type: 'info',
      text: 'Mengambil data terbaru dari Google Spreadsheet...',
    });
    await handleSaveConfig(webAppUrl, autoSync);
    const res = await pullFromGoogleSheets(webAppUrl.trim());
    setStatusMsg({
      type: res.ok ? 'success' : 'error',
      text: res.message,
    });
  };

  const handleCopyScript = () => {
    navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2500);
  };

  return (
    <div className="space-y-4">
      {/* Main Connection Box */}
      <div className="bg-white rounded border border-slate-200 p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
              Integrasi Google Spreadsheet
            </h2>
          </div>

          {db.spreadsheetConfig?.spreadsheetUrl && (
            <a
              href={db.spreadsheetConfig.spreadsheetUrl}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Buka Google Spreadsheet
            </a>
          )}
        </div>

        {statusMsg && (
          <div
            className={`p-3 rounded border text-xs flex items-center gap-2 ${statusMsg.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : statusMsg.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-blue-50 border-blue-200 text-blue-800'
              }`}
          >
            {statusMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : statusMsg.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <RefreshCw className="w-4 h-4 shrink-0 animate-spin" />
            )}
            <span>{statusMsg.text}</span>
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              URL Aplikasi Web Google Apps Script (Web App URL)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="url"
                  value={webAppUrl}
                  onChange={(e) => setWebAppUrl(e.target.value)}
                  onBlur={() => handleSaveConfig(webAppUrl, autoSync)}
                  placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                  className="w-full pl-9 pr-3 py-2 rounded border border-slate-300 text-xs font-mono focus:border-[#2b579a] outline-none"
                />
              </div>
              <button
                onClick={handleTestConnection}
                disabled={syncingSheets}
                className="px-3.5 py-2 rounded border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold shrink-0 disabled:opacity-50"
              >
                Uji Koneksi
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded bg-slate-50 border border-slate-200">
            <label className="flex items-center gap-2.5 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={autoSync}
                onChange={(e) => {
                  setAutoSync(e.target.checked);
                  handleSaveConfig(webAppUrl, e.target.checked);
                }}
                className="w-4 h-4 accent-[#2b579a]"
              />
              <div>
                <span className="font-bold text-slate-800">
                  Sinkronisasi Otomatis
                </span>
              </div>
            </label>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={handlePushNow}
                disabled={syncingSheets}
                className="px-3.5 py-2 rounded bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                <UploadCloud className="w-4 h-4" />
                <span>Kirim Data ke Spreadsheet (Push)</span>
              </button>
              <button
                onClick={handlePullNow}
                disabled={syncingSheets}
                className="px-3.5 py-2 rounded bg-[#2b579a] hover:bg-[#1e3f73] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                <DownloadCloud className="w-4 h-4" />
                <span>Muat Data dari Spreadsheet (Pull)</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Step-by-step Instructions & Apps Script Code */}
      <div className="bg-white rounded border border-slate-200 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-800">
              Hubungkan Google Spreadsheet
            </h3>
          </div>
          <button
            onClick={handleCopyScript}
            className="px-3.5 py-2 rounded bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
          >
            {copiedScript ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>Kode Script Tersalin!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Salin Kode Google Apps Script</span>
              </>
            )}
          </button>
        </div>

        <div>
          <div className="text-[11px] font-semibold text-slate-500 mb-1">
            Kode Google Apps Script (Code.gs):
          </div>
          <textarea
            readOnly
            value={GOOGLE_APPS_SCRIPT_CODE}
            rows={10}
            className="w-full p-3 rounded bg-slate-900 text-slate-100 font-mono text-[11px] leading-relaxed outline-none"
          />
        </div>
      </div>
    </div>
  );
}
