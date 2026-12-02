package com.example.data

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.db.AppDatabase
import com.example.data.db.NotificationEntity
import com.example.data.db.UserProfileEntity
import com.example.data.remote.FirebaseService
import com.example.data.repository.SkillsExchangeRepository
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * F-16.1: an in-app notification is for THIS device's account, and writing one for somebody else
 * used to throw.
 *
 * `notifications` has `ForeignKey(UserProfileEntity, childColumns = ["userId"], onDelete = CASCADE)`.
 * The drawer only ever reads the signed-in uid's rows. Six call sites were nonetheless addressed to
 * other people — the assigned provider, the worker who quoted, the dispute reporter, the "other
 * party" in a dispute — and on the actor's own device those ids have no `user_profiles` row at all
 * (providers are seeded into `service_providers`; a `user_profiles` row exists only for an account
 * that has signed in here). So the insert violated the foreign key.
 *
 * The consequence was not a missing notification. `updateEscrowStatus` is not transactional and its
 * ViewModel caller is a bare `viewModelScope.launch`, so the `SQLiteConstraintException` propagated
 * to the coroutine after the escrow transition had already been written — an uncaught exception in
 * the middle of a real operation, for the sake of a row nobody could read.
 *
 * These tests are behaviour, not source-shape: they drive the real Room database with foreign keys
 * enabled and assert what is stored.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class NotificationRecipientF16Test {

    private lateinit var db: AppDatabase
    private lateinit var repository: SkillsExchangeRepository

    @Before
    fun setUp() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        db = Room.inMemoryDatabaseBuilder(context, AppDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        repository = SkillsExchangeRepository(db, FirebaseService())
    }

    @After
    fun tearDown() {
        db.close()
    }

    private suspend fun profile(id: String) {
        db.userProfileDao().insertUserProfile(
            UserProfileEntity(
                id = id,
                phoneNumber = "+2567${id.hashCode().toString().takeLast(8).padStart(8, '0')}",
                fullName = "Person $id",
                district = "Kampala",
                initialRole = "CLIENT"
            )
        )
    }

    private fun notification(id: String, recipient: String) = NotificationEntity(
        id = id,
        userId = recipient,
        type = "PAYMENT_STATUS",
        title = "Payment Released",
        body = "Funds released",
        jobId = "job_1",
        createdAt = 1L
    )

    /**
     * The defect, stated as the thing that must no longer happen.
     *
     * Before the fix this call threw `SQLiteConstraintException: FOREIGN KEY constraint failed` and
     * took the caller's coroutine with it. It must now return normally and store nothing.
     */
    @Test
    fun `a notification for an account this device does not hold is refused, not thrown`() = runBlocking {
        profile("resident_1")

        val stored = repository.createNotification(notification("n1", "worker_not_on_this_device"))

        assertTrue("an undeliverable notification must not report success", !stored)
        assertEquals(0, repository.getNotificationsForUser("worker_not_on_this_device").first().size)
    }

    /**
     * The same call made directly against the DAO, to prove the foreign key really is what would
     * fail. This is the evidence that the guard above is load-bearing rather than decorative: if
     * Room were ignoring the constraint, the defect would not have existed.
     */
    @Test
    fun `the raw insert really is what violated the foreign key`() = runBlocking {
        profile("resident_1")

        val threw = try {
            db.notificationDao().insertNotification(notification("n2", "worker_not_on_this_device"))
            false
        } catch (e: Exception) {
            true
        }

        assertTrue("expected the foreign key to reject an unknown userId", threw)
        assertEquals(0, repository.getNotificationsForUser("worker_not_on_this_device").first().size)
    }

    /** The account this device does hold still gets its notification. */
    @Test
    fun `a notification for the device's own account is stored`() = runBlocking {
        profile("resident_1")

        val stored = repository.createNotification(notification("n3", "resident_1"))

        assertTrue(stored)
        assertEquals(1, repository.getNotificationsForUser("resident_1").first().size)
    }

    /** A blank recipient can never satisfy the foreign key, so it is refused before the query. */
    @Test
    fun `a blank recipient is refused`() = runBlocking {
        assertTrue(!repository.createNotification(notification("n4", "")))
        assertEquals(0, repository.getNotificationsForUser("").first().size)
    }

    /**
     * The drawer's read is scoped to the signed-in uid, so even a row that did get stored for
     * another account would be invisible. This pins that second half, so a future change cannot
     * "fix" the guard by widening the read instead.
     */
    @Test
    fun `the drawer never reads another account's notifications`() = runBlocking {
        profile("resident_1")
        profile("someone_else")
        repository.createNotification(notification("n5", "someone_else"))

        assertEquals(0, repository.getNotificationsForUser("resident_1").first().size)
        assertEquals(1, repository.getNotificationsForUser("someone_else").first().size)
    }
}
