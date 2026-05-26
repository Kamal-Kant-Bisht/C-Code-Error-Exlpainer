$ErrorActionPreference = "Stop"

function Require-Command($name) {
  if (-not (Get-Command $name -ErrorAction SilentlyContinue)) {
    throw "Missing '$name' in PATH. Install Flex/Bison/GCC (recommended: MSYS2 MinGW) or add them to PATH."
  }
}

function Resolve-Command($primary, $fallback) {
  $p = Get-Command $primary -ErrorAction SilentlyContinue
  if ($p) { return $primary }
  $f = Get-Command $fallback -ErrorAction SilentlyContinue
  if ($f) { return $fallback }
  throw "Missing both '$primary' and '$fallback' in PATH."
}

$BisonCmd = Resolve-Command "bison" "win_bison"
$FlexCmd = Resolve-Command "flex" "win_flex"

Require-Command gcc

function Invoke-Checked {
  param(
    [Parameter(Mandatory = $true)] [string] $Command,
    [Parameter(Mandatory = $true)] [string[]] $ArgList
  )
  & $Command @ArgList
  if ($LASTEXITCODE -ne 0) {
    throw "Command failed ($LASTEXITCODE): $Command $($ArgList -join ' ')"
  }
}

function Configure-WinBisonDataIfNeeded {
  param([string] $CmdName)
  if ($CmdName -ne "win_bison") { return }

  $m4File = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Recurse -Filter "m4sugar.m4" -ErrorAction SilentlyContinue |
    Select-Object -First 1
  if (-not $m4File) {
    Write-Warning "Could not auto-find m4sugar.m4. If win_bison fails, reinstall WinFlexBison."
    return
  }

  # m4sugar.m4 lives under: <pkg>\data\m4sugar\m4sugar.m4
  $dataDir = Split-Path -Parent (Split-Path -Parent $m4File.FullName)
  $env:BISON_PKGDATADIR = $dataDir
  $env:M4 = "m4"
  Write-Host "Using WinBison data dir: $dataDir"
}

Configure-WinBisonDataIfNeeded $BisonCmd

Write-Host "Generating parser ($BisonCmd)..."
Invoke-Checked $BisonCmd @("-d", "-Wcounterexamples", "-o", "parser.tab.c", "parser.y")

Write-Host "Generating lexer ($FlexCmd)..."
Invoke-Checked $FlexCmd @("-o", "lex.yy.c", "lexer.l")

Write-Host "Compiling..."
Invoke-Checked "gcc" @("-std=c11", "-O2", "-Wall", "-Wextra", "-Wno-unused-function", "-o", "c_explain.exe", "main.c", "semantic.c", "lex.yy.c", "parser.tab.c")

Write-Host "Built: c_explain.exe"

