# UI/UX audit evidence

Screenshots and `uiautomator` XML captured from the **physical** Samsung SM-A025F (Device B)
and the client device, organised by journey.

**Status: EMPTY.** No device is reachable from the agent environment.
`adb` is not installed and no Android device is attached, so no capture of any kind was made here.
Do not treat this directory's existence as evidence.

## Capture procedure (run on the Windows machine)

```powershell
adb shell screencap -p /sdcard/screen.png
adb pull /sdcard/screen.png docs/ui-ux-audit/client-journey/01-home.png

# protected screens: screencap fails by design; use the hierarchy instead
adb shell uiautomator dump /sdcard/ui.xml
adb pull /sdcard/ui.xml docs/ui-ux-audit/protected-screens/01-guarantor.xml
```

## Naming

`<journey>/<NN>-<screen>.png` and, for protected screens, `<NN>-<screen>.xml`.
Record the app version beside each capture; see FIRST_USER_READINESS_REPORT.md §11.
