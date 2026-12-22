# Builds the native dashboard, installs it on the EMULATOR (never the TV) and takes a 1920x1080 screenshot,
# to compare with the browser preview.
# Start the emulator first, in throw-away mode (nothing is saved to it):
#   emulator -avd Medium_Phone_API_37.0 -no-window -no-audio -read-only -port 5554
#   python Projects\native\make-standins.py
# Usage: powershell -File tools\native-shot.ps1 [-Keys "20 22"] [-Name main] [-NoBuild]
#   -Keys: Android key codes sent before the picture (19 up, 20 down, 21 left, 22 right, 23 OK, 4 back)
param([string]$Keys = '', [string]$Name = 'main', [switch]$NoBuild)
$root = Split-Path $PSScriptRoot
$adb  = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
$dev  = 'emulator-5554'                                  # fixed on purpose: this script must not reach the TV
$pkg  = 'mu.harsh.myt.mockup'
$out  = "$root\Projects\native\build-shots"

if ((& $adb -s $dev shell getprop sys.boot_completed) -ne '1') { "Emulator $dev isn't running"; exit 1 }
if (-not $NoBuild) {
  $log = powershell -NoProfile -File "$root\Projects\native\build.ps1"
  if ($LASTEXITCODE -or -not ($log -match '^Built ')) { $log; 'BUILD FAILED'; exit 1 }
  $log -match '^Built |^API check'
}
$apk = Get-ChildItem "$root\Projects\native\dist\myt-dashboard-*.apk" | Sort-Object LastWriteTime | Select-Object -Last 1
& $adb -s $dev shell 'wm size 1920x1080; wm density 320; wm user-rotation lock 0; setprop debug.wm.disable_deprecated_target_sdk_dialog 1'
& $adb -s $dev install -r $apk.FullName
if ($LASTEXITCODE) { exit 1 }
& $adb -s $dev shell "am force-stop $pkg; am start -W -n $pkg/.MainActivity | grep -E 'Status|TotalTime'; sleep 2"
if ($Keys) { foreach ($k in $Keys -split ' ') { & $adb -s $dev shell "input keyevent $k; sleep 0.5" } }
New-Item -ItemType Directory -Force $out | Out-Null
Start-Process $adb -ArgumentList "-s $dev exec-out screencap -p" -RedirectStandardOutput "$out\$Name.png" -NoNewWindow -Wait
& $adb -s $dev shell "dumpsys activity $pkg | grep MYT"
"Picture: $out\$Name.png  ($($apk.Name))"
