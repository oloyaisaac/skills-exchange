package com.example.util

// Requirement 50: this file used to hold TWO general-purpose export paths, and both are gone.
//
//   1. `generateBackupJson` serialised the device's local tables (providers, jobs) into JSON.
//   2. `exportAndShareBackup` put that JSON on the share sheet as text; `exportAndShareFile` wrote the
//      server-built export to a cache file and shared it through a FileProvider.
//
// The brief removes general-purpose user data export from ordinary navigation, and it says plainly not
// to hide a button while leaving an unrestricted endpoint behind. Both of those functions WERE the
// endpoint: anything that could still call them could still mint a file. So they are deleted rather than
// left dormant, and the server callable they fed (`exportMyData`) no longer answers a bare session
// either -- it requires a VERIFIED access request (`functions/src/dataAccessRequest.ts`).
//
// What replaces them, and what does NOT:
//
//   - replaced: asking for a copy, through `requestDataAccess`. An officer confirms identity by a named
//     method, the request carries a 30-day deadline the person can see, and producing the copy marks it
//     DELIVERED so a second silent copy is impossible.
//   - NOT removed: account deletion, consent withdrawal, correction requests, and the privacy policy that
//     explains all of it. Those are statutory rights and they stay in the app.
//
// Nothing in this file remains. It is kept (rather than deleted) as an explicitly empty module so that a
// future "let's just add a backup button" change has to delete a file with this header in it, which is a
// more deliberate act than adding one more function to a helper that already looks like it belongs.

/**
 * Marker for the removed export surface.
 *
 * `@Deprecated` with `level = ERROR` so that any code which still tries to use the old entry point fails
 * to compile rather than being quietly restored by someone reading an old branch.
 */
@Deprecated(
    message = "General-purpose user data export was removed for privacy reasons (Requirement 50). " +
        "Use the governed access request: viewModel.requestDataAccess().",
    level = DeprecationLevel.ERROR
)
object RemovedDataExport {
    const val REMOVED_ON = "2026-11-24"
    const val REPLACEMENT = "requestDataAccess"
}
