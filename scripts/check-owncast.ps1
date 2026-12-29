$ErrorActionPreference = 'Stop'
$envPath = Join-Path $PSScriptRoot '..\.env'
if (-not (Test-Path $envPath)) {
  Write-Output 'FALLO: no se encontró .env.'
  exit 1
}

$owncastLine = [System.IO.File]::ReadAllLines($envPath) |
  Where-Object { $_ -match '^\s*OWNCAST_URL\s*=' } |
  Select-Object -First 1
if (-not $owncastLine) {
  Write-Output 'FALLO: falta OWNCAST_URL en .env.'
  exit 1
}

$owncastUrl = $owncastLine.Substring($owncastLine.IndexOf('=') + 1).Trim().Trim('"').Trim("'").TrimEnd('/')
if (-not [Uri]::IsWellFormedUriString($owncastUrl, [UriKind]::Absolute)) {
  Write-Output 'FALLO: OWNCAST_URL no es una URL absoluta válida.'
  exit 1
}

$statusCode = 0
$content = ''
try {
  $response = Invoke-WebRequest -UseBasicParsing -Uri "$owncastUrl/api/status" -TimeoutSec 10
  $statusCode = [int]$response.StatusCode
  $content = [string]$response.Content
} catch {
  $webResponse = $_.Exception.Response
  if (-not $webResponse) {
    Write-Output "FALLO de conexión: $($_.Exception.GetType().Name)"
    exit 1
  }

  $statusCode = [int]$webResponse.StatusCode
  if ($webResponse.PSObject.Methods.Name -contains 'GetResponseStream') {
    $reader = New-Object System.IO.StreamReader($webResponse.GetResponseStream())
    try {
      $content = $reader.ReadToEnd()
    } finally {
      $reader.Dispose()
    }
  } elseif ($webResponse.Content) {
    $content = $webResponse.Content.ReadAsStringAsync().GetAwaiter().GetResult()
  }
}

$previewLength = [Math]::Min(200, $content.Length)
Write-Output "HTTP: $statusCode"
Write-Output "Respuesta (primeros $previewLength caracteres):"
Write-Output $content.Substring(0, $previewLength)
if ($statusCode -lt 200 -or $statusCode -ge 300) {
  exit 1
}
exit 0
