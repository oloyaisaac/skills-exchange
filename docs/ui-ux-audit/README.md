# UI/UX audit evidence

Screenshots and `uiautomator` XML captured from the **physical** Samsung SM-A025F (Device B)
and the client device, organised by journey.

## What is here, and what it is worth

| Path | What it is | Evidence class |
|---|---|---|
| `reference-screenshots/01`–`05` | Five screenshots of the running app, supplied by the owner from Google Drive | **Physical device** — status-bar clock, battery, signal and gesture navigation are all present |
| `screenshot-index.md` | Per-screenshot record: Drive id, byte size, screen, flow step, what the user can do, observed defects, target state | — |
| `audit-observations.md` | `OBS-001`–`OBS-020`, each traceable to a screenshot or to source | — |

**These are the owner's captures, not captures made here.** No `adb`, no emulator and no attached
device exists in the agent environment, so nothing in this directory was produced by the agent. Five
screenshots is also not coverage: `screenshot-index.md` §3 lists what is missing (populated provider
listing, map, payments, verified worker dashboard, login, and a `uiautomator` dump for any screen).

Treat this directory as **a defect list with evidence**, not as a visual baseline for every screen.

## Capture procedure (run on the Windows machine)

```powershell
adb shell screencap -p /sdcard/screen.png
adb pull /sdcard/screen.png docs/ui-ux-audit/client-journey/01-home.png

# protected screens: screencap fails by design; use the hierarchy instead
adb shell uiautomator dump /sdcard/ui.xml
adb pull /sdcard/ui.xml docs/ui-ux-audit/protected-screens/01-guarantor.xml
```

`FLAG_SECURE` is enabled in release builds, so `screencap` returns a black frame on protected
screens. That is the security control working, and it must not be weakened to obtain a screenshot —
the `uiautomator` dump is the substitute, and it carries the bounds and content descriptions that a
JPEG cannot.

## Naming

`<journey>/<NN>-<screen>.png` and, for protected screens, `<NN>-<screen>.xml`.
Record the app version beside each capture. A screenshot with no version cannot be reproduced.

## Adding a capture

1. Put the file in the journey directory with the `<NN>-<screen>` name.
2. Add a row to `screenshot-index.md` with Drive id (or `local`), byte size, screen, flow step,
   what the user can do, observed defects, and the target state.
3. If it shows a defect not yet numbered, add an `OBS-0NN` entry to `audit-observations.md`
   first, then cite it.
4. State the app version. A screenshot with no version is not reproducible evidence.
