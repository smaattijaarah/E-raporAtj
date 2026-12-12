import type { Metadata } from 'next';
import './globals.css';
import { AppProvider } from '@/context/AppContext';

export const metadata: Metadata = {
  title: 'E-Raport SMA AT-TIJAARAH',
  description:
    'Aplikasi E-Raport SMA AT-TIJAARAH, Multi-Kelas, Multi-Role, Penilaian Fleksibel, 8 DPL Kokurikuler, dan Cetak Rapor PDF Massal',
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
