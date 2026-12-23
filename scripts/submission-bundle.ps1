# Package public evidence only. Never recurse into the project or archive a workspace.
param([Parameter(Mandatory=$true)][string]$Destination)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
$root = Split-Path $PSScriptRoot -Parent
$lines = & node (Join-Path $root 'src/reporting/export.ts')
if ($LASTEXITCODE -ne 0) { throw 'Public evidence export failed' }
$json = $lines -join "`n"
$view = $json | ConvertFrom-Json
if ($view.format -ne 1 -or $view.automaticMerge -ne $false) { throw 'Unexpected public evidence schema' }
$entries = [ordered]@{'evidence.json'=$json;'walkthrough.md'=[IO.File]::ReadAllText((Join-Path $root 'docs/SUBMISSION_WALKTHROUGH.md'))}
$path = [IO.Path]::GetFullPath($Destination)
if ([IO.Path]::GetExtension($path) -ne '.zip') { throw 'Destination must be a new .zip file' }
$stream = [IO.File]::Open($path,[IO.FileMode]::CreateNew,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
try {
    $zip = [IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create,$true)
    try { foreach ($name in $entries.Keys) {
        $writer = [IO.StreamWriter]::new($zip.CreateEntry($name).Open(),[Text.UTF8Encoding]::new($false))
        try { $writer.Write($entries[$name]) } finally { $writer.Dispose() }
    } } finally { $zip.Dispose() }
    $stream.Position = 0
    $check = [IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Read,$true)
    try {
        if ($check.Entries.Count -ne $entries.Count) { throw 'Unexpected archive member count' }
        foreach ($name in $entries.Keys) {
            $reader = [IO.StreamReader]::new($check.GetEntry($name).Open())
            try { if ($reader.ReadToEnd() -cne $entries[$name]) { throw 'Archive round-trip mismatch' } } finally { $reader.Dispose() }
        }
    } finally { $check.Dispose() }
} finally { $stream.Dispose() }
Write-Output "Verified public evidence bundle: $path (evidence.json, walkthrough.md)"
