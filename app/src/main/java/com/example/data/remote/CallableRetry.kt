package com.example.data.remote

import android.util.Log
import com.google.firebase.functions.FirebaseFunctionsException
import kotlinx.coroutines.delay

/**
 * R05-P2-07: bounded retry for callable calls that are safe to repeat.
 *
 * Every callable call used to be a single attempt: a transient `UNAVAILABLE` while the device moved
 * between networks surfaced to the user as a hard failure, and there was no backoff anywhere. This
 * helper retries *only* transient codes, at most [MAX_ATTEMPTS] times, with a short linear backoff.
 *
 * Callables that mutate money or state (`createMoMoCollection`, `releaseEscrowToWorker`,
 * `resolveDispute`) are deliberately NOT wrapped: the server already treats duplicates as errors,
 * and silently repeating a payment request is worse than showing the failure.
 */
object CallableRetry {

    const val MAX_ATTEMPTS = 3
    const val BASE_DELAY_MS = 250L

    /** Codes that mean "try again"; anything else is a decision, not a blip. */
    fun isRetryable(code: FirebaseFunctionsException.Code?): Boolean = when (code) {
        FirebaseFunctionsException.Code.UNAVAILABLE,
        FirebaseFunctionsException.Code.DEADLINE_EXCEEDED,
        FirebaseFunctionsException.Code.INTERNAL,
        FirebaseFunctionsException.Code.ABORTED -> true
        else -> false
    }

    /** True only for a callable failure whose code is transient. */
    fun isRetryableFailure(error: Throwable): Boolean =
        error is FirebaseFunctionsException && isRetryable(error.code)

    /**
     * Runs [block] up to [MAX_ATTEMPTS] times. A retryable callable failure is retried after
     * [BASE_DELAY_MS] × attempt; anything else is rethrown immediately.
     */
    suspend fun <T> withRetry(block: suspend (attempt: Int) -> T): T =
        withRetry(::isRetryableFailure, block)

    /**
     * The same policy with an explicit [isRetryable] predicate.
     *
     * This overload exists so the policy itself is testable without fabricating a
     * `FirebaseFunctionsException` (its constructors are internal to the Firebase SDK).
     */
    suspend fun <T> withRetry(
        isRetryable: (Throwable) -> Boolean,
        block: suspend (attempt: Int) -> T
    ): T {
        var lastError: Throwable? = null
        for (attempt in 1..MAX_ATTEMPTS) {
            try {
                return block(attempt)
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                // F-25.1: cancellation is not a transient failure. `CancellationException` is a
                // `RuntimeException`, so a caller-supplied `isRetryable` could answer "yes" and the
                // loop would `delay()` -- which throws again, from inside the retry -- while the
                // coroutine it belongs to is being torn down. Rethrowing first means the caller's
                // predicate never gets the chance to be wrong about it.
                throw cancelled
            } catch (error: Throwable) {
                lastError = error
                if (!isRetryable(error) || attempt == MAX_ATTEMPTS) throw error
                Log.w("CallableRetry", "Transient callable failure; retrying (attempt $attempt)")
                delay(BASE_DELAY_MS * attempt)
            }
        }
        throw lastError ?: IllegalStateException("Callable retry exhausted without a result")
    }
}
