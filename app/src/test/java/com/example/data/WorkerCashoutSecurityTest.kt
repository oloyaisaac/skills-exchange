package com.example.data

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.db.AppDatabase
import com.example.data.db.UserProfileEntity
import com.example.data.db.WalletLedgerEntity
import com.example.data.db.WalletWithdrawalEntity
import com.example.data.remote.FirebaseService
import com.example.data.repository.SkillsExchangeRepository
import com.example.data.repository.SkillsExchangeRepository.CashoutRequestResult
import com.example.data.repository.SkillsExchangeRepository.WithdrawalCancelResult
import com.example.data.repository.LedgerEntryType
import com.example.data.repository.WithdrawalStatus
import com.example.data.repository.WalletLedgerEntrySnapshot
import com.example.data.repository.WithdrawalSnapshot
import com.example.data.repository.WithdrawalTransitionOutcome
import com.example.data.repository.computeAvailableBalanceMinor
import com.example.data.repository.checkedAvailableBalanceMinor
import com.example.data.repository.evaluateWithdrawalTransition
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * AUDIT-W-CASHOUT: security tests for the worker wallet cashout backend boundary.
 *
 * Exercises the REAL repository boundary (via the internal `*Internal` methods, which take an
 * injected actor uid so unauthenticated/foreign-identity paths are reachable in a unit test) plus
 * the pure security core. Coverage maps to the mandated categories:
 *
 *  AUTHENTICATION  unauthenticated request/cancel -> fail closed
 *  IDENTITY        a caller cannot act as another worker (actor is the only identity source)
 *  AMOUNT          zero / negative / NaN / +Inf / -Inf / over-balance -> rejected; valid -> accepted
 *  OWNERSHIP       worker A cannot cancel B's withdrawal or read B's balance as A's
 *  STATE           worker cannot mark COMPLETED; terminal withdrawal immutable; invalid rejected
 *  IDEMPOTENCY     same key -> reused, not duplicated; second active withdrawal -> blocked
 *  BALANCE         request cannot create money or push available negative; failed -> RELEASE
 *  AUTHORIZATION   COMPLETED / FAILED / REVERSED require server authority
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class WorkerCashoutSecurityTest {

    private lateinit var db: AppDatabase
    private lateinit var repository: SkillsExchangeRepository

    private val workerA = "uid_worker_a"
    private val workerB = "uid_worker_b"
    private val momo = "+256 772 198 420"

    @Before
    fun setUp() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        db = Room.inMemoryDatabaseBuilder(context, AppDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        repository = SkillsExchangeRepository(db, FirebaseService())
        runBlocking {
            db.userProfileDao().insertUserProfile(
                UserProfileEntity(id = workerA, phoneNumber = "+256700000001", fullName = "Worker A", initialRole = "WORKER", currentActiveMode = "WORKER", isWorkerActivated = true)
            )
            db.userProfileDao().insertUserProfile(
                UserProfileEntity(id = workerB, phoneNumber = "+256700000002", fullName = "Worker B", initialRole = "WORKER", currentActiveMode = "WORKER", isWorkerActivated = true)
            )
        }
    }

    @After
    fun tearDown() {
        db.close()
    }

    private suspend fun credit(uid: String, amount: Double, id: String) {
        db.walletLedgerDao().insertEntry(
            WalletLedgerEntity(
                id = id,
                workerId = uid,
                entryType = LedgerEntryType.CREDIT.value,
                amountMinor = com.example.util.Money.toMinorUnits(amount)!!
            )
        )
    }

    private fun balanceOf(uid: String): Double = runBlocking {
        com.example.util.Money.toMajorUnits(
            computeAvailableBalanceMinor(
                db.walletLedgerDao().getEntriesForWorker(uid).map {
                    WalletLedgerEntrySnapshot(it.entryType, it.amountMinor ?: error("unavailable wallet amount"), it.withdrawalId)
                }
            )
        )
    }

    // ---------------------------------------------------------------- AUTHENTICATION

    @Test
    fun unauthenticatedRequest_failsClosed() = runBlocking {
        credit(workerA, 100.0, "c1")
        val res = repository.requestWorkerCashoutInternal(50.0, momo, "k1", null)
        assertTrue(res is CashoutRequestResult.NotAuthenticated)
        assertTrue(db.walletWithdrawalDao().getWithdrawalsForWorker(workerA).isEmpty())
    }

    @Test
    fun unauthenticatedCancel_failsClosed() = runBlocking {
        credit(workerA, 100.0, "c1")
        repository.requestWorkerCashoutInternal(50.0, momo, "k1", workerA)
        val id = db.walletWithdrawalDao().getWithdrawalsForWorker(workerA).single().id
        val res = repository.cancelWorkerWithdrawalInternal(id, null)
        assertTrue(res is WithdrawalCancelResult.NotAuthenticated)
    }

    // ---------------------------------------------------------------- IDENTITY

    @Test
    fun callerCannotSpoofAnotherWorkerUid() = runBlocking {
        credit(workerA, 100.0, "c1")
        // Worker B has no funds. If a caller-supplied id were trusted, B could withdraw against
        // A's balance. The boundary resolves the actor internally, so B's request sees 0.0.
        val res = repository.requestWorkerCashoutInternal(50.0, momo, "kb", workerB)
        assertTrue(res is CashoutRequestResult.AmountExceedsAvailable)
        assertTrue(db.walletWithdrawalDao().getWithdrawalsForWorker(workerB).isEmpty())
    }

    @Test
    fun syntheticAndBlankIdentity_rejected() = runBlocking {
        credit(workerA, 100.0, "c1")
        for (bad in listOf("", "   ", "user_default_me", "You (Nakawa)", "Robert K. (Sunnyside)", "system")) {
            val res = repository.requestWorkerCashoutInternal(10.0, momo, "k_$bad", bad)
            assertTrue("identity=[$bad]", res is CashoutRequestResult.NotAuthenticated)
        }
    }

    // ---------------------------------------------------------------- AMOUNT

    @Test
    fun invalidAmounts_rejected() = runBlocking {
        credit(workerA, 100.0, "c1")
        for (amt in listOf(0.0, -5.0, Double.NaN, Double.POSITIVE_INFINITY, Double.NEGATIVE_INFINITY)) {
            val res = repository.requestWorkerCashoutInternal(amt, momo, "k_$amt", workerA)
            assertTrue("amount=$amt", res is CashoutRequestResult.InvalidAmount)
        }
        assertTrue(db.walletWithdrawalDao().getWithdrawalsForWorker(workerA).isEmpty())
    }

    @Test
    fun amountExceedingAvailable_rejected() = runBlocking {
        credit(workerA, 100.0, "c1")
        val res = repository.requestWorkerCashoutInternal(100.01, momo, "k_over", workerA)
        assertTrue(res is CashoutRequestResult.AmountExceedsAvailable)
    }

    @Test
    fun validAmount_accepted() = runBlocking {
        credit(workerA, 100.0, "c1")
        val res = repository.requestWorkerCashoutInternal(60.0, momo, "k_ok", workerA)
        assertTrue(res is CashoutRequestResult.RequestRecorded)
        val row = db.walletWithdrawalDao().getWithdrawalsForWorker(workerA).single()
        assertEquals(workerA, row.workerId)
        assertEquals(6000L, row.amountMinor)
        assertEquals(WithdrawalStatus.PENDING.value, row.status)
    }

    @Test
    fun blankOrMalformedDestination_rejected() = runBlocking {
        credit(workerA, 100.0, "c1")
        assertTrue(repository.requestWorkerCashoutInternal(10.0, "", "k_d1", workerA) is CashoutRequestResult.DestinationNotSet)
        assertTrue(repository.requestWorkerCashoutInternal(10.0, "not-a-number", "k_d2", workerA) is CashoutRequestResult.DestinationInvalid)
        assertTrue(repository.requestWorkerCashoutInternal(10.0, "123", "k_d3", workerA) is CashoutRequestResult.DestinationInvalid)
    }

    // ---------------------------------------------------------------- OWNERSHIP

    @Test
    fun workerACannotCancelWorkerBWithdrawal() = runBlocking {
        credit(workerA, 100.0, "c1")
        repository.requestWorkerCashoutInternal(40.0, momo, "k_a", workerA)
        val idA = db.walletWithdrawalDao().getWithdrawalsForWorker(workerA).single().id
        // Worker B tries to cancel A's withdrawal -> NotAuthorized, status unchanged.
        val res = repository.cancelWorkerWithdrawalInternal(idA, workerB)
        assertTrue(res is WithdrawalCancelResult.NotAuthorized)
        assertEquals(WithdrawalStatus.PENDING.value, db.walletWithdrawalDao().getWithdrawalById(idA)!!.status)
    }

    // ---------------------------------------------------------------- STATE MACHINE

    @Test
    fun workerCannotMarkOwnWithdrawalCompleted() = runBlocking {
        credit(workerA, 100.0, "c1")
        repository.requestWorkerCashoutInternal(50.0, momo, "k1", workerA)
        val row = db.walletWithdrawalDao().getWithdrawalsForWorker(workerA).single()
        val snap = WithdrawalSnapshot(row.id, row.workerId, row.amountMinor ?: error("valid request must have an exact withdrawal amount"), row.status)
        val outcome = evaluateWithdrawalTransition(snap, WithdrawalStatus.PENDING, WithdrawalStatus.COMPLETED, workerA, actorIsServerAuthority = false)
        assertTrue(outcome is WithdrawalTransitionOutcome.Reject)
    }

    @Test
    fun workerCannotAdvanceOrCancelProcessing() = runBlocking {
        val snap = WithdrawalSnapshot("w1", workerA, 1000L, WithdrawalStatus.PROCESSING.value)
        assertTrue(evaluateWithdrawalTransition(snap, WithdrawalStatus.PROCESSING, WithdrawalStatus.CANCELLED, workerA, actorIsServerAuthority = false) is WithdrawalTransitionOutcome.Reject)
        assertTrue(evaluateWithdrawalTransition(snap, WithdrawalStatus.PROCESSING, WithdrawalStatus.COMPLETED, workerA, actorIsServerAuthority = false) is WithdrawalTransitionOutcome.Reject)
    }

    @Test
    fun terminalWithdrawalCannotBeModified() = runBlocking {
        val snap = WithdrawalSnapshot("w1", workerA, 1000L, WithdrawalStatus.CANCELLED.value)
        // Even a server authority cannot resurrect a terminal withdrawal (no double-pay).
        val outcome = evaluateWithdrawalTransition(snap, WithdrawalStatus.CANCELLED, WithdrawalStatus.COMPLETED, workerA, actorIsServerAuthority = true)
        assertTrue(outcome is WithdrawalTransitionOutcome.NoOpTerminal)
    }

    @Test
    fun mismatchedFromState_rejected() = runBlocking {
        val snap = WithdrawalSnapshot("w1", workerA, 1000L, WithdrawalStatus.PENDING.value)
        // Claiming the row is PROCESSING when it is actually PENDING -> reject (no bypass).
        val outcome = evaluateWithdrawalTransition(snap, WithdrawalStatus.PROCESSING, WithdrawalStatus.CANCELLED, workerA, actorIsServerAuthority = false)
        assertTrue(outcome is WithdrawalTransitionOutcome.Reject)
    }

    @Test
    fun foreignActorCannotTransitionAnotherWorkersWithdrawal() = runBlocking {
        val snap = WithdrawalSnapshot("w1", workerA, 1000L, WithdrawalStatus.PENDING.value)
        val outcome = evaluateWithdrawalTransition(snap, WithdrawalStatus.PENDING, WithdrawalStatus.CANCELLED, workerB, actorIsServerAuthority = true)
        assertTrue(outcome is WithdrawalTransitionOutcome.Reject)
    }

    @Test
    fun validPendingToCancelled_requiresOwner() = runBlocking {
        val snap = WithdrawalSnapshot("w1", workerA, 1000L, WithdrawalStatus.PENDING.value)
        val outcome = evaluateWithdrawalTransition(snap, WithdrawalStatus.PENDING, WithdrawalStatus.CANCELLED, workerA, actorIsServerAuthority = false)
        val apply = outcome as WithdrawalTransitionOutcome.Apply
        assertEquals(WithdrawalStatus.CANCELLED, apply.nextStatus)
        assertTrue(apply.reversalRequired)
    }

    // ---------------------------------------------------------------- IDEMPOTENCY

    @Test
    fun duplicateSameKey_reusedNotDuplicated() = runBlocking {
        credit(workerA, 100.0, "c1")
        val first = repository.requestWorkerCashoutInternal(40.0, momo, "key_1", workerA)
        val second = repository.requestWorkerCashoutInternal(40.0, momo, "key_1", workerA)
        assertTrue(first is CashoutRequestResult.RequestRecorded)
        assertTrue(second is CashoutRequestResult.RequestRecorded)
        assertEquals((first as CashoutRequestResult.RequestRecorded).withdrawalId, (second as CashoutRequestResult.RequestRecorded).withdrawalId)
        assertEquals(1, db.walletWithdrawalDao().getWithdrawalsForWorker(workerA).size)
    }

    @Test
    fun secondDistinctActiveWithdrawal_blocked() = runBlocking {
        credit(workerA, 100.0, "c1")
        repository.requestWorkerCashoutInternal(10.0, momo, "key_a", workerA)
        val second = repository.requestWorkerCashoutInternal(10.0, momo, "key_b", workerA)
        assertTrue(second is CashoutRequestResult.DuplicateActiveWithdrawal)
        assertEquals(1, db.walletWithdrawalDao().getWithdrawalsForWorker(workerA).size)
    }

    @Test
    fun blankIdempotencyKey_rejected() = runBlocking {
        credit(workerA, 100.0, "c1")
        val res = repository.requestWorkerCashoutInternal(10.0, momo, "   ", workerA)
        assertTrue(res is CashoutRequestResult.InvalidAmount)
        assertTrue(db.walletWithdrawalDao().getWithdrawalsForWorker(workerA).isEmpty())
    }

    // ---------------------------------------------------------------- BALANCE INTEGRITY

    @Test
    fun withdrawalCannotCreateMoney() = runBlocking {
        credit(workerA, 100.0, "c1")
        repository.requestWorkerCashoutInternal(60.0, momo, "k1", workerA)
        // 100 credited, 60 reserved -> available is 40, never more than the credit.
        assertEquals(40.0, balanceOf(workerA), 0.0)
    }

    @Test
    fun withdrawalCannotMakeAvailableNegative() = runBlocking {
        credit(workerA, 50.0, "c1")
        // 100 > 50 available -> rejected; available stays 50.
        val res = repository.requestWorkerCashoutInternal(100.0, momo, "k1", workerA)
        assertTrue(res is CashoutRequestResult.AmountExceedsAvailable)
        assertEquals(50.0, balanceOf(workerA), 0.0)
    }

    @Test
    fun cancelReleasesReservation_restoringFunds() = runBlocking {
        credit(workerA, 100.0, "c1")
        repository.requestWorkerCashoutInternal(60.0, momo, "k1", workerA)
        assertEquals(40.0, balanceOf(workerA), 0.0)
        val id = db.walletWithdrawalDao().getWithdrawalsForWorker(workerA).single().id
        val res = repository.cancelWorkerWithdrawalInternal(id, workerA)
        assertTrue(res is WithdrawalCancelResult.Success)
        // Reservation released -> full balance restored, funds not destroyed.
        assertEquals(100.0, balanceOf(workerA), 0.0)
        assertEquals(WithdrawalStatus.CANCELLED.value, db.walletWithdrawalDao().getWithdrawalById(id)!!.status)
    }

    /**
     * F-25.2: the "withdrawal moved under us" path returns a result, and above all it does not
     * surface as a coroutine cancellation.
     *
     * The old code threw `java.util.concurrent.CancellationException` to force a rollback. That is
     * the exception the coroutine machinery uses to unwind a scope, so callers did not see a failed
     * cancellation -- they saw their own coroutine being cancelled, and the UI path had no result
     * to show.
     */
    @Test
    fun aWithdrawalThatMovedDuringCancellationReturnsInvalidStateRatherThanCancelling() = runBlocking {
        credit(workerA, 100.0, "c1")
        repository.requestWorkerCashoutInternal(60.0, momo, "k1", workerA)
        val id = db.walletWithdrawalDao().getWithdrawalsForWorker(workerA).single().id

        // Move the row out of PENDING behind the repository's back: the guarded UPDATE then matches
        // zero rows, which is the race the throw used to signal.
        db.walletWithdrawalDao().transitionStatus(
            id = id,
            fromStatus = WithdrawalStatus.PENDING.value,
            toStatus = WithdrawalStatus.CANCELLED.value,
            timestamp = System.currentTimeMillis()
        )

        val res = repository.cancelWorkerWithdrawalInternal(id, workerA)

        assertTrue("a moved withdrawal is a state result, not a cancellation", res is WithdrawalCancelResult.InvalidState)
        // Nothing was written. A RELEASE is only ever written by a successful cancellation, so the
        // honest assertion is that there are none -- the earlier version of this line expected 1,
        // which could only be true if the request path had already released the reservation it had
        // just made. It never has: `requestWorkerCashoutInternal` writes one RESERVE and no RELEASE.
        // The line was unreachable until the compile failure above it was fixed, so it had never
        // run; it contradicted its own comment on the first execution.
        assertEquals(0, db.walletLedgerDao().getWithdrawalEntries(id).count { it.entryType == "RELEASE" })
        assertEquals(1, db.walletLedgerDao().getWithdrawalEntries(id).count { it.entryType == "RESERVE" })
    }

    @Test
    fun cancellationDoesNotCreateCreditWithoutOneMatchingLocalReservation() = runBlocking {
        val id = "WD-server-mirror"
        val reserveId = "led_${id}_reserve"
        val variants = listOf(
            emptyList(),
            listOf(WalletLedgerEntity(reserveId, workerA, "RESERVE", 4_999, id)),
            listOf(WalletLedgerEntity(reserveId, workerB, "RESERVE", 5_000, id)),
            listOf(WalletLedgerEntity(reserveId, workerA, "RESERVE", 5_000, id),
                WalletLedgerEntity("already-released", workerA, "RELEASE", 5_000, id)),
            listOf(WalletLedgerEntity(reserveId, workerA, "RESERVE", 5_000, id),
                WalletLedgerEntity("duplicate-reserve", workerA, "RESERVE", 5_000, id))
        )
        for (entries in variants) {
            // This is an isolated in-memory test database, never production user data.
            db.openHelper.writableDatabase.execSQL("DELETE FROM wallet_ledger")
            db.openHelper.writableDatabase.execSQL("DELETE FROM wallet_withdrawals")
            db.walletWithdrawalDao().insertWithdrawal(WalletWithdrawalEntity(
                id = id, workerId = workerA, amountMinor = 5_000,
                destinationMomoNumber = "256772198420", status = "PENDING", idempotencyKey = "server"
            ))
            entries.forEach { db.walletLedgerDao().insertEntry(it) }
            val result = repository.cancelWorkerWithdrawalInternal(id, workerA)
            assertTrue(result is WithdrawalCancelResult.NeedsReconciliation)
            assertEquals("PENDING", db.walletWithdrawalDao().getWithdrawalById(id)!!.status)
            assertEquals(entries.size, db.walletLedgerDao().countEntries(workerA) + db.walletLedgerDao().countEntries(workerB))
        }
    }

    @Test
    fun cancellationRejectsInconsistentLedgerAndReleaseOverflowWithoutWrites() = runBlocking {
        credit(workerA, 100.0, "credit")
        val created = repository.requestWorkerCashoutInternal(10.0, momo, "key", workerA) as CashoutRequestResult.RequestRecorded
        db.walletLedgerDao().insertEntry(WalletLedgerEntity("orphan", workerA, "RELEASE", 1, "missing"))
        assertTrue(repository.cancelWorkerWithdrawalInternal(created.withdrawalId, workerA) is WithdrawalCancelResult.NeedsReconciliation)
        assertEquals("PENDING", db.walletWithdrawalDao().getWithdrawalById(created.withdrawalId)!!.status)
        assertEquals(3, db.walletLedgerDao().countEntries(workerA))
        db.openHelper.writableDatabase.execSQL("DELETE FROM wallet_ledger WHERE id = 'orphan'")
        db.openHelper.writableDatabase.execSQL("UPDATE wallet_ledger SET amountMinor = ? WHERE id = 'credit'", arrayOf(Long.MAX_VALUE))
        db.walletLedgerDao().insertEntry(WalletLedgerEntity("extra-credit", workerA, "CREDIT", 1_000))
        assertEquals(Long.MAX_VALUE, repository.getAvailableWalletBalanceMinorFor(workerA))
        assertTrue(repository.cancelWorkerWithdrawalInternal(created.withdrawalId, workerA) is WithdrawalCancelResult.NeedsReconciliation)
        assertEquals("PENDING", db.walletWithdrawalDao().getWithdrawalById(created.withdrawalId)!!.status)
        assertEquals(3, db.walletLedgerDao().countEntries(workerA))
    }

    @Test
    fun cancellationReservesSpaceForReleaseWithinBoundedHistory() = runBlocking {
        credit(workerA, 100.0, "credit")
        val created = repository.requestWorkerCashoutInternal(10.0, momo, "key", workerA) as CashoutRequestResult.RequestRecorded
        for (i in 1..498) db.walletLedgerDao().insertEntry(WalletLedgerEntity("extra-$i", workerA, "ADJUSTMENT", 0))
        assertEquals(500, db.walletLedgerDao().countEntries(workerA))
        assertTrue(repository.cancelWorkerWithdrawalInternal(created.withdrawalId, workerA) is WithdrawalCancelResult.NeedsReconciliation)
        assertEquals("PENDING", db.walletWithdrawalDao().getWithdrawalById(created.withdrawalId)!!.status)
        assertEquals(500, db.walletLedgerDao().countEntries(workerA))
        db.openHelper.writableDatabase.execSQL("DELETE FROM wallet_ledger WHERE id = 'extra-498'")
        assertTrue(repository.cancelWorkerWithdrawalInternal(created.withdrawalId, workerA) is WithdrawalCancelResult.Success)
        assertEquals(500, db.walletLedgerDao().countEntries(workerA))
        assertEquals(10_000L, repository.getAvailableWalletBalanceMinorFor(workerA))
    }

    @Test
    fun concurrentCancellationsReleaseReservationOnlyOnce() = runBlocking {
        credit(workerA, 100.0, "credit")
        val created = repository.requestWorkerCashoutInternal(10.0, momo, "key", workerA) as CashoutRequestResult.RequestRecorded
        val results = (1..8).map { async(Dispatchers.IO) { repository.cancelWorkerWithdrawalInternal(created.withdrawalId, workerA) } }.awaitAll()
        assertEquals(1, results.count { it is WithdrawalCancelResult.Success })
        assertTrue(results.all { it is WithdrawalCancelResult.Success || it is WithdrawalCancelResult.InvalidState })
        assertEquals(3, db.walletLedgerDao().countEntries(workerA))
        assertEquals(10_000L, repository.getAvailableWalletBalanceMinorFor(workerA))
    }

    @Test
    fun failedWithdrawal_releasesReservation() = runBlocking {
        credit(workerA, 100.0, "c1")
        repository.requestWorkerCashoutInternal(60.0, momo, "k1", workerA)
        val row = db.walletWithdrawalDao().getWithdrawalsForWorker(workerA).single()
        val snap = WithdrawalSnapshot(row.id, row.workerId, row.amountMinor ?: error("valid request must have an exact withdrawal amount"), row.status)
        val outcome = evaluateWithdrawalTransition(snap, WithdrawalStatus.PENDING, WithdrawalStatus.FAILED, workerA, actorIsServerAuthority = true)
        val apply = outcome as WithdrawalTransitionOutcome.Apply
        // A FAILED disbursement must reverse the reservation, not destroy the funds.
        assertTrue(apply.reversalRequired)
    }

    @Test
    fun completedWithdrawal_debitsExactlyOnce() = runBlocking {
        credit(workerA, 100.0, "c1")
        repository.requestWorkerCashoutInternal(60.0, momo, "k1", workerA)
        val row = db.walletWithdrawalDao().getWithdrawalsForWorker(workerA).single()
        val snap = WithdrawalSnapshot(row.id, row.workerId, row.amountMinor ?: error("valid request must have an exact withdrawal amount"), row.status)
        val outcome = evaluateWithdrawalTransition(snap, WithdrawalStatus.PENDING, WithdrawalStatus.COMPLETED, workerA, actorIsServerAuthority = true)
        val apply = outcome as WithdrawalTransitionOutcome.Apply
        // Completion is NOT a reversal; the DEBIT is applied exactly once by the disbursement path.
        assertFalse(apply.reversalRequired)
        // Completing an already-COMPLETED withdrawal is a no-op terminal -> cannot pay twice.
        val already = WithdrawalSnapshot(row.id, row.workerId, row.amountMinor ?: error("valid request must have an exact withdrawal amount"), WithdrawalStatus.COMPLETED.value)
        val second = evaluateWithdrawalTransition(already, WithdrawalStatus.COMPLETED, WithdrawalStatus.COMPLETED, workerA, actorIsServerAuthority = true)
        assertTrue(second is WithdrawalTransitionOutcome.NoOpTerminal)
    }

    // ---------------------------------------------------------------- AUTHORIZATION

    @Test
    fun completionRequiresServerAuthority() = runBlocking {
        val snap = WithdrawalSnapshot("w1", workerA, 1000L, WithdrawalStatus.PENDING.value)
        val asWorker = evaluateWithdrawalTransition(snap, WithdrawalStatus.PENDING, WithdrawalStatus.COMPLETED, workerA, actorIsServerAuthority = false)
        val asServer = evaluateWithdrawalTransition(snap, WithdrawalStatus.PENDING, WithdrawalStatus.COMPLETED, workerA, actorIsServerAuthority = true)
        assertTrue(asWorker is WithdrawalTransitionOutcome.Reject)
        assertTrue(asServer is WithdrawalTransitionOutcome.Apply)
    }

    @Test
    fun cancelReleasesFunds_andNextRequestCanUseThem() = runBlocking {
        credit(workerA, 100.0, "c1")
        repository.requestWorkerCashoutInternal(100.0, momo, "k1", workerA)
        val id = db.walletWithdrawalDao().getWithdrawalsForWorker(workerA).single().id
        repository.cancelWorkerWithdrawalInternal(id, workerA)
        assertEquals(100.0, balanceOf(workerA), 0.0)
        // After cancellation the worker can request again against the restored balance.
        val res = repository.requestWorkerCashoutInternal(100.0, momo, "k2", workerA)
        assertTrue(res is CashoutRequestResult.RequestRecorded)
    }

    @Test
    fun nullableLegacyAmountsFailClosedEvenWithoutRecoveryMarkers() = runBlocking {
        credit(workerA, 100.0, "usable-credit")
        val created = repository.requestWorkerCashoutInternal(10.0, momo, "known-key", workerA)
            as CashoutRequestResult.RequestRecorded
        db.walletLedgerDao().insertEntry(WalletLedgerEntity(
            id = "unavailable-ledger", workerId = workerA, entryType = "ADJUSTMENT", amountMinor = null
        ))
        db.walletWithdrawalDao().insertWithdrawal(WalletWithdrawalEntity(
            id = "unavailable-withdrawal", workerId = workerA, amountMinor = null,
            destinationMomoNumber = "", status = "PENDING", idempotencyKey = "unavailable-key"
        ))

        assertFalse(db.walletRecoveryDao().hasUnresolvedWalletRecovery(workerA))
        assertEquals(null, repository.getAvailableWalletBalanceMinorFor(workerA))
        assertTrue(repository.requestWorkerCashoutInternal(1.0, momo, "new-key", workerA) is CashoutRequestResult.LocalHistoryUnavailable)
        assertTrue(repository.cancelWorkerWithdrawalInternal(created.withdrawalId, workerA) is WithdrawalCancelResult.NeedsReconciliation)
        assertTrue(repository.cancelWorkerWithdrawalInternal("unavailable-withdrawal", workerA) is WithdrawalCancelResult.NeedsReconciliation)
        assertTrue(repository.observeLocalWithdrawalsFor(workerA).first() is SkillsExchangeRepository.LocalWalletWithdrawals.NeedsReconciliation)
        assertEquals(0, db.walletWithdrawalDao().transitionStatus("unavailable-withdrawal", "PENDING", "CANCELLED"))
    }

    @Test
    fun quarantinedWalletBlocksLocalCashoutCancellationAndStatement() = runBlocking {
        credit(workerA, 100.0, "quarantine-credit")
        val created = repository.requestWorkerCashoutInternal(10.0, momo, "existing-key", workerA)
        assertTrue(created is CashoutRequestResult.RequestRecorded)
        val id = (created as CashoutRequestResult.RequestRecorded).withdrawalId
        db.openHelper.writableDatabase.execSQL(
            "INSERT INTO wallet_quarantine (workerId, reason) VALUES (?, ?)",
            arrayOf(workerA, "LEGACY_AMOUNT_REVIEW")
        )
        assertTrue(repository.requestWorkerCashoutInternal(10.0, momo, "existing-key", workerA) is CashoutRequestResult.NeedsReconciliation)
        assertTrue(repository.requestWorkerCashoutInternal(10.0, momo, "another-key", workerA) is CashoutRequestResult.NeedsReconciliation)
        assertTrue(repository.cancelWorkerWithdrawalInternal(id, workerA) is WithdrawalCancelResult.NeedsReconciliation)
        assertEquals(null, repository.getAvailableWalletBalanceMinorFor(workerA))
        assertTrue(repository.observeLocalWithdrawalsFor(workerA).first() is SkillsExchangeRepository.LocalWalletWithdrawals.NeedsReconciliation)
        assertEquals("PENDING", db.walletWithdrawalDao().getWithdrawalById(id)!!.status)
        assertEquals(2, db.walletLedgerDao().getEntriesForWorker(workerA).size)
        assertEquals(0, db.walletWithdrawalDao().transitionStatus(id, "PENDING", "CANCELLED"))
        credit(workerB, 50.0, "healthy-credit")
        repository.clearAllUserData()
        assertEquals(2, db.walletLedgerDao().countEntries(workerA))
        assertEquals("PENDING", db.walletWithdrawalDao().getWithdrawalById(id)!!.status)
        // Another worker remains usable and cannot cancel the affected worker's withdrawal.
        assertTrue(repository.requestWorkerCashoutInternal(10.0, momo, "healthy-key", workerB) is CashoutRequestResult.RequestRecorded)
        assertTrue(repository.cancelWorkerWithdrawalInternal(id, workerB) is WithdrawalCancelResult.NotAuthorized)
    }

    @Test
    fun recoveryWithoutQuarantineMarkerStillBlocksWalletAndProtectsHistory() = runBlocking {
        credit(workerA, 100.0, "affected-credit")
        credit(workerB, 50.0, "other-credit")
        val created = repository.requestWorkerCashoutInternal(10.0, momo, "key", workerA) as CashoutRequestResult.RequestRecorded
        db.openHelper.writableDatabase.execSQL(
            "INSERT INTO wallet_amount_recovery (sourceTable, sourceId, workerId, valueType, originalText) VALUES (?, ?, ?, ?, ?)",
            arrayOf("wallet_ledger", "old-entry", workerA, "text", "unknown")
        )
        assertEquals(0, db.walletRecoveryDao().countQuarantine(workerA))
        assertTrue(db.walletRecoveryDao().hasUnresolvedWalletRecovery(workerA))
        assertTrue(repository.requestWorkerCashoutInternal(1.0, momo, "new", workerA) is CashoutRequestResult.NeedsReconciliation)
        assertTrue(repository.cancelWorkerWithdrawalInternal(created.withdrawalId, workerA) is WithdrawalCancelResult.NeedsReconciliation)
        assertEquals(null, repository.getAvailableWalletBalanceMinorFor(workerA))
        assertTrue(repository.observeLocalWithdrawalsFor(workerA).first() is SkillsExchangeRepository.LocalWalletWithdrawals.NeedsReconciliation)
        assertEquals(0, db.walletWithdrawalDao().transitionStatus(created.withdrawalId, "PENDING", "CANCELLED"))
        val syncChanges = db.runInTransaction<Int> {
            db.walletWithdrawalDao().transitionStatusSync(created.withdrawalId, "PENDING", "CANCELLED")
        }
        assertEquals(0, syncChanges)
        repository.clearAllUserData()
        assertEquals(2, db.walletLedgerDao().countEntries(workerA))
        assertEquals(1, db.walletLedgerDao().countEntries(workerB))
        assertEquals("PENDING", db.walletWithdrawalDao().getWithdrawalById(created.withdrawalId)!!.status)
        assertEquals("unknown", db.walletRecoveryDao().getRecoveryRecords(workerA).single().originalText)
    }

    @Test
    fun walletRecoveryReadNeverReturnsTruncatedEvidenceAsComplete() = runBlocking {
        val sql = db.openHelper.writableDatabase
        for (i in 0 until 500) {
            sql.execSQL(
                "INSERT INTO wallet_amount_recovery (sourceTable, sourceId, workerId, valueType, originalText) VALUES (?, ?, ?, ?, ?)",
                arrayOf("wallet_ledger", "entry_$i", workerA, "text", "original_$i")
            )
        }
        assertEquals(500, db.walletRecoveryDao().getRecoveryRecords(workerA).size)
        assertTrue(db.walletRecoveryDao().getRecoveryRecords(workerB).isEmpty())
        sql.execSQL(
            "INSERT INTO wallet_amount_recovery (sourceTable, sourceId, workerId, valueType, originalText) VALUES (?, ?, ?, ?, ?)",
            arrayOf("wallet_ledger", "entry_500", workerA, "text", "original_500")
        )
        try {
            db.walletRecoveryDao().getRecoveryRecords(workerA)
            throw AssertionError("a partial recovery list must not be returned as complete")
        } catch (expected: IllegalStateException) {
            assertEquals("wallet_recovery_history_too_large", expected.message)
        }
        assertEquals(501, db.walletRecoveryDao().countRecoveryRecords(workerA))
        assertTrue(db.walletRecoveryDao().hasUnresolvedWalletRecovery(workerA))
        assertTrue(db.walletRecoveryDao().getRecoveryRecords(workerB).isEmpty())
    }

    @Test
    fun profileUpdateAndUniquePhoneConflictCannotCascadeWalletEvidence() = runBlocking {
        credit(workerA, 100.0, "credit")
        val created = repository.requestWorkerCashoutInternal(10.0, momo, "key", workerA) as CashoutRequestResult.RequestRecorded
        db.openHelper.writableDatabase.execSQL("INSERT INTO wallet_quarantine (workerId, reason) VALUES (?, ?)", arrayOf(workerA, "LEGACY_AMOUNT_REVIEW"))
        db.openHelper.writableDatabase.execSQL(
            "INSERT INTO wallet_amount_recovery (sourceTable, sourceId, workerId, valueType, originalReal) VALUES (?, ?, ?, ?, ?)",
            arrayOf("wallet_ledger", "original", workerA, "real", 1.125)
        )
        val original = db.userProfileDao().getUserProfile(workerA).first()!!
        repository.saveUserProfile(original.copy(fullName = "Updated"))
        assertEquals("Updated", db.userProfileDao().getUserProfile(workerA).first()!!.fullName)
        assertEquals(1, db.walletRecoveryDao().countQuarantine(workerA))
        assertEquals(1.125, db.walletRecoveryDao().getRecoveryRecords(workerA).single().originalReal!!, 0.0)
        assertEquals(2, db.walletLedgerDao().countEntries(workerA))
        assertEquals("PENDING", db.walletWithdrawalDao().getWithdrawalById(created.withdrawalId)!!.status)
        val other = db.userProfileDao().getUserProfile(workerB).first()!!
        var refused = false
        try {
            repository.saveUserProfile(other.copy(phoneNumber = original.phoneNumber))
        } catch (_: Exception) {
            refused = true
        }
        assertTrue("conflicting phone must not replace another profile", refused)
        refused = false
        try {
            repository.saveUserProfile(other.copy(id = "new_profile", phoneNumber = original.phoneNumber))
        } catch (_: Exception) {
            refused = true
        }
        assertTrue("a new id with another profile's phone must also be refused", refused)
        assertEquals(null, db.userProfileDao().getUserProfile("new_profile").first())
        assertEquals(1, db.walletRecoveryDao().countQuarantine(workerA))
        assertEquals(1.125, db.walletRecoveryDao().getRecoveryRecords(workerA).single().originalReal!!, 0.0)
        assertEquals(2, db.walletLedgerDao().countEntries(workerA))
        assertEquals(other.phoneNumber, db.userProfileDao().getUserProfile(workerB).first()!!.phoneNumber)
    }

    @Test
    fun logoutCacheClearPreservesWalletHistoryWithoutQuarantine() = runBlocking {
        credit(workerA, 100.0, "healthy-credit")
        val created = repository.requestWorkerCashoutInternal(10.0, momo, "healthy-key", workerA) as CashoutRequestResult.RequestRecorded
        assertFalse(db.walletRecoveryDao().hasUnresolvedWalletRecovery(workerA))
        repository.clearAllUserData()
        assertTrue(db.userProfileDao().getUserProfile(workerA).first() != null)
        assertEquals(2, db.walletLedgerDao().countEntries(workerA))
        assertEquals("PENDING", db.walletWithdrawalDao().getWithdrawalById(created.withdrawalId)!!.status)
        db.openHelper.readableDatabase.query("PRAGMA foreign_key_check").use { assertEquals(0, it.count) }
    }

    @Test
    fun logoutCacheClearKeepsWalletParentsAndTypedRecoveryButClearsEmptyProfiles() = runBlocking {
        credit(workerA, 100.0, "credit")
        val created = repository.requestWorkerCashoutInternal(10.0, momo, "key", workerA) as CashoutRequestResult.RequestRecorded
        db.openHelper.writableDatabase.execSQL("INSERT INTO wallet_quarantine (workerId, reason) VALUES (?, ?)", arrayOf(workerA, "LEGACY_AMOUNT_REVIEW"))
        db.openHelper.writableDatabase.execSQL(
            "INSERT INTO wallet_amount_recovery (sourceTable, sourceId, workerId, valueType, originalText) VALUES (?, ?, ?, ?, ?)",
            arrayOf("wallet_ledger", "original", workerA, "text", "not-a-number")
        )
        assertTrue(repository.hasLocalWalletHistory(workerA))
        assertFalse(repository.hasLocalWalletHistory(workerB))
        repository.clearAllUserData()
        assertTrue(db.userProfileDao().getUserProfile(workerA).first() != null)
        assertEquals(null, db.userProfileDao().getUserProfile(workerB).first())
        assertEquals(1, db.walletRecoveryDao().countQuarantine(workerA))
        assertEquals("not-a-number", db.walletRecoveryDao().getRecoveryRecords(workerA).single().originalText)
        assertEquals(2, db.walletLedgerDao().countEntries(workerA))
        assertEquals("PENDING", db.walletWithdrawalDao().getWithdrawalById(created.withdrawalId)!!.status)
        assertTrue(repository.hasLocalWalletHistory(workerA))
        assertTrue(repository.requestWorkerCashoutInternal(10.0, momo, "key", workerA) is CashoutRequestResult.NeedsReconciliation)
        db.openHelper.readableDatabase.query("PRAGMA foreign_key_check").use { assertEquals(0, it.count) }
    }

    @Test
    fun accountDeletionPreflightDetectsEachKindOfLocalWalletEvidence() = runBlocking {
        assertFalse(repository.hasLocalWalletHistory(workerA))
        assertFalse(repository.hasAnyLocalQuoteOrDisputeRecovery())
        val sql = db.openHelper.writableDatabase
        val cases = listOf(
            "INSERT INTO wallet_ledger (id, workerId, entryType, amountMinor, description, createdAt) VALUES ('e', '$workerA', 'CREDIT', 1, '', 0)" to "wallet_ledger",
            "INSERT INTO wallet_withdrawals (id, workerId, amountMinor, destinationMomoNumber, status, idempotencyKey, createdAt, updatedAt) VALUES ('w', '$workerA', 1, '', 'PENDING', 'k', 0, 0)" to "wallet_withdrawals",
            "INSERT INTO wallet_quarantine (workerId, reason) VALUES ('$workerA', 'review')" to "wallet_quarantine",
            "INSERT INTO wallet_amount_recovery (sourceTable, sourceId, workerId, valueType) VALUES ('wallet_ledger', 'e', '$workerA', 'text')" to "wallet_amount_recovery"
        )
        for ((insert, table) in cases) {
            sql.execSQL(insert)
            assertTrue("$table must block local account deletion", repository.hasLocalWalletHistory(workerA))
            assertFalse("other account must not be confused with this one", repository.hasLocalWalletHistory(workerB))
            sql.execSQL("DELETE FROM $table")
        }
        assertFalse(repository.hasLocalWalletHistory(workerA))
    }

    @Test
    fun concurrentSameKeyRetriesReuseOneReservation() = runBlocking {
        credit(workerA, 100.0, "credit")
        val results = (1..8).map {
            async(Dispatchers.IO) { repository.requestWorkerCashoutInternal(10.0, momo, "same-key", workerA) }
        }.awaitAll()
        assertTrue(results.all { it is CashoutRequestResult.RequestRecorded })
        assertEquals(1, results.map { (it as CashoutRequestResult.RequestRecorded).withdrawalId }.distinct().size)
        assertEquals(1, db.walletWithdrawalDao().countWithdrawals(workerA))
        assertEquals(2, db.walletLedgerDao().countEntries(workerA))
        assertEquals(9000L, repository.getAvailableWalletBalanceMinorFor(workerA))
    }

    @Test
    fun retryKeyCannotBeReusedForDifferentAmountOrDestination() = runBlocking {
        credit(workerA, 100.0, "credit")
        val first = repository.requestWorkerCashoutInternal(10.0, momo, "retry-key", workerA)
        assertTrue(first is CashoutRequestResult.RequestRecorded)
        val same = repository.requestWorkerCashoutInternal(10.0, "+256772198420", "retry-key", workerA)
        assertEquals((first as CashoutRequestResult.RequestRecorded).withdrawalId,
            (same as CashoutRequestResult.RequestRecorded).withdrawalId)
        assertTrue(repository.requestWorkerCashoutInternal(11.0, momo, "retry-key", workerA) is CashoutRequestResult.IdempotencyConflict)
        assertTrue(repository.requestWorkerCashoutInternal(10.0, "+256700000001", "retry-key", workerA) is CashoutRequestResult.IdempotencyConflict)
        assertTrue(repository.requestWorkerCashoutInternal(Double.NaN, momo, "retry-key", workerA) is CashoutRequestResult.InvalidAmount)
        assertTrue(repository.requestWorkerCashoutInternal(10.0, "", "retry-key", workerA) is CashoutRequestResult.DestinationNotSet)
        assertEquals(1, db.walletWithdrawalDao().countWithdrawals(workerA))
        assertEquals(2, db.walletLedgerDao().countEntries(workerA))
        assertEquals(9_000L, repository.getAvailableWalletBalanceMinorFor(workerA) ?: -1L)
    }

    @Test
    fun activeRetryRequiresIntactMatchingLocalReservation() = runBlocking {
        credit(workerA, 100.0, "credit")
        db.walletWithdrawalDao().insertWithdrawal(WalletWithdrawalEntity(
            id = "mirrored", workerId = workerA, amountMinor = 1_000,
            destinationMomoNumber = "256772198420", status = "PENDING", idempotencyKey = "retry"
        ))
        suspend fun retry() = repository.requestWorkerCashoutInternal(10.0, momo, "retry", workerA)
        assertTrue(retry() is CashoutRequestResult.LocalHistoryUnavailable) // no reserve
        db.walletLedgerDao().insertEntry(WalletLedgerEntity("unexpected-id", workerA, "RESERVE", 1_000, "mirrored"))
        assertTrue(retry() is CashoutRequestResult.LocalHistoryUnavailable) // not the locally created reserve
        db.openHelper.writableDatabase.execSQL("DELETE FROM wallet_ledger WHERE id = 'unexpected-id'")
        db.walletLedgerDao().insertEntry(WalletLedgerEntity("led_mirrored_reserve", workerA, "RESERVE", 500, "mirrored"))
        assertTrue(retry() is CashoutRequestResult.LocalHistoryUnavailable) // wrong amount
        db.openHelper.writableDatabase.execSQL("UPDATE wallet_ledger SET amountMinor = 1000 WHERE id = 'led_mirrored_reserve'")
        assertTrue(retry() is CashoutRequestResult.RequestRecorded)
        db.walletLedgerDao().insertEntry(WalletLedgerEntity("release", workerA, "RELEASE", 1_000, "mirrored"))
        assertTrue(retry() is CashoutRequestResult.LocalHistoryUnavailable) // active but released
        assertEquals(1, db.walletWithdrawalDao().countWithdrawals(workerA))
        assertEquals(3, db.walletLedgerDao().countEntries(workerA))
    }

    @Test
    fun activeRetryRejectsForeignLifecycleRowsAndMultipleActiveWithdrawals() = runBlocking {
        credit(workerA, 100.0, "credit-a")
        credit(workerB, 100.0, "credit-b")
        val first = repository.requestWorkerCashoutInternal(10.0, momo, "retry", workerA) as CashoutRequestResult.RequestRecorded
        db.walletLedgerDao().insertEntry(WalletLedgerEntity("foreign", workerB, "ADJUSTMENT", 0, first.withdrawalId))
        assertTrue(repository.requestWorkerCashoutInternal(10.0, momo, "retry", workerA) is CashoutRequestResult.LocalHistoryUnavailable)
        assertTrue(repository.cancelWorkerWithdrawalInternal(first.withdrawalId, workerA) is WithdrawalCancelResult.NeedsReconciliation)
        db.openHelper.writableDatabase.execSQL("DELETE FROM wallet_ledger WHERE id = 'foreign'")
        db.walletWithdrawalDao().insertWithdrawal(WalletWithdrawalEntity(
            id = "second", workerId = workerA, amountMinor = 500,
            destinationMomoNumber = "256772198420", status = "PROCESSING", idempotencyKey = "other"
        ))
        assertTrue(repository.requestWorkerCashoutInternal(10.0, momo, "retry", workerA) is CashoutRequestResult.LocalHistoryUnavailable)
        assertTrue(repository.requestWorkerCashoutInternal(10.0, momo, "new", workerA) is CashoutRequestResult.LocalHistoryUnavailable)
        assertEquals(2, db.walletWithdrawalDao().countWithdrawals(workerA))
        assertEquals(2, db.walletLedgerDao().countEntries(workerA))
    }

    @Test
    fun terminalRetryReturnsOriginalStatusRatherThanCreatingANewRequest() = runBlocking {
        credit(workerA, 100.0, "credit")
        val created = repository.requestWorkerCashoutInternal(10.0, momo, "retry", workerA) as CashoutRequestResult.RequestRecorded
        assertTrue(repository.cancelWorkerWithdrawalInternal(created.withdrawalId, workerA) is WithdrawalCancelResult.Success)
        val retry = repository.requestWorkerCashoutInternal(10.0, momo, "retry", workerA) as CashoutRequestResult.RequestRecorded
        assertEquals(created.withdrawalId, retry.withdrawalId)
        assertEquals("CANCELLED", retry.status)
        assertEquals(1, db.walletWithdrawalDao().countWithdrawals(workerA))
        assertEquals(3, db.walletLedgerDao().countEntries(workerA))
    }

    @Test
    fun duplicateHistoricalRetryKeysDoNotGuessWhichWithdrawalToReuse() = runBlocking {
        credit(workerA, 100.0, "credit")
        for (id in listOf("old-one", "old-two")) {
            db.walletWithdrawalDao().insertWithdrawal(WalletWithdrawalEntity(
                id = id, workerId = workerA, amountMinor = 1_000,
                destinationMomoNumber = "256772198420", status = "CANCELLED", idempotencyKey = "ambiguous"
            ))
        }
        assertTrue(repository.requestWorkerCashoutInternal(10.0, momo, "ambiguous", workerA) is CashoutRequestResult.LocalHistoryUnavailable)
        assertEquals(2, db.walletWithdrawalDao().countWithdrawals(workerA))
        assertEquals(1, db.walletLedgerDao().countEntries(workerA))
    }

    @Test
    fun sameIdempotencyKeyCanBeUsedByDifferentWorkers() = runBlocking {
        credit(workerA, 100.0, "credit_a")
        credit(workerB, 100.0, "credit_b")
        val first = repository.requestWorkerCashoutInternal(10.0, momo, "shared-key", workerA)
        val second = repository.requestWorkerCashoutInternal(10.0, momo, "shared-key", workerB)
        assertTrue(first is CashoutRequestResult.RequestRecorded)
        assertTrue(second is CashoutRequestResult.RequestRecorded)
        assertFalse((first as CashoutRequestResult.RequestRecorded).withdrawalId == (second as CashoutRequestResult.RequestRecorded).withdrawalId)
        assertEquals(1, db.walletWithdrawalDao().countWithdrawals(workerA))
        assertEquals(1, db.walletWithdrawalDao().countWithdrawals(workerB))
    }

    @Test
    fun localCashoutDoesNotUseTruncatedLedger() = runBlocking {
        db.walletLedgerDao().insertEntry(WalletLedgerEntity("first", workerA, "CREDIT", 10000, createdAt = 0))
        for (i in 1..499) {
            db.walletLedgerDao().insertEntry(WalletLedgerEntity("entry_$i", workerA, "ADJUSTMENT", 0, createdAt = i.toLong()))
        }
        // The 501st row exhausts the balance, but is omitted by the 500-row DAO read.
        db.walletLedgerDao().insertEntry(WalletLedgerEntity("last", workerA, "DEBIT", 10000, createdAt = 500))
        assertEquals(null, repository.getAvailableWalletBalanceMinorFor(workerA))
        assertTrue(repository.requestWorkerCashoutInternal(1.0, momo, "key", workerA) is CashoutRequestResult.LocalHistoryUnavailable)
        assertTrue(db.walletWithdrawalDao().getWithdrawalsForWorker(workerA).isEmpty())
    }

    @Test
    fun localCashoutDoesNotUseTruncatedWithdrawalHistory() = runBlocking {
        credit(workerA, 100.0, "credit")
        for (i in 0..200) {
            db.walletWithdrawalDao().insertWithdrawal(WalletWithdrawalEntity(
                id = "old_$i", workerId = workerA, amountMinor = 100,
                destinationMomoNumber = "256772198420", status = if (i == 0) "PENDING" else "CANCELLED",
                idempotencyKey = "key_$i", createdAt = i.toLong(), updatedAt = i.toLong()
            ))
        }
        // Old active request and old retry key both fall outside the 200-row window.
        assertTrue(repository.requestWorkerCashoutInternal(1.0, momo, "key_0", workerA) is CashoutRequestResult.LocalHistoryUnavailable)
        assertTrue(repository.requestWorkerCashoutInternal(1.0, momo, "new_key", workerA) is CashoutRequestResult.LocalHistoryUnavailable)
        assertEquals(201, db.walletWithdrawalDao().countWithdrawals(workerA))
    }

    @Test
    fun unknownWithdrawalStateDoesNotAuthorizeAnotherRequest() = runBlocking {
        credit(workerA, 100.0, "credit")
        db.walletWithdrawalDao().insertWithdrawal(WalletWithdrawalEntity(
            id = "unknown", workerId = workerA, amountMinor = 100,
            destinationMomoNumber = "256772198420", status = "UNKNOWN",
            idempotencyKey = "old-key"
        ))
        assertTrue(repository.requestWorkerCashoutInternal(1.0, momo, "new-key", workerA) is CashoutRequestResult.LocalHistoryUnavailable)
        assertEquals(1, db.walletWithdrawalDao().countWithdrawals(workerA))
    }

    @Test
    fun orphanedOrMismatchedReservationReleaseMakesBalanceUnavailable() = runBlocking {
        credit(workerA, 100.0, "credit")
        db.walletLedgerDao().insertEntry(WalletLedgerEntity("orphan", workerA, "RELEASE", 5_000, "wd-missing"))
        assertEquals(null, repository.getAvailableWalletBalanceMinorFor(workerA))
        assertTrue(repository.requestWorkerCashoutInternal(10.0, momo, "new", workerA) is CashoutRequestResult.LocalHistoryUnavailable)
        assertEquals(0, db.walletWithdrawalDao().countWithdrawals(workerA))

        // Reset only this isolated in-memory test fixture, not a production wallet.
        db.openHelper.writableDatabase.execSQL("DELETE FROM wallet_ledger")
        credit(workerA, 100.0, "credit")
        db.walletLedgerDao().insertEntry(WalletLedgerEntity("reserve", workerA, "RESERVE", 5_000, "wd-1"))
        db.walletLedgerDao().insertEntry(WalletLedgerEntity("release", workerA, "RELEASE", 4_999, "wd-1"))
        assertEquals(null, repository.getAvailableWalletBalanceMinorFor(workerA))
        assertTrue(repository.requestWorkerCashoutInternal(10.0, momo, "new", workerA) is CashoutRequestResult.LocalHistoryUnavailable)
    }

    @Test
    fun inconsistentOrOverflowingLocalLedgerDoesNotAuthorizeCashout() = runBlocking {
        db.walletLedgerDao().insertEntry(WalletLedgerEntity("max", workerA, "CREDIT", Long.MAX_VALUE))
        db.walletLedgerDao().insertEntry(WalletLedgerEntity("extra", workerA, "CREDIT", 1))
        assertEquals(null, repository.getAvailableWalletBalanceMinorFor(workerA))
        assertTrue(repository.requestWorkerCashoutInternal(1.0, momo, "key", workerA) is CashoutRequestResult.LocalHistoryUnavailable)
        assertTrue(db.walletWithdrawalDao().getWithdrawalsForWorker(workerA).isEmpty())
        db.walletLedgerDao().insertEntry(WalletLedgerEntity("bad_kind", workerB, "UNKNOWN", 1))
        assertEquals(null, repository.getAvailableWalletBalanceMinorFor(workerB))
        assertTrue(repository.requestWorkerCashoutInternal(1.0, momo, "key2", workerB) is CashoutRequestResult.LocalHistoryUnavailable)
    }

    // ---------------------------------------------------------------- PURE CORE

    @Test
    fun checkedBalanceRequiresMatchingUniqueReservationsAndReleases() {
        val credit = WalletLedgerEntrySnapshot("CREDIT", 10_000)
        val reserve = WalletLedgerEntrySnapshot("RESERVE", 5_000, "wd-1")
        val release = WalletLedgerEntrySnapshot("RELEASE", 5_000, "wd-1")
        assertEquals(10_000L, checkedAvailableBalanceMinor(listOf(credit, reserve, release)) ?: -1L)
        for (invalid in listOf(
            listOf(credit, release),
            listOf(credit, reserve, release, release),
            listOf(credit, reserve, reserve),
            listOf(credit, reserve, release.copy(amountMinor = 4_999)),
            listOf(credit, reserve.copy(withdrawalId = null)),
            listOf(credit, reserve.copy(amountMinor = 0))
        )) assertEquals(null, checkedAvailableBalanceMinor(invalid))
    }

    @Test
    fun availableBalance_mathIsAuditable() {
        val entries = listOf(
            WalletLedgerEntrySnapshot(LedgerEntryType.CREDIT.value, 10000L),
            WalletLedgerEntrySnapshot(LedgerEntryType.RESERVE.value, 3000L),
            WalletLedgerEntrySnapshot(LedgerEntryType.RELEASE.value, 3000L),
            WalletLedgerEntrySnapshot(LedgerEntryType.DEBIT.value, 2000L)
        )
        // 100 - 30 (reserve) + 30 (release) - 20 (debit) = 80
        assertEquals(8000L, computeAvailableBalanceMinor(entries))
    }

    @Test
    fun negativeAvailableBalance_clampedToZero() {
        val entries = listOf(WalletLedgerEntrySnapshot(LedgerEntryType.DEBIT.value, 5000L))
        assertEquals(0L, computeAvailableBalanceMinor(entries))
    }
}



