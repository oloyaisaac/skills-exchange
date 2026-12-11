import com.example.util.IncapacityReportLogic as I
import com.example.util.SupportCheckLogic as S
import com.example.util.ActivationReasonLogic as A2

var pass = 0; var fail = 0
fun check(name: String, condition: Boolean) {
    if (condition) { pass++; println("  ok   $name") } else { fail++; println("  FAIL $name") }
}

fun main() {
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

    println("\n$pass passed, $fail failed")
    if (fail > 0) throw System.exit(1) as Nothing
}
