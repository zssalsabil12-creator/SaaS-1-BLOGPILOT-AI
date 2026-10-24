$projectDir = Split-Path -Parent $PSScriptRoot
$logFile = Join-Path $projectDir 'dev-run.log'
$errFile = Join-Path $projectDir 'dev-run-err.log'
$pidFile = Join-Path $projectDir '.dev-server.pid'
$nextBin = Join-Path $projectDir 'node_modules/next/dist/bin/next'
$proc = Start-Process -FilePath 'node' `
    -ArgumentList ($nextBin, 'dev', '-p', '3000', '-H', '0.0.0.0') `
    -WorkingDirectory $projectDir `
    -RedirectStandardOutput $logFile `
    -RedirectStandardError $errFile `
    -PassThru -WindowStyle Hidden
Write-Output "Started PID: $($proc.Id)"
$proc.Id | Out-File $pidFile
