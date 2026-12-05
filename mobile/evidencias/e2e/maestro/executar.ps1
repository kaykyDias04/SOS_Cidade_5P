param(
  [string]$FlowDirectory = (Join-Path $PSScriptRoot '.')
)

$ErrorActionPreference = 'Continue'
$evidenceDirectory = Split-Path -Parent $PSScriptRoot
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$runDirectory = Join-Path $evidenceDirectory (Join-Path 'logs' $timestamp)
$rawArtifactsDirectory = Join-Path $runDirectory 'maestro-artifacts'
$screenshotDirectory = Join-Path $evidenceDirectory (Join-Path 'screenshots' $timestamp)
$logFile = Join-Path $runDirectory 'execucao.log'
$junitFile = Join-Path $runDirectory 'resultados-junit.xml'

New-Item -ItemType Directory -Force -Path $runDirectory, $rawArtifactsDirectory, $screenshotDirectory | Out-Null

$maestro = Get-Command maestro -ErrorAction SilentlyContinue
if (-not $maestro) {
  "BLOQUEADO: Maestro CLI ausente do PATH. Nenhum fluxo foi executado." |
    Tee-Object -FilePath $logFile
  exit 127
}

$resolvedFlowDirectory = (Resolve-Path -LiteralPath $FlowDirectory -ErrorAction SilentlyContinue)
if (-not $resolvedFlowDirectory -or -not (Test-Path -LiteralPath $resolvedFlowDirectory.Path -PathType Container)) {
  "BLOQUEADO: diretório de fluxos não encontrado: $FlowDirectory" |
    Tee-Object -FilePath $logFile
  exit 2
}

Write-Output "Início: $(Get-Date -Format o)" | Tee-Object -FilePath $logFile
Write-Output "Fluxos: $($resolvedFlowDirectory.Path)" | Tee-Object -FilePath $logFile -Append
Write-Output "Artefatos Maestro: $rawArtifactsDirectory" | Tee-Object -FilePath $logFile -Append

& $maestro.Source test `
  --test-output-dir $rawArtifactsDirectory `
  --format junit `
  --output $junitFile `
  $resolvedFlowDirectory.Path 2>&1 |
  Tee-Object -FilePath $logFile -Append
$testExitCode = $LASTEXITCODE

$screenshots = @(Get-ChildItem -LiteralPath $rawArtifactsDirectory -Filter '*.png' -File -Recurse -ErrorAction SilentlyContinue)
foreach ($screenshot in $screenshots) {
  $relativePath = $screenshot.FullName.Substring($rawArtifactsDirectory.Length).TrimStart([char[]]@('\', '/'))
  $destination = Join-Path $screenshotDirectory $relativePath
  $destinationParent = Split-Path -Parent $destination
  New-Item -ItemType Directory -Force -Path $destinationParent | Out-Null
  Copy-Item -LiteralPath $screenshot.FullName -Destination $destination
}

if ($screenshots.Count -eq 0) {
  Write-Output "Nenhum PNG foi gerado; consulte o log e o resultado do Maestro." |
    Tee-Object -FilePath $logFile -Append
} else {
  Write-Output "Screenshots copiados: $($screenshots.Count) para $screenshotDirectory" |
    Tee-Object -FilePath $logFile -Append
}

Write-Output "Código de saída do Maestro: $testExitCode" | Tee-Object -FilePath $logFile -Append
exit $testExitCode
