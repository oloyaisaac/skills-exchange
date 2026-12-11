package com.example.data.remote

/**
 * GAP-006 / item H: turn `getAdminAccess`'s response into [AdminAccess].
 *
 * Pure: no Firebase, no coroutines, no Android. Every branch is reachable from a JVM test, which matters
 * because this is where the console decides whether to render 26 controls and there is no Android
 * toolchain in the environment this was written in.
 *
 * The parser is DEFENSIVE in one direction only: an unrecognised or missing field cannot produce
 * [AdminAccess.Granted]. A malformed response is [AdminAccess.Unavailable], never "admin with no
 * capabilities" -- because "admin with no capabilities" is the legitimate shape of a malformed role claim,
 * and conflating the two would report a broken server as a working restricted operator.
 */
object AdminAccessParser {

    /** The reason shown when the call failed. Never includes a token, a claim, or a server detail. */
    private const val NETWORK_REASON = "Could not reach the server to check operator access."
    private const val SHAPE_REASON = "The server's operator-access response could not be understood."

    /**
     * Parse a successful callable response.
     *
     * Returns [AdminAccess.Unavailable] for anything that is not the documented shape. The documented
     * shape is: `admin` (Boolean, required), plus the GAP-006 additions. A response with `admin` but no
     * `capabilities` is treated as an OLD SERVER and mapped to legacy access rather than as an error --
     * a rolling deploy must not lock operators out of a console they can legitimately use, and the legacy
     * administrator genuinely does hold every capability.
     */
    fun parse(data: Any?): AdminAccess {
        val map = data as? Map<*, *> ?: return AdminAccess.Unavailable(SHAPE_REASON)

        val admin = map["admin"] as? Boolean ?: return AdminAccess.Unavailable(SHAPE_REASON)
        if (!admin) return AdminAccess.NotAdmin

        // GAP-006 additions. Absent means an older backend: the account is an administrator, and a
        // pre-GAP-006 server granted every capability to every administrator, so that is the honest
        // interpretation rather than an empty set that would hide every control.
        val hasCapabilityList = map.containsKey("capabilities")
        if (!hasCapabilityList) {
            return AdminAccess.Granted(
                capabilities = AdminCapability.all(),
                provisioned = false,
                malformed = false,
                roles = parseRoles(map["roles"]),
            )
        }

        val rawCapabilities = map["capabilities"] as? List<*> ?: return AdminAccess.Unavailable(SHAPE_REASON)
        val malformed = map["malformed"] as? Boolean ?: false
        val provisioned = map["provisioned"] as? Boolean ?: false

        // An UNKNOWN capability name is dropped, not fatal: see AdminCapability.fromWire. A build that
        // predates a new capability simply does not render its control.
        val capabilities = rawCapabilities
            .mapNotNull { (it as? String)?.let(AdminCapability::fromWire) }
            .toSet()

        // A malformed claim MUST report no capabilities even if the server sent some, because the server
        // refuses every check for such a token. Trusting the list would render controls that cannot work.
        if (malformed) {
            return AdminAccess.Granted(
                capabilities = emptySet(),
                provisioned = provisioned,
                malformed = true,
                roles = parseRoles(map["roles"]),
            )
        }

        return AdminAccess.Granted(
            capabilities = capabilities,
            provisioned = provisioned,
            malformed = false,
            roles = parseRoles(map["roles"]),
        )
    }

    /**
     * Map a thrown error to a user-facing state.
     *
     * `permission-denied` and `unauthenticated` mean the server answered and the answer is no -- the
     * account is not an operator, or its session is not valid. Anything else (a timeout, a network
     * failure, an internal error) is [AdminAccess.Unavailable], because reporting "you are not an
     * administrator" for a network blip is a lie that sends the operator to the wrong support queue.
     */
    fun fromFailure(code: String?): AdminAccess = when (code) {
        "permission-denied", "unauthenticated" -> AdminAccess.NotAdmin
        "unavailable", "deadline-exceeded", null -> AdminAccess.Unavailable(NETWORK_REASON)
        else -> AdminAccess.Unavailable(NETWORK_REASON)
    }

    private fun parseRoles(raw: Any?): Set<String> {
        val list = raw as? List<*> ?: return emptySet()
        return list.mapNotNull { it as? String }.toSet()
    }
}
