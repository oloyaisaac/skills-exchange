# UI/UX Screenshot Audit Collection

## Purpose
Genuine screenshots captured from a physical Samsung SM-A025F device (Android 12) running Skills Exchange (com.aistudio.skillsexchange.nxptvq). Evidence collection for UI/UX design audit.

## Device Information
- **Device:** Samsung SM-A025F
- **Android Version:** 12 (API 31)
- **Application Package:** com.aistudio.skillsexchange.nxptvq
- **Capture Method:** ADB `screencap` from physical device

## Folder Organization

| Folder | Contents |
|--------|----------|
| `01-launch-and-auth/` | Splash, welcome, login, registration, Google sign-in, phone auth, OTP entry |
| `02-client-experience/` | Dashboard, home, search, skill categories, search results, provider listings, provider profile, job creation, job details, quotes, booking confirmation, job history, reviews |
| `03-worker-experience/` | Worker dashboard, registration, profile, skill selection, experience/qualifications, availability, location settings, job requests, incoming offers, quote submission, active jobs, job completion, earnings/payments, reviews |
| `04-job-workflows/` | Job creation, pending, provider matching, provider response, quote acceptance, job agreement, arrival confirmation, PIN verification, work in progress, completion, payment confirmation, cancellation, dispute/complaint |
| `05-profile-and-settings/` | Client profile, worker profile, edit profile, account settings, privacy settings, notification settings, language settings, help & support, terms & conditions, privacy policy, logout confirmation |
| `06-messaging-and-notifications/` | Notifications list, chat interface, conversation screen, message input, empty chat state, unread notification state |
| `07-verification/` | Worker verification screen, verification status, documents/qualifications screens (if accessible) |
| `08-errors-and-edge-cases/` | Empty states, no search results, network errors, loading indicators, validation errors, permission requests, offline states, disabled buttons, confirmation dialogs, error messages |

## Filename Convention
Use sequential numbering with descriptive names:
```
01-splash-screen.png
02-welcome-screen.png
03-login-screen.png
04-client-dashboard.png
05-client-search.png
06-provider-profile.png
07-job-creation.png
```

For scrollable screens, capture multiple sections:
```
provider-profile-01-top.png
provider-profile-02-middle.png
provider-profile-03-bottom.png
```

## Requirements
- PNG format
- Original device resolution preserved
- Genuine screenshots from physical phone (not emulator)
- No cropping or redesign
- Full screen including status and navigation bars
- No passwords, OTPs, API keys, or private user information
- Do not complete real authentication transactions

## Documentation Files
- `screenshot-index.md` - Index listing every screenshot with details
- `audit-observations.md` - Visible UI/UX issues documented
