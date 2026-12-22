# Builds dist\myt-dashboard-<version>.apk: the native dashboard.
# SDK command-line tools only (no Gradle, no libraries). Same steps and signing key as ..\tvapp\build.ps1.
$ErrorActionPreference = 'Continue'  # native tools write warnings to stderr; failures are caught via exit codes
$here  = $PSScriptRoot
$sdk   = "$env:LOCALAPPDATA\Android\Sdk"
$bt    = "$sdk\build-tools\36.0.0"
$jar   = "$sdk\platforms\android-36\android.jar"
$jdk   = "C:\Program Files\Android\Android Studio\jbr"
$env:JAVA_HOME = $jdk
$env:PATH = "$jdk\bin;$env:PATH"
$out   = Join-Path $here 'build'
$dist  = Join-Path $here 'dist'
$ver   = ([xml](Get-Content "$here\AndroidManifest.xml")).manifest.versionName

Remove-Item -Recurse -Force $out -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force "$out\classes", "$out\dex", "$out\gen", $dist | Out-Null

# 1. Sounds (make-sounds.py), only if missing
if (-not (Test-Path "$here\res\raw\snd_move.wav")) { python "$here\make-sounds.py" | Out-Null }

# 2. Resources + manifest (also writes R.java)
& "$bt\aapt2.exe" compile --dir "$here\res" -o "$out\res.zip"
if ($LASTEXITCODE) { throw 'aapt2 compile failed' }
& "$bt\aapt2.exe" link -I $jar --manifest "$here\AndroidManifest.xml" -o "$out\base.apk" "$out\res.zip" --java "$out\gen" --min-sdk-version 26 --target-sdk-version 26
if ($LASTEXITCODE) { throw 'aapt2 link failed' }

# 3. Java -> classes -> dex
$src = @(Get-ChildItem "$here\src", "$out\gen" -Recurse -Filter *.java | ForEach-Object FullName)
& "$jdk\bin\javac.exe" --release 11 -nowarn -Xlint:-options -encoding UTF-8 -cp $jar -d "$out\classes" @src
if ($LASTEXITCODE) { throw 'javac failed' }

# 4. Android 8 (API 26) check: fails if the code uses anything newer than the box has
python "$here\check-api.py" "$out\classes" "$sdk\platforms\android-37.0\data\api-versions.xml" "$jdk\bin\javap.exe"
if ($LASTEXITCODE) { throw 'uses an API the box does not have' }

$classes = @(Get-ChildItem "$out\classes" -Recurse -Filter *.class | ForEach-Object FullName)
& "$bt\d8.bat" --release --min-api 26 --lib $jar --output "$out\dex" @classes
if ($LASTEXITCODE) { throw 'd8 failed' }

# 5. Add classes.dex and assets (forward-slash names; aapt2 -A on Windows gets them wrong), align, sign
Copy-Item "$out\base.apk" "$out\unsigned.apk"
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [System.IO.Compression.ZipFile]::Open("$out\unsigned.apk", 'Update')
[void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, "$out\dex\classes.dex", 'classes.dex')
Get-ChildItem "$here\assets" -Recurse -File | Sort-Object FullName | ForEach-Object {
  [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, $_.FullName, $_.FullName.Substring($here.Length + 1).Replace('\', '/'))
}
$z.Dispose()
& "$bt\zipalign.exe" -p -f 4 "$out\unsigned.apk" "$out\aligned.apk"
if ($LASTEXITCODE) { throw 'zipalign failed' }
$apk = "$dist\myt-dashboard-$ver.apk"
# Signed with the local Android debug key (sideload only, never published).
& "$bt\apksigner.bat" sign --ks "$env:USERPROFILE\.android\debug.keystore" --ks-pass pass:android --ks-key-alias androiddebugkey --out $apk "$out\aligned.apk"
if ($LASTEXITCODE) { throw 'apksigner failed' }
& "$bt\apksigner.bat" verify --min-sdk-version 26 $apk
if ($LASTEXITCODE) { throw 'apksigner verify failed' }
Remove-Item "$apk.idsig" -ErrorAction SilentlyContinue
"Built $apk ($((Get-Item $apk).Length) bytes)"
