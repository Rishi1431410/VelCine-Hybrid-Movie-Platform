# Locate LLVM-MinGW bin directory
$mingwDir = Get-ChildItem -Path "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Directory -Filter "MartinStorsjo*" | Select-Object -First 1
if ($mingwDir) {
    $binDir = Get-ChildItem -Path $mingwDir.FullName -Directory -Recurse -Filter "bin" | Select-Object -First 1
    if ($binDir) {
        Write-Host "Found MinGW bin at: $($binDir.FullName)"
        $env:PATH = "$($binDir.FullName);$env:USERPROFILE\.cargo\bin;$env:PATH"
    }
}

# Verify tools
& dlltool.exe --version | Select-Object -First 1
& gcc.exe --version | Select-Object -First 1
& cargo.exe --version

# Build media-engine
Set-Location "c:\Users\rishy\Documents\App\Velcine\services\media-engine"
cargo build
