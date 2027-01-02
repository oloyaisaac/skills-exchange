package com.example.ui.viewmodel

/**
 * A single-flight guard per authenticated account. A pending request for one signed-in account must
 * not block an independent review after the Firebase account changes.
 */
internal class DisputeAppealDecisionFlightGuard {
    private val lock = Any()
    private val inFlightAccounts = mutableSetOf<String>()

    fun tryAcquire(accountUid: String): Boolean = synchronized(lock) {
        inFlightAccounts.add(accountUid)
    }

    fun release(accountUid: String) {
        synchronized(lock) {
            inFlightAccounts.remove(accountUid)
        }
    }
}
