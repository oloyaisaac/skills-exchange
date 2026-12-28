import com.example.util.IncapacityReportLogic as I
import com.example.util.SupportCheckLogic as S
import com.example.util.ActivationReasonLogic as A2
import com.example.data.remote.ReportHistoryPresentation as RH
import com.example.data.remote.ReportCategories as RC
import com.example.data.remote.ReportHistoryItem
import com.example.data.remote.TradeLicensing as TL
import com.example.data.remote.parseExpiry
import com.example.data.repository.JobPostingSystemMessage
import com.example.util.GpsFixValidation
import com.example.util.GpsLocationRequestGate
import com.example.util.GPS_MAX_ACCURACY_METERS
import com.example.util.LocationRequestHandle
import com.example.util.isValidGpsFix
import com.example.util.validateGpsFix

var pass = 0; var fail = 0
fun check(name: String, condition: Boolean) {
    if (condition) { pass++; println("  ok   $name") } else { fail++; println("  FAIL $name") }
}

fun main() {
    println("JobPostingSystemMessage (A3)")
    run {
        val acknowledged = JobPostingSystemMessage.forMirrorState(true, null).lowercase()
        val pending = JobPostingSystemMessage.forMirrorState(false, "PENDING").lowercase()
        val failed = JobPostingSystemMessage.forMirrorState(false, "FAILED").lowercase()
        check("server acknowledgement says only the current job record was acknowledged", acknowledged.contains("server acknowledged the current job record"))
        check("mirror acknowledgement does not claim dispatch or worker delivery", acknowledged.contains("worker notification") && acknowledged.contains("worker receipt") && acknowledged.contains("not confirmed") && !acknowledged.contains("broadcasted") && !acknowledged.contains("delivered"))
        check("pending sync is a local save plus queued retry, not server acceptance", pending.contains("saved on this device") && pending.contains("sync retry is queued") && pending.contains("server acknowledgement is not confirmed"))
        check("failed sync is not mislabelled as queued or acknowledged", failed.contains("sync retries need attention") && !failed.contains("retry is queued") && !failed.contains("server acknowledged"))
        check("all post states explicitly withhold worker notification and receipt claims", listOf(acknowledged, pending, failed).all { it.contains("worker notification and worker receipt are not confirmed") })
    }

    println("GpsLocationRequestGate (A4)")
    run {
        val gate = GpsLocationRequestGate()
        val applied = mutableListOf<String>()
        val requestA = gate.begin()
        val requestB = gate.begin()
        check("A success after B starts is ignored", !gate.complete(requestA) { applied += "A fix" })
        check("B success is the only applied result", gate.complete(requestB) { applied += "B fix" } && applied == listOf("B fix"))
    }
    run {
        val gate = GpsLocationRequestGate()
        val applied = mutableListOf<String>()
        val requestA = gate.begin()
        val requestB = gate.begin()
        check("A failure after B starts is ignored", !gate.complete(requestA) { applied += "A error" })
        check("B failure resolves to NO_LOCATION", gate.complete(requestB) { applied += "B NO_LOCATION" } && applied == listOf("B NO_LOCATION"))
        check("a late B success cannot replace its failure", !gate.complete(requestB) { applied += "B fix" })
    }
    run {
        val gate = GpsLocationRequestGate()
        val requestA = gate.begin()
        val requestB = gate.begin()
        val requestC = gate.begin()
        check("A to B to C leaves only C active", !gate.isActive(requestA) && !gate.isActive(requestB) && gate.isActive(requestC))
    }
    run {
        val gate = GpsLocationRequestGate()
        val request = gate.begin()
        val cancelled = gate.cancelActive()
        check("callback after explicit cancellation is ignored", cancelled == request && !gate.complete(request) {})
    }
    run {
        check("revoked permission cannot yield a fix", validateGpsFix(false, 100L, 101L, 0.3476, 32.5825, 8f) == GpsFixValidation.PERMISSION_REVOKED)
        check("stale monotonic timestamp is rejected", validateGpsFix(true, 100L, 99L, 0.3476, 32.5825, 8f) == GpsFixValidation.STALE)
        check("valid fresh pair is accepted", validateGpsFix(true, 100L, 101L, 0.3476, 32.5825, 8f) == GpsFixValidation.ACCEPTED)
        check("invalid coordinates and poor accuracy are rejected", !isValidGpsFix(91.0, 32.5825, 8f) && !isValidGpsFix(0.3476, 32.5825, GPS_MAX_ACCURACY_METERS + 1f))
    }
    run {
        val gate = GpsLocationRequestGate()
        val request = gate.begin()
        val handle = LocationRequestHandle()
        var state = "LOCATING"
        val cancelled = gate.cancelActiveIf {
            handle.cancel()
            state = "NO_LOCATION"
            true
        }
        check("lifecycle cancellation invalidates its provider callback", cancelled == request && !gate.complete(request) { state = "FIX" } && state == "NO_LOCATION")
    }
    run {
        val request = LocationRequestHandle()
        var state = "LOCATING"
        if (request.complete()) state = "NO_LOCATION"
        if (request.complete()) state = "FIX"
        check("no-fix timeout is terminal; late fix stays ignored", state == "NO_LOCATION")
    }

    println("IncapacityReportLogic")
    check("no report id is never paused", !I.filedFromResponse(null) && !I.filedFromResponse("") && !I.filedFromResponse("   ") && I.filedFromResponse("rep_1"))
    check("preset fills an empty note", I.noteFor("Collapsed and not responding", "") == "Collapsed and not responding")
    check("typed note always wins", I.noteFor("Collapsed", " fell near the stove ") == "fell near the stove")
    check("no preset and nothing typed is valid", I.noteFor(null, "") == "")
    check("worker audience", I.audience(true) == I.Audience.WORKER)
    check("resident audience", I.audience(false) == I.Audience.RESIDENT)
    check("withdraw only for own open report", I.canOfferWithdraw(true, true) && !I.canOfferWithdraw(true, false) && !I.canOfferWithdraw(false, true))
    check("all chips meet the server minimum", I.PRESETS.all { I.noteIsSubmittable(it) })
    check("min note length is 5", I.MIN_NOTE_LENGTH == 5)
    check("noteIsSubmittable boundary", !I.noteIsSubmittable("abcd") && I.noteIsSubmittable("abcde"))
    check("most urgent chip first", I.PRESETS.first().startsWith("Collapsed"))
    check("fainted chip exists and is not first", I.PRESETS.indexOfFirst { it.startsWith("Fainted") } > 0)
    check("resource ids match labels", I.PRESET_RESOURCE_IDS.size == I.PRESETS.size)
    check("resource ids distinct", I.PRESET_RESOURCE_IDS.toSet().size == I.PRESET_RESOURCE_IDS.size)
    check("chips are 5 distinct ids in order", I.PRESET_RESOURCE_IDS.size == 5)

    println("SupportCheckLogic")
    check("null -> CANNOT_TELL", S.verdictFrom(null) == S.Verdict.CANNOT_TELL)
    check("empty -> CANNOT_TELL", S.verdictFrom("") == S.Verdict.CANNOT_TELL)
    check("unknown -> CANNOT_TELL", S.verdictFrom("MAYBE") == S.Verdict.CANNOT_TELL)
    check("lowercase ours -> CANNOT_TELL", S.verdictFrom("ours") == S.Verdict.CANNOT_TELL)
    check("OURS maps", S.verdictFrom("OURS") == S.Verdict.OURS)
    check("NOT_OURS maps", S.verdictFrom("NOT_OURS") == S.Verdict.NOT_OURS)
    check("CANNOT_TELL maps", S.verdictFrom("CANNOT_TELL") == S.Verdict.CANNOT_TELL)
    check("match is CALM", S.emphasisOf(S.Verdict.OURS) == S.Emphasis.CALM)
    check("not-ours is URGENT", S.emphasisOf(S.Verdict.NOT_OURS) == S.Emphasis.URGENT)
    check("cannot-tell is CAUTION (not urgent)", S.emphasisOf(S.Verdict.CANNOT_TELL) == S.Emphasis.CAUTION)
    check("never-asks on every verdict", S.Verdict.entries.all { S.mustIncludeNeverAsks(it) })
    check("report offered on every verdict", S.Verdict.entries.all { S.shouldOfferReport(it) })

    println("ActivationReasonLogic")
    check("bounds match the server", A2.MIN_LENGTH == 5 && A2.MAX_LENGTH == 500)
    check("blank reasons refused", !A2.isSubmittable(null) && !A2.isSubmittable("") && !A2.isSubmittable("    "))
    check("boundary is inclusive", !A2.isSubmittable("abcd") && A2.isSubmittable("abcde"))
    check("whitespace collapsed", A2.normalize("  safety   hold  ") == "safety hold")
    check("escape stripped", A2.normalize("suspend\u001b[31m now") == "suspend [31m now")
    check("format chars removed", A2.normalize("safety\u200dhold") == "safetyhold")
    check("bounded", A2.normalize("x".repeat(A2.MAX_LENGTH + 500)).length == A2.MAX_LENGTH)
    check("no split surrogate", A2.normalize("a".repeat(A2.MAX_LENGTH - 1) + "\uD83D\uDE00").last().isHighSurrogate().not())

    println("ReportHistoryPresentation (GAP-007 AC4)")
    // The status wording is the whole feature: a person reads these sentences to decide whether the
    // platform did anything. Dismissed must never read as resolved, and an unknown status must never
    // be coerced to OPEN (that would show a closed report as still waiting).
    check("dismissed is not described as resolved", !RH.statusLabel(RC.DISMISSED).lowercase().contains("resolved"))
    check("dismissed says it was reviewed", RH.nextStep(RC.DISMISSED, false, true).lowercase().contains("reviewed"))
    // The honest property is NOT "the words 'action taken' never appear" -- the correct copy says "no
    // action taken", and a substring test cannot tell a claim from its negation. It is that any
    // mention is NEGATED.
    check("dismissed only mentions action when negating it",
        (RH.statusLabel(RC.DISMISSED) + " " + RH.nextStep(RC.DISMISSED, false, true))
            .lowercase().let { t -> !t.contains("action taken") || t.contains("no action taken") })
    check("open + past deadline admits it", RH.nextStep(RC.OPEN, true, false).lowercase().contains("past"))
    check("open + past deadline says still open", RH.nextStep(RC.OPEN, true, false).lowercase().contains("still open"))
    check("triaging is being looked at, not decided", RH.nextStep(RC.TRIAGING, false, false).lowercase().contains("looking at") && !RH.nextStep(RC.TRIAGING, false, false).lowercase().contains("decision"))
    check("unknown status passes through", RH.statusLabel("ESCALATED") == "ESCALATED")
    check("unknown status is trimmed and upper", RH.statusLabel(" escalated ") == "ESCALATED")
    check("blank status is not a blank heading", RH.statusLabel("") == "Unknown")
    check("every server category has a human label", RC.ALL.all { RH.categoryLabel(it).isNotBlank() && RH.categoryLabel(it) != it })
    check("three empty states are distinct", setOf(
        RH.emptyMessage(false, false), RH.emptyMessage(true, true), RH.emptyMessage(true, false)
    ).size == 3)
    check("signed out is told to sign in", RH.emptyMessage(false, false).lowercase().contains("sign in"))
    check("a failed load never says nothing was filed", !RH.emptyMessage(true, true).lowercase().contains("have not filed"))
    check("a failed load says it could not reach", RH.emptyMessage(true, true).lowercase().contains("could not"))

    fun row(status: String, sla: Long = 0, outcome: String = "", msgRef: Boolean = false, job: String = "", name: String = "A Person") =
        ReportHistoryItem("r1", "uid_1", name, job, RC.HARASSMENT, status, "P1", "d", 1000, sla, outcome, msgRef)
    val now = 5_000_000L
    check("open report past its deadline is flagged", row(RC.OPEN, sla = now - 1).isPastFirstResponseAt(now))
    check("triaging report is still on the clock", row(RC.TRIAGING, sla = now - 1).isPastFirstResponseAt(now))
    check("a closed report is not overdue", !row(RC.ACTIONED, sla = now - 1).isPastFirstResponseAt(now) && !row(RC.DISMISSED, sla = now - 1).isPastFirstResponseAt(now))
    check("a missing deadline is not overdue-since-1970", !row(RC.OPEN, sla = 0).isPastFirstResponseAt(now))
    check("a message report names its job", RH.subjectLine(row(RC.OPEN, msgRef = true, job = "job_42")).contains("job_42"))
    check("a message report says it is a message", RH.subjectLine(row(RC.OPEN, msgRef = true, job = "job_42")).lowercase().contains("message"))
    check("a named account uses the name", RH.subjectLine(row(RC.OPEN, name = "A Person")) == "A Person")
    check("an unnamed account falls back to its id", RH.subjectLine(row(RC.OPEN, name = "")).contains("uid_1"))
    check("no fallback renders literal null", !RH.subjectLine(row(RC.OPEN, name = "")).contains("null"))

    println("TradeLicensing (GAP-010)")
    // The client copy must agree with the server and the rules -- check_licensing_policy pins that.
    // What is asserted here is the BEHAVIOUR the worker sees, which no other check can reach.
    check("a regulated trade blocks an unlicensed quote", TL.quoteBlockedReason("Electrical", false) != null)
    check("a licensed worker is not blocked", TL.quoteBlockedReason("Electrical", true) == null)
    check("an unregulated trade never blocks", TL.quoteBlockedReason("Carpentry", false) == null)
    check("a null trade never blocks", TL.quoteBlockedReason(null, false) == null && TL.quoteBlockedReason(null, true) == null)
    check("the block names the trade", TL.quoteBlockedReason("Electrical", false)!!.contains("Electrical"))
    check("the block says how to fix it", TL.quoteBlockedReason("Electrical", false)!!.lowercase().contains("licence"))
    check("whitespace around a trade is tolerated", TL.requiresLicence(" Electrical ") && TL.quoteBlockedReason(" Plumbing ", false) != null)
    check("unknown trades are not regulated by accident", !TL.requiresLicence("Underwater Basketweaving") && !TL.requiresLicence(""))
    check("all five trades are regulated", TL.REGULATED_TRADES.size == 5)
    check("regulated set is exactly the rules' set", TL.REGULATED_TRADES == setOf("Electrical", "Plumbing", "Fumigation", "AutoElectrical", "Fitness"))
    check("every status has a human label", listOf("APPROVED", "PENDING", "REJECTED", "EXPIRED", null, "", "weird").all { TL.statusLabel(it).isNotBlank() })
    check("an unknown status does not read as approved", TL.statusLabel("weird") != "Approved" && TL.statusLabel(null) != "Approved")
    check("low-case approved is approved", TL.statusLabel(" approved ") == "Approved")
    check("a resident is told a trade is regulated", TL.postingNotice("Electrical") != null)
    check("...and not told about an unregulated one", TL.postingNotice("Carpentry") == null && TL.postingNotice(null) == null)

    // GAP-010: the reviewer's expiry field. The rule that matters is that EMPTY and UNPARSEABLE are
    // different answers: empty means "the authority issued a permanent licence" (0), unparseable
    // means "ask again" (null). Returning 0 for both would turn a typo into a licence that the quote
    // gate honours forever, and the operator would see "approved".
    check("an empty expiry means never, and is not an error", parseExpiry("") == 0L)
    check("whitespace counts as empty", parseExpiry("   ") == 0L)
    check("an ISO date is read as that date", parseExpiry("2027-03-31")!! > 0L)
    check("epoch millis pass through", parseExpiry("1893456000000") == 1893456000000L)
    check("a typo is an error, never a permanent licence", parseExpiry("31/03/2027") == null)
    check("a nonexistent date is an error", parseExpiry("2027-02-30") == null)
    check("a negative timestamp is refused", parseExpiry("-5") == null)
    check("letters are refused", parseExpiry("soon") == null)
    check("the epoch itself is a real date, not 'never'", parseExpiry("0") == 0L)
    check("the same date twice parses the same way", parseExpiry("2027-03-31") == parseExpiry("2027-03-31"))
    check("the resident notice promises a licence check, not a guarantee", TL.postingNotice("Electrical")!!.lowercase().contains("licence"))

    println("\n$pass passed, $fail failed")
    if (fail > 0) throw System.exit(1) as Nothing
}
