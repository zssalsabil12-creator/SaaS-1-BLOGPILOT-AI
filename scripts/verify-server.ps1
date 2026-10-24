try {
    $r = Invoke-WebRequest -Uri 'http://localhost:3000' -UseBasicParsing -TimeoutSec 20
    Write-Output ("Status: " + $r.StatusCode)
    $env:LASTEXITCODE = 0
} catch {
    Write-Output ("Error: " + $_.Exception.Message)
    $env:LASTEXITCODE = 1
}
