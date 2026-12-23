param([switch]$Omega, [switch]$TirionMarker, [switch]$TogglyS8786, [switch]$Nemotron, [switch]$NemotronInit, [switch]$Guardian)
if (@($Omega, $TirionMarker, $TogglyS8786, $Nemotron, $NemotronInit, $Guardian).Where({ $_.IsPresent }).Count -gt 1) { throw 'Select just one fixture mode.' }
$ErrorActionPreference = 'Stop'
# Windows PowerShell 5.1 supplies the .NET Framework C# compiler via Add-Type.
$dir = Join-Path ([IO.Path]::GetTempPath()) ('nightwatch-fencing-' + [Guid]::NewGuid())
[void][IO.Directory]::CreateDirectory($dir)
try {
    $exe = Join-Path $dir 'fixture.exe'
    Add-Type -Path (Join-Path $PSScriptRoot 'WindowsJobFixture.cs') -OutputAssembly $exe -OutputType ConsoleApplication
    if ($Omega -or $TirionMarker -or $TogglyS8786 -or $Nemotron -or $NemotronInit -or $Guardian) {
        if (Test-Path Env:NODE_OPTIONS) { throw 'Node fixtures require NODE_OPTIONS to be unset; they will not override ambient Node settings.' }
        $node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
        $mode = if ($Guardian) { 'toggly-guardian' } elseif ($NemotronInit) { 'toggly-nemotron-init' } elseif ($Nemotron) { 'toggly-nemotron' } elseif ($TogglyS8786) { 'toggly-s8786' } elseif ($TirionMarker) { 'tirion-marker' } else { 'omega' }
        & $exe $mode $node $PSScriptRoot
    } else {
        & $exe
    }
    if ($LASTEXITCODE -ne 0) { throw "Windows fencing fixture exited $LASTEXITCODE" }
} finally {
    Remove-Item -LiteralPath $dir -Recurse -Force
}
