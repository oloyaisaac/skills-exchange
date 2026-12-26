package com.example.data.remote

/**
 * Server-gated operator destinations exposed by the navigation drawer.
 *
 * Each entry is tied to the read capability required by the callable that opens its queue. This mapping
 * controls presentation only; the callable remains the authorization boundary. Public destinations such as
 * the maintenance-status view, user announcements, safety reporting, and a user's own safety-appeal
 * submission are intentionally absent; the operator appeal queue is gated below.
 */
enum class AdminOperatorDrawerEntry(val requiredCapability: AdminCapability) {
    SMS_OPERATIONS(AdminCapability.AUDIT_READ),
    SOS_DESK(AdminCapability.INCIDENT_READ),
    INCAPACITY_DESK(AdminCapability.INCIDENT_READ),
    IMPERSONATION_DESK(AdminCapability.INCIDENT_READ),
    VERIFICATION_QUEUE(AdminCapability.VERIFICATION_REVIEW),
    LICENCE_QUEUE(AdminCapability.VERIFICATION_LICENCE),
    DISPUTE_ARBITRATION(AdminCapability.DISPUTE_READ),
    SAFETY_REPORTS(AdminCapability.INCIDENT_READ),
    ANNOUNCEMENT_COMPOSER(AdminCapability.ANNOUNCEMENT_PUBLISH),
    DATA_ACCESS_QUEUE(AdminCapability.PRIVACY_REQUEST_READ),
    SAFETY_APPEAL_QUEUE(AdminCapability.INCIDENT_INVESTIGATE),
    SUPPORT_TICKETS(AdminCapability.SUPPORT_TICKET_MANAGE),
}

/**
 * The entries this server-confirmed access state may show in the operator section.
 *
 * [AdminAccess.has] deliberately returns false while access is loading/unavailable, for non-admins, for
 * malformed claims, and when a capability is absent. The drawer never uses a host-supplied boolean as an
 * override or as a fallback grant.
 */
fun AdminAccess.visibleOperatorDrawerEntries(): Set<AdminOperatorDrawerEntry> =
    AdminOperatorDrawerEntry.entries.filterTo(linkedSetOf()) { has(it.requiredCapability) }
