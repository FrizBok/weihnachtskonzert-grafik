# Downloads the current Node.js LTS (official build from nodejs.org) into a local folder.
# No admin rights, no system changes. The SHA-256 checksum is verified before unpacking.
param([Parameter(Mandatory = $true)][string]$Ziel)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # the progress bar makes downloads very slow in PowerShell 5
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64') { 'arm64' } else { 'x64' }

Write-Host '  Suche aktuelle Node.js-LTS-Version ...'
$index = Invoke-RestMethod -UseBasicParsing 'https://nodejs.org/dist/index.json'
$release = $index | Where-Object { $_.lts -and ($_.files -contains "win-$arch-zip") } | Select-Object -First 1
if (-not $release) { throw "Keine passende Node.js-Version fuer win-$arch gefunden." }

$version = $release.version
$name = "node-$version-win-$arch"
$basis = "https://nodejs.org/dist/$version"
$tmp = Join-Path ([IO.Path]::GetTempPath()) ("wk-node-" + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null

try {
  $zip = Join-Path $tmp "$name.zip"
  Write-Host "  Lade Node.js $version ($arch) herunter (ca. 30 MB) ..."
  Invoke-WebRequest -UseBasicParsing "$basis/$name.zip" -OutFile $zip

  Write-Host '  Pruefe Pruefsumme ...'
  $sums = (Invoke-WebRequest -UseBasicParsing "$basis/SHASUMS256.txt").Content
  $zeile = ($sums -split "`n") | Where-Object { $_ -match "\s$([regex]::Escape("$name.zip"))\s*$" } | Select-Object -First 1
  if (-not $zeile) { throw 'Pruefsumme nicht gefunden.' }
  $erwartet = ($zeile -split '\s+')[0].ToLower()
  $ist = (Get-FileHash -Algorithm SHA256 $zip).Hash.ToLower()
  if ($erwartet -ne $ist) { throw 'Pruefsumme stimmt nicht - Download beschaedigt. Bitte erneut starten.' }

  Write-Host '  Entpacke ...'
  $entpackt = Join-Path $tmp 'x'
  New-Item -ItemType Directory -Path $entpackt | Out-Null
  $tar = Join-Path $env:SystemRoot 'System32\tar.exe'
  if (Test-Path $tar) { & $tar -xf $zip -C $entpackt; if ($LASTEXITCODE -ne 0) { throw 'Entpacken fehlgeschlagen.' } }
  else { Expand-Archive -Path $zip -DestinationPath $entpackt }

  if (Test-Path $Ziel) { Remove-Item -Recurse -Force $Ziel }
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Ziel) | Out-Null
  Move-Item (Join-Path $entpackt $name) $Ziel
  Write-Host "  Node.js $version ist bereit."
}
finally {
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}
