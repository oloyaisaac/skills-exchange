package com.example.data.remote

/**
 * GAP-026 / D-2026-11-24-48: the server's price for a job, as the client received it.
 *
 * THE POINT OF THIS TYPE IS THAT IT CANNOT BE BUILT WITHOUT THE SERVER.
 *
 * Before this, the client was the pricing authority: `JobMoney` computed the 10% deduction, the
 * repository wrote `laborTotal`/`platformFee`/`grandTotal` onto the job row, and the backend
 * validated the stored totals afterwards. The arithmetic was right, but the first number a resident
 * saw was a local calculation, and `priceJobQuote` -- the only implementation that reads the approved
 * policy -- had no caller. A policy change would have had to be made twice, in two languages, and
 * the second one could be forgotten.
 *
 * Every field here is parsed from the callable's response. Nothing is derived locally, and no
 * property of this class exposes a rate constant: a screen can render the split but cannot recompute
 * it, so "the client decided the commission" is not a mistake this type permits.
 *
 * [policyVersion] travels with the figures because a price is only meaningful under the policy that
 * produced it. A snapshot quoting one version while the live code charges another is the defect
 * `feeLedger` was fixed to stop; carrying the version makes that mismatch visible instead of silent.
 */
data class ServerPricing(
    val policyVersion: String,
    /** Labour the price was computed on, whole UGX. */
    val laborAmount: Long,
    /** Materials the customer reimburses, whole UGX. Outside the fee base by policy. */
    val materialsAmount: Long,
    /** What the CUSTOMER is asked to pay: labour + materials, with no platform fee in it. */
    val customerTotal: Long,
    /** Always zero under the approved policy; carried so a receipt can print it rather than imply it. */
    val customerPlatformFee: Long,
    val commissionAmount: Long,
    val maintenanceAmount: Long,
    /** commissionAmount + maintenanceAmount, exactly. */
    val totalWorkerDeduction: Long,
    /** Labour + materials payable to the worker, before the deduction. */
    val workerGrossEarnings: Long,
    /** What the worker actually receives: gross - totalWorkerDeduction. */
    val workerNetEarnings: Long,
) {
    /**
     * The server's figures must agree with each other before the client shows them.
     *
     * This is NOT a second pricing implementation and it never computes a rate -- it checks that the
     * numbers the server sent are internally consistent. A response that fails this is treated as no
     * response at all (see [parse]), because a breakdown that does not add up is worse than a spinner:
     * the worker would see a net figure the ledger will not pay.
     */
    val isSelfConsistent: Boolean
        get() = customerPlatformFee == 0L &&
            commissionAmount >= 0L &&
            maintenanceAmount >= 0L &&
            totalWorkerDeduction == commissionAmount + maintenanceAmount &&
            customerTotal == laborAmount + materialsAmount &&
            workerGrossEarnings == laborAmount + materialsAmount &&
            workerNetEarnings == workerGrossEarnings - totalWorkerDeduction &&
            workerNetEarnings >= 0L

    companion object {
        /**
         * Parse the callable's response, or return null.
         *
         * Null means "no authoritative price", and every caller must treat it as a refusal rather than
         * falling back to a local calculation. The field names here are the server's
         * (`functions/src/index.ts`, `priceJobQuote`); a rename that is not mirrored here fails loudly
         * as a null rather than quietly as a zero.
         */
        fun parse(raw: Any?): ServerPricing? {
            val map = raw as? Map<*, *> ?: return null
            // Integers only, checked BEFORE conversion. `Double.toLong()` truncates silently, so
            // 90_000.5 would have become 90_000 and then passed the consistency check below -- a
            // fractional net reaching a screen as a whole one. The server refuses non-integer
            // amounts for the same reason (`Number.isSafeInteger`), and `momoCollection` refuses a
            // non-whole total, so a fractional figure here means the two sides disagree about the
            // payload rather than that the money is fractional.
            fun long(key: String): Long? {
                val value = map[key] as? Number ?: return null
                val asDouble = value.toDouble()
                if (!asDouble.isFinite()) return null
                if (asDouble != kotlin.math.floor(asDouble)) return null
                if (value is Long || value is Int) return value.toLong()
                if (asDouble > 9_007_199_254_740_991.0 || asDouble < -9_007_199_254_740_991.0) return null
                return asDouble.toLong()
            }
            val pricing = ServerPricing(
                policyVersion = map["policyVersion"] as? String ?: return null,
                laborAmount = long("laborAmount") ?: return null,
                materialsAmount = long("materialsAmount") ?: return null,
                customerTotal = long("customerTotal") ?: return null,
                customerPlatformFee = long("customerPlatformFee") ?: return null,
                commissionAmount = long("commissionAmount") ?: return null,
                maintenanceAmount = long("maintenanceAmount") ?: return null,
                totalWorkerDeduction = long("totalWorkerDeduction") ?: return null,
                workerGrossEarnings = long("workerGrossEarnings") ?: return null,
                workerNetEarnings = long("workerNetEarnings") ?: return null,
            )
            return pricing.takeIf { it.isSelfConsistent }
        }
    }
}

/**
 * What came back when the client asked the server to price a job.
 *
 * [Refused] is deliberately not an exception and not a null: a caller has to write down what it does
 * when the price cannot be obtained, and the only safe answer is "do not show or store a price".
 * Collapsing this into a nullable would let a screen fall back to the local figure, which is exactly
 * the behaviour the approved policy replaced.
 */
sealed interface ServerPricingResult {
    data class Priced(val pricing: ServerPricing) : ServerPricingResult

    /**
     * No authoritative price. [reason] is the server's sentence where it sent one, otherwise the
     * failure's own message -- written for a person, because it is shown to one.
     */
    data class Refused(val reason: String) : ServerPricingResult
}
