param(
  [string]$Archive = 'docs/release/sourcepath-local-0.1.0-rc.3.tgz',
  [string]$EvidenceDirectory = 'docs/release',
  [string]$ResumeFixture
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if ((Resolve-Path '.').Path -ne $root) { throw 'Run this script from the Sourcepath root.' }
New-Item -ItemType Directory -Force -Path (Join-Path $root '.cache') | Out-Null
$node = (Get-Command node).Source
$npm = Join-Path (Split-Path $node) 'node_modules/npm/bin/npm-cli.js'
$archive = (Resolve-Path -LiteralPath $Archive).Path
if ($ResumeFixture) {
  $fixture = (Resolve-Path -LiteralPath $ResumeFixture).Path
  if ((Split-Path $fixture) -ne (Join-Path $root '.cache') -or
      (Split-Path $fixture -Leaf) -notmatch '^rc3-clean-install-[a-f0-9]{32}$') {
    throw 'Only an existing disposable install fixture can be resumed.'
  }
  $installedLock = Get-Content -LiteralPath (Join-Path $fixture 'package-lock.json') -Raw | ConvertFrom-Json -AsHashtable
  $archiveDigest = [Security.Cryptography.SHA512]::HashData([IO.File]::ReadAllBytes($archive))
  $archiveIntegrity = 'sha512-' + [Convert]::ToBase64String($archiveDigest)
  if ($installedLock.packages['node_modules/sourcepath-local'].integrity -ne $archiveIntegrity) {
    throw 'The disposable fixture was installed from a different archive.'
  }
} else {
  $fixture = Join-Path $root ('.cache/rc3-clean-install-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $fixture | Out-Null
  Copy-Item -LiteralPath (Join-Path $root 'tests/fixtures/independent-next/src') -Destination $fixture -Recurse
  Copy-Item -LiteralPath (Join-Path $root 'tests/fixtures/independent-next/package.json') -Destination $fixture
}
Set-Content -LiteralPath (Join-Path $root '.cache/rc3-clean-install-path.txt') -Value $fixture
$env:NPM_CONFIG_OFFLINE = 'true'
$env:NPM_CONFIG_CACHE = (& $node $npm config get cache).Trim()
$env:UV_CACHE_DIR = Join-Path $root '.uv-cache'
$env:UV_PYTHON_INSTALL_DIR = (& uv python dir).Trim()
$env:UV_OFFLINE = '1'
$env:HF_HUB_OFFLINE = '1'
$env:TRANSFORMERS_OFFLINE = '1'
if (-not $env:SOURCEPATH_CHROMIUM_PATH) {
  $env:SOURCEPATH_CHROMIUM_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
}
$env:LOCALAPPDATA = Join-Path $root '.cache/rc3-runtime-home'
$evidenceRoot = [IO.Path]::GetFullPath($EvidenceDirectory, $root)
$env:SOURCEPATH_EVIDENCE_DIR = Join-Path $evidenceRoot 'rc3-browser'
Remove-Item Env:GEMINI_API_KEY -ErrorAction SilentlyContinue
Remove-Item Env:GOOGLE_API_KEY -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $env:SOURCEPATH_EVIDENCE_DIR | Out-Null
$server = $null
try {
  Push-Location $fixture
  try {
    if (-not $ResumeFixture) {
      & $node $npm install --save-prod $archive --no-audit --no-fund *> (Join-Path $root '.cache/rc3-clean-install.log')
      if ($LASTEXITCODE -ne 0) { throw 'Clean archive installation failed' }
    }
    $env:NPM_CONFIG_OFFLINE = 'false'
    foreach ($kind in 'runtime','full') {
      $auditArgs = @('audit','--json')
      if ($kind -eq 'runtime') { $auditArgs += '--omit=dev' }
      $raw = & $node $npm @auditArgs
      $code = $LASTEXITCODE
      $raw | Set-Content -Encoding utf8 (Join-Path $evidenceRoot "rc3-installed-audit-$kind.json")
      if ($code -ne 0) { throw "Installed $kind audit failed" }
    }
    $env:NPM_CONFIG_OFFLINE = 'true'
    $cli = Join-Path $fixture 'node_modules/sourcepath-local/scripts/sourcepath-cli.mjs'
    foreach ($action in 'doctor','setup','setup','remove','remove','setup') {
      & $node $cli $action
      if ($LASTEXITCODE -ne 0) { throw "CLI $action failed" }
    }
    $unsupported = Join-Path $root ('.cache/rc3-unsupported-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $unsupported | Out-Null
    Set-Content -LiteralPath (Join-Path $unsupported 'package.json') -Value '{"name":"unsupported","scripts":{"dev":"vite"}}'
    Push-Location $unsupported
    try {
      & $node $cli doctor *> (Join-Path $root '.cache/rc3-unsupported.log')
      if ($LASTEXITCODE -eq 0) { throw 'Unsupported project was accepted' }
    } finally { Pop-Location }
    $portsBusy = Get-NetTCPConnection -State Listen -LocalPort 3000,3100,8100 -ErrorAction SilentlyContinue
    if ($portsBusy) { throw 'A local test port is already in use' }
    $server = Start-Process -FilePath $node -ArgumentList @("`"$cli`"",'run') -WorkingDirectory $fixture -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $root '.cache/rc3-runtime.log') -RedirectStandardError (Join-Path $root '.cache/rc3-runtime-error.log')
    $ready = $false
    for ($i=0; $i -lt 300; $i++) {
      if ($server.HasExited) { throw 'CLI server exited before readiness' }
      try {
        $health = Invoke-RestMethod -Uri 'http://127.0.0.1:8100/health' -TimeoutSec 3
        $null = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3000' -TimeoutSec 8
        $null = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3100' -TimeoutSec 8
        $ready = $true
        break
      } catch { Start-Sleep -Seconds 2 }
    }
    if (-not $ready) { throw 'CLI services did not become ready' }
    if (Test-Path -LiteralPath (Join-Path $fixture 'AGENTS.md')) { throw 'Next.js generated an unexpected agent file' }
    & $node (Join-Path $root 'scripts/verify-installed-candidate.mjs') $fixture --retrieval *> (Join-Path $root '.cache/rc3-browser.log')
    if ($LASTEXITCODE -ne 0) { throw 'Independent browser verification failed' }
    'Independent archive install, audit, CLI and browser verification passed.'
  } finally { Pop-Location }
} finally {
  if ($server -and -not $server.HasExited) {
    try { $server.Kill($true); $server.WaitForExit(15000) | Out-Null } catch { }
  }
  if ($server) {
    $owned = Join-Path $root '.cache/rc3-runtime-home'
    Get-CimInstance Win32_Process -Filter "Name = 'python.exe'" | Where-Object {
      $_.CommandLine -and $_.CommandLine.Contains($owned)
    } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  }
}
