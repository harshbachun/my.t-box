# my.t Dashboard: interactive browser mockup

This is a local design and navigation prototype of the proposed my.t interface.

**It has no TV connection.** It makes no ADB calls, contacts no device, loads no streams and uses no external services. Its only dependency is Node.js, which runs the small built-in static server.

## Run

From the top folder of this repo:

```bash
node Projects/mockup/serve.js
```

Then open **http://127.0.0.1:5178/**. The server listens on localhost only; stop it with Ctrl+C.

## Controls

| Key | On-screen remote | Action |
|---|---|---|
| ← ↑ → ↓ | D-pad | Move focus. In the player, ↑/↓ change channel. |
| Enter / Space | OK | Select. In the player, OK opens the Guide. |
| Esc / Backspace | Back | Go back. In the player, closes the Guide first. |
| H | Home | Back to the dashboard's main row (the preview shows the dashboard as the Home screen) |
| T | my.t | Opens the demo live-TV player from anywhere |

Mouse and touch: click any tile, button or remote key. Right-click is the same as holding OK (an app's menu, or Dashboard settings on the Settings pill). Clicking the player opens the Guide; clicking a Guide row tunes that channel.

## Behaviour

- **Navigation** is defined as an explicit neighbour table in `app.js` (`neighbours()`).
  - On the row, left and right stop at the edges.
  - UP from any card goes to Continue, then Settings (the network pill is to its left); DOWN goes back the same way to the last card. With no last app, Continue is hidden and skipped.
  - DOWN from a card opens the app drawer; UP from its top row returns to the last card.
  - Focus never wraps and never moves diagonally.
- **Back stack:** the page starts as if the dashboard had been opened from the original Home, so Back on the dashboard leads there. Returning from an app or Settings restores the previously focused item. Reopening the dashboard from Home starts on my.t, matching the Android build.
- **Continue button:** reopens the last app opened from the dashboard (`mytLastApp`). It always starts at the main row's left edge. Thickness, text size and gap are set in `:root` in `style.css` (`--cont-*`).
- **Settings:**
  - *Reduced motion* turns off focus scaling and transitions and uses a thicker ring.
  - *Clock format* switches between 24-hour and 12-hour.
  - *Navigation sound* turns all interface sounds on or off (default on).
  - Also: greeting name, stats line, wallpaper, frosted glass, tiles per row, main row order and App library. What each version added: my.t Dashboard app (private notes).
  - Choices are stored in this browser's localStorage only.
- **Sound palette:** every sound is the same synthesized glass instrument. Each is a short tap, a sine "glass body" and a faint inharmonic shimmer. Only the pitch (tone), decay (depth), glide and layering change:

  | Event | Sound |
  |---|---|
  | Focus moves (arrow, Guide row, channel change) | **Move**: the reference tick, ~2 kHz, ~22 ms |
  | Arrow held down (key repeat) | **Hold**: lighter, higher and shorter, so fast scrolling stays smooth |
  | OK / open / launch / my.t | **Select**: a soft, lower tap (~990 Hz, ~50 ms) |
  | Back | **Back**: a quiet, warm low tone (~650 Hz) whose pitch falls, with a soft sub-octave |
  | Home | **Home**: a warm, quick two-note rising chime (~495 → 740 Hz) with a sub-octave, the deepest sound |

  Select, Back and Home use the values tuned by ear with the sliders on 2026-11-05.
  | Arrow at an edge, or Back on the root Home | **Edge**: a dull, low knock with no shimmer; silent while a key is held |
  | Settings switch | **Switch on** steps up, **Switch off** steps down |

  - The sounds are synthesized live with the Web Audio API; no audio files are bundled.
  - They were tuned to a reference iPhone recording: a ~5 ms transient near 2 kHz. They are original sounds, not Apple's.
  - The *Sound palette* panel beside the remote previews each one, even when Navigation sound is off.
  - **Live tuning:** click a sound in the panel to select it, then use the sliders:
    - **Volume:** 0–200 %.
    - **Pitch:** ±12 semitones.
    - **Length:** 50–250 %. This also stretches the gap in two-note sounds.
  - Tuned sounds are marked ●. The settings apply immediately throughout the mockup and are saved in this browser's localStorage (`mytMockupSoundTune`).
  - *Copy values* copies the adjustments as JSON, which can then be applied to `SOUNDS`. *Reset this* and *Reset all* restore the defaults.
  - The base values live in `SOUNDS` in `app.js`.
  - Browsers allow sound only after the first key press or click on the page.
- **Demo player:** eight fictional channels with schedules generated from the current time, a now/next banner (hides after 6 s) and a Guide overlay.

## Design source

Values come from the Android dashboard source (`../dashboard/src`): colours, card size, corner radius, margins and type sizes, with dp × 2 for the 1920×1080 canvas. `assets/banner.png` and `assets/icon.png` are the dashboard's own generated images.

App cards are text-only stand-ins; no third-party logos are bundled. The overall layout follows the AFTER panel of the CleanYourTV reference (MIT); no CleanYourTV code is used.

## Limits

This prototype validates design and navigation only. It does **not** demonstrate:
- Android performance
- remote-control compatibility
- live-TV or DRM behaviour
- the cause of the earlier unexplained box restart

In fullscreen, browsers reserve Esc for leaving fullscreen, so use Backspace for Back there.
