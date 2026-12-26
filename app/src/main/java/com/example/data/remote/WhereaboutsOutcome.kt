package com.example.data.remote

/**
 * PHASE 2 / §9: what the server is willing to say about a worker's position.
 *
 * The server decides, and this type carries the decision rather than a position that a caller might
 * render anyway. [latitude]/[longitude] are null in every case but the authorised one, so a screen
 * that ignores [showsExact] still has nothing to plot -- the privacy boundary is here, not in a UI
 * conditional that somebody can forget.
 *
 * [text] is always present and always safe to show: it is the sentence §9 requires when exact data is
 * not available ("Approximate area only until the visit is confirmed", "Last updated 42 minutes ago").
 */
data class Whereabouts(
    val text: String,
    val showsExact: Boolean,
    val latitude: Double?,
    val longitude: Double?,
)
