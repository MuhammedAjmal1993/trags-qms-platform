# Tests of run-sync.ps1 with a temporary "server" folder and a stand-in upload program. Nothing real is touched.
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$script:bad = 0
function Check($name, $want, $got) { if ("$want" -eq "$got") { Write-Host "ok    $name" } else { $script:bad++; Write-Host "FAIL  $name : expected '$want', got '$got'" } }

. (Join-Path $here 'copy-rule.ps1')
$oct = [datetime]'2026-10-21 10:00:00'; $dec = [datetime]'2026-12-01 09:00:00'
Check 'local newer is kept' 'keep' (Get-CopyAction $oct $dec)
Check 'server newer is copied' 'copy' (Get-CopyAction $dec $oct)
Check 'two seconds apart is the same file' 'same' (Get-CopyAction $oct $oct.AddSeconds(2))
Check 'no local file is copied' 'copy' (Get-CopyAction $oct $null)

$t = Join-Path ([IO.Path]::GetTempPath()) ("trags-run-" + [guid]::NewGuid().ToString('N'))
$srv = Join-Path $t 'server'; $loc = Join-Path $t 'local'; $app = Join-Path $t 'app'
New-Item -ItemType Directory -Force $srv, $loc, $app | Out-Null
try {
  Copy-Item (Join-Path $here 'run-sync.ps1'), (Join-Path $here 'copy-rule.ps1') $app
  (ConvertTo-SecureString ('k' * 40) -AsPlainText -Force | ConvertFrom-SecureString) | Set-Content (Join-Path $app 'sync-key.secure')
  @{ folder = $loc; files = @{}; localOnly = @('local.xlsx'); monthly = @{ files = @() } } | ConvertTo-Json | Set-Content (Join-Path $app 'sync.config.json')
  # Stand-in upload program: lists the files, and writes down the options it was given.
  @'
import { writeFileSync } from 'node:fs'; import { dirname, join } from 'node:path';
const a = process.argv.slice(2);
if (a.includes('--list-due')) console.log(['newer-here.xlsx', 'newer-there.xlsx', 'missing.xlsx', 'local.xlsx'].join('\n'));
else writeFileSync(join(dirname(a[a.indexOf('--config') + 1]), 'args.txt'), a.slice(2).join('|'));
'@ | Set-Content (Join-Path $app 'sync-registers.mjs')
  function File($dir, $name, $text, $time) { $p = Join-Path $dir $name; Set-Content $p $text; (Get-Item $p).LastWriteTime = $time }
  File $srv 'newer-here.xlsx' 'server' $oct; File $loc 'newer-here.xlsx' 'pc' $dec
  File $srv 'newer-there.xlsx' 'server' $dec; File $loc 'newer-there.xlsx' 'pc' $oct
  File $loc 'local.xlsx' 'pc' $oct
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $app 'run-sync.ps1') -ServerFolder $srv | Out-Null
  Check 'a newer PC file is not overwritten' 'pc' (Get-Content (Join-Path $loc 'newer-here.xlsx'))
  Check 'a newer server file replaces the PC file' 'server' (Get-Content (Join-Path $loc 'newer-there.xlsx'))
  Check 'the server file is not changed' 'server' (Get-Content (Join-Path $srv 'newer-here.xlsx'))
  Check 'the upload is told what was kept and what is missing' '--kept|newer-here.xlsx|--copy-failed|missing.xlsx' (Get-Content (Join-Path $app 'args.txt'))
  Check 'the kept file is in the log' 'True' ((Get-Content (Join-Path $app 'sync.log') -Raw) -match 'KEPT\s+newer on this PC: newer-here.xlsx')
  # A part of the program is missing: nothing may be copied or uploaded.
  File $loc 'newer-here.xlsx' 'pc' $dec; Remove-Item (Join-Path $app 'args.txt'), (Join-Path $app 'copy-rule.ps1')
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $app 'run-sync.ps1') -ServerFolder $srv | Out-Null
  Check 'without copy-rule.ps1 the run stops' '1' $LASTEXITCODE
  Check 'without copy-rule.ps1 the newer PC file stays' 'pc' (Get-Content (Join-Path $loc 'newer-here.xlsx'))
  Check 'without copy-rule.ps1 nothing is uploaded' 'False' (Test-Path (Join-Path $app 'args.txt'))
  Check 'the reason is in the log' 'True' ((Get-Content (Join-Path $app 'sync.log') -Raw) -match 'copy-rule.ps1 is missing')
} finally { Remove-Item -Recurse -Force $t }
if ($script:bad) { Write-Host "$script:bad failed"; exit 1 } else { Write-Host 'all passed' }
