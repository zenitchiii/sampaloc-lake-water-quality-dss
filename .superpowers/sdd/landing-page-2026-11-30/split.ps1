$ErrorActionPreference = "Stop"
$plan = "docs/superpowers/plans/2026-11-30-landing-page.md"
$out  = ".superpowers/sdd/landing-page-2026-11-30"
$lines = Get-Content -LiteralPath $plan
$heads = @()
for ($i = 0; $i -lt $lines.Count; $i++) {
  if ($lines[$i] -match '^### Task (\d+):') { $heads += [pscustomobject]@{ Num = [int]$Matches[1]; Line = $i } }
}
for ($h = 0; $h -lt $heads.Count; $h++) {
  $start = $heads[$h].Line
  $end = if ($h + 1 -lt $heads.Count) { $heads[$h + 1].Line } else { $lines.Count }
  $body = $lines[$start..($end - 1)] -join "`n"
  $n = $heads[$h].Num
  Set-Content -LiteralPath "$out/task-$n-brief.md" -Value "# Task $n brief`n`nSource: $plan`n`n$body" -Encoding utf8
}
Write-Output "Wrote $($heads.Count) briefs"
