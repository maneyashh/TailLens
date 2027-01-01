# TailLens one-command launcher (Windows PowerShell)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$VenvPy = Join-Path $Root ".venv\Scripts\python.exe"
if (Test-Path $VenvPy) {
    & $VenvPy (Join-Path $Root "run.py")
} else {
    python (Join-Path $Root "run.py")
}
