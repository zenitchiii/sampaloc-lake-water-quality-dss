param(
  [Parameter(Mandatory=$true)][string]$Base,
  [Parameter(Mandatory=$true)][string]$Head,
  [Parameter(Mandatory=$true)][string]$Name
)
$ErrorActionPreference = "Stop"
$out = ".superpowers/sdd/landing-page-2026-11-30/review-$Name.diff"
$parts = @()
$parts += "# Review package: $Name"
$parts += "# Base: $Base"
$parts += "# Head: $Head"
$parts += ""
$parts += "## Commits"
$parts += (git log --oneline "$Base..$Head")
$parts += ""
$parts += "## Diff stat"
$parts += (git diff --stat "$Base..$Head")
$parts += ""
$parts += "## Full diff"
$parts += (git diff -U10 "$Base..$Head")
Set-Content -LiteralPath $out -Value ($parts -join "`n") -Encoding utf8
Write-Output $out
