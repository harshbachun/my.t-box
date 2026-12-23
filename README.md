# my.t box

A home screen for the my.t Android TV box (HE2704, Android 8), and a phone remote for it. A personal project, not affiliated with Mauritius Telecom, Google, Netflix or Apple; their names and logos belong to them.

[![The dashboard's home screen](docs/home.jpg)](docs/home.jpg)

| Folder | What it is |
|---|---|
| `Projects/native/` | The dashboard for the TV, 3.6: plain Java, no WebView, no libraries, no internet permission |
| `Projects/mockup/` | The same dashboard as an interactive browser preview, where the design is worked out |
| `Projects/phone-remote/` | my.t Remote 1.1: an Android app and home-screen widget that press the box's keys over network ADB |
| `tools/native-shot.ps1` | Builds the dashboard, installs it on an emulator and takes a picture |

## Try the design

Needs Node.js. Then open http://127.0.0.1:5178/

```powershell
node Projects/mockup/serve.js
```

## Build

Windows, with Android Studio (its Java), Python, and SDK platforms 36 and 37 with build-tools 36.0.0. Each APK goes to the project's `dist/` folder, signed with your own Android debug key.

```powershell
powershell -File Projects\native\build.ps1
```

```powershell
powershell -File Projects\phone-remote\build.ps1
```

## Left out

- **App logos.** The cards for my.t, YouTube, Netflix and Apple TV show a letter instead. To use pictures, add `myt-card.png`, `youtube.png`, `netflix-card.png` and `appletv.png` to `Projects/native/assets/apps/` and `Projects/mockup/assets/apps/`.
- **The wallpaper photo.** `le-morne.jpg` here is a plain generated picture. Put your own photo in its place in `Projects/mockup/assets/backgrounds/`, then run `python Projects/native/make-wall.py`.
- **Built APKs.**

## Credits

- Layout inspired by [CleanYourTV](https://github.com/Gathin23/cleanyourtv) (MIT). No code was copied.
- Fonts: Outfit and JetBrains Mono, SIL Open Font License; the texts are next to the font files.
- Wallpaper photo in the screenshot: Le Morne by Xavier Coiffic on [Unsplash](https://unsplash.com/license).
- Icons: Material Symbols Rounded by Google, Apache License 2.0.
