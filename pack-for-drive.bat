@echo off
chcp 65001 >nul
title VSFTrade - Portable Backup Packager
cd /d "%~dp0"

echo ========================================================
echo   Preparing Full Portable Backup Archive...
echo ========================================================

if not exist "backups" mkdir "backups"

echo [1/2] Exporting live database snapshot to backups\latest-backup.json...
powershell -NoProfile -Command "try { Invoke-RestMethod -Uri 'http://localhost:3000/api/backup?format=json' -OutFile 'backups\latest-backup.json'; Write-Host 'Database backup exported successfully!' -ForegroundColor Green } catch { Write-Host 'Note: Web server is offline, skipped live JSON export (you can also use the Backup (.zip) button inside the app).' -ForegroundColor Yellow }"

echo [2/2] Packaging application source code, .agents skills, data/agent-registry.json, and backups into a ZIP archive...
powershell -NoProfile -Command "$date = Get-Date -Format 'yyyy-MM-dd'; $dest = Join-Path ([Environment]::GetFolderPath('Desktop')) \"VSFTrade_Drive_Package_$date.zip\"; Remove-Item $dest -Force -ErrorAction SilentlyContinue; $items = Get-ChildItem -Path . -Force -Exclude 'node_modules','.next','.git'; Compress-Archive -Path $items.FullName -DestinationPath $dest -Force; Write-Host \"Archive created on Desktop: $dest\" -ForegroundColor Cyan"

echo.
echo ========================================================
echo   PACKAGING COMPLETE!
echo   Upload the generated "VSFTrade_Drive_Package_....zip"
echo   archive from your Desktop to cloud storage or a new PC.
echo ========================================================
pause
