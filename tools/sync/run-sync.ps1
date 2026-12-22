# Daily register update. Run every day at 1:00 PM by the "TRAGS Register Sync" scheduled task.
#  Step 1: copies the register files from the server share into the local Registers folder (same file replaced).
#  Step 2: uploads the changed registers to the website.
#  Monthly registers (RFI, Welding: sync.config.json "monthly") are copied and uploaded only on the first run
#  on or after the 15th, once a month. -Force "<file name>" runs one on any day.
# Manual use:  powershell -ExecutionPolicy Bypass -File ".\run-sync.ps1"            (copy + sync now)
#              powershell -ExecutionPolicy Bypass -File ".\run-sync.ps1" -Dry       (copy, then only report)
#              powershell -ExecutionPolicy Bypass -File ".\run-sync.ps1" -NoCopy    (skip the server copy)
#  A register that is newer on this PC than on the server is kept and uploaded, not overwritten.
param([switch]$Dry, [string[]]$Force, [switch]$NoCopy, [string]$ServerFolder = '\\172.16.3.208\Root\Quality\Record Register')
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$log = Join-Path $here 'sync.log'
function Write-Log($m) { $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')  $m"; Write-Host $line; Add-Content -Path $log -Value $line }

$keyFile = Join-Path $here 'sync-key.secure'
if (-not (Test-Path $keyFile)) { Write-Log 'No sync key stored. Run setup-sync.ps1 first.'; exit 1 }

# ---- Step 1: copy from server ----
# Without this part a newer file on this PC would be overwritten, so the run stops.
$rule = Join-Path $here 'copy-rule.ps1'
if (-not (Test-Path $rule)) { Write-Log 'copy-rule.ps1 is missing in this folder. Nothing copied or uploaded.'; exit 1 }
. $rule
if (-not (Get-Command Get-CopyAction -ErrorAction SilentlyContinue)) { Write-Log 'copy-rule.ps1 is damaged. Nothing copied or uploaded.'; exit 1 }
$cfgPath = Join-Path $here 'sync.config.json'
$script = Join-Path $here 'sync-registers.mjs'
$cfg = Get-Content $cfgPath -Raw | ConvertFrom-Json
$monthly = @($cfg.monthly.files)
# The key is encrypted with Windows DPAPI: only this Windows user on this PC can read it.
$sec = Get-Content $keyFile | ConvertTo-SecureString
$env:TRAGS_SYNC_KEY = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
# Which registers run today: the daily ones, plus the monthly ones when they are due.
$listArgs = @($script, '--config', $cfgPath, '--list-due')
foreach ($f in $Force) { if ($f) { $listArgs += @('--force', $f) } }
$due = @(& node @listArgs)
if ($LASTEXITCODE -ne 0) { Write-Log 'Could not work out which registers are due (is Node.js installed?). Nothing copied or uploaded.'; exit 1 }
# Monthly registers without a fresh server copy wait for a later run instead of using up their month.
$skip = @()
$failed = @()
$kept = @()
if (-not $NoCopy) {
  if (Test-Path $serverFolder) {
    foreach ($name in $due) {
      # Kept only in the local Registers folder, not on the server share
      if (@($cfg.localOnly) -contains $name) { continue }
      $src = Join-Path $serverFolder $name
      $dst = Join-Path $cfg.folder $name
      if (-not (Test-Path $src)) { Write-Log "COPY  missing on server: $name"; $failed += $name; if ($monthly -contains $name) { $skip += $name }; continue }
      $localTime = $null
      if (Test-Path $dst) { $localTime = (Get-Item -LiteralPath $dst).LastWriteTime }
      $action = Get-CopyAction (Get-Item -LiteralPath $src).LastWriteTime $localTime
      if ($action -eq 'keep') { Write-Log "KEPT  newer on this PC: $name (save it on the server too)"; $kept += $name; continue }
      if ($action -eq 'same') { continue }
      try {
        # copy to a temp file first, then replace, so a failed copy never leaves a broken register
        $tmp = "$dst.copying"
        Copy-Item -LiteralPath $src -Destination $tmp -Force -ErrorAction Stop
        Move-Item -LiteralPath $tmp -Destination $dst -Force -ErrorAction Stop
        Write-Log "COPY  ok: $name"
      } catch {
        if (Test-Path $tmp) { Remove-Item $tmp -Force -ErrorAction SilentlyContinue }
        Write-Log "COPY  FAILED: $name - $($_.Exception.Message) (keeping the previous local copy)"
        $failed += $name
        if ($monthly -contains $name) { $skip += $name }
      }
    }
  } else {
    Write-Log "COPY  server folder not reachable: $serverFolder (daily registers sync from the local copies; monthly ones wait)"
    $skip += @($due | Where-Object { $monthly -contains $_ })
    $failed += $due
  }
}

# ---- Step 2: upload to website ----
$a = @($script, '--config', $cfgPath)
if ($Dry) { $a += '--dry' }
foreach ($f in $Force) { if ($f) { $a += @('--force', $f) } }
foreach ($name in $skip) { $a += @('--skip', $name) }
foreach ($name in $kept) { $a += @('--kept', $name) }
foreach ($name in $failed) { $a += @('--copy-failed', $name) }
# Some registers carry formatting over very large empty ranges; give Node enough memory to open them.
& node --max-old-space-size=6144 @a
$code = $LASTEXITCODE
Remove-Item Env:\TRAGS_SYNC_KEY
exit $code
