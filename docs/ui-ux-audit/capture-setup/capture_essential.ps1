# Essential Screenshot Capture Commands
# Run each section in PowerShell at D:\skills exchange

# ==========================================
# VERIFICATION
# ==========================================
Write-Host "1. Verify device: adb devices -l"
Write-Host "2. Verify app: adb shell pm list packages com.aistudio.skillsexchange.nxptvq"
Write-Host "3. Launch app: adb shell am start -n com.aistudio.skillsexchange.nxptvq/.MainScreen"
Write-Host ""

# ==========================================
# SCREENSHOT CAPTURE PATTERN
# ==========================================
Write-Host "PATTERN for each screenshot:" -ForegroundColor Cyan
Write-Host "  adb shell screencap -p /sdcard/skills_exchange_XXX.png"
Write-Host "  adb pull /sdcard/skills_exchange_XXX.png ""d:\skills exchange\UI_UX_AUDIT\folder_name\""
Write-Host "  Rename to descriptive filename (01_splash_screen.png, etc.)"
Write-Host ""

# ==========================================
# 01_LAUNCH_AND_AUTH (first capture)
# ==========================================
Write-Host "=== TRY THIS FIRST ===" -ForegroundColor Green
Write-Host "Launch app and capture splash screen:" -ForegroundColor White
Write-Host "  adb shell screencap -p /sdcard/skills_exchange_01_splash.png"
Write-Host "  adb pull /sdcard/skills_exchange_01_splash.png ""d:\skills exchange\UI_UX_AUDIT\01_LAUNCH_AND_AUTH\""
Write-Host "Then rename to: 01_splash_screen.png"
Write-Host ""

Write-Host "Capture welcome screen:" -ForegroundColor White
Write-Host "  adb shell screencap -p /sdcard/skills_exchange_02_welcome.png"
Write-Host "  adb pull /sdcard/skills_exchange_02_welcome.png ""d:\skills exchange\UI_UX_AUDIT\01_LAUNCH_AND_AUTH\""
Write-Host "Then rename to: 02_welcome_screen.png"
Write-Host ""

Write-Host "Capture login screen:" -ForegroundColor White
Write-Host "  adb shell screencap -p /sdcard/skills_exchange_03_login.png"
Write-Host "  adb pull /sdcard/skills_exchange_03_login.png ""d:\skills exchange\UI_UX_AUDIT\01_LAUNCH_AND_AUTH\""
Write-Host "Then rename to: 03_login_screen.png"
Write-Host ""

Write-Host "Capture registration screen:" -ForegroundColor White
Write-Host "  adb shell screencap -p /sdcard/skills_exchange_04_registration.png"
Write-Host "  adb pull /sdcard/skills_exchange_04_registration.png ""d:\skills exchange\UI_UX_AUDIT\01_LAUNCH_AND_AUTH\""
Write-Host "Then rename to: 04_registration_screen.png"
Write-Host ""

Write-Host "=== STOP at OTP entry - do not complete real authentication ===" -ForegroundColor Red, BackgroundColor White
Write-Host "Capture OTP screen (do not enter real OTP):" -ForegroundColor White
Write-Host "  adb shell screencap -p /sdcard/skills_exchange_07_otp.png"
Write-Host "  adb pull /sdcard/skills_exchange_07_otp.png ""d:\skills exchange\UI_UX_AUDIT\01_LAUNCH_AND_AUTH\""
Write-Host "Then rename to: 07_otp_entry.png"
Write-Host "=== THEN STOP authentication capture ===" -ForegroundColor Red
Write-Host ""

# ==========================================
# IMPORTANT NOTES
# ==========================================
Write-Host "KEY COMMANDS SUMMARY:" -ForegroundColor Cyan, BackgroundColor Black
Write-Host "  adb devices -l           # Verify device"
Write-Host "  adb shell am start ...   # Launch app"
Write-Host "  adb shell screencap ...  # Capture screen to /sdcard/"
Write-Host "  adb pull ...             # Pull to laptop"
Write-Host "  adb shell input keyevent 4  # Back button"
Write-Host "  adb shell input keyevent 3  # Home button"
Write-Host ""

Write-Host "FOLDER STRUCTURE:" -ForegroundColor Cyan, BackgroundColor Black
Write-Host "  D:\skills exchange\UI_UX_AUDIT\01_LAUNCH_AND_AUTH\"
Write-Host "  D:\skills exchange\UI_UX_AUDIT\02_CLIENT_EXPERIENCE\"
Write-Host "  D:\skills exchange\UI_UX_AUDIT\03_WORKER_EXPERIENCE\"
Write-Host "  D:\skills exchange\UI_UX_AUDIT\04_JOB_WORKFLOWS\"
Write-Host "  D:\skills exchange\UI_UX_AUDIT\05_PROFILE_AND_SETTINGS\"
Write-Host "  D:\skills exchange\UI_UX_AUDIT\06_NOTIFICATIONS_AND_MESSAGES\"
Write-Host "  D:\skills exchange\UI_UX_AUDIT\07_ADMIN_AND_VERIFICATION\"
Write-Host "  D:\skills exchange\UI_UX_AUDIT\08_ERRORS_AND_EDGE_CASES\"
Write-Host "  D:\skills exchange\UI_UX_AUDIT\09_SCREENSHOT_INDEX\"
Write-Host ""

Write-Host "INDEX FILE:" -ForegroundColor Cyan, BackgroundColor Black
Write-Host "  Create: D:\skills exchange\UI_UX_AUDIT\09_SCREENSHOT_INDEX\SCREENSHOT_INDEX.md"
Write-Host "Track: filename, screen name, role, path, status, notes"
Write-Host ""

Write-Host "REPORT FILE:" -ForegroundColor Cyan, BackgroundColor Black
Write-Host "  Create: D:\skills exchange\UI_UX_AUDIT\UI_UX_AUDIT_REPORT.md"
Write-Host "Include: total counts, captured screens, inaccessible, problems, confirmation"
Write-Host ""

Write-Host "SENSITIVE INFO PROTECTION:" -ForegroundColor Red, BackgroundColor White
Write-Host "  ❌ No passwords, OTPs, API keys, tokens in screenshots"
Write-Host "  ❌ No another user's private information"
Write-Host "  ❌ No uploads to public/third-party sites"
Write-Host "  ✅ All screenshots stay locally on laptop"
Write-Host ""

Write-Host "=== READY TO CAPTURE ===" -ForegroundColor Green, BackgroundColor Black
Write-Host "Run PowerShell at D:\skills exchange and start with the commands above"
Write-Host "First: verify device, launch app, capture 01_splash_screen.png"