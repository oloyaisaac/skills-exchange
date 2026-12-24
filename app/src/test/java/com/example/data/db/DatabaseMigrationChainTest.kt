package com.example.data.db

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import androidx.room.Room
import androidx.room.migration.Migration
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * R04-P2-02: the whole Room migration chain is executed, not just one hop.
 *
 * The database starts as a real version-11 file built from `src/test/resources/migration/
 * v11_baseline.sql`, is seeded with a row, and is then opened through `AppDatabase` with the
 * production migration array. Room runs 11 → 38 and, because `exportSchema` is on and the entity
 * classes are the contract, validates the result: a column, index or foreign key that a migration
 * forgets makes `Room.openHelper.writableDatabase` throw `IllegalStateException("Migration didn't
 * properly handle ...")`, which fails this test.
 *
 * This is the test that caught the defect fixed alongside it: `MIGRATION_13_14` recreated
 * `job_posts` without the `photos` and `scheduledAt` columns the entity declares, so every upgrade
 * from v11–v13 produced a table Room could not validate (and `SELECT *` silently dropped the two
 * columns for any row that survived).
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class DatabaseMigrationChainTest {

    private val dbName = "migration_chain_test.db"
    private lateinit var context: Context
    private var db: AppDatabase? = null

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
        context.deleteDatabase(dbName)
    }

    @After
    fun tearDown() {
        db?.close()
        context.deleteDatabase(dbName)
    }

    private fun installV11Baseline() {
        val file = context.getDatabasePath(dbName)
        file.parentFile?.mkdirs()
        val raw = SQLiteDatabase.openOrCreateDatabase(file, null)
        val sql = readResource("migration/v11_baseline.sql")
            // The baseline is a documented file, so its `--` comments are stripped before the
            // statements are split on the statement terminator.
            .lines()
            .filterNot { it.trimStart().startsWith("--") }
            .joinToString("\n")
        sql.split(";").map { it.trim() }.filter { it.isNotEmpty() }.forEach { raw.execSQL(it) }
        raw.version = 11
        raw.execSQL(
            "INSERT INTO job_posts (" +
                "id, title, category, description, postedByResident, district, budget, urgency, " +
                "status, assignedProviderId, assignedProviderName, createdTimestamp, estimatedHours, " +
                "materialsCost, safetyFee, escrowStatus, doorstepPin) VALUES (" +
                "'job_v11', 'Fix the tap', 'PLUMBING', 'Kitchen tap drips', 'Robert K.', 'Kampala', " +
                "50000.0, 'NORMAL', 'IN_PROGRESS', NULL, NULL, 1700000000000, 2.0, 0.0, 0.0, " +
                "'FUNDS_LOCKED_IN_ESCROW', '1234')"
        )
        raw.execSQL(
            "INSERT INTO service_providers (" +
                "id, name, tagline, category, neighborhood, residenceYears, hourlyRate, " +
                "distanceMiles, rating, completedJobsCount, avgResponseTime, isVerifiedResident, " +
                "isBackgroundChecked, bio, skillsCsv, latitude, longitude, endorsementsCount, " +
                "nationalIdNumber, idDocumentUrl, selfieVerificationUrl, kycStatus, isActivated, " +
                "momoNumber, momoProvider, walletBalance) VALUES (" +
                "'prov_v11', 'Alice', 'Plumber', 'PLUMBING', 'Kampala', 4, 50.0, 1.0, 4.5, 12, " +
                "'1h', 1, 1, 'bio', 'plumbing', 0.3, 32.6, 3, 'UG-1', 'u1', 'u2', 'APPROVED', 1, " +
                "'+256700000000', 'MTN_MOMO', 100.0)"
        )
        raw.close()
    }

    private fun readResource(path: String): String =
        javaClass.classLoader!!.getResourceAsStream(path)!!.bufferedReader().use { it.readText() }

    /**
     * Reads the committed Room schema (`app/schemas/...`) from the module directory. Unit tests run
     * with the module as the working directory; no copy of the schema is kept, so the test always
     * validates against the file that is actually committed.
     */
    private fun readSchemaAsset(path: String): String {
        val candidates = listOf(
            java.io.File("schemas/$path"),
            java.io.File("app/schemas/$path"),
            java.io.File("../app/schemas/$path")
        )
        val file = candidates.firstOrNull { it.exists() }
            ?: error("schema not found: $path (cwd=${java.io.File(".").absolutePath})")
        return file.readText()
    }

    @Test
    fun `every consecutive version from 11 to 38 has exactly one migration`() {
        val pairs = AppDatabase.ALL_MIGRATIONS.map { it.startVersion to it.endVersion }
        assertEquals(
            (11 until 38).map { it to it + 1 },
            pairs
        )
    }

    @Test
    fun `migration 37 to 38 preserves old jobs and creates durable mirror and photo retry state`() = runBlocking {
        context.deleteDatabase(dbName)
        val file = context.getDatabasePath(dbName)
        file.parentFile?.mkdirs()
        val raw = SQLiteDatabase.openOrCreateDatabase(file, null)
        raw.setForeignKeyConstraintsEnabled(true)
        installSchema(raw, version = 37)
        raw.version = 37
        insertV29Fixture(raw, "job_posts", mapOf("id" to "'legacy-job'"), version = 37)
        raw.execSQL("""INSERT INTO pending_actions
            (id, actionType, payloadJson, createdAt, retryCount, maxRetries, status)
            VALUES ('legacy-action', 'LEGACY', '{}', 1, 0, 3, 'PENDING')""")
        raw.close()

        db = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
            .addMigrations(*AppDatabase.ALL_MIGRATIONS)
            .allowMainThreadQueries()
            .build()
        val migrated = db!!.openHelper.writableDatabase
        assertEquals(38, migrated.version)

        migrated.query("SELECT firestoreMirrored FROM job_posts WHERE id = 'legacy-job'").use {
            assertTrue(it.moveToFirst())
            assertEquals("Old cache rows must not be replayed as fresh job writes", 1, it.getInt(0))
        }
        migrated.query("SELECT failureReason FROM pending_actions WHERE id = 'legacy-action'").use {
            assertTrue(it.moveToFirst())
            assertEquals("Legacy action reasons are unknown, not fabricated", null, it.getString(0))
        }

        val jobPhotoColumns = mutableSetOf<String>()
        migrated.query("PRAGMA table_info(job_photo_uploads)").use { cursor ->
            while (cursor.moveToNext()) jobPhotoColumns += cursor.getString(1)
        }
        assertTrue(jobPhotoColumns.containsAll(setOf(
            "id", "jobId", "ordinal", "sourceUri", "objectName", "status",
            "downloadUrl", "objectPath", "failureReason", "createdAt"
        )))
        val photoIndices = mutableSetOf<String>()
        migrated.query("PRAGMA index_list(job_photo_uploads)").use { cursor ->
            while (cursor.moveToNext()) photoIndices += cursor.getString(1)
        }
        assertTrue(photoIndices.contains("index_job_photo_uploads_jobId_ordinal"))
        assertTrue(photoIndices.contains("index_job_photo_uploads_jobId_status"))
        migrated.query("PRAGMA foreign_key_list(job_photo_uploads)").use { cursor ->
            assertTrue(cursor.moveToFirst())
            assertEquals("job_posts", cursor.getString(2))
            assertEquals("CASCADE", cursor.getString(6))
        }
    }

    /**
     * D-2026-11-24-2: a job carries the point it is dispatched around.
     *
     * The columns must arrive as NULL for existing rows, not 0.0. The dispatcher's `resolveCentre`
     * ACCEPTS (0, 0) -- a real point in the Gulf of Guinea -- so a zero default would make every job
     * created before this migration look as though it were posted there, and automatic dispatch would
     * send real workers towards it instead of reporting NO_LOCATION.
     */
    @Test
    fun `migration 34 to 35 adds a NULL job location and never a zero`() = runBlocking {
        context.deleteDatabase(dbName)
        val file = context.getDatabasePath(dbName)
        file.parentFile?.mkdirs()
        val raw = SQLiteDatabase.openOrCreateDatabase(file, null)
        raw.setForeignKeyConstraintsEnabled(true)
        installSchema(raw, 34)
        raw.version = 34
        insertV29Fixture(raw, "job_posts", mapOf("id" to "'legacy'"), 34)
        raw.close()

        db = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
            .addMigrations(*AppDatabase.ALL_MIGRATIONS).allowMainThreadQueries().build()
        assertEquals(38, db!!.openHelper.writableDatabase.version)

        val legacy = db!!.jobPostDao().getJobById("legacy")
        assertNotNull("the pre-existing job must survive the migration", legacy)
        assertNull("an old job has no pinned location", legacy!!.latitude)
        assertNull("an old job has no pinned location", legacy.longitude)
    }

    @Test
    fun `migration 35 to 37 converts exact money and preserves typed recovery and every foreign key dependent`() = runBlocking {
        val file = context.getDatabasePath(dbName)
        file.parentFile?.mkdirs()
        val raw = SQLiteDatabase.openOrCreateDatabase(file, null)
        raw.setForeignKeyConstraintsEnabled(true)
        installSchema(raw, version = 35)
        raw.version = 35

        insertV29Fixture(raw, "service_providers", mapOf(
            "id" to "'provider'", "hourlyRate" to "50.0", "walletBalanceDisplay" to "1.125"
        ), version = 35)
        insertV29Fixture(raw, "user_profiles", mapOf(
            "id" to "'user'", "phoneNumber" to "'r04-user'", "walletBalanceDisplay" to "77.88"
        ), version = 35)
        insertV29Fixture(raw, "job_posts", mapOf(
            "id" to "'job'", "assignedProviderId" to "'provider'", "budget" to "50.25",
            "materialsCost" to "10.0", "safetyFee" to "2.25", "laborRate" to "25.5",
            "laborTotal" to "51.0", "materialsSubtotal" to "10.0", "platformFee" to "0.0",
            "grandTotal" to "63.25", "emergencyAddonAmount" to "1.125",
            "materialAdvanceAmount" to "'not-a-number'", "calloutFee" to "5.0",
            "recurringNegotiatedRate" to "2.125"
        ), version = 35)
        insertV29Fixture(raw, "job_quotes", mapOf(
            "id" to "'quote_exact'", "jobId" to "'job'", "workerId" to "'provider'",
            "proposedRate" to "25.0", "proposedHours" to "2.0", "totalQuoteMinor" to "5000",
            "status" to "'PENDING'"
        ), version = 35)
        insertV29Fixture(raw, "job_quotes", mapOf(
            "id" to "'quote_review'", "jobId" to "'job'", "workerId" to "'provider'",
            "proposedRate" to "1.125", "proposedHours" to "1.0", "totalQuoteMinor" to "113",
            "status" to "'PENDING'"
        ), version = 35)
        // A recovery row must correspond to a placeholder total, not the valid quote_exact amount.
        insertV29Fixture(raw, "job_quotes", mapOf(
            "id" to "'quote_recovered'", "jobId" to "'job'", "workerId" to "'provider'",
            "proposedRate" to "25.0", "proposedHours" to "2.0", "totalQuoteMinor" to "0",
            "status" to "'PENDING'"
        ), version = 35)

        // Keep one row in every table that references a rebuilt money parent (or its dependent).
        insertV29Fixture(raw, "skill_endorsements", mapOf("id" to "'endorsement'", "providerId" to "'provider'"), 35)
        insertV29Fixture(raw, "chat_messages", mapOf("id" to "'chat'", "jobId" to "'job'"), 35)
        insertV29Fixture(raw, "quote_amount_recovery", mapOf(
            "quoteId" to "'quote_recovered'", "valueType" to "'real'", "originalReal" to "1.125",
            "originalStatus" to "'PENDING'"
        ), 35)
        insertV29Fixture(raw, "disputes", mapOf("id" to "'dispute'", "jobId" to "'job'"), 35)
        insertV29Fixture(raw, "dispute_amount_recovery", mapOf("disputeId" to "'dispute'"), 35)
        insertV29Fixture(raw, "ratings", mapOf("id" to "'rating'", "jobId" to "'job'"), 35)
        insertV29Fixture(raw, "job_status_audit", mapOf("id" to "'audit'", "jobId" to "'job'"), 35)
        insertV29Fixture(raw, "sos_incidents", mapOf("id" to "'sos'", "jobId" to "'job'"), 35)
        insertV29Fixture(raw, "worker_kyc", mapOf("userId" to "'user'"), 35)
        insertV29Fixture(raw, "guarantors", mapOf("id" to "'guarantor'", "workerKycId" to "'user'"), 35)
        insertV29Fixture(raw, "worker_training", mapOf("userId" to "'user'"), 35)
        insertV29Fixture(raw, "notifications", mapOf("id" to "'notification'", "userId" to "'user'"), 35)
        insertV29Fixture(raw, "reports", mapOf("id" to "'report'", "reportedBy" to "'user'", "reportedUserId" to "'user'"), 35)
        insertV29Fixture(raw, "wallet_ledger", mapOf("id" to "'ledger'", "workerId" to "'user'"), 35)
        insertV29Fixture(raw, "wallet_withdrawals", mapOf("id" to "'withdrawal'", "workerId" to "'user'"), 35)
        insertV29Fixture(raw, "wallet_quarantine", mapOf("workerId" to "'user'"), 35)
        insertV29Fixture(raw, "wallet_amount_recovery", mapOf(
            "sourceTable" to "'user_profiles'", "sourceId" to "'user'", "workerId" to "'user'"
        ), 35)
        raw.close()

        db = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
            .addMigrations(*AppDatabase.ALL_MIGRATIONS).allowMainThreadQueries().build()
        val migrated = db!!.openHelper.writableDatabase
        assertEquals(38, migrated.version)

        val provider = db!!.serviceProviderDao().getProviderById("provider")!!
        assertEquals(5_000L, provider.hourlyRateMinor)
        assertNull(provider.walletBalanceDisplayMinor)
        val user = db!!.userProfileDao().getUserProfileByIdOnce("user")!!
        assertEquals(7_788L, user.walletBalanceDisplayMinor)
        val job = db!!.jobPostDao().getJobById("job")!!
        assertEquals(5_025L, job.budgetMinor)
        assertEquals(1_000L, job.materialsCostMinor)
        assertEquals(225L, job.safetyFeeMinor)
        assertEquals(2_550L, job.laborRateMinor)
        assertEquals(5_100L, job.laborTotalMinor)
        assertEquals(1_000L, job.materialsSubtotalMinor)
        assertEquals(0L, job.platformFeeMinor)
        assertEquals(6_325L, job.grandTotalMinor)
        assertNull(job.emergencyAddonAmountMinor)
        assertNull(job.materialAdvanceAmountMinor)
        assertEquals(500L, job.calloutFeeMinor)
        assertNull(job.recurringNegotiatedRateMinor)

        val exactQuote = db!!.jobQuoteDao().getQuoteById("quote_exact")!!
        assertEquals(2_500L, exactQuote.proposedRateMinor)
        assertEquals(5_000L, exactQuote.totalQuoteMinor)
        val recoveredQuote = db!!.jobQuoteDao().getQuoteById("quote_recovered")!!
        assertNull(recoveredQuote.totalQuoteMinor)
        assertEquals("AMOUNT_REVIEW_REQUIRED", recoveredQuote.status)
        val quoteRecovery = db!!.jobQuoteDao().getAmountRecovery("quote_recovered")!!
        assertEquals("real", quoteRecovery.valueType)
        assertEquals(1.125, quoteRecovery.originalReal!!, 0.0)
        assertEquals("PENDING", quoteRecovery.originalStatus)
        val reviewQuote = db!!.jobQuoteDao().getQuoteById("quote_review")!!
        assertNull(reviewQuote.proposedRateMinor)
        assertEquals("AMOUNT_REVIEW_REQUIRED", reviewQuote.status)
        assertEquals(1.125, db!!.moneyAmountRecoveryDao().getForSource("job_posts", "job")
            .single { it.fieldName == "emergencyAddonAmount" }.originalReal!!, 0.0)
        assertEquals("text", db!!.moneyAmountRecoveryDao().getForSource("job_posts", "job")
            .single { it.fieldName == "materialAdvanceAmount" }.valueType)
        assertEquals("not-a-number", db!!.moneyAmountRecoveryDao().getForSource("job_posts", "job")
            .single { it.fieldName == "materialAdvanceAmount" }.originalText)
        assertEquals("PENDING", db!!.moneyAmountRecoveryDao().getForSource("job_quotes", "quote_review")
            .single().originalStatus)

        val dependentTables = listOf(
            "skill_endorsements", "chat_messages", "quote_amount_recovery", "disputes",
            "dispute_amount_recovery", "ratings", "job_status_audit", "sos_incidents", "worker_kyc",
            "guarantors", "worker_training", "notifications", "reports", "wallet_ledger",
            "wallet_withdrawals", "wallet_quarantine", "wallet_amount_recovery"
        )
        for (table in dependentTables) {
            migrated.query("SELECT COUNT(*) FROM `$table`").use { cursor ->
                assertTrue("missing count for $table", cursor.moveToFirst())
                assertEquals("dependent row lost from $table", 1, cursor.getInt(0))
            }
        }
        assertEquals("existing wallet quarantine must stay fail-closed", 1,
            db!!.walletRecoveryDao().countQuarantine("user"))
        migrated.query("PRAGMA foreign_key_check").use { assertEquals(0, it.count) }
    }

    @Test
    fun `each exported legacy entry version preserves related money records and recovery`() = runBlocking {
        // 27..33 only. v34 stores money as minor units with no conversion to perform, so it has no
        // "unrepresentable legacy value" to quarantine and nothing to prove here; the step from 34 to
        // the current schema has its own test below. Widening this loop to 34 made the quarantine
        // assertion fail for a reason that was not a migration defect.
        for (version in 27..33) {
            context.deleteDatabase(dbName)
            val file = context.getDatabasePath(dbName)
            file.parentFile?.mkdirs()
            val raw = SQLiteDatabase.openOrCreateDatabase(file, null)
            raw.setForeignKeyConstraintsEnabled(true)
            installSchema(raw, version)
            raw.version = version
            insertV29Fixture(raw, "user_profiles", mapOf("id" to "'owner'", "phoneNumber" to "'unique'"), version)
            insertV29Fixture(raw, "service_providers", mapOf("id" to "'provider'"), version)
            insertV29Fixture(raw, "job_posts", mapOf("id" to "'job'", "assignedProviderId" to "'provider'"), version)
            val walletAmount = if (version == 27) mapOf("amount" to "1.125") else mapOf("amountMinor" to "113")
            insertV29Fixture(raw, "wallet_ledger", mapOf("id" to "'entry'", "workerId" to "'owner'", "entryType" to "'CREDIT'") + walletAmount, version)
            val quoteAmount = if (version <= 30) mapOf("totalQuote" to "1.125", "status" to "'PENDING'")
                else mapOf("totalQuoteMinor" to "113", "status" to if (version >= 32) "'AMOUNT_REVIEW_REQUIRED'" else "'PENDING'")
            insertV29Fixture(raw, "job_quotes", mapOf("id" to "'quote'", "jobId" to "'job'", "workerId" to "'provider'") + quoteAmount, version)
            if (version >= 32) {
                insertV29Fixture(raw, "quote_amount_recovery", mapOf("quoteId" to "'quote'", "valueType" to "'blob'", "originalBlob" to "X'00FF'", "originalStatus" to "'PENDING'"), version)
            }
            val disputeAmount = if (version <= 32) mapOf("resolutionAmount" to "1.125") else mapOf("resolutionAmountMinor" to "NULL")
            insertV29Fixture(raw, "disputes", mapOf("id" to "'dispute'", "jobId" to "'job'", "status" to "'RESOLVED'") + disputeAmount, version)
            if (version >= 33) {
                insertV29Fixture(raw, "dispute_amount_recovery", mapOf("disputeId" to "'dispute'", "valueType" to "'blob'", "originalBlob" to "X'00FF'"), version)
            }
            raw.close()

            db = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
                .addMigrations(*AppDatabase.ALL_MIGRATIONS).allowMainThreadQueries().build()
            val migrated = db!!.openHelper.writableDatabase
            assertEquals("v$version", 38, migrated.version)
            assertNotNull("v$version job", db!!.jobPostDao().getJobById("job"))
            assertNotNull("v$version provider", db!!.serviceProviderDao().getProviderById("provider"))
            assertEquals("v$version quarantine", 1, db!!.walletRecoveryDao().countQuarantine("owner"))
            assertEquals(1, db!!.walletLedgerDao().countEntries("owner"))
            if (version == 27) assertEquals(1.125, db!!.walletRecoveryDao().getRecoveryRecords("owner").single().originalReal!!, 0.0)
            val quote = db!!.jobQuoteDao().getQuoteById("quote")!!
            when {
                version <= 30 -> {
                    assertEquals("AMOUNT_REVIEW_REQUIRED", quote.status)
                    assertEquals(1.125, db!!.jobQuoteDao().getAmountRecovery("quote")!!.originalReal!!, 0.0)
                }
                version == 31 -> assertEquals(113L, quote.totalQuoteMinor)
                else -> assertArrayEquals(byteArrayOf(0, -1), db!!.jobQuoteDao().getAmountRecovery("quote")!!.originalBlob)
            }
            val dispute = db!!.disputeDao().getDisputeById("dispute")!!
            assertEquals(null, dispute.resolutionAmountMinor)
            val recovery = db!!.disputeDao().getAmountRecovery("dispute")!!
            if (version <= 32) assertEquals(1.125, recovery.originalReal!!, 0.0)
            else assertArrayEquals(byteArrayOf(0, -1), recovery.originalBlob)
            migrated.query("PRAGMA foreign_key_check").use { assertEquals("v$version foreign keys", 0, it.count) }
            db!!.close()
            db = null
        }
    }

    @Test
    fun `a v11 database migrates to the current version and keeps its data`() {
        installV11Baseline()
        db = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
            .addMigrations(*AppDatabase.ALL_MIGRATIONS)
            .allowMainThreadQueries()
            .build()

        // Opening the database is the validation: Room compares the migrated schema with the
        // entity definitions and throws if they disagree.
        assertEquals(38, db!!.openHelper.writableDatabase.version)

        val job = runBlocking { db!!.jobPostDao().getJobById("job_v11") }
        assertNotNull("the pre-migration job row must survive", job)
        assertEquals("Fix the tap", job!!.title)
        assertEquals(5_000_000L, job.budgetMinor)
        assertEquals("FUNDS_LOCKED_IN_ESCROW", job.escrowStatus)
        assertEquals("1234", job.doorstepPin)

        // Columns that did not exist at v11 arrive with the neutral defaults their migrations set.
        assertEquals(emptyList<String>(), job.photos)
        assertEquals(0L, job.scheduledAt)
        assertEquals(null, job.postedByUid)
        assertEquals(null, job.assignedProviderUid)
        assertEquals("", job.streetAddress)

        val provider = runBlocking { db!!.serviceProviderDao().getProviderById("prov_v11") }
        assertNotNull(provider)
        assertEquals("Alice", provider!!.name)
    }

    @Test
    fun `the migrated database accepts new rows and viewer-scoped queries`() = runBlocking {
        installV11Baseline()
        db = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
            .addMigrations(*AppDatabase.ALL_MIGRATIONS)
            .allowMainThreadQueries()
            .build()

        db!!.jobPostDao().insertJob(
            JobPostEntity(
                id = "job_new",
                title = "New job",
                category = "PLUMBING",
                description = "d",
                postedByResident = "Me",
                district = "Kampala",
                budgetMinor = 1000L,
                urgency = "NORMAL",
                estimatedHours = 2.0,
                materialsCostMinor = 0L,
                safetyFeeMinor = 0L,
                status = "POSTED",
                assignedProviderId = null,
                assignedProviderName = null,
                createdTimestamp = System.currentTimeMillis(),
                postedByUid = "user_1",
                doorstepPin = "4321"
            )
        )

        val visible = db!!.jobPostDao().getJobsVisibleTo("user_1").first().map { it.id }
        assertTrue("the new job is visible to its owner", visible.contains("job_new"))
        assertTrue("the migrated job is still listed", visible.contains("job_v11"))
    }

    @Test
    fun `migration 27 to 28 converts wallet money to exact minor units`() {
        // Build a real version-27 database from the exported schema, put money in it as REAL, then
        // let the app migrate it. 100.50 and 250.25 must become 10050 and 25025 exactly.
        val file = context.getDatabasePath(dbName)
        file.parentFile?.mkdirs()
        val raw = SQLiteDatabase.openOrCreateDatabase(file, null)
        installSchema(raw, version = 27)
        raw.version = 27
        raw.execSQL(
            "INSERT INTO user_profiles (id, phoneNumber, fullName, district, initialRole, " +
                "currentActiveMode, workerKycStatus, isWorkerActivated, trainingCompleted, " +
                "nationalIdNumber, additionalSkillsCsv, avatarUrl, momoNumber, momoProvider, " +
                "walletBalance, createdAtTimestamp, updatedAtTimestamp, isOnboardingCompleted, " +
                "backupContactName, backupContactPhone) VALUES (" +
                "'worker_1', '+256700000001', 'W', 'Kampala', 'WORKER', 'WORKER', 'APPROVED', 1, 1, " +
                "'UG-1', '', '', '+256700000001', 'MTN_MOMO', 0.0, 1, 1, 1, '', '')"
        )
        raw.execSQL(
            "INSERT INTO wallet_ledger (id, workerId, entryType, amount, withdrawalId, description, createdAt) " +
                "VALUES ('led_1', 'worker_1', 'CREDIT', 100.5, NULL, 'credit', 1)"
        )
        raw.execSQL(
            "INSERT INTO wallet_withdrawals (id, workerId, amount, destinationMomoNumber, status, " +
                "idempotencyKey, createdAt, updatedAt) VALUES " +
                "('wd_1', 'worker_1', 250.25, '700000001', 'PENDING', 'k1', 1, 1)"
        )
        raw.close()

        db = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
            .addMigrations(*AppDatabase.ALL_MIGRATIONS)
            .allowMainThreadQueries()
            .build()

        assertEquals(38, db!!.openHelper.writableDatabase.version)
        val entries = runBlocking { db!!.walletLedgerDao().getEntriesForWorker("worker_1") }
        assertEquals(1, entries.size)
        assertEquals(10_050L, entries.single().amountMinor)
        val withdrawals = runBlocking { db!!.walletWithdrawalDao().getWithdrawalsForWorker("worker_1") }
        assertEquals(1, withdrawals.size)
        assertEquals(25_025L, withdrawals.single().amountMinor)
    }

    @Test
    fun `legacy wallet migration quarantines incompatible values across full chain`() = runBlocking {
        val file = context.getDatabasePath(dbName)
        file.parentFile?.mkdirs()
        val raw = SQLiteDatabase.openOrCreateDatabase(file, null)
        raw.setForeignKeyConstraintsEnabled(true)
        installSchema(raw, version = 27)
        raw.version = 27
        insertV29Fixture(raw, "user_profiles", mapOf("id" to "'affected'", "phoneNumber" to "'111'"), version = 27)
        insertV29Fixture(raw, "user_profiles", mapOf("id" to "'healthy'", "phoneNumber" to "'222'"), version = 27)
        val types = listOf("CREDIT", "DEBIT", "RESERVE", "RELEASE", "ADJUSTMENT")
        val values = listOf("1.125", "'bad'", "X'00FF'", "1e300", "2.001")
        for (i in types.indices) {
            insertV29Fixture(raw, "wallet_ledger", mapOf("id" to "'entry_$i'", "workerId" to "'affected'", "entryType" to "'${types[i]}'", "amount" to values[i]), version = 27)
        }
        insertV29Fixture(raw, "wallet_ledger", mapOf("id" to "'good'", "workerId" to "'healthy'", "entryType" to "'CREDIT'", "amount" to "0.29"), version = 27)
        insertV29Fixture(raw, "wallet_withdrawals", mapOf("id" to "'withdrawal'", "workerId" to "'affected'", "amount" to "1.125", "status" to "'PENDING'", "idempotencyKey" to "'key'"), version = 27)
        raw.close()
        db = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
            .addMigrations(*AppDatabase.ALL_MIGRATIONS).allowMainThreadQueries().build()
        val migrated = db!!.openHelper.writableDatabase
        assertEquals(38, migrated.version)
        assertEquals(1, db!!.walletRecoveryDao().countQuarantine("affected"))
        assertEquals(0, db!!.walletRecoveryDao().countQuarantine("healthy"))
        val records = db!!.walletRecoveryDao().getRecoveryRecords("affected")
        assertEquals(6, records.size)
        assertEquals("real", records.first { it.sourceId == "entry_0" }.valueType)
        assertEquals("text", records.first { it.sourceId == "entry_1" }.valueType)
        assertEquals("blob", records.first { it.sourceId == "entry_2" }.valueType)
        assertEquals("real", records.first { it.sourceId == "entry_3" }.valueType)
        assertEquals("real", records.first { it.sourceTable == "wallet_withdrawals" }.valueType)
        assertEquals(1.125, records.first { it.sourceTable == "wallet_ledger" && it.sourceId == "entry_0" }.originalReal!!, 0.0)
        assertEquals("bad", records.first { it.sourceId == "entry_1" }.originalText)
        assertArrayEquals(byteArrayOf(0, -1), records.first { it.sourceId == "entry_2" }.originalBlob)
        assertEquals(1e300, records.first { it.sourceId == "entry_3" }.originalReal!!, 0.0)
        assertEquals(1.125, records.first { it.sourceTable == "wallet_withdrawals" }.originalReal!!, 0.0)
        val affectedEntries = db!!.walletLedgerDao().getEntriesForWorker("affected").associateBy { it.id }
        for (id in listOf("entry_0", "entry_1", "entry_2", "entry_3", "entry_4")) {
            assertNull("recovered original must not leave a placeholder amount", affectedEntries[id]!!.amountMinor)
        }
        assertNull(db!!.walletWithdrawalDao().getWithdrawalById("withdrawal")!!.amountMinor)
        assertTrue(db!!.walletRecoveryDao().hasUnresolvedWalletRecovery("affected"))
        assertEquals(29L, db!!.walletLedgerDao().getEntriesForWorker("healthy").single().amountMinor)
        assertEquals("PENDING", db!!.walletWithdrawalDao().getWithdrawalById("withdrawal")!!.status)
        migrated.query("PRAGMA foreign_key_check").use { assertEquals(0, it.count) }
    }

    @Test
    fun `failed wallet conversion rolls back originals and successful reopen is idempotent`() = runBlocking {
        val file = context.getDatabasePath(dbName)
        file.parentFile?.mkdirs()
        val raw = SQLiteDatabase.openOrCreateDatabase(file, null)
        installSchema(raw, version = 27)
        raw.version = 27
        insertV29Fixture(raw, "user_profiles", mapOf("id" to "'affected'", "phoneNumber" to "'111'"), version = 27)
        insertV29Fixture(raw, "wallet_ledger", mapOf("id" to "'entry'", "workerId" to "'affected'", "entryType" to "'CREDIT'", "amount" to "X'00FF'"), version = 27)
        insertV29Fixture(raw, "wallet_withdrawals", mapOf("id" to "'withdrawal'", "workerId" to "'affected'", "amount" to "1.125", "status" to "'PENDING'", "idempotencyKey" to "'key'"), version = 27)
        raw.close()

        // Throw after the real migration has written recovery rows and rebuilt both tables. Room
        // must roll back the entire upgrade, not persist placeholders without their originals.
        val interrupted = object : Migration(27, 28) {
            override fun migrate(database: androidx.sqlite.db.SupportSQLiteDatabase) {
                AppDatabase.MIGRATION_27_28.migrate(database)
                throw IllegalStateException("injected wallet migration failure")
            }
        }
        val migrations = AppDatabase.ALL_MIGRATIONS.map { if (it.startVersion == 27) interrupted else it }.toTypedArray()
        val failingDb = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
            .addMigrations(*migrations).allowMainThreadQueries().build()
        var failed = false
        try {
            failingDb.openHelper.writableDatabase
        } catch (e: IllegalStateException) {
            assertEquals("injected wallet migration failure", e.message)
            failed = true
        } finally {
            failingDb.close()
        }
        assertTrue("failure must occur after conversion", failed)
        val original = SQLiteDatabase.openDatabase(file.path, null, SQLiteDatabase.OPEN_READWRITE)
        try {
            assertEquals(27, original.version)
            original.rawQuery("SELECT typeof(amount), amount FROM wallet_ledger WHERE id = 'entry'", null).use {
                assertTrue(it.moveToFirst())
                assertEquals("blob", it.getString(0))
                assertArrayEquals(byteArrayOf(0, -1), it.getBlob(1))
            }
            original.rawQuery("SELECT typeof(amount), amount, status FROM wallet_withdrawals WHERE id = 'withdrawal'", null).use {
                assertTrue(it.moveToFirst())
                assertEquals("real", it.getString(0))
                assertEquals(1.125, it.getDouble(1), 0.0)
                assertEquals("PENDING", it.getString(2))
            }
            original.rawQuery("SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name IN ('wallet_quarantine', 'wallet_amount_recovery')", null).use {
                assertTrue(it.moveToFirst())
                assertEquals(0, it.getInt(0))
            }
        } finally {
            original.close()
        }

        // A later complete upgrade retains both originals, and opening the v34 database again
        // does not duplicate recovery records or silently clear quarantine.
        repeat(2) {
            db = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
                .addMigrations(*AppDatabase.ALL_MIGRATIONS).allowMainThreadQueries().build()
            assertEquals(38, db!!.openHelper.writableDatabase.version)
            assertEquals(1, db!!.walletRecoveryDao().countQuarantine("affected"))
            val records = db!!.walletRecoveryDao().getRecoveryRecords("affected")
            assertEquals(2, records.size)
            val ledger = records.single { it.sourceTable == "wallet_ledger" }
            assertEquals("blob", ledger.valueType)
            assertArrayEquals(byteArrayOf(0, -1), ledger.originalBlob)
            val withdrawal = records.single { it.sourceTable == "wallet_withdrawals" }
            assertEquals("real", withdrawal.valueType)
            assertEquals(1.125, withdrawal.originalReal!!, 0.0)
            assertEquals("PENDING", db!!.walletWithdrawalDao().getWithdrawalById("withdrawal")!!.status)
            db!!.close()
            db = null
        }
    }

    @Test
    fun `interrupted quote and dispute conversions roll back originals and recover on reopen`() = runBlocking {
        for (version in listOf(30, 32)) {
            context.deleteDatabase(dbName)
            val file = context.getDatabasePath(dbName)
            file.parentFile?.mkdirs()
            val raw = SQLiteDatabase.openOrCreateDatabase(file, null)
            raw.setForeignKeyConstraintsEnabled(true)
            installSchema(raw, version)
            raw.version = version
            insertV29Fixture(raw, "service_providers", mapOf("id" to "'provider'"), version)
            insertV29Fixture(raw, "job_posts", mapOf("id" to "'job'"), version)
            val table = if (version == 30) "job_quotes" else "disputes"
            val amount = if (version == 30) "totalQuote" else "resolutionAmount"
            val recoveryTable = if (version == 30) "quote_amount_recovery" else "dispute_amount_recovery"
            for ((id, value) in listOf("blob" to "X'00FF'", "real" to "1.125")) {
                val common = mapOf("id" to "'$id'", "jobId" to "'job'", amount to value, "status" to "'PENDING'")
                val fields = if (version == 30) common + mapOf("workerId" to "'provider'") else common
                insertV29Fixture(raw, table, fields, version)
            }
            raw.close()

            val interrupted = object : Migration(version, version + 1) {
                override fun migrate(database: androidx.sqlite.db.SupportSQLiteDatabase) {
                    if (version == 30) AppDatabase.MIGRATION_30_31.migrate(database)
                    else AppDatabase.MIGRATION_32_33.migrate(database)
                    throw IllegalStateException("injected $table migration failure")
                }
            }
            val migrations = AppDatabase.ALL_MIGRATIONS.map { if (it.startVersion == version) interrupted else it }.toTypedArray()
            val failingDb = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
                .addMigrations(*migrations).allowMainThreadQueries().build()
            var failed = false
            try {
                failingDb.openHelper.writableDatabase
            } catch (e: IllegalStateException) {
                assertEquals("injected $table migration failure", e.message)
                failed = true
            } finally {
                failingDb.close()
            }
            assertTrue("v$version must fail after conversion", failed)
            val original = SQLiteDatabase.openDatabase(file.path, null, SQLiteDatabase.OPEN_READWRITE)
            try {
                assertEquals(version, original.version)
                original.rawQuery("SELECT typeof(`$amount`), `$amount`, status FROM `$table` WHERE id='blob'", null).use {
                    assertTrue(it.moveToFirst()); assertEquals("blob", it.getString(0))
                    assertArrayEquals(byteArrayOf(0, -1), it.getBlob(1)); assertEquals("PENDING", it.getString(2))
                }
                original.rawQuery("SELECT typeof(`$amount`), `$amount`, status FROM `$table` WHERE id='real'", null).use {
                    assertTrue(it.moveToFirst()); assertEquals("real", it.getString(0))
                    assertEquals(1.125, it.getDouble(1), 0.0); assertEquals("PENDING", it.getString(2))
                }
                original.rawQuery("SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='$recoveryTable'", null).use {
                    assertTrue(it.moveToFirst()); assertEquals(0, it.getInt(0))
                }
            } finally {
                original.close()
            }

            repeat(2) {
                db = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
                    .addMigrations(*AppDatabase.ALL_MIGRATIONS).allowMainThreadQueries().build()
                val migrated = db!!.openHelper.writableDatabase
                assertEquals(38, migrated.version)
                if (version == 30) {
                    assertArrayEquals(byteArrayOf(0, -1), db!!.jobQuoteDao().getAmountRecovery("blob")!!.originalBlob)
                    assertEquals(1.125, db!!.jobQuoteDao().getAmountRecovery("real")!!.originalReal!!, 0.0)
                    assertEquals("PENDING", db!!.jobQuoteDao().getAmountRecovery("real")!!.originalStatus)
                    assertEquals("AMOUNT_REVIEW_REQUIRED", db!!.jobQuoteDao().getQuoteById("real")!!.status)
                } else {
                    assertArrayEquals(byteArrayOf(0, -1), db!!.disputeDao().getAmountRecovery("blob")!!.originalBlob)
                    assertEquals(1.125, db!!.disputeDao().getAmountRecovery("real")!!.originalReal!!, 0.0)
                    assertEquals(null, db!!.disputeDao().getDisputeById("real")!!.resolutionAmountMinor)
                    assertEquals("PENDING", db!!.disputeDao().getDisputeById("real")!!.status)
                }
                migrated.query("SELECT COUNT(*) FROM `$recoveryTable`").use {
                    assertTrue(it.moveToFirst()); assertEquals(2, it.getInt(0))
                }
                migrated.query("PRAGMA foreign_key_check").use { assertEquals(0, it.count) }
                db!!.close()
                db = null
            }
        }
    }

    @Test
    fun `older converted wallets are quarantined when provenance is unknown`() = runBlocking {
        for (version in 28..33) {
            context.deleteDatabase(dbName)
            val file = context.getDatabasePath(dbName)
            file.parentFile?.mkdirs()
            val raw = SQLiteDatabase.openOrCreateDatabase(file, null)
            raw.setForeignKeyConstraintsEnabled(true)
            installSchema(raw, version)
            raw.version = version
            for ((id, phone) in listOf("ledger_owner" to "111", "withdrawal_owner" to "222", "empty" to "333")) {
                insertV29Fixture(raw, "user_profiles", mapOf("id" to "'$id'", "phoneNumber" to "'$phone'"), version)
            }
            insertV29Fixture(raw, "wallet_ledger", mapOf("id" to "'entry'", "workerId" to "'ledger_owner'", "entryType" to "'CREDIT'", "amountMinor" to "113"), version)
            insertV29Fixture(raw, "wallet_withdrawals", mapOf("id" to "'withdrawal'", "workerId" to "'withdrawal_owner'", "amountMinor" to "113", "status" to "'PENDING'", "idempotencyKey" to "'key'"), version)
            raw.close()

            db = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
                .addMigrations(*AppDatabase.ALL_MIGRATIONS).allowMainThreadQueries().build()
            val migrated = db!!.openHelper.writableDatabase
            assertEquals("v$version", 38, migrated.version)
            assertEquals("v$version ledger owner", 1, db!!.walletRecoveryDao().countQuarantine("ledger_owner"))
            assertEquals("v$version withdrawal owner", 1, db!!.walletRecoveryDao().countQuarantine("withdrawal_owner"))
            assertEquals("v$version no local history", 0, db!!.walletRecoveryDao().countQuarantine("empty"))
            assertTrue(db!!.walletRecoveryDao().getRecoveryRecords("ledger_owner").isEmpty())
            assertEquals(113L, db!!.walletLedgerDao().getEntriesForWorker("ledger_owner").single().amountMinor)
            assertEquals(113L, db!!.walletWithdrawalDao().getWithdrawalById("withdrawal")!!.amountMinor)
            migrated.query("SELECT reason FROM wallet_quarantine WHERE workerId = 'ledger_owner'").use {
                assertTrue(it.moveToFirst())
                assertEquals("CONVERSION_HISTORY_UNKNOWN", it.getString(0))
            }
            migrated.query("PRAGMA foreign_key_check").use { assertEquals(0, it.count) }
            db!!.close()
            db = null
        }
    }

    @Test
    fun `SQLite migration rounding and wallet conversion agree on binary-exact ties`() {
        val raw = SQLiteDatabase.create(null)
        try {
            for (value in listOf(1.125, -1.125, 1.375, -1.375)) {
                raw.rawQuery("SELECT CAST(ROUND(? * 100) AS INTEGER)", arrayOf(value.toString())).use { cursor ->
                    assertTrue(cursor.moveToFirst())
                    assertEquals(cursor.getLong(0), com.example.util.Money.toMinorUnits(value))
                }
            }
        } finally {
            raw.close()
        }
    }

    @Test
    fun `migration 28 to 29 clears the shared default door PIN and leaves real ones alone`() {
        // R10-P2-01: the migration that created `job_posts` gave `doorstepPin` the literal default
        // '4829'. A row written through it therefore holds a PIN anyone reading this repository knows.
        // The step must clear exactly those rows and touch nothing else.
        val file = context.getDatabasePath(dbName)
        file.parentFile?.mkdirs()
        val raw = SQLiteDatabase.openOrCreateDatabase(file, null)
        installSchema(raw, version = 28)
        raw.version = 28
        insertJobRow(raw, id = "job_default_pin", pin = "4829")
        insertJobRow(raw, id = "job_real_pin", pin = "7319")
        raw.close()

        db = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
            .addMigrations(*AppDatabase.ALL_MIGRATIONS)
            .allowMainThreadQueries()
            .build()

        assertEquals(38, db!!.openHelper.writableDatabase.version)
        val cleared = runBlocking { db!!.jobPostDao().getJobById("job_default_pin") }
        assertNotNull("the row itself must survive", cleared)
        assertEquals("the shared default PIN must be gone", "", cleared!!.doorstepPin)
        val kept = runBlocking { db!!.jobPostDao().getJobById("job_real_pin") }
        assertEquals("a job's own PIN is not the migration's business", "7319", kept!!.doorstepPin)
    }

    @Test
    fun `migration 29 to 30 preserves parents and all dependent rows`() {
        val file = context.getDatabasePath(dbName)
        file.parentFile?.mkdirs()
        val raw = SQLiteDatabase.openOrCreateDatabase(file, null)
        raw.setForeignKeyConstraintsEnabled(true)
        installSchema(raw, version = 29)
        raw.version = 29
        val fixtures = listOf(
            "service_providers" to mapOf("id" to "'provider'", "walletBalance" to "123.5"),
            "user_profiles" to mapOf("id" to "'user'", "phoneNumber" to "'unique'", "walletBalance" to "456.25"),
            "job_posts" to mapOf("id" to "'job'", "assignedProviderId" to "'provider'"),
            "skill_endorsements" to mapOf("id" to "'endorsement'", "providerId" to "'provider'"),
            "worker_kyc" to mapOf("id" to "'kyc'", "userId" to "'user'"),
            "worker_training" to mapOf("id" to "'training'", "userId" to "'user'"),
            "notifications" to mapOf("id" to "'notification'", "userId" to "'user'"),
            "reports" to mapOf("id" to "'report'", "reportedBy" to "'user'", "reportedUserId" to "'user'"),
            "wallet_ledger" to mapOf("id" to "'ledger'", "workerId" to "'user'", "amountMinor" to "12345"),
            "wallet_withdrawals" to mapOf("id" to "'withdrawal'", "workerId" to "'user'"),
            "chat_messages" to mapOf("id" to "'chat'", "jobId" to "'job'"),
            "guarantors" to mapOf("id" to "'guarantor'", "workerKycId" to "'user'"),
            "job_quotes" to mapOf("id" to "'quote'", "jobId" to "'job'", "workerId" to "'provider'", "totalQuote" to "1234.5"),
            "disputes" to mapOf("id" to "'dispute'", "jobId" to "'job'"),
            "ratings" to mapOf("id" to "'rating'", "jobId" to "'job'"),
            "job_status_audit" to mapOf("id" to "'audit'", "jobId" to "'job'"),
            "sos_incidents" to mapOf("id" to "'sos'", "jobId" to "'job'")
        )
        for ((table, overrides) in fixtures) insertV29Fixture(raw, table, overrides)
        // Compare by NAME, not `SELECT *`.
        //
        // D-2026-11-24-2 added `latitude`/`longitude` to `job_posts`, so a wildcard select returns
        // two extra columns after the migration and the row snapshots stop being comparable -- a
        // difference in shape, not in data, reported as "values changed". Naming the pre-migration
        // columns keeps this assertion about what the migration must PRESERVE; the two new columns
        // are asserted NULL by the 34->35 test, where that is actually the question.
        fun columnsOf(table: String, db: SQLiteDatabase): List<String> =
            db.rawQuery("PRAGMA table_info(`$table`)", null).use { cursor ->
                buildList { while (cursor.moveToNext()) add(cursor.getString(1)) }
            }
        val legacyColumns = fixtures.associate { (table, _) -> table to columnsOf(table, raw) }
        val before = fixtures.associate { (table, _) ->
            val columns = legacyColumns.getValue(table)
            table to raw.rawQuery("SELECT ${columns.joinToString(", ") { "`$it`" }} FROM `$table`", null)
                .use { snapshot(it) }
        }
        raw.close()

        db = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
            .addMigrations(*AppDatabase.ALL_MIGRATIONS).allowMainThreadQueries().build()
        val migrated = db!!.openHelper.writableDatabase
        assertEquals(38, migrated.version)
        for ((table, _) in fixtures) {
            migrated.query("SELECT COUNT(*) FROM `$table`").use { cursor ->
                assertTrue(cursor.moveToFirst())
                assertEquals("row lost from $table", 1, cursor.getInt(0))
            }
            // Compare the v29 projection to the final v38 schema. Money columns were deliberately
            // renamed to nullable minor-unit INTEGERs, so divide only the representable converted
            // values back to major units for this preservation assertion; dedicated checks below
            // assert the stored integer values themselves.
            val legacyMoneyProjection = when (table) {
                "service_providers" -> mapOf(
                    "hourlyRate" to "`hourlyRateMinor` / 100.0",
                    "walletBalance" to "`walletBalanceDisplayMinor` / 100.0"
                )
                "user_profiles" -> mapOf(
                    "walletBalance" to "`walletBalanceDisplayMinor` / 100.0"
                )
                "job_posts" -> mapOf(
                    "budget" to "`budgetMinor` / 100.0",
                    "materialsCost" to "`materialsCostMinor` / 100.0",
                    "safetyFee" to "`safetyFeeMinor` / 100.0",
                    "laborRate" to "`laborRateMinor` / 100.0",
                    "laborTotal" to "`laborTotalMinor` / 100.0",
                    "materialsSubtotal" to "`materialsSubtotalMinor` / 100.0",
                    "platformFee" to "`platformFeeMinor` / 100.0",
                    "grandTotal" to "`grandTotalMinor` / 100.0",
                    "emergencyAddonAmount" to "`emergencyAddonAmountMinor` / 100.0",
                    "materialAdvanceAmount" to "`materialAdvanceAmountMinor` / 100.0",
                    "calloutFee" to "`calloutFeeMinor` / 100.0",
                    "recurringNegotiatedRate" to "`recurringNegotiatedRateMinor` / 100.0"
                )
                "job_quotes" -> mapOf(
                    "proposedRate" to "`proposedRateMinor` / 100.0",
                    "totalQuote" to "`totalQuoteMinor` / 100.0"
                )
                "disputes" -> mapOf("resolutionAmount" to "`resolutionAmountMinor` / 100.0")
                else -> emptyMap()
            }
            val columns = legacyColumns.getValue(table).joinToString(", ") { column ->
                legacyMoneyProjection[column] ?: "`$column`"
            }
            migrated.query("SELECT $columns FROM `$table`").use { cursor ->
                assertEquals("values changed in $table", before[table], snapshot(cursor))
            }
        }
        migrated.query("SELECT walletBalanceDisplayMinor FROM service_providers WHERE id='provider'").use {
            assertTrue(it.moveToFirst()); assertEquals(12_350L, it.getLong(0))
        }
        migrated.query("SELECT walletBalanceDisplayMinor FROM user_profiles WHERE id='user'").use {
            assertTrue(it.moveToFirst()); assertEquals(45_625L, it.getLong(0))
        }
        migrated.query("SELECT assignedProviderId FROM job_posts WHERE id='job'").use {
            assertTrue(it.moveToFirst()); assertEquals("provider", it.getString(0))
        }
        migrated.query("SELECT amountMinor FROM wallet_ledger WHERE id='ledger'").use {
            assertTrue(it.moveToFirst()); assertEquals(12345L, it.getLong(0))
        }
        migrated.query("PRAGMA foreign_key_check").use { assertEquals(0, it.count) }
    }

    @Test
    fun `v11 quote with fractional minor unit survives full chain in recovery`() = runBlocking {
        installV11Baseline()
        val file = context.getDatabasePath(dbName)
        val raw = SQLiteDatabase.openDatabase(file.path, null, SQLiteDatabase.OPEN_READWRITE)
        raw.execSQL(
            "INSERT INTO job_quotes (id, jobId, workerId, workerName, proposedRate, proposedHours, " +
                "totalQuote, notes, status, submittedAt, respondedAt) VALUES " +
                "('quote_v11', 'job_v11', 'prov_v11', 'Alice', 1.125, 1.0, 1.125, " +
                "'legacy quote', 'PENDING', 123, 0)"
        )
        raw.close()
        db = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
            .addMigrations(*AppDatabase.ALL_MIGRATIONS).allowMainThreadQueries().build()
        val migrated = db!!.openHelper.writableDatabase
        assertEquals(38, migrated.version)
        val quote = db!!.jobQuoteDao().getQuoteById("quote_v11")
        assertNotNull("legacy quote must survive the full chain", quote)
        assertEquals("AMOUNT_REVIEW_REQUIRED", quote!!.status)
        assertEquals("legacy quote", quote.notes)
        val recovery = db!!.jobQuoteDao().getAmountRecovery("quote_v11")
        assertNotNull("original amount must remain recoverable", recovery)
        assertEquals(1.125, recovery!!.originalReal!!, 0.0)
        assertEquals("PENDING", recovery.originalStatus)
        migrated.query("PRAGMA foreign_key_check").use { assertEquals(0, it.count) }
    }

    @Test
    fun `migration 30 to 31 preserves quote values and ordering`() = runBlocking {
        val file = context.getDatabasePath(dbName)
        file.parentFile?.mkdirs()
        val raw = SQLiteDatabase.openOrCreateDatabase(file, null)
        raw.setForeignKeyConstraintsEnabled(true)
        installSchema(raw, version = 30)
        raw.version = 30
        insertV29Fixture(raw, "service_providers", mapOf("id" to "'provider'"), version = 30)
        insertV29Fixture(raw, "job_posts", mapOf("id" to "'job'", "assignedProviderId" to "'provider'"), version = 30)
        insertV29Fixture(raw, "job_quotes", mapOf("id" to "'quote_a'", "jobId" to "'job'", "workerId" to "'provider'", "totalQuote" to "0.29"), version = 30)
        insertV29Fixture(raw, "job_quotes", mapOf("id" to "'quote_b'", "jobId" to "'job'", "workerId" to "'provider'", "totalQuote" to "1234.5"), version = 30)
        raw.close()
        db = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
            .addMigrations(*AppDatabase.ALL_MIGRATIONS).allowMainThreadQueries().build()
        val migrated = db!!.openHelper.writableDatabase
        assertEquals(38, migrated.version)
        migrated.query("SELECT id, totalQuoteMinor FROM job_quotes ORDER BY totalQuoteMinor").use {
            assertTrue(it.moveToFirst()); assertEquals("quote_a", it.getString(0)); assertEquals(29L, it.getLong(1))
            assertTrue(it.moveToNext()); assertEquals("quote_b", it.getString(0)); assertEquals(123450L, it.getLong(1))
            assertTrue(!it.moveToNext())
        }
        val quote = db!!.jobQuoteDao().getQuoteById("quote_a")!!
        db!!.jobQuoteDao().insertQuote(quote.copy(notes = "updated"))
        assertEquals("updated", db!!.jobQuoteDao().getQuoteById("quote_a")!!.notes)
        migrated.query("PRAGMA foreign_key_check").use { assertEquals(0, it.count) }
    }

    @Test
    fun `migration retains unrepresentable quotes and opens database`() = runBlocking {
        val file = context.getDatabasePath(dbName)
        file.parentFile?.mkdirs()
        val raw = SQLiteDatabase.openOrCreateDatabase(file, null)
        raw.setForeignKeyConstraintsEnabled(true)
        installSchema(raw, version = 30)
        raw.version = 30
        insertV29Fixture(raw, "service_providers", mapOf("id" to "'provider'"), version = 30)
        insertV29Fixture(raw, "job_posts", mapOf("id" to "'job'"), version = 30)
        insertV29Fixture(raw, "job_quotes", mapOf("id" to "'fraction'", "jobId" to "'job'", "workerId" to "'provider'", "totalQuote" to "1.125", "status" to "'PENDING'"), version = 30)
        insertV29Fixture(raw, "job_quotes", mapOf("id" to "'text'", "jobId" to "'job'", "workerId" to "'provider'", "totalQuote" to "'invalid amount'", "status" to "'ACCEPTED'"), version = 30)
        insertV29Fixture(raw, "job_quotes", mapOf("id" to "'large'", "jobId" to "'job'", "workerId" to "'provider'", "totalQuote" to "1e300", "status" to "'PENDING'"), version = 30)
        insertV29Fixture(raw, "job_quotes", mapOf("id" to "'blob'", "jobId" to "'job'", "workerId" to "'provider'", "totalQuote" to "X'00FF'", "status" to "'PENDING'"), version = 30)
        for ((id, amount) in listOf("negative" to "-1.0", "zero" to "0.0")) {
            insertV29Fixture(raw, "job_quotes", mapOf("id" to "'$id'", "jobId" to "'job'", "workerId" to "'provider'", "totalQuote" to amount, "status" to "'PENDING'", "proposedRate" to "25.0", "proposedHours" to "2.0"), version = 30)
        }
        raw.close()
        db = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
            .addMigrations(*AppDatabase.ALL_MIGRATIONS).allowMainThreadQueries().build()
        val migrated = db!!.openHelper.writableDatabase
        assertEquals(38, migrated.version)
        for (id in listOf("fraction", "text", "large", "blob")) {
            val quote = db!!.jobQuoteDao().getQuoteById(id)!!
            assertEquals("AMOUNT_REVIEW_REQUIRED", quote.status)
            assertNull("unrepresentable original must not be replaced by zero", quote.totalQuoteMinor)
        }
        val fraction = db!!.jobQuoteDao().getAmountRecovery("fraction")!!
        assertEquals("real", fraction.valueType)
        assertEquals(1.125, fraction.originalReal!!, 0.0)
        assertEquals("PENDING", fraction.originalStatus)
        val text = db!!.jobQuoteDao().getAmountRecovery("text")!!
        assertEquals("text", text.valueType)
        assertEquals("invalid amount", text.originalText)
        assertEquals("ACCEPTED", text.originalStatus)
        assertEquals(1e300, db!!.jobQuoteDao().getAmountRecovery("large")!!.originalReal!!, 0.0)
        val blob = db!!.jobQuoteDao().getAmountRecovery("blob")!!
        assertEquals("blob", blob.valueType)
        assertArrayEquals(byteArrayOf(0, -1), blob.originalBlob)
        // Representable is not the same as a valid quote: retain zero/negative originals, but
        // never accept them as prices. They are not typed-recovery rows because conversion was exact.
        for ((id, expected) in listOf("negative" to -100L, "zero" to 0L)) {
            assertEquals(expected, db!!.jobQuoteDao().getQuoteById(id)!!.totalQuoteMinor)
            assertEquals(null, db!!.jobQuoteDao().getAmountRecovery(id))
            assertEquals(0, db!!.jobQuoteDao().updateQuoteStatus(id, "ACCEPTED",
                expectedTotalMinor = expected, expectedRate = 2_500L, expectedHours = 2.0,
                expectedJobId = "job", expectedWorkerId = "provider", expectedWorkerName = "",
                expectedNotes = "", expectedSubmittedAt = 0L))
        }
        assertEquals(2, db!!.jobQuoteDao().countPendingQuotesForWorkerAndJob("job", "provider"))
        assertTrue(db!!.walletRecoveryDao().hasAnyLocalQuoteOrDisputeRecovery())
        // Re-caching parents must not invoke REPLACE cascades. Direct status changes also fail closed.
        db!!.serviceProviderDao().insertProvider(db!!.serviceProviderDao().getProviderById("provider")!!)
        db!!.jobPostDao().insertJob(db!!.jobPostDao().getJobById("job")!!)
        assertEquals(0, db!!.jobQuoteDao().updateQuoteStatus("fraction", "ACCEPTED"))
        val protectedQuote = db!!.jobQuoteDao().getQuoteById("fraction")!!
        assertEquals(-1L, db!!.jobQuoteDao().insertQuoteIfAbsent(protectedQuote.copy(status = "PENDING")))
        assertEquals(0, db!!.jobQuoteDao().updateQuoteWithoutRecovery(protectedQuote.id, protectedQuote.jobId,
            protectedQuote.workerId, protectedQuote.workerName, protectedQuote.proposedRateMinor,
            protectedQuote.proposedHours, 123L, protectedQuote.notes, "PENDING",
            protectedQuote.submittedAt, protectedQuote.respondedAt))
        try {
            db!!.jobQuoteDao().insertQuote(protectedQuote)
            throw AssertionError("quarantined quote overwritten")
        } catch (expected: IllegalStateException) {
            assertEquals("quote_needs_reconciliation", expected.message)
        }
        db!!.jobPostDao().clearAll()
        db!!.jobQuoteDao().clearAll()
        db!!.serviceProviderDao().clearAll()
        assertEquals(1.125, db!!.jobQuoteDao().getAmountRecovery("fraction")!!.originalReal!!, 0.0)
        assertArrayEquals(byteArrayOf(0, -1), db!!.jobQuoteDao().getAmountRecovery("blob")!!.originalBlob)
        migrated.query("PRAGMA foreign_key_check").use { assertEquals(0, it.count) }
    }

    @Test
    fun `existing v31 database gains empty recovery table`() {
        val file = context.getDatabasePath(dbName)
        file.parentFile?.mkdirs()
        val raw = SQLiteDatabase.openOrCreateDatabase(file, null)
        installSchema(raw, version = 31)
        raw.version = 31
        insertV29Fixture(raw, "service_providers", mapOf("id" to "'provider'"), version = 31)
        insertV29Fixture(raw, "job_posts", mapOf("id" to "'job'"), version = 31)
        insertV29Fixture(raw, "job_quotes", mapOf("id" to "'quote'", "jobId" to "'job'", "workerId" to "'provider'", "totalQuoteMinor" to "123"), version = 31)
        raw.close()
        db = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
            .addMigrations(*AppDatabase.ALL_MIGRATIONS).allowMainThreadQueries().build()
        val migrated = db!!.openHelper.writableDatabase
        assertEquals(38, migrated.version)
        migrated.query("SELECT COUNT(*) FROM quote_amount_recovery").use {
            assertTrue(it.moveToFirst()); assertEquals(0, it.getInt(0))
        }
        migrated.query("SELECT totalQuoteMinor FROM job_quotes WHERE id = 'quote'").use {
            assertTrue(it.moveToFirst()); assertEquals(123L, it.getLong(0))
        }
    }

    @Test
    fun `v36 recovery rows stay typed while zero placeholders become unavailable in v37`() = runBlocking {
        val file = context.getDatabasePath(dbName)
        file.parentFile?.mkdirs()
        val raw = SQLiteDatabase.openOrCreateDatabase(file, null)
        raw.setForeignKeyConstraintsEnabled(true)
        installSchema(raw, version = 36)
        raw.version = 36
        insertV29Fixture(raw, "user_profiles", mapOf("id" to "'worker'", "phoneNumber" to "'worker-phone'"), version = 36)
        insertV29Fixture(raw, "user_profiles", mapOf("id" to "'recovery-only'", "phoneNumber" to "'recovery-only-phone'"), version = 36)
        insertV29Fixture(raw, "service_providers", mapOf("id" to "'provider'"), version = 36)
        insertV29Fixture(raw, "job_posts", mapOf("id" to "'job'"), version = 36)
        insertV29Fixture(raw, "wallet_ledger", mapOf(
            "id" to "'ledger_bad'", "workerId" to "'worker'", "entryType" to "'CREDIT'", "amountMinor" to "0"
        ), version = 36)
        insertV29Fixture(raw, "wallet_ledger", mapOf(
            "id" to "'ledger_good'", "workerId" to "'worker'", "entryType" to "'CREDIT'", "amountMinor" to "2500"
        ), version = 36)
        insertV29Fixture(raw, "wallet_ledger", mapOf(
            "id" to "'ledger_unmarked_zero'", "workerId" to "'worker'", "entryType" to "'ADJUSTMENT'", "amountMinor" to "0"
        ), version = 36)
        insertV29Fixture(raw, "wallet_ledger", mapOf(
            "id" to "'ledger_recovery_only'", "workerId" to "'recovery-only'", "entryType" to "'CREDIT'", "amountMinor" to "0"
        ), version = 36)
        insertV29Fixture(raw, "wallet_withdrawals", mapOf(
            "id" to "'withdrawal_bad'", "workerId" to "'worker'", "amountMinor" to "0",
            "status" to "'PENDING'", "idempotencyKey" to "'bad-key'"
        ), version = 36)
        insertV29Fixture(raw, "job_quotes", mapOf(
            "id" to "'quote_bad'", "jobId" to "'job'", "workerId" to "'provider'",
            "totalQuoteMinor" to "0", "status" to "'AMOUNT_REVIEW_REQUIRED'"
        ), version = 36)
        insertV29Fixture(raw, "job_quotes", mapOf(
            "id" to "'quote_good'", "jobId" to "'job'", "workerId" to "'provider'",
            "totalQuoteMinor" to "'12500'", "status" to "'PENDING'"
        ), version = 36)
        insertV29Fixture(raw, "job_quotes", mapOf(
            "id" to "'quote_unmarked_zero'", "jobId" to "'job'", "workerId" to "'provider'",
            "totalQuoteMinor" to "0", "status" to "'PENDING'"
        ), version = 36)
        raw.execSQL("INSERT INTO wallet_quarantine (workerId, reason) VALUES ('worker', 'EXISTING_REVIEW_HOLD')")
        raw.execSQL("""INSERT INTO wallet_amount_recovery
            (sourceTable, sourceId, workerId, valueType, originalReal, originalInteger, originalText, originalBlob)
            VALUES ('wallet_ledger', 'ledger_bad', 'worker', 'blob', NULL, NULL, NULL, X'00FF')""")
        raw.execSQL("""INSERT INTO wallet_amount_recovery
            (sourceTable, sourceId, workerId, valueType, originalReal, originalInteger, originalText, originalBlob)
            VALUES ('wallet_withdrawals', 'withdrawal_bad', 'worker', 'real', 1.125, NULL, NULL, NULL)""")
        raw.execSQL("""INSERT INTO wallet_amount_recovery
            (sourceTable, sourceId, workerId, valueType, originalReal, originalInteger, originalText, originalBlob)
            VALUES ('wallet_ledger', 'ledger_recovery_only', 'recovery-only', 'integer', NULL, 500, NULL, NULL)""")
        raw.execSQL("""INSERT INTO quote_amount_recovery
            (quoteId, valueType, originalReal, originalInteger, originalText, originalBlob, originalStatus)
            VALUES ('quote_bad', 'real', 1.125, NULL, NULL, NULL, 'PENDING')""")
        raw.close()

        db = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
            .addMigrations(*AppDatabase.ALL_MIGRATIONS).allowMainThreadQueries().build()
        val migrated = db!!.openHelper.writableDatabase
        assertEquals(38, migrated.version)
        val workerLedger = db!!.walletLedgerDao().getEntriesForWorker("worker").associateBy { it.id }
        assertNull(workerLedger.getValue("ledger_bad").amountMinor)
        assertEquals(2_500L, workerLedger.getValue("ledger_good").amountMinor)
        assertEquals("unmarked zero is not enough evidence to rewrite legacy value", 0L, workerLedger.getValue("ledger_unmarked_zero").amountMinor)
        val recoveryOnlyLedger = db!!.walletLedgerDao().getEntriesForWorker("recovery-only").single()
        assertNull(recoveryOnlyLedger.amountMinor)
        assertEquals(1, db!!.walletRecoveryDao().countQuarantine("worker"))
        assertEquals(1, db!!.walletRecoveryDao().countQuarantine("recovery-only"))
        migrated.query("SELECT reason FROM wallet_quarantine WHERE workerId='worker'").use {
            assertTrue(it.moveToFirst()); assertEquals("EXISTING_REVIEW_HOLD", it.getString(0))
        }
        assertNull(db!!.walletWithdrawalDao().getWithdrawalById("withdrawal_bad")!!.amountMinor)
        assertNull(db!!.jobQuoteDao().getQuoteById("quote_bad")!!.totalQuoteMinor)
        assertEquals(12_500L, db!!.jobQuoteDao().getQuoteById("quote_good")!!.totalQuoteMinor)
        val unmarkedZeroQuote = db!!.jobQuoteDao().getQuoteById("quote_unmarked_zero")!!
        assertEquals(0L, unmarkedZeroQuote.totalQuoteMinor)
        assertEquals("PENDING", unmarkedZeroQuote.status)
        assertTrue(db!!.walletRecoveryDao().hasUnresolvedWalletRecovery("worker"))
        assertTrue(db!!.walletRecoveryDao().hasUnresolvedWalletRecovery("recovery-only"))
        val walletRecords = db!!.walletRecoveryDao().getRecoveryRecords("worker")
        assertArrayEquals(byteArrayOf(0, -1), walletRecords.first { it.sourceId == "ledger_bad" }.originalBlob)
        assertEquals(1.125, walletRecords.first { it.sourceId == "withdrawal_bad" }.originalReal!!, 0.0)
        val quoteRecovery = db!!.jobQuoteDao().getAmountRecovery("quote_bad")!!
        assertEquals("real", quoteRecovery.valueType)
        assertEquals(1.125, quoteRecovery.originalReal!!, 0.0)
        assertEquals("PENDING", quoteRecovery.originalStatus)
        assertEquals(0, db!!.jobQuoteDao().updateQuoteStatus("quote_bad", "ACCEPTED"))
        migrated.query("PRAGMA foreign_key_check").use { assertEquals(0, it.count) }
    }

    @Test
    fun `migration 32 to 33 preserves unrepresentable dispute amounts without syncing a fake zero`() = runBlocking {
        val file = context.getDatabasePath(dbName)
        file.parentFile?.mkdirs()
        val raw = SQLiteDatabase.openOrCreateDatabase(file, null)
        raw.setForeignKeyConstraintsEnabled(true)
        installSchema(raw, version = 32)
        raw.version = 32
        insertV29Fixture(raw, "job_posts", mapOf("id" to "'job'"), version = 32)
        for ((id, amount) in listOf("valid" to "0.29", "fraction" to "1.125", "text" to "'bad'", "blob" to "X'00FF'", "large" to "1e300")) {
            insertV29Fixture(raw, "disputes", mapOf("id" to "'$id'", "jobId" to "'job'", "resolutionAmount" to amount, "status" to "'RESOLVED'", "resolutionType" to "'REFUND_PARTIAL'"), version = 32)
        }
        raw.close()
        db = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
            .addMigrations(*AppDatabase.ALL_MIGRATIONS).allowMainThreadQueries().build()
        val migrated = db!!.openHelper.writableDatabase
        assertEquals(38, migrated.version)
        migrated.query("SELECT resolutionAmountMinor FROM disputes WHERE id='valid'").use {
            assertTrue(it.moveToFirst()); assertEquals(29L, it.getLong(0))
        }
        for (id in listOf("fraction", "text", "blob", "large")) {
            migrated.query("SELECT resolutionAmountMinor, status, resolutionType FROM disputes WHERE id='$id'").use {
                assertTrue(it.moveToFirst()); assertTrue(it.isNull(0)); assertEquals("RESOLVED", it.getString(1)); assertEquals("REFUND_PARTIAL", it.getString(2))
            }
        }
        assertEquals(1.125, db!!.disputeDao().getAmountRecovery("fraction")!!.originalReal!!, 0.0)
        assertEquals("bad", db!!.disputeDao().getAmountRecovery("text")!!.originalText)
        assertArrayEquals(byteArrayOf(0, -1), db!!.disputeDao().getAmountRecovery("blob")!!.originalBlob)
        assertEquals(1e300, db!!.disputeDao().getAmountRecovery("large")!!.originalReal!!, 0.0)
        assertEquals(null, db!!.disputeDao().getAmountRecovery("valid"))
        assertTrue(db!!.walletRecoveryDao().hasAnyLocalQuoteOrDisputeRecovery())
        db!!.jobPostDao().insertJob(db!!.jobPostDao().getJobById("job")!!)
        assertEquals(0, db!!.disputeDao().updateDisputeStatus("fraction", "RESOLVED", amountMinor = 100L))
        val quarantined = db!!.disputeDao().getDisputeById("fraction")!!
        assertEquals(-1L, db!!.disputeDao().insertDisputeIfAbsent(quarantined.copy(resolutionAmountMinor = 123L)))
        assertEquals(0, db!!.disputeDao().updateDisputeWithoutRecovery(quarantined.id, quarantined.jobId,
            quarantined.reportedBy, quarantined.reportedUserId, quarantined.disputeReason,
            quarantined.description, quarantined.evidenceUrlsCsv, quarantined.status, quarantined.adminNotes,
            quarantined.resolutionType, 123L, quarantined.createdAt, quarantined.updatedAt,
            quarantined.resolvedAt, quarantined.resolvedBy))
        val valid = db!!.disputeDao().getDisputeById("valid")!!
        db!!.disputeDao().insertDispute(valid.copy(adminNotes = "updated"))
        assertEquals("updated", db!!.disputeDao().getDisputeById("valid")!!.adminNotes)
        try {
            db!!.disputeDao().insertDispute(quarantined)
            throw AssertionError("quarantined dispute overwritten")
        } catch (expected: IllegalStateException) {
            assertEquals("dispute_needs_reconciliation", expected.message)
        }
        db!!.jobPostDao().clearAll()
        db!!.disputeDao().clearAll()
        assertEquals(1.125, db!!.disputeDao().getAmountRecovery("fraction")!!.originalReal!!, 0.0)
        assertArrayEquals(byteArrayOf(0, -1), db!!.disputeDao().getAmountRecovery("blob")!!.originalBlob)
        migrated.query("PRAGMA foreign_key_check").use { assertEquals(0, it.count) }
    }

    @Test
    fun `representable negative dispute survives migration and requires review`() = runBlocking {
        val file = context.getDatabasePath(dbName)
        file.parentFile?.mkdirs()
        val raw = SQLiteDatabase.openOrCreateDatabase(file, null)
        raw.setForeignKeyConstraintsEnabled(true)
        installSchema(raw, version = 32)
        raw.version = 32
        insertV29Fixture(raw, "job_posts", mapOf("id" to "'negative_job'"), version = 32)
        insertV29Fixture(raw, "job_posts", mapOf("id" to "'valid_job'"), version = 32)
        insertV29Fixture(raw, "disputes", mapOf("id" to "'negative'", "jobId" to "'negative_job'", "resolutionAmount" to "-1.25", "status" to "'RESOLVED'", "resolutionType" to "'REFUND_PARTIAL'"), version = 32)
        insertV29Fixture(raw, "disputes", mapOf("id" to "'valid'", "jobId" to "'valid_job'", "resolutionAmount" to "1.25", "status" to "'RESOLVED'"), version = 32)
        raw.close()
        db = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
            .addMigrations(*AppDatabase.ALL_MIGRATIONS).allowMainThreadQueries().build()
        assertEquals(38, db!!.openHelper.writableDatabase.version)
        val negative = db!!.disputeDao().getDisputeById("negative")!!
        assertEquals(-125L, negative.resolutionAmountMinor)
        assertEquals(null, db!!.disputeDao().getAmountRecovery("negative"))
        assertTrue(db!!.walletRecoveryDao().hasAnyLocalQuoteOrDisputeRecovery())
        assertEquals(null, com.example.util.DisputeMoney.toFirestoreUgx(negative.resolutionAmountMinor))
        assertEquals(0, db!!.disputeDao().updateDisputeStatus("negative", "RESOLVED", amountMinor = 125L))
        assertEquals(0, db!!.disputeDao().updateDisputeStatus("valid", "RESOLVED", amountMinor = -125L))
        val imprecise = negative.copy(id = "imprecise", resolutionAmountMinor = 9_007_199_254_740_990L)
        db!!.disputeDao().insertDispute(imprecise)
        assertEquals(null, com.example.util.DisputeMoney.toFirestoreUgx(imprecise.resolutionAmountMinor))
        assertEquals(0, db!!.disputeDao().updateDisputeStatus("imprecise", "RESOLVED", amountMinor = 125L))
        try {
            db!!.disputeDao().insertDispute(negative.copy(resolutionAmountMinor = 125L))
            throw AssertionError("invalid historical amount overwritten")
        } catch (expected: IllegalStateException) {
            assertEquals("dispute_needs_reconciliation", expected.message)
        }
        db!!.jobPostDao().clearAll()
        db!!.disputeDao().clearAll()
        assertNotNull(db!!.jobPostDao().getJobById("negative_job"))
        assertEquals(-125L, db!!.disputeDao().getDisputeById("negative")!!.resolutionAmountMinor)
        assertEquals(9_007_199_254_740_990L, db!!.disputeDao().getDisputeById("imprecise")!!.resolutionAmountMinor)
        assertEquals(null, db!!.jobPostDao().getJobById("valid_job"))
        db!!.openHelper.writableDatabase.query("PRAGMA foreign_key_check").use { assertEquals(0, it.count) }
    }

    /**
     * Read every column of every row, by name.
     *
     * `SELECT *` is not usable for before/after comparisons across a migration that ADDS a column:
     * the wildcard silently returns a different shape afterwards, and the row comparison then
     * reports "values changed" for data that is untouched. Callers name their columns instead.
     */
    private fun snapshot(cursor: android.database.Cursor): List<List<String?>> {
        val rows = mutableListOf<List<String?>>()
        while (cursor.moveToNext()) {
            rows += (0 until cursor.columnCount).map { index ->
                if (cursor.isNull(index)) null else cursor.getString(index)
            }
        }
        return rows
    }

    @Test
    fun `migration 29 to 30 rolls back if dependent row restore fails`() {
        val file = context.getDatabasePath(dbName)
        file.parentFile?.mkdirs()
        val raw = SQLiteDatabase.openOrCreateDatabase(file, null)
        raw.setForeignKeyConstraintsEnabled(true)
        installSchema(raw, version = 29)
        raw.version = 29
        insertV29Fixture(raw, "user_profiles", mapOf("id" to "'user'", "phoneNumber" to "'unique'", "walletBalance" to "456.25"))
        insertV29Fixture(raw, "wallet_ledger", mapOf("id" to "'ledger'", "workerId" to "'user'", "amountMinor" to "12345"))
        raw.execSQL("CREATE TRIGGER fail_ledger_restore BEFORE INSERT ON wallet_ledger BEGIN SELECT RAISE(ABORT, 'restore failure'); END")
        raw.close()

        val failing = Room.databaseBuilder(context, AppDatabase::class.java, dbName)
            .addMigrations(*AppDatabase.ALL_MIGRATIONS).allowMainThreadQueries().build()
        try {
            try {
                failing.openHelper.writableDatabase
                throw AssertionError("migration unexpectedly succeeded")
            } catch (expected: android.database.SQLException) {
                assertTrue(expected.message.orEmpty().contains("restore failure"))
            }
        } finally {
            failing.close()
        }
        val reopened = SQLiteDatabase.openDatabase(file.path, null, SQLiteDatabase.OPEN_READWRITE)
        try {
            assertEquals(29, reopened.version)
            reopened.rawQuery("SELECT walletBalance FROM user_profiles WHERE id='user'", null).use {
                assertTrue(it.moveToFirst()); assertEquals(456.25, it.getDouble(0), 0.0)
            }
            reopened.rawQuery("SELECT amountMinor FROM wallet_ledger WHERE id='ledger'", null).use {
                assertTrue(it.moveToFirst()); assertEquals(12345L, it.getLong(0))
            }
        } finally {
            reopened.close()
        }
    }

    private fun insertV29Fixture(raw: SQLiteDatabase, table: String, overrides: Map<String, String>, version: Int = 29) {
        val entities = org.json.JSONObject(readSchemaAsset("com.example.data.db.AppDatabase/$version.json"))
            .getJSONObject("database").getJSONArray("entities")
        val entity = (0 until entities.length()).map { entities.getJSONObject(it) }
            .first { it.getString("tableName") == table }
        val fields = entity.getJSONArray("fields")
        val columns = mutableListOf<String>()
        val values = mutableListOf<String>()
        for (i in 0 until fields.length()) {
            val field = fields.getJSONObject(i)
            val column = field.getString("columnName")
            columns += "`$column`"
            values += overrides[column] ?: when {
                !field.optBoolean("notNull", false) -> "NULL"
                field.getString("affinity") == "TEXT" -> "''"
                field.getString("affinity") == "REAL" -> "0.0"
                else -> "0"
            }
        }
        raw.execSQL("INSERT INTO `$table` (${columns.joinToString()}) VALUES (${values.joinToString()})")
    }

    /**
     * Inserts a `job_posts` row with every column the v28 schema declares.
     *
     * Written from the exported schema rather than by hand: `job_posts` gained NOT NULL columns without
     * defaults over seven versions, and a hand-written partial INSERT fails on whichever one the
     * migration added last (this is exactly how the first version of this test failed in CI).
     */
    private fun insertJobRow(raw: SQLiteDatabase, id: String, pin: String) {
        val json = org.json.JSONObject(readSchemaAsset("com.example.data.db.AppDatabase/28.json"))
        val entities = json.getJSONObject("database").getJSONArray("entities")
        var jobPosts: org.json.JSONObject? = null
        for (index in 0 until entities.length()) {
            val entity = entities.getJSONObject(index)
            if (entity.getString("tableName") == "job_posts") jobPosts = entity
        }
        val entity = jobPosts ?: error("job_posts is not in the v28 schema")
        val fields = entity.getJSONArray("fields")
        val columns = mutableListOf<String>()
        val values = mutableListOf<String>()
        for (index in 0 until fields.length()) {
            val field = fields.getJSONObject(index)
            val column = field.getString("columnName")
            val affinity = field.getString("affinity")
            columns += column
            values += when {
                column == "id" -> "'$id'"
                column == "doorstepPin" -> "'$pin'"
                affinity == "TEXT" -> "''"
                affinity == "INTEGER" -> "0"
                affinity == "REAL" -> "0.0"
                else -> "NULL"
            }
        }
        raw.execSQL(
            "INSERT INTO job_posts (${columns.joinToString(", ")}) VALUES (${values.joinToString(", ")})"
        )
    }

    /** Creates every table/index of an exported schema version, straight from `app/schemas`. */
    private fun installSchema(raw: SQLiteDatabase, version: Int) {
        val json = org.json.JSONObject(readSchemaAsset("com.example.data.db.AppDatabase/$version.json"))
        val entities = json.getJSONObject("database").getJSONArray("entities")
        for (index in 0 until entities.length()) {
            val entity = entities.getJSONObject(index)
            val table = entity.getString("tableName")
            // Room writes the table name as a `${TABLE_NAME}` placeholder in the exported JSON.
            val placeholder = "$" + "{TABLE_NAME}"
            raw.execSQL(entity.getString("createSql").replace(placeholder, table))
            val indices = entity.optJSONArray("indices") ?: continue
            for (i in 0 until indices.length()) {
                val idx = indices.getJSONObject(i)
                val columns = idx.getJSONArray("columnNames")
                val columnList = (0 until columns.length()).joinToString(", ") { columns.getString(it) }
                val unique = if (idx.optBoolean("unique", false)) "UNIQUE " else ""
                raw.execSQL(
                    "CREATE ${unique}INDEX IF NOT EXISTS `${idx.getString("name")}` " +
                        "ON `$table` ($columnList)"
                )
            }
        }
    }
}
