$ErrorActionPreference = "SilentlyContinue"

$projectDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
Set-Location -LiteralPath $projectDir

$env:PATH = "C:\Program Files\nodejs;" + $env:PATH

$uploadsDirs = @("public\uploads\discord", "public\uploads\pa", "public\uploads\scripts")
foreach ($rel in $uploadsDirs) {
    $dir = Join-Path $projectDir $rel
    if (-not (Test-Path -LiteralPath $dir)) {
        New-Item -ItemType Directory -Path $dir -Force | Out-Null
    }
}

# Pre-warm @prisma/cli-dev daily cache so prisma dev starts immediately without waiting for npm
try {
    & "C:\Program Files\nodejs\node.exe" -e "const os=require('os'),fs=require('fs'),path=require('path');const dir=path.join(os.tmpdir(),'@prisma');if(fs.existsSync(dir)){const today='cli-dev@latest-'+new Date().setHours(0,0,0,0);const dst=path.join(dir,today);if(!fs.existsSync(dst)){const existing=fs.readdirSync(dir).filter(f=>f.startsWith('cli-dev@latest-')&&fs.existsSync(path.join(dir,f,'node_modules','@prisma','cli-dev'))).sort().pop();if(existing)fs.cpSync(path.join(dir,existing),dst,{recursive:true});}}" 2>$null
} catch {}

function Test-PortListening([int]$Port) {
    $tcp = New-Object System.Net.Sockets.TcpClient
    try {
        $async = $tcp.BeginConnect("127.0.0.1", $Port, $null, $null)
        $wait = $async.AsyncWaitHandle.WaitOne(400, $false)
        if ($wait -and $tcp.Connected) {
            $tcp.Close()
            return $true
        }
    } catch {}
    $tcp.Close()
    return $false
}

# 1. Ensure Local PostgreSQL (Port 54321) is running
if (-not (Test-PortListening 54321)) {
    Write-Host "[1/2] Starting local PostgreSQL database..." -ForegroundColor Cyan
    Start-Process -FilePath "C:\Program Files\nodejs\npx.cmd" `
        -ArgumentList "prisma dev -n vsftrade --db-port 54321" `
        -WorkingDirectory $projectDir `
        -WindowStyle Minimized

    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 800
        if (Test-PortListening 54321) {
            break
        }
    }
}

# 2. Ensure Next.js Web Server (Port 3000) is running
if (-not (Test-PortListening 3000)) {
    Write-Host "[2/2] Starting Next.js web server..." -ForegroundColor Cyan
    Start-Process -FilePath "C:\Program Files\nodejs\npm.cmd" `
        -ArgumentList "run dev" `
        -WorkingDirectory $projectDir `
        -WindowStyle Minimized

    for ($i = 0; $i -lt 35; $i++) {
        Start-Sleep -Milliseconds 800
        if (Test-PortListening 3000) {
            break
        }
    }
}

# 3. Verify API + DB connection is warm (200 OK JSON array) and auto-restore database.json on fresh install if DB is empty before opening browser
for ($i = 0; $i -lt 20; $i++) {
    try {
        $webResp = Invoke-WebRequest -Uri "http://localhost:3000/api/tech-analysis" -UseBasicParsing -TimeoutSec 4
        if ($webResp.StatusCode -eq 200 -and $webResp.Content -match '^\s*\[') {
            $resp = $webResp.Content | ConvertFrom-Json
            if ($resp.Count -eq 0) {
                $dbJson = Join-Path $projectDir "database.json"
                $latestBackupJson = Join-Path $projectDir "backups\latest-backup.json"
                if (Test-Path -LiteralPath $dbJson) {
                    Invoke-RestMethod -Uri "http://localhost:3000/api/backup" -Method Post -ContentType "application/json" -InFile $dbJson | Out-Null
                } elseif (Test-Path -LiteralPath $latestBackupJson) {
                    Invoke-RestMethod -Uri "http://localhost:3000/api/backup" -Method Post -ContentType "application/json" -InFile $latestBackupJson | Out-Null
                }
            }
            break
        }
    } catch {}
    Start-Sleep -Milliseconds 800
}

# 4. Launch VSF // Trade in Standalone Desktop App Mode (Chrome -> Edge -> Brave -> default browser fallback)
$appUrl = "http://localhost:3000"
$browserCandidates = @(
    (Join-Path $env:ProgramFiles "Google\Chrome\Application\chrome.exe"),
    (Join-Path ${env:ProgramFiles(x86)} "Google\Chrome\Application\chrome.exe"),
    (Join-Path $env:LOCALAPPDATA "Google\Chrome\Application\chrome.exe"),
    (Join-Path ${env:ProgramFiles(x86)} "Microsoft\Edge\Application\msedge.exe"),
    (Join-Path $env:ProgramFiles "Microsoft\Edge\Application\msedge.exe"),
    (Join-Path $env:ProgramFiles "BraveSoftware\Brave-Browser\Application\brave.exe"),
    (Join-Path $env:LOCALAPPDATA "BraveSoftware\Brave-Browser\Application\brave.exe")
)

$browserExe = $null
foreach ($candidate in $browserCandidates) {
    if ($candidate -and (Test-Path -LiteralPath $candidate)) {
        $browserExe = $candidate
        break
    }
}

if ($browserExe) {
    Start-Process -FilePath $browserExe -ArgumentList "--app=$appUrl", "--window-size=1480,920"
} else {
    Start-Process $appUrl
}
