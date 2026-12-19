param([Parameter(Mandatory)][string]$Repo)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $Repo).Path
$top = git -C $root rev-parse --show-toplevel
if ($LASTEXITCODE -ne 0 -or (Resolve-Path -LiteralPath $top).Path -ne $root) { throw 'Not the probe checkout root' }
$entries = @(Get-ChildItem -LiteralPath $root -Force | Where-Object Name -ne '.git')
if ($entries.Count -ne 1 -or $entries[0].Name -cne 'marker.txt' -or $entries[0].PSIsContainer -or ($entries[0].Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Unexpected checkout contents' }
$changes = @(git -C $root status --porcelain --untracked-files=all)
if ($LASTEXITCODE -ne 0 -or $changes.Count -ne 1 -or $changes[0] -cne '?? marker.txt') { throw 'Unexpected Git status' }
if ($entries[0].Length -ne 15 -or [BitConverter]::ToString([IO.File]::ReadAllBytes($entries[0].FullName)) -cne '54-49-52-49-4F-4E-5F-53-4D-4F-4B-45-5F-4F-4B') { throw 'Incorrect marker bytes' }
Write-Output 'Marker artifact verified (CLI outcome must be checked separately).'
