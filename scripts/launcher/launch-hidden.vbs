Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
launcherDir = fso.GetParentFolderName(WScript.ScriptFullName)
scriptsDir = fso.GetParentFolderName(launcherDir)
rootDir = fso.GetParentFolderName(scriptsDir)
cmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -STA -File """ & launcherDir & "\velcine-ui.ps1"" -RootDir """ & rootDir & """"
sh.Run cmd, 0, False
