param([string]$LedgerProject = (Join-Path $PSScriptRoot '../../pocketLedger'))

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if ((Resolve-Path '.').Path -ne $root) { throw 'Run this script from the Sourcepath root.' }
if (-not (Get-Command rg -ErrorAction SilentlyContinue)) { throw 'Install ripgrep for the production output scan.' }
New-Item -ItemType Directory -Force -Path (Join-Path $root '.cache') | Out-Null
$node = (Get-Command node).Source
$ledger = (Resolve-Path -LiteralPath $LedgerProject).Path
$fixture = Join-Path $root ('.cache/rc3-ledger-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $fixture | Out-Null
foreach ($name in 'src','public','package.json','package-lock.json','next.config.ts','tsconfig.json','postcss.config.mjs','tailwind.config.ts') {
  Copy-Item -LiteralPath (Join-Path $ledger $name) -Destination $fixture -Recurse
}
New-Item -ItemType Junction -Path (Join-Path $fixture 'node_modules') -Target (Join-Path $ledger 'node_modules') | Out-Null
Set-Content -LiteralPath (Join-Path $root '.cache/rc3-ledger-path.txt') -Value $fixture
$db = Join-Path ([IO.Path]::GetTempPath()) ('sourcepath-ms3-' + [guid]::NewGuid().ToString('N') + '.sqlite')
$prodDb = Join-Path ([IO.Path]::GetTempPath()) ('sourcepath-ms3-' + [guid]::NewGuid().ToString('N') + '.sqlite')
$env:LEDGER_DB_PATH = $db
$env:SOURCEPATH_TEST_LEDGER_DB = $db
$env:SOURCEPATH_TEST_PROJECT = $fixture
if (-not $env:SOURCEPATH_CHROMIUM_PATH) {
  $env:SOURCEPATH_CHROMIUM_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
}
$env:UV_CACHE_DIR = Join-Path $root '.uv-cache'
$env:UV_PYTHON_INSTALL_DIR = (& uv python dir).Trim()
$env:UV_OFFLINE = '1'
$env:HF_HUB_OFFLINE = '1'
$env:TRANSFORMERS_OFFLINE = '1'
$env:LOCALAPPDATA = Join-Path $root '.cache/rc3-runtime-home'
$env:NEXT_TELEMETRY_DISABLED = '1'
foreach ($name in 'GEMINI_API_KEY','GOOGLE_API_KEY','SOURCEPATH_INSTRUMENT','SOURCEPATH_ADAPTER_PATH') {
  Remove-Item "Env:$name" -ErrorAction SilentlyContinue
}
$servers = @()
function Stop-FixtureServers {
  $hadServers = $script:servers.Count -gt 0
  foreach ($server in $script:servers) {
    if ($server -and -not $server.HasExited) {
      try { $server.Kill($true); $server.WaitForExit(15000) | Out-Null } catch { }
    }
  }
  $script:servers = @()
  if ($hadServers) {
    $owned = Join-Path $root '.cache/rc3-runtime-home'
    Get-CimInstance Win32_Process -Filter "Name = 'python.exe'" | Where-Object {
      $_.CommandLine -and $_.CommandLine.Contains($owned)
    } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  }
}
function Wait-Local([string]$url) {
  for ($i=0; $i -lt 180; $i++) {
    try { $null = Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 10; return }
    catch { Start-Sleep -Seconds 2 }
  }
  throw "Timed out waiting for $url"
}
try {
  if (Get-NetTCPConnection -State Listen -LocalPort 3000,3001,3100,8100 -ErrorAction SilentlyContinue) {
    throw 'A local test port is already in use'
  }
  $cli = Join-Path $root 'scripts/sourcepath-cli.mjs'
  $servers += Start-Process -FilePath $node -ArgumentList @("`"$cli`"",'run','--existing-adapter') -WorkingDirectory $fixture -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $root '.cache/rc3-ledger-dev.log') -RedirectStandardError (Join-Path $root '.cache/rc3-ledger-dev-error.log')
  foreach ($url in 'http://127.0.0.1:8100/health','http://127.0.0.1:3000/expenses','http://127.0.0.1:3100') { Wait-Local $url }
  & $node scripts/smoke-automatic-trace.mjs *> .cache/rc3-ledger-click.log
  if ($LASTEXITCODE -ne 0) { throw 'Click and retrieval smoke failed' }
  & $node scripts/verify-request-isolation.mjs --changes --branches --rc3 *> .cache/rc3-ledger-overlap.log
  if ($LASTEXITCODE -ne 0) { throw 'Nested, write, branch and overlap regression failed' }
  Stop-FixtureServers
  $env:LEDGER_DB_PATH = $prodDb
  $env:SOURCEPATH_TEST_LEDGER_DB = $prodDb
  $next = Join-Path $fixture 'node_modules/next/dist/bin/next'
  Push-Location $fixture
  try {
    & $node $next build --webpack *> (Join-Path $root '.cache/rc3-ledger-build.log')
    if ($LASTEXITCODE -ne 0) { throw 'Pocket Ledger production build failed' }
  } finally { Pop-Location }
  $servers += Start-Process -FilePath $node -ArgumentList @("`"$next`"",'start','--hostname','127.0.0.1','--port','3001') -WorkingDirectory $fixture -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $root '.cache/rc3-ledger-prod.log') -RedirectStandardError (Join-Path $root '.cache/rc3-ledger-prod-error.log')
  $inspector = Join-Path $root 'apps/inspector/scripts/next.mjs'
  $servers += Start-Process -FilePath $node -ArgumentList @("`"$inspector`"",'start') -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $root '.cache/rc3-inspector-prod.log') -RedirectStandardError (Join-Path $root '.cache/rc3-inspector-prod-error.log')
  foreach ($url in 'http://127.0.0.1:3001/expenses','http://127.0.0.1:3100') { Wait-Local $url }
  & $node scripts/verify-request-isolation.mjs production --changes --branches --rc3 *> .cache/rc3-ledger-production-test.log
  if ($LASTEXITCODE -ne 0) { throw 'Production isolation regression failed' }
  $hits = & rg -l 'x-sourcepath-|sourcepath\.runtime\.v1|sourcepath\.submit\.v1' (Join-Path $fixture '.next/server') (Join-Path $fixture '.next/static')
  if ($LASTEXITCODE -eq 0) { throw 'Sourcepath instrumentation found in production output' }
  if ($LASTEXITCODE -gt 1) { throw 'Production output scan failed' }
  foreach ($name in 'rc3-branches-overlap-verification.json','rc3-branches-production-verification.json') {
    $data = Get-Content -LiteralPath (Join-Path $root "docs/demo-recording/$name") -Raw
    $data = $data.Replace($fixture.Replace('\','/'), '<fixture>').Replace($fixture.Replace('\','\\'), '<fixture>')
    Set-Content -Encoding utf8 -LiteralPath (Join-Path $root "docs/release/$name") -Value $data
  }
  'Pocket Ledger click, retrieval, overlap, writes, branches and production isolation passed.'
} finally {
  Stop-FixtureServers
  foreach ($file in $db,$prodDb) {
    if ((Split-Path $file -Parent) -eq ([IO.Path]::GetTempPath().TrimEnd('\')) -and (Split-Path $file -Leaf) -match '^sourcepath-ms3-[a-f0-9]{32}\.sqlite$') {
      foreach ($suffix in '','-wal','-shm') {
        $owned = $file + $suffix
        if (Test-Path -LiteralPath $owned) {
          try { Remove-Item -LiteralPath $owned -ErrorAction Stop } catch { Write-Warning 'A disposable SQLite file remains locked.' }
        }
      }
    }
  }
}
