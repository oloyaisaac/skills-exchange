import com.example.data.remote.CallableContracts as C
import com.example.data.remote.CallableContractException

var pass = 0; var fail = 0
fun check(name: String, condition: Boolean) {
    if (condition) { pass++; println("  ok   $name") } else { fail++; println("  FAIL $name") }
}
fun throws(name: String, block: () -> Unit): Boolean =
    try { block(); false } catch (e: CallableContractException) { true }
        catch (e: Throwable) { println("    (wrong exception type: ${e::class.simpleName})"); false }

fun main() {
    println("CallableContracts — Area A (incapacity)")
    // The server requires both; omitting the note must be refused BEFORE the round trip.
    check("reportWorkerIncapacity needs jobId+note",
        throws("x") { C.payload("reportWorkerIncapacity", "jobId" to "j1") })
    check("reportWorkerIncapacity accepts both",
        C.payload("reportWorkerIncapacity", "jobId" to "j1", "note" to "fell") ==
            mapOf("jobId" to "j1", "note" to "fell"))
    // reporterRole is server-derived: sending it must be refused, not silently dropped.
    check("client cannot name its own role",
        throws("x") { C.payload("reportWorkerIncapacity", "jobId" to "j1", "note" to "fell", "reporterRole" to "WORKER") })
    check("withdrawIncapacityReport needs reportId",
        throws("x") { C.payload("withdrawIncapacityReport") })
    check("withdrawIncapacityReport accepts reportId",
        C.payload("withdrawIncapacityReport", "reportId" to "r1") == mapOf("reportId" to "r1"))
    check("getIncapacityQueue takes no limit",
        throws("x") { C.payload("getIncapacityQueue", "limit" to 50L) })
    check("getIncapacityQueue accepts status",
        C.payload("getIncapacityQueue", "status" to "OPEN") == mapOf("status" to "OPEN"))
    check("getIncapacityQueue accepts nothing",
        C.payload("getIncapacityQueue").isEmpty())
    // A null is dropped rather than sent as a null, so an optional field can be left out by passing null.
    check("null optional field is dropped, not sent",
        C.payload("getIncapacityQueue", "status" to null).isEmpty())

    println("CallableContracts — Area B (impersonation)")
    check("getSupportContact takes no arguments",
        C.payload("getSupportContact").isEmpty())
    check("getSupportContact refuses arguments",
        throws("x") { C.payload("getSupportContact", "expected" to "+256700000001") })
    // The check must take ONLY what the user typed: the client cannot supply the comparison value.
    check("checkSupportNumber needs claimedNumber",
        throws("x") { C.payload("checkSupportNumber") })
    check("checkSupportNumber accepts claimedNumber",
        C.payload("checkSupportNumber", "claimedNumber" to "0700000001") ==
            mapOf("claimedNumber" to "0700000001"))
    check("checkSupportNumber refuses a client-supplied expectation",
        throws("x") { C.payload("checkSupportNumber", "claimedNumber" to "0700000001", "configuredNumber" to "+256700000001") })
    check("checkSupportNumber rejects a non-string number",
        throws("x") { C.payload("checkSupportNumber", "claimedNumber" to 700000001L) })
    check("reportSupportImpersonation accepts no fields",
        C.payload("reportSupportImpersonation").isEmpty())
    check("reportSupportImpersonation accepts flags as BOOLEAN",
        C.payload("reportSupportImpersonation", "lostMoney" to true, "sharedPin" to false) ==
            mapOf("lostMoney" to true, "sharedPin" to false))
    // A string where a flag is expected is the defect this catches: "true" is truthy but is not a Boolean.
    check("reportSupportImpersonation rejects a string flag",
        throws("x") { C.payload("reportSupportImpersonation", "lostMoney" to "true") })
    check("reportSupportImpersonation accepts attackerContact+note",
        C.payload("reportSupportImpersonation", "attackerContact" to "+256780000000", "note" to "asked for PIN") ==
            mapOf("attackerContact" to "+256780000000", "note" to "asked for PIN"))
    // The admin disputes queue. The server REQUIRES purposeRef and records a DENIED sensitive read when
    // it is absent; the contract omitted the field entirely, so payload() dropped the reason and the
    // server refused EVERY call -- the screen was permanently empty in the shipped app.
    check("getDisputesQueue requires a stated purpose",
        throws("x") { C.payload("getDisputesQueue", "status" to "OPEN") })
    check("getDisputesQueue accepts purposeRef+status",
        C.payload("getDisputesQueue", "purposeRef" to "ticket_1", "status" to "OPEN") ==
            mapOf("purposeRef" to "ticket_1", "status" to "OPEN"))
    check("getDisputesQueue accepts purposeRef alone",
        C.payload("getDisputesQueue", "purposeRef" to "ticket_1") == mapOf("purposeRef" to "ticket_1"))
    check("getDisputesQueue drops a null status but keeps the purpose",
        C.payload("getDisputesQueue", "purposeRef" to "ticket_1", "status" to null) ==
            mapOf("purposeRef" to "ticket_1"))

    check("getImpersonationQueue accepts status",
        C.payload("getImpersonationQueue", "status" to "OPEN") == mapOf("status" to "OPEN"))

    println("CallableContracts — worker activation (audit reason)")
    // The reason is REQUIRED: the server refuses the decision otherwise and writes nothing, because the
    // audit row exists to answer why a person's income was switched off or back on. The contract omitted
    // the field entirely, so payload() dropped it and every row recorded no reason at all.
    check("setWorkerActivationStatus requires a reason",
        throws("x") { C.payload("setWorkerActivationStatus", "userId" to "u1", "activate" to true) })
    check("setWorkerActivationStatus requires activate as BOOLEAN",
        throws("x") { C.payload("setWorkerActivationStatus", "userId" to "u1", "activate" to "yes", "reason" to "safety hold") })
    check("setWorkerActivationStatus accepts a full request",
        C.payload("setWorkerActivationStatus", "userId" to "u1", "activate" to false, "reason" to "safety hold") ==
            mapOf("userId" to "u1", "activate" to false, "reason" to "safety hold"))

    println("CallableContracts — Area H (REM-128 message reports)")
    // The regression this area exists for: `fileReport` did not declare a `message` field at all, so
    // `payload()` threw on it and NO screen could file a report about a message. The server side was
    // complete and tested; the client had no declared way to send one.
    check("fileReport accepts a message reference",
        C.payload(
            "fileReport",
            "subjectUid" to "u2",
            "category" to "HARASSMENT",
            "details" to "",
            "jobId" to "j1",
            "message" to mapOf("jobId" to "j1", "messageId" to "m1")
        )["message"] == mapOf("jobId" to "j1", "messageId" to "m1"))
    // A report about a person sends no message key at all rather than an empty map. The server treats
    // "no message" and "a message with an empty id" differently: only the first is an account report.
    check("fileReport without a message omits the key",
        !C.payload("fileReport", "subjectUid" to "u2", "category" to "FRAUD", "details" to "scam")
            .containsKey("message"))
    // `details` is still required by the contract even for a message report -- the SERVER relaxes the
    // length rule when a message is attached, but the field must be present so the two stay in step.
    check("fileReport still requires details",
        throws("x") { C.payload("fileReport", "subjectUid" to "u2", "category" to "HARASSMENT") })
    // A message map with the wrong shape is not the server's `{jobId, messageId}`; sending one would
    // produce a report the server refuses as invalid-argument, one round trip too late.
    check("fileReport accepts only a MAP for message",
        throws("x") {
            C.payload("fileReport", "subjectUid" to "u2", "category" to "HARASSMENT",
                "details" to "", "message" to "just-a-string")
        })

    println("CallableContracts — Area I (GAP-007 blocking)")
    // The regression: neither name was in this file, so `payload()` threw on both and NO screen could
    // block or unblock anyone. The callables have existed server-side for milestones.
    check("blockUser accepts a uid and a reason",
        C.payload("blockUser", "blockedUid" to "u2", "reason" to "harassment") ==
            mapOf("blockedUid" to "u2", "reason" to "harassment"))
    check("blockUser accepts an optional note",
        C.payload("blockUser", "blockedUid" to "u2", "reason" to "safety", "note" to "followed me")["note"] == "followed me")
    // A block with no reason is refused HERE, before the round trip: the server's vocabulary is not
    // free text, and the reason is what a moderator reads when the pair later disagree.
    check("blockUser requires a reason",
        throws("x") { C.payload("blockUser", "blockedUid" to "u2") })
    check("unblockUser accepts a uid",
        C.payload("unblockUser", "blockedUid" to "u2") == mapOf("blockedUid" to "u2"))
    check("unblockUser refuses extra fields",
        throws("x") { C.payload("unblockUser", "blockedUid" to "u2", "note" to "why") })

    println("CallableContracts — invariants")
    // An unregistered name must fail loudly; otherwise a typo becomes a call to a callable that may exist.
    check("unknown callable is refused",
        throws("x") { C.payload("noSuchCallable") })
    check("every registered name is non-blank",
        C.ALL.none { it.name.isBlank() })
    check("no duplicate callable names",
        C.ALL.map { it.name }.let { it.size == it.toSet().size })
    // Required and optional must be disjoint, or a field is both mandatory and omittable.
    check("required and optional never overlap",
        C.ALL.none { c -> c.required.keys.any { it in c.optional.keys } })
    check("no contract declares an empty field name",
        C.ALL.none { c -> (c.required.keys + c.optional.keys).any { it.isBlank() } })

    println("\n$pass passed, $fail failed")
    if (fail > 0) throw System.exit(1) as Nothing
}
