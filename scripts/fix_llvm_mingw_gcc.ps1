$libDir = "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\MartinStorsjo.LLVM-MinGW.UCRT_Microsoft.Winget.Source_8wekyb3d8bbwe\llvm-mingw-20261117-ucrt-x86_64\x86_64-w64-mingw32\lib"
$unwind = Join-Path $libDir "libunwind.a"
$gcc = Join-Path $libDir "libgcc.a"
$gcc_eh = Join-Path $libDir "libgcc_eh.a"

if (Test-Path $unwind) {
    Copy-Item $unwind $gcc -Force
    Copy-Item $unwind $gcc_eh -Force
    Write-Host "Created libgcc.a and libgcc_eh.a from libunwind.a"
} else {
    Write-Host "libunwind.a not found"
}
