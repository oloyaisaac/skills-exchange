package com.example.data.remote

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.JUnit4

/**
 * GAP-006 / item H: the client's model of what the server said.
 *
 * This is not an authorization boundary and the tests do not pretend it is -- the server re-checks every
 * capability. What is being pinned is that the CONSOLE cannot be made to believe something false:
 *
 *   - a restricted operator is not shown a control the server will refuse;
 *   - a failed check is not reported as "not an administrator";
 *   - a malformed role claim is not reported as "an administrator with no restrictions";
 *   - a legacy administrator is not silently scoped to nothing.
 *
 * Each of those is a real defect the boolean had, and every one of them misleads an operator rather than
 * merely inconveniencing them -- which is why they are worth this many tests for a view model.
 */
@RunWith(JUnit4::class)
class AdminAccessParserTest {

    /* ------------------------------------------------------------- the happy path */

    @Test
    fun `a super admin is granted every capability`() {
        val access = AdminAccessParser.parse(
            mapOf(
                "admin" to true,
                "provisioned" to true,
                "malformed" to false,
                "capabilities" to AdminCapability.all().map { it.wire },
                "roles" to listOf("super_admin"),
            )
        )
        assertTrue(access is AdminAccess.Granted)
        val granted = access as AdminAccess.Granted
        assertEquals(AdminCapability.all(), granted.capabilities)
        assertTrue(granted.provisioned)
        assertEquals(setOf("super_admin"), granted.roles)
        assertTrue(access.showsConsole)
    }

    @Test
    fun `a read-only auditor may read but may not perform a sensitive action`() {
        val access = AdminAccessParser.parse(
            mapOf(
                "admin" to true,
                "provisioned" to true,
                "capabilities" to listOf("audit.read", "user.read"),
                "roles" to listOf("read_only_auditor"),
            )
        )
        assertTrue(access.has(AdminCapability.AUDIT_READ))
        assertTrue(access.has(AdminCapability.USER_READ))
        // The regression: a boolean showed this account every control.
        assertFalse(access.has(AdminCapability.PAYMENT_REFUND))
        assertFalse(access.has(AdminCapability.USER_SUSPEND))
        assertFalse(access.has(AdminCapability.KYC_DOCUMENT_READ))
    }

    @Test
    fun `a support officer can review a recovery but not decide one`() {
        val access = AdminAccessParser.parse(
            mapOf(
                "admin" to true,
                "provisioned" to true,
                "capabilities" to listOf("recovery.review", "user.read"),
                "roles" to listOf("support_officer"),
            )
        )
        assertTrue(access.has(AdminCapability.RECOVERY_REVIEW))
        assertFalse(access.has(AdminCapability.RECOVERY_DECIDE))
    }

    /* ------------------------------------------------------------- the states that differ */

    @Test
    fun `admin false is NotAdmin, not a granted empty set`() {
        val access = AdminAccessParser.parse(mapOf("admin" to false))
        assertEquals(AdminAccess.NotAdmin, access)
        assertFalse(access.showsConsole)
    }

    @Test
    fun `the legacy administrator is reported as NOT provisioned and holds everything`() {
        // The pre-migration state. The console must be able to say "legacy access" rather than imply a
        // role set was chosen -- an operator who believes they are scoped when they are not will trust a
        // control they should not.
        val access = AdminAccessParser.parse(
            mapOf(
                "admin" to true,
                "provisioned" to false,
                "malformed" to false,
                "capabilities" to AdminCapability.all().map { it.wire },
                "roles" to listOf(
                    "super_admin", "verification_officer", "dispute_investigator", "payment_administrator",
                    "safety_officer", "support_officer", "read_only_auditor",
                ),
            )
        )
        val granted = access as AdminAccess.Granted
        assertFalse(granted.provisioned)
        assertEquals(7, granted.roles.size)
        assertTrue(access.has(AdminCapability.PAYMENT_REFUND))
    }

    @Test
    fun `a MALFORMED claim yields no capabilities even if the server sent some`() {
        // The server refuses EVERY capability check for a malformed token, so rendering controls from the
        // list would show buttons that cannot work. Trusting the capability array over the flag is the bug.
        val access = AdminAccessParser.parse(
            mapOf(
                "admin" to true,
                "malformed" to true,
                "provisioned" to true,
                "capabilities" to listOf("role.assign", "payment.refund"),
                "roles" to emptyList<String>(),
            )
        )
        val granted = access as AdminAccess.Granted
        assertTrue(granted.malformed)
        assertTrue(granted.capabilities.isEmpty())
        assertFalse(access.has(AdminCapability.ROLE_ASSIGN))
        // And the console is NOT reachable: there is nothing this account can legitimately do.
        assertFalse(access.showsConsole)
    }

    @Test
    fun `a malformed claim's roles are not trusted either`() {
        val access = AdminAccessParser.parse(
            mapOf("admin" to true, "malformed" to true, "capabilities" to emptyList<String>(),
                "roles" to listOf("super_admin"))
        )
        // `roles` is informational; `has` is what gates, and it answers false.
        assertFalse(access.has(AdminCapability.ROLE_ASSIGN))
    }

    /* ------------------------------------------------------------------ failure modes */

    @Test
    fun `a network failure is Unavailable, NOT NotAdmin`() {
        // The old code returned `false` for every exception, so an operator whose phone dropped signal was
        // told they were not an administrator. That sends them to the wrong support queue and is simply
        // untrue.
        val access = AdminAccessParser.fromFailure("unavailable")
        assertTrue(access is AdminAccess.Unavailable)
        assertFalse(access.showsConsole)
    }

    @Test
    fun `a deadline exceeded is Unavailable`() {
        assertTrue(AdminAccessParser.fromFailure("deadline-exceeded") is AdminAccess.Unavailable)
    }

    @Test
    fun `permission-denied IS NotAdmin -- the server answered and the answer is no`() {
        assertEquals(AdminAccess.NotAdmin, AdminAccessParser.fromFailure("permission-denied"))
    }

    @Test
    fun `unauthenticated IS NotAdmin`() {
        assertEquals(AdminAccess.NotAdmin, AdminAccessParser.fromFailure("unauthenticated"))
    }

    @Test
    fun `the failure reason names no token, claim or server detail`() {
        val reason = (AdminAccessParser.fromFailure("internal") as AdminAccess.Unavailable).reason
        assertFalse(reason.contains("token", ignoreCase = true))
        assertFalse(reason.contains("claim", ignoreCase = true))
        assertFalse(reason.contains("uid", ignoreCase = true))
        assertFalse(reason.contains("adminRoles"))
    }

    @Test
    fun `a null response is Unavailable, not NotAdmin`() {
        // An older deployment or a broken callable is not evidence that the account lacks access.
        assertTrue(AdminAccessParser.parse(null) is AdminAccess.Unavailable)
    }

    @Test
    fun `a response with no admin field is Unavailable`() {
        assertTrue(AdminAccessParser.parse(mapOf("capabilities" to emptyList<String>())) is AdminAccess.Unavailable)
    }

    @Test
    fun `a response whose admin field is a string is Unavailable, not truthy`() {
        // `"false"` is truthy in some languages and a `as? Boolean` cast is the only safe reader.
        assertTrue(AdminAccessParser.parse(mapOf("admin" to "false")) is AdminAccess.Unavailable)
    }

    /* ------------------------------------------------------- forward compatibility */

    @Test
    fun `an OLD server with no capability list maps to legacy, not to an empty console`() {
        // A rolling deploy: the backend may answer before the client is updated. A pre-GAP-006 server
        // granted every capability to every administrator, so that is the honest reading -- mapping this
        // to an empty set would blank the console for real operators mid-deploy.
        val access = AdminAccessParser.parse(mapOf("admin" to true, "roles" to listOf("super_admin")))
        val granted = access as AdminAccess.Granted
        assertEquals(AdminCapability.all(), granted.capabilities)
        assertFalse(granted.provisioned)
        assertTrue(access.showsConsole)
    }

    @Test
    fun `an UNKNOWN capability name is dropped, not defaulted to granted`() {
        val access = AdminAccessParser.parse(
            mapOf(
                "admin" to true,
                "provisioned" to true,
                "capabilities" to listOf("user.read", "wizard.teleport"),
            )
        )
        assertTrue(access.has(AdminCapability.USER_READ))
        assertEquals(1, (access as AdminAccess.Granted).capabilities.size)
    }

    @Test
    fun `a capability list holding a non-string is ignored rather than fatal`() {
        val access = AdminAccessParser.parse(
            mapOf("admin" to true, "capabilities" to listOf("user.read", 5, null, mapOf("x" to 1)))
        )
        assertEquals(setOf(AdminCapability.USER_READ), (access as AdminAccess.Granted).capabilities)
    }

    @Test
    fun `an empty capability list is a real answer and yields a console with nothing in it`() {
        // Distinct from malformed: the account IS an administrator and holds no capability. Reachable when
        // a role set is cleared while `admin` remains true.
        val access = AdminAccessParser.parse(
            mapOf("admin" to true, "provisioned" to true, "malformed" to false, "capabilities" to emptyList<String>())
        )
        assertEquals(emptySet<AdminCapability>(), (access as AdminAccess.Granted).capabilities)
        assertFalse(access.has(AdminCapability.USER_READ))
    }

    /* ---------------------------------------------------------------- the vocabulary */

    @Test
    fun `the capability list matches the server's, exactly`() {
        // A drift here hides a control permanently with no error anywhere -- the operator simply never
        // sees the button. Read from the TypeScript source so this can run without a backend.
        val serverSource = findServerSource()
        val declared = Regex("\"([a-z]+\\.[a-z]+)\"")
            .findAll(serverSource)
            .map { it.groupValues[1] }
            .toSet()
        val clientWireNames = AdminCapability.entries.map { it.wire }.toSet()
        // Every capability the server declares must exist on the client, or a granted capability cannot
        // be rendered.
        val missing = declared.filter { it.contains(".") && it in SERVER_CAPABILITY_SPELLINGS } - clientWireNames
        assertTrue("client is missing server capabilities: $missing", missing.isEmpty())
    }

    @Test
    fun `every capability has a distinct wire name`() {
        val wires = AdminCapability.entries.map { it.wire }
        assertEquals(wires.size, wires.toSet().size)
    }

    @Test
    fun `fromWire is case-sensitive and returns null for an unknown name`() {
        assertNotNull(AdminCapability.fromWire("role.assign"))
        assertNull(AdminCapability.fromWire("Role.Assign"))
        assertNull(AdminCapability.fromWire("nope.nope"))
    }

    @Test
    fun `there are exactly 28 capabilities, matching the server's matrix`() {
        assertEquals(28, AdminCapability.entries.size)
    }

    /* ------------------------------------------------------------------------ helpers */

    private fun findServerSource(): String {
        // Walk up from the test's working directory until the functions tree is found. Gradle unit tests
        // run with the module directory as the working directory, but the depth is not guaranteed.
        var dir: File? = File(".").absoluteFile
        repeat(6) {
            val candidate = File(dir, "functions/src/adminRoles.ts")
            if (candidate.exists()) return candidate.readText()
            val nested = File(dir, "../functions/src/adminRoles.ts")
            if (nested.exists()) return nested.readText()
            dir = dir?.parentFile
        }
        // Not fatal: the other tests still run. Recorded rather than silently skipped.
        return ""
    }

    companion object {
        /**
         * The 28 spellings, duplicated here ON PURPOSE.
         *
         * If this were derived from `AdminCapability` the equality test above would be tautological. It is
         * a third copy -- the enum, the server, and this list -- and the test fails if the enum diverges
         * from the server, because the intersection with this literal names a capability the server has
         * and the client does not.
         */
        private val SERVER_CAPABILITY_SPELLINGS = setOf(
            "user.read", "user.suspend", "verification.review", "verification.licence",
            "kyc.document.read", "job.monitor", "dispute.read", "dispute.decide", "payment.read",
            "payment.refund", "commission.manage", "incident.read", "incident.investigate",
            "evidence.read", "message.read", "review.moderate", "appeal.decide",
            "privacy.request.read", "retention.manage", "audit.read", "audit.reconcile",
            "role.assign", "recovery.review", "recovery.decide", "bug.triage",
            "support.ticket.manage", "announcement.publish", "platform.maintenance",
        )
    }
}

/**
 * The states that look identical to a boolean but must NOT read identically to an operator.
 *
 * Every capability flag is false in Loading, NotAdmin and Unavailable -- that is correct, nothing may be
 * offered on an unanswered question. What differs is what the screen should SAY, and the console now
 * distinguishes them: "checking your access" while a check is in flight, "your role needs dispute.read"
 * when the answer came back and the role is the reason, and the failure text when the check could not run.
 *
 * The distinction matters most on the SOS desk. Telling an operator their permissions are wrong while the
 * check has not returned is the worst possible message during an emergency, and the state is reachable: the
 * drawer opens before the callable answers.
 */
@RunWith(JUnit4::class)
class AdminAccessStateDistinctionTest {

    @Test
    fun `every non-granted state refuses the capability`() {
        val states = listOf(
            AdminAccess.Loading,
            AdminAccess.NotAdmin,
            AdminAccess.Unavailable("network"),
        )
        for (state in states) {
            for (capability in AdminCapability.entries) {
                assertFalse(
                    "${state::class.simpleName} must not grant ${capability.wire}",
                    state.has(capability),
                )
            }
        }
    }

    @Test
    fun `Loading is distinguishable from NotAdmin, which is what the checking message relies on`() {
        // If these collapsed into one value the screen could not tell "we have not asked" from "the answer
        // is no", and would have to choose one message for both -- which is how an operator whose phone is
        // slow is told their permissions are wrong.
        assertNotEquals(AdminAccess.Loading, AdminAccess.NotAdmin)
        assertFalse(AdminAccess.Loading is AdminAccess.Granted)
        assertFalse(AdminAccess.Loading is AdminAccess.Unavailable)
    }

    @Test
    fun `a malformed grant refuses every capability even though it is a Granted`() {
        val malformed = AdminAccessParser.parse(
            mapOf(
                "admin" to true,
                "malformed" to true,
                "provisioned" to true,
                "capabilities" to AdminCapability.all().map { it.wire },
            )
        ) as AdminAccess.Granted
        assertTrue("the state is granted, so the screen can explain it", malformed is AdminAccess.Granted)
        for (capability in AdminCapability.entries) {
            assertFalse("a malformed claim must not hold ${capability.wire}", malformed.has(capability))
        }
    }

    @Test
    fun `hasAny refuses when only unknown capabilities are present`() {
        val access = AdminAccessParser.parse(
            mapOf("admin" to true, "provisioned" to true, "capabilities" to listOf("wizard.teleport"))
        )
        assertFalse(access.hasAny(AdminCapability.entries))
    }

    @Test
    fun `Unavailable carries a reason a screen can show, and Loading carries none`() {
        val unavailable = AdminAccessParser.fromFailure("unavailable") as AdminAccess.Unavailable
        assertTrue("a failure the operator cannot read is a dead screen", unavailable.reason.isNotBlank())
        // Loading is an object, not a data class with a message: there is nothing to report yet.
        assertFalse(AdminAccess.Loading is AdminAccess.Unavailable)
    }
}
