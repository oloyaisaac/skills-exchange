package com.example.data.remote

/**
 * GAP-006 / item H: what an administrator may DO, as reported by the server.
 *
 * The console used a single boolean. `isAdminUnlocked` was true for a `support_officer` and for a
 * `super_admin` alike, so all 27 admin controls were rendered to both. A restricted operator could press
 * buttons the server would refuse -- and worse, the UI implied a power they did not have, which is how an
 * operator comes to believe an approval went through when it did not.
 *
 * This is the CLIENT's model of the server's answer. It is not an authorization boundary and must never be
 * treated as one: every callable re-checks the capability server-side, and `getAdminAccess` computes this
 * list with the same table `requireCapability` consults. What the client does with it is decide what to
 * *show*, which is a usability concern, not a security one.
 *
 * The capability names are the server's, verbatim. A test asserts the two lists agree, because a typo here
 * would hide a control permanently with no error anywhere -- the operator would simply never see the
 * button.
 */
enum class AdminCapability(val wire: String) {
    USER_READ("user.read"),
    USER_SUSPEND("user.suspend"),
    VERIFICATION_REVIEW("verification.review"),
    VERIFICATION_LICENCE("verification.licence"),
    KYC_DOCUMENT_READ("kyc.document.read"),
    JOB_MONITOR("job.monitor"),
    DISPUTE_READ("dispute.read"),
    DISPUTE_DECIDE("dispute.decide"),
    PAYMENT_READ("payment.read"),
    PAYMENT_REFUND("payment.refund"),
    COMMISSION_MANAGE("commission.manage"),
    INCIDENT_READ("incident.read"),
    INCIDENT_INVESTIGATE("incident.investigate"),
    EVIDENCE_READ("evidence.read"),
    MESSAGE_READ("message.read"),
    REVIEW_MODERATE("review.moderate"),
    APPEAL_DECIDE("appeal.decide"),
    PRIVACY_REQUEST_READ("privacy.request.read"),
    RETENTION_MANAGE("retention.manage"),
    AUDIT_READ("audit.read"),
    AUDIT_RECONCILE("audit.reconcile"),
    ROLE_ASSIGN("role.assign"),
    RECOVERY_REVIEW("recovery.review"),
    RECOVERY_DECIDE("recovery.decide"),
    BUG_TRIAGE("bug.triage"),
    SUPPORT_TICKET_MANAGE("support.ticket.manage"),
    ANNOUNCEMENT_PUBLISH("announcement.publish"),
    PLATFORM_MAINTENANCE("platform.maintenance");

    companion object {
        private val byWire = entries.associateBy { it.wire }

        /**
         * Resolve a wire name, or null.
         *
         * An UNKNOWN name is dropped rather than defaulted, and that is the safe direction on the client:
         * a capability this build has never heard of is one whose control this build does not render, so
         * dropping it hides a button that may not exist. Defaulting it to "granted" would show a control
         * whose callable this build may not even know how to call.
         */
        fun fromWire(wire: String): AdminCapability? = byWire[wire]

        /** The full set, for the legacy-administrator state and for tests. */
        fun all(): Set<AdminCapability> = entries.toSet()
    }
}

/**
 * The administrator's access, as the server reported it.
 *
 * Modelled as a sealed hierarchy rather than a boolean plus flags, because the states are genuinely
 * different and each needs different UI:
 *
 *  - [NotAdmin]        the ordinary case. No console.
 *  - [Loading]         the server has not answered yet. The console must NOT be shown: rendering it on a
 *                      stale local guess is how a restricted operator sees controls that then fail.
 *  - [Unavailable]     the check could not be completed (offline, timeout, unknown error). Distinct from
 *                      [NotAdmin] because "we could not ask" must not be reported as "you are not one".
 *  - [Granted]         the server answered. Carries the capability set, whether the account is on legacy
 *                      access, and whether its role claim was malformed.
 */
sealed interface AdminAccess {
    data object NotAdmin : AdminAccess
    data object Loading : AdminAccess

    /** The check failed. [reason] is safe to show; it never contains a token, a claim or a server detail. */
    data class Unavailable(val reason: String) : AdminAccess

    data class Granted(
        val capabilities: Set<AdminCapability>,
        /**
         * False means the account holds no `adminRoles` claim and the server is resolving it to all seven
         * roles -- the pre-migration state. The console states this rather than implying a role set was
         * deliberately chosen, because an operator who believes they are scoped when they are not will
         * trust a control they should not.
         */
        val provisioned: Boolean,
        /**
         * True when the `adminRoles` claim is present but unusable. The server refuses EVERY capability
         * check for such a token, so [capabilities] is empty and the console shows an error instead of a
         * grid of buttons that each fail in turn.
         */
        val malformed: Boolean,
        val roles: Set<String>,
    ) : AdminAccess
    // NOTE: `has`/`hasAny` are extensions on `AdminAccess` below, not members of `Granted`, so every state
    // answers them. A member would force each call site to narrow first, and the narrowing is exactly what
    // gets forgotten -- `(access as? Granted)?.has(x)` is null, not false, and `null != false` in a `when`.

    /** Whether the console should be reachable at all. Only [Granted] qualifies. */
    val showsConsole: Boolean get() = this is Granted && !(this as Granted).malformed

    /** The capability set for rendering, or empty for every non-granted state. */
    val capabilitySet: Set<AdminCapability>
        get() = (this as? Granted)?.capabilities ?: emptySet()
}

/**
 * Whether this access state permits [capability].
 *
 * An extension rather than a method on the interface so `adminAccess.has(X)` reads the same at every call
 * site regardless of the state. `Loading`, `Unavailable` and `NotAdmin` all answer false -- the drawer must
 * not assert a capability before the server has spoken, and a failed check is not a grant.
 */
fun AdminAccess.has(capability: AdminCapability): Boolean =
    this is AdminAccess.Granted && !malformed && capabilities.contains(capability)

/** Whether any of [capabilities] is held. False for every non-granted state, as above. */
fun AdminAccess.hasAny(capabilities: Collection<AdminCapability>): Boolean =
    this is AdminAccess.Granted && !malformed && capabilities.any { this.capabilities.contains(it) }
