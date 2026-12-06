<#
.SYNOPSIS
  Uninstall Personal Agent (@personal-agent/dsh-bundle) from DeepSeek Harness Desktop on Windows.
.EXAMPLE
  .\uninstall.ps1
  .\uninstall.ps1 -PurgeData
#>
[CmdletBinding()]
param(
  [switch]$PurgeData
)

$ErrorActionPreference = "Stop"

$candidates = @(
  $env:DSH_APP_PATH,
  (Join-Path $env:LOCALAPPDATA "Programs\DeepSeek Harness"),
  (Join-Path $env:ProgramFiles "DeepSeek Harness"),
  (Join-Path ${env:ProgramFiles(x86)} "DeepSeek Harness")
) | Where-Object { $_ -and (Test-Path $_) }

$resources = $null
foreach ($dir in $candidates) {
  $res = Join-Path $dir "resources"
  if (Test-Path $res) { $resources = $res; break }
}

$nodeBin = if ($resources) { Join-Path $resources "runtime\primary-runtime\dependencies\node\node.exe" } else { $null }
if (-not $nodeBin -or -not (Test-Path $nodeBin)) {
  $cmd = Get-Command node -ErrorAction SilentlyContinue
  if ($cmd) { $nodeBin = $cmd.Source }
}
$pnpmCjs = if ($resources) { Join-Path $resources "runtime\primary-runtime\dependencies\pnpm\bin\pnpm.cjs" } else { $null }

$paHome = if ($env:DS_DOT_HOME) { $env:DS_DOT_HOME } else { Join-Path $HOME ".ds-dot" }
$accountsDir = Join-Path $paHome "accounts"
if (Test-Path $accountsDir) {
  Get-ChildItem -Path $accountsDir -Filter "gateway.json" -Recurse -ErrorAction SilentlyContinue | ForEach-Object {
    try {
      $info = Get-Content $_.FullName -Raw | ConvertFrom-Json
      if ($info.pid -and $info.pid -gt 1) {
        Stop-Process -Id $info.pid -ErrorAction SilentlyContinue
      }
    } catch {}
  }
}

$dshHome = if ($env:DSH_HOME) { $env:DSH_HOME } else { Join-Path $HOME ".dsh" }
$profileDir = Join-Path $dshHome "profiles\desktop"
if ((Test-Path $profileDir) -and $nodeBin -and $pnpmCjs -and (Test-Path $pnpmCjs)) {
  Write-Host "Removing @personal-agent/dsh-bundle from $profileDir ..."
  Push-Location $profileDir
  try { & $nodeBin $pnpmCjs remove @personal-agent/dsh-bundle } finally { Pop-Location }
}

if ($PurgeData) {
  Write-Host "Removing data directory $paHome and pa-kernel profile..."
  if (Test-Path $paHome) { Remove-Item -Path $paHome -Recurse -Force }
  $kernelProfile = Join-Path $dshHome "profiles\pa-kernel"
  if (Test-Path $kernelProfile) { Remove-Item -Path $kernelProfile -Recurse -Force }
} else {
  Write-Host "User data preserved at $paHome (pass -PurgeData to remove)."
}

Write-Host "Uninstalled @personal-agent/dsh-bundle."
