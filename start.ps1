$ErrorActionPreference = 'Stop'
$appRoot = $PSScriptRoot
$runtimeRoot = Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node'
$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
$nodePath = if ($nodeCommand) { $nodeCommand.Source } else { Join-Path $runtimeRoot 'bin\node.exe' }
if (-not (Test-Path -LiteralPath $nodePath)) { throw 'Node.js 22 or newer is required.' }
$nodeVersion = (& $nodePath --version).Trim()
if ($nodeVersion -notmatch '^v(\d+)\.' -or [int]$Matches[1] -lt 22) { throw "Node.js 22 or newer is required. Found $nodeVersion." }
if (Test-Path -LiteralPath (Join-Path $runtimeRoot 'node_modules')) { $env:FRAME_RUNTIME_MODULES = Join-Path $runtimeRoot 'node_modules' }
$credential = [Environment]::GetEnvironmentVariable('DOKIE_MCP_TOKEN', 'User')
if ($credential) { $env:DOKIE_MCP_TOKEN = $credential } else { Remove-Item Env:DOKIE_MCP_TOKEN -ErrorAction SilentlyContinue }
$dataRoot = Join-Path $appRoot 'data'
New-Item -ItemType Directory -Path $dataRoot -Force | Out-Null

$selectedPort = 0
$occupiedPorts = @()
for ($port = 4321; $port -le 4335; $port++) {
  $existing = $null
  try { $existing = Invoke-RestMethod "http://127.0.0.1:$port/api/bootstrap" -TimeoutSec 1 } catch {}
  if ($existing -and $existing.app -eq 'dokie-deck-studio') { $selectedPort = $port; break }

  $client = [System.Net.Sockets.TcpClient]::new()
  try {
    $connect = $client.BeginConnect('127.0.0.1', $port, $null, $null)
    if ($connect.AsyncWaitHandle.WaitOne(250) -and $client.Connected) { $occupiedPorts += $port; continue }
  } finally { $client.Dispose() }
}
if (-not $selectedPort) { for ($port = 4321; $port -le 4335; $port++) { if ($port -notin $occupiedPorts) { $selectedPort = $port; break } } }
if (-not $selectedPort) { throw 'Ports 4321–4335 are occupied. Close an unused local service and try again.' }

$baseUrl = "http://127.0.0.1:$selectedPort"
$ready = $false
try { $check = Invoke-RestMethod "$baseUrl/api/bootstrap" -TimeoutSec 1; $ready = $check.app -eq 'dokie-deck-studio' } catch {}
if (-not $ready) {
  $env:PORT = [string]$selectedPort
  Start-Process -FilePath $nodePath -ArgumentList 'server.mjs' -WorkingDirectory $appRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $dataRoot 'server.log') -RedirectStandardError (Join-Path $dataRoot 'server-error.log') | Out-Null
  for ($attempt = 0; $attempt -lt 40; $attempt++) {
    Start-Sleep -Milliseconds 350
    try { $check = Invoke-RestMethod "$baseUrl/api/bootstrap" -TimeoutSec 1; $ready = $check.app -eq 'dokie-deck-studio'; if ($ready) { break } } catch {}
  }
}
if (-not $ready) { throw "Deck Studio did not start at $baseUrl. See data/server-error.log." }
Start-Process $baseUrl
