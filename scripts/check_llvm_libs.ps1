$pkg = Get-ChildItem -Path "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Directory -Filter "MartinStorsjo*" | Select-Object -First 1
$libDirs = Get-ChildItem -Path $pkg.FullName -Directory -Recurse -Filter "lib"
foreach ($ld in $libDirs) {
    Write-Host "Directory: $($ld.FullName)"
    Get-ChildItem -Path $ld.FullName -Filter "*.a" | Select-Object -First 10 Name
}
