param(
  [string]$BaseUrl = 'http://localhost:3000',
  [switch]$OpenBrowser
)

$ErrorActionPreference = 'Stop'

function Write-Check {
  param([string]$Name, [string]$Status, [string]$Detail = '')
  $color = switch -Wildcard ($Status) {
    'OK*'    { 'Green' }
    'WARN*'  { 'Yellow' }
    'FALLO*' { 'Red' }
    default  { 'Gray' }
  }
  $detailText = ''
  if ($Detail) { $detailText = ([char]0x2014) + ' ' + $Detail }
  Write-Host ("[{0}] {1}{2}" -f $Status, $Name, $detailText) -ForegroundColor $color
}

$checks = [ordered]@{
  Backend    = 'NO PROBADO'
  Health     = 'NO PROBADO'
  Status     = 'NO PROBADO'
  Online     = 'NO PROBADO'
  EmbedUrl   = 'NO PROBADO'
  HasKey     = 'NO PROBADO'
  OwncastRaw = 'NO PROBADO'
  Streaming  = 'NO PROBADO'
}

# 1) Backend arriba
try {
  $health = Invoke-RestMethod -Uri "$BaseUrl/api/health" -TimeoutSec 5 -ErrorAction Stop
  $checks.Backend = 'OK'
  $checks.Health  = 'OK'
  Write-Check 'Backend /api/health' 'OK' $health.message
} catch {
  $checks.Backend = 'FALLO'
  $checks.Health  = 'FALLO'
  Write-Check 'Backend /api/health' 'FALLO' $_.Exception.Message
  Write-Host ''
  Write-Host 'El backend no responde. Ejecuta: npm start' -ForegroundColor Yellow
  exit 1
}

# 2) /api/stream/status
$status = $null
try {
  $status = Invoke-RestMethod -Uri "$BaseUrl/api/stream/status" -TimeoutSec 10 -ErrorAction Stop
  $checks.Status = 'OK'
  Write-Check 'GET /api/stream/status' 'OK' ("online={0} viewers={1} hasKey={2}" -f $status.online, $status.viewers, $status.hasKey)
} catch {
  $checks.Status = 'FALLO'
  Write-Check 'GET /api/stream/status' 'FALLO' $_.Exception.Message
  exit 1
}

# 3) online
if ($status.online -eq $true) {
  $checks.Online = 'OK'
  Write-Check 'Stream online' 'OK' ("{0} espectadores" -f $status.viewers)
} else {
  $checks.Online = 'WARN (offline)'
  Write-Check 'Stream online' 'WARN (offline)' 'OBS no está transmitiendo o la key no coincide'
}

# 4) embedUrl
if ($status.embedUrl -and $status.embedUrl -match '^https?://') {
  $checks.EmbedUrl = 'OK'
  Write-Check 'embedUrl' 'OK' $status.embedUrl
} else {
  $checks.EmbedUrl = 'FALLO'
  Write-Check 'embedUrl' 'FALLO' 'Falta OWNCAST_URL en .env o no es URL válida'
}

# 5) hasKey
if ($status.hasKey -eq $true) {
  $checks.HasKey = 'OK'
  Write-Check 'hasKey' 'OK' ("masked={0}" -f $status.streamKeyMasked)
} else {
  $checks.HasKey = 'WARN'
  Write-Check 'hasKey' 'WARN' 'No hay STREAM_KEY configurada (guárdala en streaming/panel.html como admin)'
}

# 6) Owncast crudo (para distinguir "backend OK pero Owncast caído")
if ($status.error -eq 'owncast_unreachable') {
  $checks.OwncastRaw = 'FALLO'
  Write-Check 'Owncast /api/status' 'FALLO' 'Backend no pudo contactar a Owncast (revisa OWNCAST_URL y conectividad)'
} else {
  $checks.OwncastRaw = 'OK'
  Write-Check 'Owncast /api/status' 'OK' ("version={0}" -f $status.version)
}

# 7) Página de streaming accesible
try {
  $page = Invoke-WebRequest -Uri "$BaseUrl/streaming/index.html" -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
  if ($page.StatusCode -eq 200 -and $page.Content -match 'owncast-player') {
    $checks.Streaming = 'OK'
    Write-Check 'streaming/index.html' 'OK' 'Contiene #owncast-player'
  } else {
    $checks.Streaming = 'FALLO'
    Write-Check 'streaming/index.html' 'FALLO' 'No contiene el iframe esperado'
  }
} catch {
  $checks.Streaming = 'FALLO'
  Write-Check 'streaming/index.html' 'FALLO' $_.Exception.Message
}

Write-Host ''
Write-Host '=== Resumen ===' -ForegroundColor Cyan
$checks.GetEnumerator() | ForEach-Object {
  Write-Host ("  {0,-12} {1}" -f $_.Key, $_.Value)
}

if ($OpenBrowser) {
  Start-Process "$BaseUrl/streaming/index.html"
}

# Código de salida: 0 si todo OK o WARN, 1 si algún FALLO
$hasFail = @($checks.Values | Where-Object { $_ -like 'FALLO*' }).Count -gt 0
exit $(if ($hasFail) { 1 } else { 0 })
