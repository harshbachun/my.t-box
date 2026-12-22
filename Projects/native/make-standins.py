"""Makes and installs empty stand-in apps on the EMULATOR, so test-emulator.py and tools/native-shot.ps1 have
YouTube, Netflix, Apple TV, my.t, Google TV and twelve test apps to show and open. Never for the TV.

They only show their package name. APKs go to build-standins (made once; delete the folder to remake them).
Usage: python make-standins.py
"""
import os, shutil, subprocess, sys, zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

SERIAL = 'emulator-5554'                        # fixed on purpose: this must not reach the TV
HERE = Path(__file__).resolve().parent
OUT = HERE / 'build-standins'
SDK = Path(os.environ['LOCALAPPDATA']) / 'Android' / 'Sdk'
BT = SDK / 'build-tools' / '36.0.0'
JAR = SDK / 'platforms' / 'android-35' / 'android.jar'   # 36 is only visible to the Claude app here
JBR = Path(r'C:\Program Files\Android\Android Studio\jbr')
ADB = SDK / 'platform-tools' / 'adb.exe'
ENV = dict(os.environ, JAVA_HOME=str(JBR), PATH=str(JBR / 'bin') + os.pathsep + os.environ['PATH'])

APPS = [('com.google.android.youtube.tv', 'YouTube'), ('com.netflix.mediaclient', 'Netflix'),
        ('com.apple.atve.androidtv.appletv', 'Apple TV'), ('com.skyworth.iptv', 'my.t'),
        ('com.google.android.tvlauncher', 'Google TV')] + [('test.app%02d' % i, 'App %02d' % i) for i in range(1, 13)]

JAVA = '''package standin;
public class Main extends android.app.Activity {
    @Override protected void onCreate(android.os.Bundle b) {
        super.onCreate(b);
        android.widget.TextView t = new android.widget.TextView(this);
        t.setText(getPackageName()); t.setTextSize(30);
        setContentView(t);
    }
}'''


def sh(*args):
    r = subprocess.run([str(a) for a in args], capture_output=True, text=True, env=ENV)
    if r.returncode:
        raise SystemExit('%s failed:\n%s%s' % (args[0], r.stdout, r.stderr))
    return r.stdout


def manifest(pkg, label):
    launcher = '<category android:name="android.intent.category.LAUNCHER"/><category android:name="android.intent.category.LEANBACK_LAUNCHER"/>'
    extra = alias = ''
    if pkg == 'com.skyworth.iptv':
        extra = '<intent-filter><action android:name="com.skyworth.iptv"/><category android:name="android.intent.category.DEFAULT"/></intent-filter>'
    if pkg == 'com.google.android.tvlauncher':
        alias = '<activity-alias android:name="com.google.android.tvlauncher.MainActivity" android:targetActivity="standin.Main" android:exported="true"/>'
    return ('<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="%s" android:versionCode="1">'
            '<uses-sdk android:minSdkVersion="26" android:targetSdkVersion="34"/><application android:label="%s">'
            '<activity android:name="standin.Main" android:exported="true"><intent-filter><action android:name="android.intent.action.MAIN"/>%s</intent-filter>%s</activity>%s'
            '</application></manifest>' % (pkg, label, launcher, extra, alias))


def build(app):
    pkg, label = app
    apk, d = OUT / (pkg + '.apk'), OUT / 'tmp' / pkg
    if apk.exists():
        return apk
    d.mkdir(parents=True)
    (d / 'AndroidManifest.xml').write_text(manifest(pkg, label), encoding='utf-8')
    sh(BT / 'aapt2.exe', 'link', '-I', JAR, '--manifest', d / 'AndroidManifest.xml', '-o', d / 'a.apk')
    with zipfile.ZipFile(d / 'a.apk', 'a') as z:
        z.write(OUT / 'tmp' / 'classes.dex', 'classes.dex')
    sh(BT / 'zipalign.exe', '-f', '4', d / 'a.apk', d / 'b.apk')
    sh(BT / 'apksigner.bat', 'sign', '--ks', Path.home() / '.android' / 'debug.keystore', '--ks-pass', 'pass:android',
       '--ks-key-alias', 'androiddebugkey', '--out', d / 'c.apk', d / 'b.apk')
    (d / 'c.apk').replace(apk)
    return apk


if 'ranchu' not in sh(ADB, '-s', SERIAL, 'shell', 'getprop ro.hardware'):
    raise SystemExit('not an emulator')
if any(not (OUT / (p + '.apk')).exists() for p, _ in APPS):
    tmp = OUT / 'tmp'
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(parents=True)
    (tmp / 'Main.java').write_text(JAVA)
    sh(JBR / 'bin' / 'javac.exe', '--release', '11', '-cp', JAR, '-d', tmp, tmp / 'Main.java')
    sh(BT / 'd8.bat', '--min-api', '26', '--lib', JAR, '--output', tmp, tmp / 'standin' / 'Main.class')
with ThreadPoolExecutor(4) as pool:
    apks = list(pool.map(build, APPS))
shutil.rmtree(OUT / 'tmp', ignore_errors=True)
for a in apks:
    sh(ADB, '-s', SERIAL, 'install', '-r', a)
print(len(apks), 'stand-in apps on', SERIAL)
