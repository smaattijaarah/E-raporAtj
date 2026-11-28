@echo off
title Server Aplikasi e-Rapor KMPM 2025
color 0B
cd /d "%~dp0"

echo ============================================================================
echo                   SERVER APLIKASI e-RAPOR KMPM TAHUN 2025
echo ============================================================================
echo.

:: Mencoba membuka port 3000 di Windows Firewall (jika dijalankan sebagai Admin)
netsh advfirewall firewall show rule name="E-Raport Port 3000" >nul 2>&1
if errorlevel 1 (
    netsh advfirewall firewall add rule name="E-Raport Port 3000" dir=in action=allow protocol=TCP localport=3000 >nul 2>&1
)

echo [1] Alamat untuk dibuka di komputer ini:
echo     http://localhost:3000
echo.
echo [2] Alamat untuk dibuka di Laptop Guru lain / HP (Wi-Fi / Hotspot yang sama):
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4 Address"') do (
    for /f "tokens=* delims= " %%b in ("%%a") do (
        echo     http://%%b:3000
    )
)
echo.
echo ============================================================================
echo Jangan tutup jendela hitam ini selama aplikasi e-Rapor sedang digunakan.
echo Membuka browser otomatis dalam 3 detik...
echo ============================================================================
echo.

start "" "http://localhost:3000"
npm run dev
pause
