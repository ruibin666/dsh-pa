<#
.SYNOPSIS
  Personal Agent (@personal-agent/dsh-bundle) installer for DeepSeek Harness Desktop on Windows.
.EXAMPLE
  .\install.ps1
  .\install.ps1 -Source .\personal-agent-dsh-bundle-0.3.51.tgz
  .\install.ps1 -Source https://github.com/ruibin666/dsh-pa/releases/download/v0.3.51/personal-agent-dsh-bundle-0.3.51.tgz
#>
[CmdletBinding()]
param(
  [string]$Source = "",
  [string]$Sha256 = "",
  [switch]$SkipVerify,
  [switch]$NoRestart
)

$ErrorActionPreference = "Stop"

function Find-DshApp {
  $candidates = @(
    $env:DSH_APP_PATH,
    (Join-Path $env:LOCALAPPDATA "Programs\DeepSeek Harness"),
    (Join-Path $env:ProgramFiles "DeepSeek Harness"),
    (Join-Path ${env:ProgramFiles(x86)} "DeepSeek Harness")
  ) | Where-Object { $_ -and (Test-Path $_) }
  foreach ($dir in $candidates) {
    $res = Join-Path $dir "resources"
    if (Test-Path $res) { return @{ App = $dir; Resources = $res } }
  }
  return $null
}

$dsh = Find-DshApp
if (-not $dsh) {
  throw "DeepSeek Harness installation not found. Set `$env:DSH_APP_PATH or install DeepSeek Harness first."
}

$nodeBin = Join-Path $dsh.Resources "runtime\primary-runtime\dependencies\node\node.exe"
if (-not (Test-Path $nodeBin)) {
  $cmd = Get-Command node -ErrorAction SilentlyContinue
  if ($cmd) { $nodeBin = $cmd.Source }
}
$pnpmCjs = Join-Path $dsh.Resources "runtime\primary-runtime\dependencies\pnpm\bin\pnpm.cjs"
if (-not $nodeBin -or -not (Test-Path $pnpmCjs)) {
  throw "Could not locate DeepSeek Harness bundled node/pnpm under: $($dsh.Resources)"
}

$tmpDir = $null
try {
  if (-not $Source) {
    $latest = Get-ChildItem -Path $PSScriptRoot -Filter "personal-agent-dsh-bundle-*.tgz" -ErrorAction SilentlyContinue |
      Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $latest) { throw "No personal-agent-dsh-bundle-*.tgz specified or found in $PSScriptRoot" }
    $Source = $latest.FullName
  }

  $sumsPath = $null
  if ($Source -match "^https?://") {
    $tmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("dsh-pa-install-" + [System.Guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Path $tmpDir | Out-Null
    $fileName = [System.IO.Path]::GetFileName(($Source -split "\?")[0])
    $tgzPath = Join-Path $tmpDir $fileName
    Write-Host "Downloading $Source ..."
    Invoke-WebRequest -Uri $Source -OutFile $tgzPath
    if (-not $SkipVerify -and -not $Sha256) {
      $remoteSums = ($Source.Substring(0, $Source.LastIndexOf("/"))) + "/SHA256SUMS.txt"
      try {
        $sumsPath = Join-Path $tmpDir "SHA256SUMS.txt"
        Invoke-WebRequest -Uri $remoteSums -OutFile $sumsPath
      } catch { $sumsPath = $null }
    }
  } else {
    $tgzPath = (Resolve-Path $Source).Path
    $localSums = Join-Path (Split-Path $tgzPath -Parent) "SHA256SUMS.txt"
    if (-not $SkipVerify -and -not $Sha256 -and (Test-Path $localSums)) { $sumsPath = $localSums }
  }

  if (-not $SkipVerify) {
    $tgzName = Split-Path $tgzPath -Leaf
    if (-not $Sha256 -and $sumsPath) {
      foreach ($line in Get-Content $sumsPath) {
        if ($line -match "^([0-9a-fA-F]{64})\s+(.+)$" -and $Matches[2].Trim() -eq $tgzName) {
          $Sha256 = $Matches[1].ToLowerInvariant()
          break
        }
      }
    }
    if ($Sha256) {
      $actual = (Get-FileHash -Path $tgzPath -Algorithm SHA256).Hash.ToLowerInvariant()
      if ($actual -ne $Sha256.ToLowerInvariant()) {
        throw "SHA-256 mismatch for $tgzName (expected $Sha256, actual $actual)"
      }
      Write-Host "Verified SHA-256 checksum ($tgzName)."
    }
  }

  $dshHome = if ($env:DSH_HOME) { $env:DSH_HOME } else { Join-Path $HOME ".dsh" }
  $profileDir = Join-Path $dshHome "profiles\desktop"
  if (-not (Test-Path $profileDir)) {
    throw "Desktop profile directory not found: $profileDir (launch DeepSeek Harness once first)."
  }

  $paHome = if ($env:DS_DOT_HOME) { $env:DS_DOT_HOME } else { Join-Path $HOME ".ds-dot" }
  $accountsDir = Join-Path $paHome "accounts"
  if (Test-Path $accountsDir) {
    Get-ChildItem -Path $accountsDir -Filter "gateway.json" -Recurse -ErrorAction SilentlyContinue | ForEach-Object {
      try {
        $info = Get-Content $_.FullName -Raw | ConvertFrom-Json
        if ($info.pid -and $info.pid -gt 1) {
          $proc = Get-Process -Id $info.pid -ErrorAction SilentlyContinue
          if ($proc) {
            Write-Host "Stopping existing PA kernel (PID $($info.pid))..."
            Stop-Process -Id $info.pid -ErrorAction SilentlyContinue
          }
        }
      } catch {}
    }
  }

  Write-Host "Installing $(Split-Path $tgzPath -Leaf) into $profileDir ..."
  Push-Location $profileDir
  try {
    & $nodeBin $pnpmCjs add $tgzPath
    if ($LASTEXITCODE -ne 0) { throw "pnpm add failed with exit code $LASTEXITCODE" }
  } finally {
    Pop-Location
  }

  Write-Host "Installed @personal-agent/dsh-bundle successfully."
  $exe = Join-Path $dsh.App "DeepSeek Harness.exe"
  if (-not $NoRestart -and (Test-Path $exe)) {
    Write-Host "Launching DeepSeek Harness..."
    Start-Process -FilePath $exe
  } else {
    Write-Host "Restart DeepSeek Harness to load the updated bundle."
  }
} finally {
  if ($tmpDir -and (Test-Path $tmpDir)) { Remove-Item -Path $tmpDir -Recurse -Force -ErrorAction SilentlyContinue }
}
