# -----------------------------------------------------------------------------
# BlogPilot AI Worker — one-shot deploy script.
#
# Prerequisites:
#   - Cloudflare CLI auth:  npx wrangler login   (one-time, interactive)
#   - Run from this directory (workers/ai-worker)
#
# What it does:
#   1. Generates a fresh, secure AI_WORKER_TOKEN (Node crypto, 48 bytes base64url)
#   2. Sets it as the Worker secret `AI_WORKER_TOKEN`
#   3. Deploys the Worker
#   4. Prints the Worker URL (dry) and the SAME token value so you can set
#      AI_CLOUDFLARE_WORKER_TOKEN in the app's secret manager.
#
# The token is printed to THIS terminal only (never sent anywhere / never logged
# persistently). After configuring the app env, you may rotate it any time.
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File deploy.ps1
# -----------------------------------------------------------------------------

$ErrorActionPreference = "Stop"

function Generate-Token {
    $bytes = New-Object byte[] 48
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($bytes)
    # base64url (no + / =)
    return [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
}

Write-Host "==> Generating a fresh secure AI_WORKER_TOKEN" -ForegroundColor Cyan
$Token = Generate-Token

Write-Host "==> Setting Worker secret AI_WORKER_TOKEN (npx wrangler secret put)" -ForegroundColor Cyan
# Pipe the token into wrangler secret put (avoids interactive prompt / history)
$Token | & npx wrangler secret put AI_WORKER_TOKEN
if ($LASTEXITCODE -ne 0) {
    Write-Host "Secret set failed. Ensure you are authenticated (npx wrangler login)." -ForegroundColor Red
    exit $LASTEXITCODE
}

Write-Host "==> Deploying Worker (npx wrangler deploy)" -ForegroundColor Cyan
& npx wrangler deploy
if ($LASTEXITCODE -ne 0) {
    Write-Host "Deploy failed." -ForegroundColor Red
    exit $LASTEXITCODE
}

Write-Host ""
Write-Host "======================================================================" -ForegroundColor Green
Write-Host " DEPLOYMENT SUCCEEDED" -ForegroundColor Green
Write-Host "======================================================================" -ForegroundColor Green
Write-Host "Next, configure the app's production secret manager (Vercel/host):" -ForegroundColor Yellow
Write-Host "  AI_CLOUDFLARE_WORKER_URL   = https://blogpilot-ai-worker.<your-subdomain>.workers.dev"
Write-Host "  AI_CLOUDFLARE_WORKER_TOKEN = <the value below>" -ForegroundColor Yellow
Write-Host ""
Write-Host "AI_CLOUDFLARE_WORKER_TOKEN = $Token" -ForegroundColor Magenta
Write-Host ""
Write-Host "Copy that token into your host's secret manager now. It matches the"
Write-Host "Worker secret you just set. Do NOT prefix it with NEXT_PUBLIC_."
Write-Host "======================================================================" -ForegroundColor Green
