# UI/UX Screenshot Audit - Skills Exchange

**Device:** Samsung SM-A025F, Android 12<br>
**Package:** com.aistudio.skillsexchange.nxptvq<br>
**Base Folder:** D:\skills exchange\UI_UX_AUDIT\

---

## REQUIRED FOLDERS CREATE (PowerShell):

```powershell
mkdir D:\skills exchange\UI_UX_AUDIT
mkdir D:\skills exchange\UI_UX_AUDIT\01_LAUNCH_AND_AUTH
mkdir D:\skills exchange\UI_UX_AUDIT\02_CLIENT_EXPERIENCE
mkdir D:\skills exchange\UI_UX_AUDIT\03_WORKER_EXPERIENCE
mkdir D:\skills exchange\UI_UX_AUDIT\04_JOB_WORKFLOWS
mkdir D:\skills exchange\UI_UX_AUDIT\05_PROFILE_AND_SETTINGS
mkdir D:\skills exchange\UI_UX_AUDIT\06_NOTIFICATIONS_AND_MESSAGES
mkdir D:\skills exchange\UI_UX_AUDIT\07_ADMIN_AND_VERIFICATION
mkdir D:\skills exchange\UI_UX_AUDIT\08_ERRORS_AND_EDGE_CASES
mkdir D:\skills exchange\UI_UX_AUDIT\09_SCREENSHOT_INDEX
```

---

## LAUNCH APP (ADB):

```powershell
adb devices -l
adb shell am start -n com.aistudio.skillsexchange.nxptvq/.MainScreen
```

---

## SCREENSHOT CAPTURE COMMANDS:

```powershell
# Capture on phone
adb shell screencap -p /sdcard/skills_exchange_screen.png

# Pull to laptop
adb pull /sdcard/skills_exchange_screen.png "D:\skills exchange\UI_UX_AUDIT\"

# Rename after pulling (examples):
rename 01_splash_screen.png
rename 02_welcome_screen.png
rename 03_login_screen.png
# etc.
```

---

## SCREENS TO CAPTURE (by folder):

**01_LAUNCH_AND_AUTH:** Splash, welcome, login, registration, Google sign-in, phone auth, OTP entry, auth errors

**02_CLIENT_EXPERIENCE:** Dashboard, home, search, categories, results, provider profiles, verification, job creation, quotes, booking, history, reviews

**03_WORKER_EXPERIENCE:** Dashboard, registration, profile, skill selection, experience/qualifications, availability, location, job requests, offers, quotes, active jobs, completion, earnings, reviews

**04_JOB_WORKFLOWS:** Creation, pending, matching, response, quote acceptance, agreement, arrival, PIN verification, work in progress, completion, payment, cancellation, dispute

**05_PROFILE_AND_SETTINGS:** Profile (client/worker), edit profile, account settings, privacy, notification settings, language, help/support, terms, privacy policy, logout

**06_NOTIFICATIONS_AND_MESSAGES:** Notifications list, chat interface, conversation, message input, empty chat, unread notifications

**07_ADMIN_AND_VERIFICATION:** Any admin/verification screens (note if not accessible)

**08_ERRORS_AND_EDGE_CASES:** Empty states, no results, network errors, loading, validation errors, permission requests, offline, disabled buttons, confirmation dialogs, error messages

---

## KEY REQUIREMENTS:

1. Screenshots from physical phone only (not emulator)
2. PNG format, original resolution preserved
3. Descriptive filenames (sequential numbering)
4. Full screen capture (status/navigation bars included)
5. Multiple shots for scrollable screens
6. Do NOT expose private data, passwords, OTPs
7. Do NOT modify app source or data
8. Capture in order: launch → client → worker → workflows → profile → notifications → errors

---

## INDEX & REPORT:

Create `09_SCREENSHOT_INDEX\SCREENSHOT_INDEX.md` with capture details for each image.

Create `UI_UX_AUDIT_REPORT.md` at root of `UI_UX_AUDIT/` with:
- Total screenshots captured
- Successfully captured screens
- Inaccessible screens (with reasons)
- Navigation problems
- Visual problems observed
- Confirmation screenshots from physical device

---

## SENSITIVE INFO PROTECTION:

- ❌ No passwords, OTPs, API keys, tokens
- ❌ No another user's private information
- ❌ No uploads to public/third-party sites
- ❌ No modification of production data
- ✅ All screenshots stay locally on laptop

---

**Ready to start capture. Launch app and begin with 01_LAUNCH_AND_AUTH screens.**