'use client';

import React, { useState, useRef } from 'react';
import { useApp } from '@/context/AppContext';
import {
  Lock,
  User,
  LogIn,
  AlertCircle,
  Eye,
  EyeOff,
  Camera,
  ShieldCheck,
  BookOpenCheck,
  Award,
  Printer,
  CheckCircle2,
  MapPin,
  Phone,
  Calendar,
} from 'lucide-react';

export function LoginScreen() {
  const { db, updateDb, authenticate } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeFeatureIdx, setActiveFeatureIdx] = useState<number>(0);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const features = [
    {
      title: 'Penilaian Akademik Fleksibel',
      desc: 'Mendukung input Nilai Tujuan Pembelajaran (TP), Nilai Harian, Praktik, ASTS, dan ASAS dengan perhitungan rata-rata otomatis.',
      icon: BookOpenCheck,
    },
    {
      title: 'Kokurikuler 8 Dimensi Profil Lulusan',
      desc: 'Terintegrasi dengan 8 Dimensi Profil Lulusan (DPL) Kemendikdasmen Tahun 2025 beserta penyusunan deskripsi capaian otomatis.',
      icon: Award,
    },
    {
      title: 'Cetak Rapor & Sinkronisasi Spreadsheet',
      desc: 'Format cetak rapor resmi ukuran A4/F4 (Cover, Identitas, Rapor, Leger) serta terhubung langsung ke Google Spreadsheet.',
      icon: Printer,
    },
  ];

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert('Ukuran file logo maksimal 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      updateDb((prev) => ({
        ...prev,
        school: {
          ...prev.school,
          logoSekolah: result,
        },
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError('Mohon isi username dan password terlebih dahulu.');
      return;
    }
    setIsSubmitting(true);
    await new Promise((r) => setTimeout(r, 250));
    const res = authenticate(username, password);
    if (!res.ok) {
      setError(res.error || 'Gagal masuk. Periksa kembali username dan password Anda.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#e8eef5] text-slate-800 select-none">
      {/* Top Bar Resmi */}
      <header className="bg-[#162438] text-white border-b border-white/10 px-6 py-2.5 flex items-center justify-between text-xs shadow-sm">
        <div className="flex items-center gap-3">
          {db.school.logoSekolah ? (
            <img
              src={db.school.logoSekolah}
              alt="Logo Sekolah"
              className="w-7 h-7 rounded object-contain bg-white p-0.5"
            />
          ) : (
            <div className="w-7 h-7 rounded bg-[#2b579a] flex items-center justify-center font-bold text-xs border border-white/20">
              {db.school.jenjang}
            </div>
          )}
          <div className="flex items-center gap-2">
            <span className="font-bold tracking-wide">
              {db.school.appTitle || 'e-RAPOR KMPM'}
            </span>
            {db.school.namaSekolah && (
              <>
                <span className="text-slate-400 hidden sm:inline">•</span>
                <span className="text-slate-300 hidden sm:inline">
                  {db.school.namaSekolah}
                </span>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-300">
          <span className="inline-flex items-center gap-1 bg-white/10 px-2.5 py-0.5 rounded">
            <Calendar className="w-3 h-3 text-amber-400" />
            <span>
              TP {db.school.tahunAjaranAktif} • Semester {db.school.semesterAktif}
            </span>
          </span>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex items-center justify-center p-4 md:p-8">
        <div className="w-full max-w-5xl bg-white border border-slate-300/90 rounded-lg shadow-lg overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left Panel: School Branding, Logo, & Interactive Info */}
          <div className="lg:col-span-6 bg-[#1b2a41] text-slate-100 p-7 md:p-9 flex flex-col justify-between relative overflow-hidden">
            {/* Subtle geometric accent */}
            <div className="absolute -right-16 -top-16 w-56 h-56 rounded-full border-[24px] border-white/[0.03] pointer-events-none" />
            <div className="absolute -left-16 -bottom-16 w-64 h-64 rounded-full border-[28px] border-white/[0.03] pointer-events-none" />

            <div className="relative z-10 space-y-6">
              {/* School Logo + Upload Button */}
              <div className="flex items-center gap-4">
                <div className="relative group shrink-0">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                  <div
                    onClick={() => logoInputRef.current?.click()}
                    title="Klik untuk mengganti Logo Sekolah"
                    className="w-20 h-20 rounded-xl bg-white border-2 border-white/30 shadow-md flex items-center justify-center overflow-hidden cursor-pointer transition-transform duration-200 group-hover:scale-[1.03]"
                  >
                    {db.school.logoSekolah ? (
                      <img
                        src={db.school.logoSekolah}
                        alt="Logo Sekolah"
                        className="w-full h-full object-contain p-1.5"
                      />
                    ) : (
                      /* Emblem SVG Tut Wuri / Buku & Bintang Pendidikan */
                      <svg
                        viewBox="0 0 64 64"
                        className="w-14 h-14 text-[#1b2a41]"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <polygon
                          points="32,4 56,16 56,48 32,60 8,48 8,16"
                          fill="#1e3a5f"
                          stroke="#d97706"
                          strokeWidth="2.5"
                        />
                        <polygon
                          points="32,12 35,21 44,21 37,26 39,35 32,30 25,35 27,26 20,21 29,21"
                          fill="#fbbf24"
                        />
                        <path
                          d="M18 42 C24 39, 30 41, 32 44 C34 41, 40 39, 46 42 L46 50 C40 47, 34 49, 32 52 C30 49, 24 47, 18 50 Z"
                          fill="#ffffff"
                        />
                      </svg>
                    )}

                    {/* Hover Overlay for Changing Logo */}
                    <div className="absolute inset-0 bg-slate-900/65 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-[10px] font-semibold gap-0.5">
                      <Camera className="w-4 h-4 text-amber-300" />
                      <span>Ubah Logo</span>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/30 text-amber-300 text-[10px] font-bold uppercase tracking-wider">
                    <span>
                      {db.school.appTitle || 'e-RAPOR KMPM'} • {db.school.jenjang}
                    </span>
                  </div>
                  <h1 className="text-xl md:text-2xl font-bold text-white mt-1 leading-tight">
                    {db.school.namaSekolah || db.school.appTitle || 'e-RAPOR KMPM'}
                  </h1>
                  <p className="text-xs text-slate-300 mt-0.5">
                    {db.school.npsn ? (
                      <>
                        NPSN: <strong className="text-white">{db.school.npsn}</strong> •{' '}
                      </>
                    ) : null}
                    {db.school.appSubtitle ||
                      db.school.dinas ||
                      'Sistem Informasi Penilaian & Rapor'}
                  </p>
                </div>
              </div>

              {/* Interactive Feature Tabs */}
              <div className="space-y-2.5 pt-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Modul Sistem Informasi Penilaian:
                </div>
                <div className="space-y-2">
                  {features.map((feat, idx) => {
                    const Icon = feat.icon;
                    const isActive = activeFeatureIdx === idx;
                    return (
                      <div
                        key={feat.title}
                        onClick={() => setActiveFeatureIdx(idx)}
                        className={`p-3 rounded-lg border cursor-pointer transition-all duration-200 ${
                          isActive
                            ? 'bg-white/10 border-amber-400/60 shadow-sm'
                            : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.07]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`p-1.5 rounded ${
                                isActive
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'bg-white/10 text-slate-300'
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <span className="text-xs font-bold text-white">{feat.title}</span>
                          </div>
                          {isActive && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          )}
                        </div>
                        {isActive && (
                          <p className="text-[11px] text-slate-300 mt-2 pl-9 leading-relaxed">
                            {feat.desc}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Bottom School Address Info */}
            <div className="relative z-10 pt-5 mt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
              <div className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>
                  {db.school.alamat}, {db.school.kecamatan}, {db.school.kabupaten}
                </span>
              </div>
              {db.school.telepon && (
                <div className="flex items-center gap-1">
                  <Phone className="w-3 h-3 text-slate-400" />
                  <span>{db.school.telepon}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right Panel: Interactive Login Form */}
          <div className="lg:col-span-6 p-7 md:p-10 flex flex-col justify-center bg-white">
            <div className="max-w-sm mx-auto w-full space-y-6">
              {/* Top Form Header with Mini Logo */}
              <div className="flex items-center gap-3.5 pb-4 border-b border-slate-200">
                <div
                  onClick={() => logoInputRef.current?.click()}
                  title="Klik untuk mengganti Logo Sekolah"
                  className="w-12 h-12 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0 cursor-pointer hover:border-[#2b579a]"
                >
                  {db.school.logoSekolah ? (
                    <img
                      src={db.school.logoSekolah}
                      alt="Logo"
                      className="w-full h-full object-contain p-1"
                    />
                  ) : (
                    <ShieldCheck className="w-6 h-6 text-[#2b579a]" />
                  )}
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 leading-tight">
                    Autentikasi Pengguna
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Masuk dengan akun Guru Mata Pelajaran, Wali Kelas, atau Admin
                  </p>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span className="font-medium">{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Username Pengguna
                  </label>
                  <div className="relative group">
                    <User className="w-4 h-4 text-slate-400 group-focus-within:text-[#2b579a] absolute left-3.5 top-3 transition-colors" />
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Ketik username Anda..."
                      autoFocus
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-slate-300 bg-slate-50/60 focus:bg-white text-sm text-slate-900 focus:border-[#2b579a] focus:ring-2 focus:ring-[#2b579a]/15 outline-none transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Kata Sandi (Password)
                  </label>
                  <div className="relative group">
                    <Lock className="w-4 h-4 text-slate-400 group-focus-within:text-[#2b579a] absolute left-3.5 top-3 transition-colors" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Ketik password Anda..."
                      className="w-full pl-10 pr-10 py-2.5 rounded-lg border border-slate-300 bg-slate-50/60 focus:bg-white text-sm text-slate-900 focus:border-[#2b579a] focus:ring-2 focus:ring-[#2b579a]/15 outline-none transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-2.5 p-0.5 text-slate-400 hover:text-slate-700 transition-colors"
                      tabIndex={-1}
                      title={showPassword ? 'Sembunyikan Password' : 'Lihat Password'}
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs pt-0.5">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-slate-600 hover:text-slate-900">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-3.5 h-3.5 accent-[#2b579a] rounded"
                    />
                    <span>Ingat sesi login saya</span>
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Lupa sandi? Hubungi Admin
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 px-4 bg-[#2b579a] hover:bg-[#1f4277] active:scale-[0.99] text-white font-bold rounded-lg text-xs flex items-center justify-center gap-2 transition-all shadow-sm disabled:opacity-60"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{isSubmitting ? 'Memverifikasi Akun...' : 'Masuk ke Aplikasi e-Rapor'}</span>
                </button>
              </form>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-center text-[11px] text-slate-400">
                <span>Keamanan Akses Berbasis Peran</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="px-6 py-3 text-center text-[11px] text-slate-500 border-t border-slate-300/80 bg-white">
        {db.school.appTitle || 'e-RAPOR KMPM'} —{' '}
        {db.school.appSubtitle || 'Sistem Informasi Penilaian Kurikulum Merdeka'}
        {db.school.namaSekolah ? ` • ${db.school.namaSekolah}` : ''}
      </footer>
    </div>
  );
}
