package com.example.data.remote

import android.util.Log
import com.example.util.CrashSafeReporting
import com.google.firebase.functions.FirebaseFunctions
import com.google.firebase.functions.FirebaseFunctionsException
import kotlinx.coroutines.tasks.await

/**
 * R08-P2-02 / R08-P2-07: the callable surface for the server wallet, cashouts and refund status.
 *
 * The server aggregate and bounded recent statement are separate from legacy local wallet history.
 * They do not prove reconciliation. Server cashout is disabled pending payout safety work.
 */
class ServerWalletService(
    private val functions: FirebaseFunctions? = null
) {

    /** The server-reported balance, limits and bounded recent statement lines. */
    suspend fun fetchWallet(): Result<ServerWalletSnapshot> = call("getWallet") { data ->
        ServerWalletParser.parseWallet(data)
            ?: throw IllegalStateException("The wallet response could not be read.")
    }

    /** Disabled on the client too: an older server could still contact the provider. */
    suspend fun requestCashout(amountUgx: Long, requestId: String): Result<ServerCashoutResult> {
        require(amountUgx > 0) { "amountUgx must be positive" }
        require(requestId.isNotBlank()) { "requestId is required for idempotency" }
        return Result.failure(ServerWalletException(
            "Cashouts are unavailable pending payment safety review.", "FAILED_PRECONDITION"
        ))
    }

    /** A missing reference does not prove cancellation or compensation is safe. */
    suspend fun cancelCashout(requestId: String): Result<Unit> {
        require(requestId.isNotBlank()) { "requestId is required" }
        return Result.failure(ServerWalletException(
            "Cashout cancellation is unavailable; existing requests need reconciliation.", "FAILED_PRECONDITION"
        ))
    }

    /** Older servers can mistake a collection for a refund and mutate escrow on a status read. */
    suspend fun fetchRefundStatus(refundRef: String): Result<ServerRefundStatus> {
        require(refundRef.isNotBlank()) { "refundRef is required" }
        return Result.failure(ServerWalletException(
            "Refund status is unavailable; existing refunds need reconciliation.", "FAILED_PRECONDITION"
        ))
    }

    /**
     * One callable round trip with the payload validated against the typed contract first.
     *
     * A user-facing failure is reported with the server's message: an `HttpsError` from the backend
     * is a deliberate refusal (below the minimum, over the daily limit, unverified number), so it is
     * shown verbatim rather than replaced by a generic string.
     */
    private suspend fun <T> call(
        name: String,
        vararg fields: Pair<String, Any?>,
        parse: (Any?) -> T
    ): Result<T> {
        return try {
            // The payload is validated against the typed contract before it is sent.
            val request = CallableContracts.payload(name, *fields)
            val result = (functions ?: FirebaseFunctions.getInstance()).getHttpsCallable(name).call(request).await()
            Result.success(parse(result.data))
        } catch (error: FirebaseFunctionsException) {
            Log.w("ServerWalletService", "$name refused: ${error.code} ${CrashSafeReporting.message(error)}")
            Result.failure(ServerWalletException(error.message ?: "The request was refused.", error.code.name))
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            Log.e("ServerWalletService", "$name failed: ${CrashSafeReporting.message(error)}")
            Result.failure(ServerWalletException(error.message ?: "The request failed.", "UNAVAILABLE"))
        }
    }
}

/** A refusal that is safe to show the user: the message comes from the server. */
class ServerWalletException(
    override val message: String,
    val code: String
) : Exception(message)
