# Builds dist\myt-remote-<version>.apk for the phone. SDK command-line tools only, same toolchain as ..\tvapp\build.ps1.
# After changing key positions in Art.java, update and run make-res.py first.
$ErrorActionPreference = 'Continue'  # native tools write warnings to stderr; failures are caught via exit codes
$here = $PSScriptRoot
$sdk  = "$env:LOCALAPPDATA\Android\Sdk"
$bt   = "$sdk\build-tools\36.0.0"
$jar  = "$sdk\platforms\android-36\android.jar"
$jdk  = "C:\Program Files\Android\Android Studio\jbr"
$env:JAVA_HOME = $jdk
$env:PATH = "$jdk\bin;$env:PATH"
$ver  = ([xml](Get-Content "$here\AndroidManifest.xml")).manifest.versionName
$out  = Join-Path $here ("build\" + (Get-Date -Format 'yyyyMMdd-HHmmss'))   # a fresh folder each time
$dist = Join-Path $here 'dist'
New-Item -ItemType Directory -Force "$out\classes", "$out\dex", "$out\gen", $dist | Out-Null

& "$bt\aapt2.exe" compile --dir "$here\res" -o "$out\res.zip"
if ($LASTEXITCODE) { throw 'aapt2 compile failed' }
& "$bt\aapt2.exe" link -I $jar --manifest "$here\AndroidManifest.xml" --java "$out\gen" -o "$out\app.apk" "$out\res.zip" --min-sdk-version 26 --target-sdk-version 35
if ($LASTEXITCODE) { throw 'aapt2 link failed' }
$src = @(Get-ChildItem "$here\src", "$out\gen" -Recurse -Filter *.java | ForEach-Object FullName)
& "$jdk\bin\javac.exe" --release 11 -nowarn -encoding UTF-8 -cp $jar -d "$out\classes" @src
if ($LASTEXITCODE) { throw 'javac failed' }
$classes = @(Get-ChildItem "$out\classes" -Recurse -Filter *.class | ForEach-Object FullName)
& "$bt\d8.bat" --release --min-api 26 --lib $jar --output "$out\dex" @classes
if ($LASTEXITCODE) { throw 'd8 failed' }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [System.IO.Compression.ZipFile]::Open("$out\app.apk", 'Update')
[void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, "$out\dex\classes.dex", 'classes.dex')
$z.Dispose()
& "$bt\zipalign.exe" -p -f 4 "$out\app.apk" "$out\aligned.apk"
if ($LASTEXITCODE) { throw 'zipalign failed' }
$apk = "$dist\myt-remote-$ver.apk"
# Signed with the local Android debug key (sideload only, never published).
& "$bt\apksigner.bat" sign --v4-signing-enabled false --ks "$env:USERPROFILE\.android\debug.keystore" --ks-pass pass:android --ks-key-alias androiddebugkey --out $apk "$out\aligned.apk"
if ($LASTEXITCODE) { throw 'apksigner failed' }
"Built $apk ($((Get-Item $apk).Length) bytes)"
