# BlogPilot preview watchdog: keeps `next start` alive on port 3000.
# Restarts the production preview if it dies for any reason.
$log = Join-Path $PSScriptRoot '..\preview-watchdog.log'
$port = 3000
function Write-Log($msg) {
  $line = "[{0}] {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $msg
  Add-Content -LiteralPath $log -Value $line -Encoding UTF8
}
Write-Log "Watchdog started (PID $PID)."
while ($true) {
  $listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  if (-not $listener) {
    Write-Log "Port $port is down - restarting production preview."
    Start-Process cmd.exe -ArgumentList '/c',"npx next start -p $port > preview.log 2>&1" -WindowStyle Hidden
    # wait for either "listening" or startup failure
    $ok = $false
    for ($i = 0; $i -lt 45; $i++) {
      Start-Sleep -Seconds 2
      if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) { $ok = $true; break }
    }
    Write-Log ($(if ($ok) { 'Preview is up.' } else { 'Preview failed to start within 90s.' }))
  }
  Start-Sleep -Seconds 20
}