$servers = @(
    "main_server",
    "memorable_server",
    "message_server",
    "news_server",
    "notification_server",
    "user_server"
)

$root = $PSScriptRoot

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "   Starting all AI-CHAT micro-services" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

foreach ($server in $servers) {
    $serverPath = Join-Path $root $server

    if (Test-Path $serverPath) {
        Write-Host "  [+] Starting $server ..." -ForegroundColor Green
        Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$serverPath'; Write-Host '=== $server ===' -ForegroundColor Yellow; npm run watch"
    } else {
        Write-Host "  [!] Folder not found: $serverPath" -ForegroundColor Red
    }
}

Write-Host ""
Write-Host "All servers launched!" -ForegroundColor Cyan
Write-Host "Each server is running in its own PowerShell window." -ForegroundColor DarkGray
Write-Host ""
