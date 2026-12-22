# my.t Dashboard 3.4 (native)

The dashboard as a real Android app: plain Java and Android's own views, no WebView, no libraries. Same package, look and behaviour as 2.2.5. Current state and versions: my.t Dashboard app (private notes). Why and how: Native dashboard plan (private notes).

## Build

```powershell
powershell -File Projects\native\build.ps1
```

Makes `dist\myt-dashboard-<version>.apk` (version from `AndroidManifest.xml`), signed with the same key as 2.x. `check-api.py` stops the build if the code uses anything newer than the box's Android 8 (API 26).

## Files (`src/mu/harsh/myt/mockup/`)

| File | What it does |
|---|---|
| `MainActivity` | Keys, Home rules, opening apps, the rescue to Google TV, the one-time import of 2.x settings |
| `Dash` | Every screen: focus, menu, Move, settings, library, idle dock, clock, stats |
| `Views`, `Ui`, `Art` | The parts on screen, sizes and text, cards drawn once to pictures |
| `Ctl` | The control center: glass tiles over a blurred picture of the home screen |
| `Tone` | The settings page's colours, taken from the wallpaper (Material 3) |
| `Wall` | Wallpaper and Frosted glass (a copy blurred once, not live: Android 8 can't) |
| `Apps`, `Prefs`, `Sounds` | App list and launch rules, saved settings, glass sounds |

- **Sounds:** `make-sounds.py` renders them to `res/raw/` from the preview's synth settings.
- **Wallpaper:** `make-wall.py` renders `res/drawable-nodpi/wall_morne.jpg` from `../mockup/assets/backgrounds/le-morne.jpg` and `wall-adjust.json` (the preview's *Copy values*). Needs numpy and ffmpeg.
- **Icons:** Material Symbols Rounded, Google, Apache License 2.0.
- **Fonts:** Outfit and JetBrains Mono, SIL Open Font License (texts in `assets/fonts/`).
- **Design changes** start in `../mockup/` (browser preview), then are copied here by hand.

## Test

`python test-emulator.py` presses real keys on an **emulator** and reads the app's state line. It clears the app's settings, so it refuses any other device. It needs stand-in apps (YouTube, Netflix, my.t, Google TV, `test.appNN`), made by `python make-standins.py`.

State line, read-only, works on the TV too: `adb shell dumpsys activity mu.harsh.myt.mockup`

