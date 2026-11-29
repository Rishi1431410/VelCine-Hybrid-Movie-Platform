$sfx = "$env:TEMP\w64devkit.exe"
$dest = "C:\w64devkit"
if (-not (Test-Path $dest)) {
    New-Item -ItemType Directory -Path $dest -Force | Out-Null
}
Write-Host "Extracting $sfx to $dest..."
# In 7z SFX, -o specifies the directory directly attached to -o
$proc = Start-Process -FilePath $sfx -ArgumentList "-oC:\w64devkit", "-y" -Wait -PassThru -NoNewWindow
Write-Host "Exit Code: $($proc.ExitCode)"
Get-ChildItem "C:\w64devkit"
