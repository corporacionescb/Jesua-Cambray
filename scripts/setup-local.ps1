param(
  [Parameter(Mandatory = $true)]
  [ValidateNotNullOrEmpty()]
  [string]$Email,

  [Parameter(Mandatory = $true)]
  [ValidateNotNullOrEmpty()]
  [string]$Password
)

$ErrorActionPreference = 'Stop'
$baseUrl = 'http://localhost:3000'
$results = [ordered]@{
  Salud = 'NO PROBADO'
  Registro = 'NO PROBADO'
  Admin = 'NO PROBADO'
  Login = 'NO PROBADO'
  Perfil = 'NO PROBADO'
  Cuentas = 'NO PROBADO'
  Owncast = 'NO PROBADO'
}
$token = $null

function Invoke-JsonApi {
  param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('GET', 'POST')]
    [string]$Method,
    [Parameter(Mandatory = $true)]
    [string]$Path,
    [object]$Body,
    [string]$Token
  )

  $request = @{
    Method = $Method
    Uri = "$baseUrl$Path"
    ErrorAction = 'Stop'
  }
  if ($PSBoundParameters.ContainsKey('Body')) {
    $request.ContentType = 'application/json'
    $request.Body = ConvertTo-Json -InputObject $Body -Depth 10 -Compress
  }
  if ($Token) {
    $request.Headers = @{ Authorization = "Bearer $Token" }
  }
  return Invoke-RestMethod @request
}

function Show-Summary {
  Write-Host ''
  Write-Host 'Resumen de comprobaciones:'
  foreach ($name in $results.Keys) {
    Write-Host "$($results[$name]) - $name"
  }
}

try {
  $null = Invoke-JsonApi -Method GET -Path '/api/health'
  $results.Salud = 'OK'
} catch {
  $results.Salud = 'FALLO'
  Show-Summary
  exit 1
}

try {
  $null = Invoke-JsonApi -Method POST -Path '/api/auth/register' -Body @{
    name = $Email
    email = $Email
    password = $Password
  }
  $results.Registro = 'OK (usuario creado)'
} catch {
  $registerMessage = ''
  try {
    $registerMessage = ($_.ErrorDetails.Message | ConvertFrom-Json).message
  } catch {
    $registerMessage = ''
  }
  if ($registerMessage -eq 'El email ya está registrado') {
    $results.Registro = 'OK (usuario ya existía)'
  } else {
    $results.Registro = 'FALLO'
  }
}

try {
  $promotion = Invoke-JsonApi -Method POST -Path '/api/auth/make-admin' -Body @{
    email = $Email
  }
  if ($promotion.ok -eq $true) {
    $results.Admin = 'OK'
  } else {
    $results.Admin = 'FALLO'
  }
} catch {
  $results.Admin = 'FALLO'
}

try {
  $login = Invoke-JsonApi -Method POST -Path '/api/auth/login' -Body @{
    email = $Email
    password = $Password
  }
  if ($login.token -and $login.user.role -eq 'admin') {
    $token = $login.token
    $results.Login = 'OK'
    Write-Host ''
    Write-Host 'Token JWT (se muestra solo en esta consola; no se guarda en archivo):'
    Write-Host $token
  } else {
    $results.Login = 'FALLO (la cuenta no tiene rol admin)'
  }
} catch {
  $results.Login = 'FALLO'
}

if ($token) {
  try {
    $user = Invoke-JsonApi -Method GET -Path '/api/auth/me' -Token $token
    if ($user.role -eq 'admin' -and
        $user.PSObject.Properties.Name -notcontains 'password') {
      $results.Perfil = 'OK'
    } else {
      $results.Perfil = 'FALLO'
    }
  } catch {
    $results.Perfil = 'FALLO'
  }

  try {
    $accounts = Invoke-JsonApi -Method GET -Path '/api/cuentas' -Token $token
    $results.Cuentas = 'OK'
    Write-Host "Cuentas recibidas: $(@($accounts).Count)"
  } catch {
    $results.Cuentas = 'FALLO'
  }

  try {
    $stream = Invoke-JsonApi -Method GET -Path '/api/stream/status' -Token $token
    if ($stream.error -eq 'owncast_unreachable') {
      $results.Owncast = 'FALLO (owncast_unreachable)'
    } else {
      $results.Owncast = 'OK'
    }
    Write-Host "Streaming: online=$($stream.online), viewers=$($stream.viewers)"
  } catch {
    $results.Owncast = 'FALLO'
  }
}

Show-Summary
if (@($results.Values | Where-Object { $_ -like 'FALLO*' -or $_ -eq 'NO PROBADO' }).Count -gt 0) {
  exit 1
}
exit 0
