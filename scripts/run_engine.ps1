$binDir = "C:\Users\rishy\AppData\Local\Microsoft\WinGet\Packages\MartinStorsjo.LLVM-MinGW.UCRT_Microsoft.Winget.Source_8wekyb3d8bbwe\llvm-mingw-20261117-ucrt-x86_64\bin"
$env:PATH = "$binDir;$env:USERPROFILE\.cargo\bin;$env:PATH"
$exe = "c:\Users\rishy\Documents\App\Velcine\services\media-engine\target\debug\media-engine.exe"
& $exe
