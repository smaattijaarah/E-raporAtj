import type { Metadata } from 'next';
import './globals.css';
import { AppProvider } from '@/context/AppContext';

export const metadata: Metadata = {
  title: 'E-Raport KMPM 2025 — Kurikulum Merdeka Pembelajaran Mendalam',
  description:
    'Aplikasi E-Raport KMPM 2025 Multi-Kelas, Multi-Role, Penilaian Fleksibel, 8 DPL Kokurikuler, dan Cetak Rapor PDF Massal',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <body>
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
