package com.example.data.remote

/**
 * R08-P2-02: the server-side wallet, as the app sees it.
 *
 * The payable balance used to exist only in Room, so reinstalling the app erased it, two devices
 * showed two different balances, and nothing server-side could prove what a worker was owed. The
 * server wallet is separate from the legacy Room ledger. Its balance and recent statement do not
 * reconstruct pre-server local history or clear local quarantine. Server cashouts are currently
 * disabled pending payout safety work; an aggregate alone is not proof of reconciliation.
 *
 * [ServerWalletParser] is deliberately free of Firebase and Android types so it can be unit-tested
 * with plain maps.
 */
data class ServerWalletEntry(
    val id: String,
    val kind: String,
    val amountUgx: Long,
    val direction: String,
    val description: String?,
    val createdAtMillis: Long,
    val withdrawable: Boolean
) {
    /** Negative for a debit, so the statement can be rendered without re-deriving the sign. */
    val signedAmountUgx: Long get() = if (direction.equals("DEBIT", ignoreCase = true)) -amountUgx else amountUgx
}

data class ServerWalletSnapshot(
    val balanceUgx: Long,
    val availableUgx: Long,
    val lifetimeEarnedUgx: Long,
    val lifetimeWithdrawnUgx: Long,
    val payoutNumberMasked: String,
    val cashoutMinUgx: Long,
    val cashoutDailyLimitUgx: Long,
    val cashoutMaxPerDay: Int,
    val entries: List<ServerWalletEntry>
)

data class ServerCashoutResult(
    val withdrawalId: String,
    val payoutRef: String,
    val status: String,
    val amountUgx: Long,
    val balanceUgx: Long,
    val message: String
)

data class ServerRefundStatus(
    val refundRef: String,
    val status: String,
    val amountUgx: Long,
    val message: String
) {
    val isTerminal: Boolean get() = status == "SUCCESS" || status == "FAILED"
}

/** No wrapped or negative balance may be used after conversion to hundredths of UGX. */
fun serverUgxToMinorOrNull(amount: Long): Long? =
    if (amount < 0 || amount > Long.MAX_VALUE / 100L) null else amount * 100L

/** Parsing of the callable responses, with no Firebase or Android dependency. */
object ServerWalletParser {

    private fun Any?.asMap(): Map<*, *>? = this as? Map<*, *>

    private fun Any?.asLong(default: Long = 0L): Long =
        (this as? Number)?.toLong() ?: (this as? String)?.toLongOrNull() ?: default

    private fun Any?.asString(default: String = ""): String = this as? String ?: default

    private fun Any?.asBoolean(default: Boolean = false): Boolean = this as? Boolean ?: default

    // Firebase JavaScript transports numbers as IEEE doubles. Reject missing, fractional,
    // negative, non-finite or unsafe values rather than silently truncating or inventing zero.
    private fun Any?.safeWholeUgx(): Long? {
        val value = when (this) {
            is String -> toLongOrNull() ?: return null
            is Number -> {
                val n = toDouble()
                if (!n.isFinite() || n < 0.0 || n > 9_007_199_254_740_991.0 || n % 1.0 != 0.0) return null
                n.toLong()
            }
            else -> return null
        }
        return value.takeIf { it in 0L..9_007_199_254_740_991L }
    }

    fun parseWallet(data: Any?): ServerWalletSnapshot? {
        val map = data.asMap() ?: return null
        val balance = map["balanceUgx"].safeWholeUgx() ?: return null
        val available = map["availableUgx"].safeWholeUgx() ?: return null
        if (available > balance) return null
        val earned = map["lifetimeEarnedUgx"].safeWholeUgx() ?: return null
        val withdrawn = map["lifetimeWithdrawnUgx"].safeWholeUgx() ?: return null
        val minimum = map["cashoutMinUgx"].safeWholeUgx() ?: return null
        val daily = map["cashoutDailyLimitUgx"].safeWholeUgx() ?: return null
        val maxPerDay = map["cashoutMaxPerDay"].safeWholeUgx()?.takeIf { it <= Int.MAX_VALUE } ?: return null
        val rawEntries = map["entries"] as? List<*> ?: return null
        val entries = mutableListOf<ServerWalletEntry>()
        for (raw in rawEntries) {
            val entry = raw.asMap() ?: return null
            val id = (entry["id"] as? String)?.takeIf { it.isNotBlank() } ?: return null
            val kind = (entry["kind"] as? String)?.takeIf {
                it in setOf("EARNING", "RESERVE", "WITHDRAWAL", "REVERSAL", "ADJUSTMENT")
            } ?: return null
            val amount = entry["amountUgx"].safeWholeUgx()?.takeIf { it > 0L } ?: return null
            val direction = (entry["direction"] as? String)?.takeIf { it == "CREDIT" || it == "DEBIT" } ?: return null
            val createdAt = entry["createdAt"].safeWholeUgx() ?: return null
            val withdrawable = entry["withdrawable"] as? Boolean ?: return null
            entries += ServerWalletEntry(id, kind, amount, direction, entry["description"] as? String, createdAt, withdrawable)
        }
        return ServerWalletSnapshot(
            balanceUgx = balance, availableUgx = available, lifetimeEarnedUgx = earned,
            lifetimeWithdrawnUgx = withdrawn, payoutNumberMasked = map["payoutNumberMasked"].asString(),
            cashoutMinUgx = minimum, cashoutDailyLimitUgx = daily, cashoutMaxPerDay = maxPerDay.toInt(),
            entries = entries
        )
    }

    fun parseCashout(data: Any?): ServerCashoutResult? {
        val map = data.asMap() ?: return null
        val withdrawalId = map["withdrawalId"].asString()
        if (withdrawalId.isEmpty()) return null
        return ServerCashoutResult(
            withdrawalId = withdrawalId,
            payoutRef = map["payoutRef"].asString(),
            status = map["status"].asString("PAYOUT_PENDING"),
            amountUgx = map["amountUgx"].asLong(),
            balanceUgx = map["balanceUgx"].asLong(),
            message = map["message"].asString()
        )
    }

    fun parseRefund(data: Any?): ServerRefundStatus? {
        val map = data.asMap() ?: return null
        val refundRef = map["refundRef"].asString()
        if (refundRef.isEmpty()) return null
        // Older servers could report a stored historical SUCCESS as provider confirmation. Until
        // there is a verified refund-evidence contract, the app must not relay that assertion or
        // treat it as terminal, even when client and server versions differ.
        val amount = map["amount"].safeWholeUgx()?.takeIf { it > 0L } ?: return null
        if (map["currency"] != null && map["currency"] != "UGX") return null
        return ServerRefundStatus(
            refundRef = refundRef,
            status = "NEEDS_RECONCILIATION",
            amountUgx = amount,
            message = "The refund record needs manual reconciliation; do not assume it succeeded or failed."
        )
    }
}
