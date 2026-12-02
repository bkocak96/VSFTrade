@echo off
chcp 65001 >nul
title VSFTrade - New PC Setup
cd /d "%~dp0"

echo ========================================================
echo   VSFTrade - Starting Local Setup...
echo ========================================================

:: 1. Check if Node.js is installed
where node >nul 2>nul
if %errorlevel% neq 0 (
    if not exist "C:\Program Files\nodejs\node.exe" (
        echo [1/6] Node.js not found, installing automatically via winget...
        winget install OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements --silent
    )
)

set "PATH=C:\Program Files\nodejs;%PATH%"

:: 2. Ensure .env file exists
if not exist ".env" (
    echo DATABASE_URL="postgres://postgres:postgres@localhost:54321/template1?sslmode=disable&pgbouncer=true&connection_limit=1" > .env
    echo GEMINI_API_KEY="" >> .env
)

:: 3. Install dependencies
echo [2/6] Installing application packages (npm install)...
call npm.cmd install

:: 4. Start local PostgreSQL database and push schema
echo [3/6] Starting local PostgreSQL database...
start "VSFTrade-Postgres" /min cmd /c "set PATH=C:\Program Files\nodejs;%PATH% && npx.cmd prisma dev -n vsftrade --db-port 54321"
timeout /t 6 /nobreak >nul

echo [4/6] Generating Prisma client and pushing database schema...
call npx.cmd prisma generate
call npx.cmd prisma db push

:: 5. Create Desktop shortcut
echo [5/6] Creating Desktop shortcut...
if exist "uploads" (
    if not exist "public\uploads" mkdir "public\uploads"
    xcopy /E /I /Y "uploads" "public\uploads" >nul
)
powershell -NoProfile -Command "$desktopPath = [Environment]::GetFolderPath('Desktop'); $shortcutPath = Join-Path $desktopPath 'VSFTrade.lnk'; $icoPath = Join-Path (Get-Location).Path 'public\vsf-logo-v2.ico'; $WshShell = New-Object -ComObject WScript.Shell; $Shortcut = $WshShell.CreateShortcut($shortcutPath); $Shortcut.TargetPath = (Join-Path (Get-Location).Path 'start-assistant.bat'); $Shortcut.WorkingDirectory = (Get-Location).Path; $Shortcut.WindowStyle = 7; if (Test-Path -LiteralPath $icoPath) { $Shortcut.IconLocation = \"$icoPath,0\" } else { $Shortcut.IconLocation = \"$env:SystemRoot\System32\shell32.dll,21\" }; $Shortcut.Save()"

echo [6/6] Starting web server and restoring database.json if present...
call start-assistant.bat

if exist "database.json" (
    powershell -NoProfile -Command "try { Invoke-RestMethod -Uri 'http://localhost:3000/api/backup' -Method Post -ContentType 'application/json' -InFile 'database.json' | Out-Null; Write-Host 'Database (database.json) restored automatically!' -ForegroundColor Green } catch { Write-Host 'Note: You can also restore a backup via the Restore button in the Administer panel.' -ForegroundColor Yellow }"
) else if exist "backups\latest-backup.json" (
    powershell -NoProfile -Command "try { Invoke-RestMethod -Uri 'http://localhost:3000/api/backup' -Method Post -ContentType 'application/json' -InFile 'backups\latest-backup.json' | Out-Null; Write-Host 'Database (backups\latest-backup.json) restored automatically!' -ForegroundColor Green } catch { Write-Host 'Note: You can also restore a backup via the Restore button in the Administer panel.' -ForegroundColor Yellow }"
)

echo.
echo ========================================================
echo   SETUP COMPLETE!
echo   VSFTrade is ready at http://localhost:3000
echo   You can also restore any .zip / .json backup from the
echo   bottom-left Administer portal at any time.
echo ========================================================
