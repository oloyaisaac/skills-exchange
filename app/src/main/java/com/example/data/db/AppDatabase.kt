package com.example.data.db

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase

@Database(
    entities = [
        ServiceProviderEntity::class,
        SkillEndorsementEntity::class,
        JobPostEntity::class,
        JobPhotoUploadEntity::class,
        ChatMessageEntity::class,
        UserProfileEntity::class,
        WorkerKycEntity::class,
        GuarantorEntity::class,
        WorkerTrainingEntity::class,
        JobQuoteEntity::class,
        QuoteAmountRecoveryEntity::class,
        PendingActionEntity::class,
        DisputeEntity::class,
        DisputeAmountRecoveryEntity::class,
        MoneyAmountRecoveryEntity::class,
        RatingEntity::class,
        NotificationEntity::class,
        JobStatusAuditEntity::class,
        ReportEntity::class,
        WalletQuarantineEntity::class,
        WalletAmountRecoveryEntity::class,
        WalletLedgerEntity::class,
        WalletWithdrawalEntity::class,
        SosIncidentEntity::class
    ],
    version = 38,
    exportSchema = true
)
@androidx.room.TypeConverters(TypeConverters::class)
abstract class AppDatabase : RoomDatabase() {
    abstract fun serviceProviderDao(): ServiceProviderDao
    abstract fun skillEndorsementDao(): SkillEndorsementDao
    abstract fun jobPostDao(): JobPostDao
    abstract fun chatMessageDao(): ChatMessageDao
    abstract fun userProfileDao(): UserProfileDao
    abstract fun workerKycDao(): WorkerKycDao
    abstract fun guarantorDao(): GuarantorDao
    abstract fun workerTrainingDao(): WorkerTrainingDao
    abstract fun jobQuoteDao(): JobQuoteDao
    abstract fun pendingActionDao(): PendingActionDao
    abstract fun disputeDao(): DisputeDao
    abstract fun moneyAmountRecoveryDao(): MoneyAmountRecoveryDao
    abstract fun ratingDao(): RatingDao
    abstract fun notificationDao(): NotificationDao
    abstract fun jobStatusAuditDao(): JobStatusAuditDao
    abstract fun reportDao(): ReportDao
    abstract fun walletRecoveryDao(): WalletRecoveryDao; abstract fun walletLedgerDao(): WalletLedgerDao
    abstract fun walletWithdrawalDao(): WalletWithdrawalDao
    abstract fun sosIncidentDao(): SosIncidentDao
    abstract fun jobProofPhotoDao(): JobProofPhotoDao
    abstract fun jobPhotoUploadDao(): JobPhotoUploadDao

    companion object {
        @Volatile
        private var INSTANCE: AppDatabase? = null

        val MIGRATION_11_12 = object : Migration(11, 12) {
            override fun migrate(database: SupportSQLiteDatabase) {
                // DISP-001: Create disputes table
                database.execSQL("""
                    CREATE TABLE IF NOT EXISTS disputes (
                        id TEXT PRIMARY KEY NOT NULL,
                        jobId TEXT NOT NULL,
                        reportedBy TEXT NOT NULL,
                        reportedUserId TEXT NOT NULL,
                        disputeReason TEXT NOT NULL,
                        description TEXT NOT NULL,
                        evidenceUrlsCsv TEXT NOT NULL DEFAULT '',
                        status TEXT NOT NULL DEFAULT 'OPEN',
                        adminNotes TEXT NOT NULL DEFAULT '',
                        resolutionType TEXT NOT NULL DEFAULT '',
                        resolutionAmount REAL NOT NULL DEFAULT 0.0,
                        createdAt INTEGER NOT NULL DEFAULT 0,
                        updatedAt INTEGER NOT NULL DEFAULT 0,
                        resolvedAt INTEGER NOT NULL DEFAULT 0,
                        resolvedBy TEXT NOT NULL DEFAULT ''
                    )
                """.trimIndent())

                // RATE-001: Create ratings table
                database.execSQL("""
                    CREATE TABLE IF NOT EXISTS ratings (
                        id TEXT PRIMARY KEY NOT NULL,
                        jobId TEXT NOT NULL,
                        fromUserId TEXT NOT NULL,
                        toUserId TEXT NOT NULL,
                        rating INTEGER NOT NULL,
                        review TEXT NOT NULL DEFAULT '',
                        isFromClient INTEGER NOT NULL DEFAULT 1,
                        createdAt INTEGER NOT NULL DEFAULT 0
                    )
                """.trimIndent())

                // NOTIF-001: Create notifications table
                database.execSQL("""
                    CREATE TABLE IF NOT EXISTS notifications (
                        id TEXT PRIMARY KEY NOT NULL,
                        userId TEXT NOT NULL,
                        type TEXT NOT NULL,
                        title TEXT NOT NULL,
                        body TEXT NOT NULL,
                        jobId TEXT NOT NULL DEFAULT '',
                        isRead INTEGER NOT NULL DEFAULT 0,
                        createdAt INTEGER NOT NULL DEFAULT 0
                    )
                """.trimIndent())

                // JOB-005: Create job_status_audit table
                database.execSQL("""
                    CREATE TABLE IF NOT EXISTS job_status_audit (
                        id TEXT PRIMARY KEY NOT NULL,
                        jobId TEXT NOT NULL,
                        fromStatus TEXT NOT NULL,
                        toStatus TEXT NOT NULL,
                        changedBy TEXT NOT NULL,
                        changedAt INTEGER NOT NULL DEFAULT 0,
                        reason TEXT NOT NULL DEFAULT ''
                    )
                """.trimIndent())
            }
        }

        val MIGRATION_12_13 = object : Migration(12, 13) {
            override fun migrate(database: SupportSQLiteDatabase) {
                // DISP-004: Create reports table
                database.execSQL("""
                    CREATE TABLE IF NOT EXISTS reports (
                        id TEXT PRIMARY KEY NOT NULL,
                        reportedBy TEXT NOT NULL,
                        reportedUserId TEXT NOT NULL,
                        reportedUserName TEXT NOT NULL,
                        reason TEXT NOT NULL,
                        description TEXT NOT NULL DEFAULT '',
                        evidenceUrlsCsv TEXT NOT NULL DEFAULT '',
                        status TEXT NOT NULL DEFAULT 'PENDING',
                        adminNotes TEXT NOT NULL DEFAULT '',
                        createdAt INTEGER NOT NULL DEFAULT 0,
                        updatedAt INTEGER NOT NULL DEFAULT 0,
                        resolvedAt INTEGER NOT NULL DEFAULT 0,
                        resolvedBy TEXT NOT NULL DEFAULT ''
                    )
                """.trimIndent())
            }
        }

        val MIGRATION_13_14 = object : Migration(13, 14) {
            override fun migrate(database: SupportSQLiteDatabase) {
                // DB-002: Add foreign keys and indexes
                // Recreate skill_endorsements with foreign key
                database.execSQL("""
                    CREATE TABLE IF NOT EXISTS skill_endorsements_new (
                        id TEXT PRIMARY KEY NOT NULL,
                        providerId TEXT NOT NULL,
                        skillName TEXT NOT NULL,
                        endorsedByNeighborName TEXT NOT NULL,
                        neighborDistrict TEXT NOT NULL,
                        FOREIGN KEY (providerId) REFERENCES service_providers(id) ON DELETE CASCADE
                    )
                """.trimIndent())
                database.execSQL("INSERT INTO skill_endorsements_new SELECT * FROM skill_endorsements")
                database.execSQL("DROP TABLE skill_endorsements")
                database.execSQL("ALTER TABLE skill_endorsements_new RENAME TO skill_endorsements")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_skill_endorsements_providerId ON skill_endorsements(providerId)")

                // Recreate job_posts with foreign key and indexes.
                //
                // D-2026-11-24-48: `platformFee` defaults to 0.0 and `grandTotal` to the labour total,
                // NOT the old 12.0 / 132.0. Those defaults baked a 10% customer surcharge into any row
                // that did not name the column, and `momoCollection` now refuses to collect a job whose
                // stored platform fee is non-zero -- so the old values would have produced rows this
                // build cannot charge for. The comment lives here rather than inside the DDL because
                // that string is passed to `execSQL` and is SQL, not Kotlin.
                database.execSQL("""
                    CREATE TABLE IF NOT EXISTS job_posts_new (
                        id TEXT PRIMARY KEY NOT NULL,
                        title TEXT NOT NULL,
                        category TEXT NOT NULL,
                        description TEXT NOT NULL,
                        postedByResident TEXT NOT NULL,
                        district TEXT NOT NULL,
                        budget REAL NOT NULL,
                        urgency TEXT NOT NULL,
                        status TEXT NOT NULL,
                        assignedProviderId TEXT,
                        assignedProviderName TEXT,
                        createdTimestamp INTEGER NOT NULL,
                        estimatedHours REAL NOT NULL,
                        materialsCost REAL NOT NULL,
                        safetyFee REAL NOT NULL,
                        materialsProvidedBy TEXT NOT NULL DEFAULT 'RESIDENT',
                        laborHours REAL NOT NULL DEFAULT 2.0,
                        laborRate REAL NOT NULL DEFAULT 60.0,
                        laborTotal REAL NOT NULL DEFAULT 120.0,
                        materialsSubtotal REAL NOT NULL DEFAULT 0.0,
                        platformFee REAL NOT NULL DEFAULT 0.0,
                        grandTotal REAL NOT NULL DEFAULT 120.0,
                        materialReceiptsCsv TEXT NOT NULL DEFAULT '',
                        beforePhotoUrl TEXT,
                        afterPhotoUrl TEXT,
                        emergencyAddonRequested INTEGER NOT NULL DEFAULT 0,
                        emergencyAddonAmount REAL NOT NULL DEFAULT 0.0,
                        emergencyAddonReason TEXT NOT NULL DEFAULT '',
                        emergencyAddonReceiptUrl TEXT NOT NULL DEFAULT '',
                        emergencyAddonStatus TEXT NOT NULL DEFAULT 'NONE',
                        paymentChannel TEXT NOT NULL DEFAULT 'MTN_MOMO',
                        momoPhoneNumber TEXT NOT NULL DEFAULT '+256 772 198 420',
                        escrowStatus TEXT NOT NULL DEFAULT 'QUOTE_PENDING',
                        doorstepPin TEXT NOT NULL DEFAULT '',
                        isDoorstepVerified INTEGER NOT NULL DEFAULT 0,
                        materialAdvanceRequested INTEGER NOT NULL DEFAULT 0,
                        materialAdvanceAmount REAL NOT NULL DEFAULT 0.0,
                        materialAdvanceReceiptUrl TEXT NOT NULL DEFAULT '',
                        materialAdvanceStatus TEXT NOT NULL DEFAULT 'NONE',
                        isSosTriggered INTEGER NOT NULL DEFAULT 0,
                        calloutFee REAL NOT NULL DEFAULT 5.0,
                        jobType TEXT NOT NULL DEFAULT 'ONE_TIME',
                        recurringSchedule TEXT NOT NULL DEFAULT '',
                        recurringStartDate TEXT NOT NULL DEFAULT '',
                        recurringContractProposal TEXT NOT NULL DEFAULT '',
                        recurringNegotiatedRate REAL NOT NULL DEFAULT 0.0,
                        recurringProposalStatus TEXT NOT NULL DEFAULT 'NONE',
                        photos TEXT NOT NULL,
                        scheduledAt INTEGER NOT NULL,
                        FOREIGN KEY (assignedProviderId) REFERENCES service_providers(id) ON DELETE SET NULL
                    )
                """.trimIndent())
                database.execSQL(
                    // R04-P2-02: explicit projection. `SELECT *` copied whatever the old
                    // table happened to hold, which silently dropped the two columns the
                    // entity declares but this recreate forgot (see the comment on the
                    // columns above). Every listed column is carried over; only the two
                    // defaults are synthesised.
                    "INSERT INTO job_posts_new (id, title, category, description, postedByResident, district, budget, urgency, status, assignedProviderId, assignedProviderName, createdTimestamp, estimatedHours, materialsCost, safetyFee, materialsProvidedBy, laborHours, laborRate, laborTotal, materialsSubtotal, platformFee, grandTotal, materialReceiptsCsv, beforePhotoUrl, afterPhotoUrl, emergencyAddonRequested, emergencyAddonAmount, emergencyAddonReason, emergencyAddonReceiptUrl, emergencyAddonStatus, paymentChannel, momoPhoneNumber, escrowStatus, doorstepPin, isDoorstepVerified, materialAdvanceRequested, materialAdvanceAmount, materialAdvanceReceiptUrl, materialAdvanceStatus, isSosTriggered, calloutFee, jobType, recurringSchedule, recurringStartDate, recurringContractProposal, recurringNegotiatedRate, recurringProposalStatus, photos, scheduledAt) SELECT id, title, category, description, postedByResident, district, budget, urgency, status, assignedProviderId, assignedProviderName, createdTimestamp, estimatedHours, materialsCost, safetyFee, materialsProvidedBy, laborHours, laborRate, laborTotal, materialsSubtotal, platformFee, grandTotal, materialReceiptsCsv, beforePhotoUrl, afterPhotoUrl, emergencyAddonRequested, emergencyAddonAmount, emergencyAddonReason, emergencyAddonReceiptUrl, emergencyAddonStatus, paymentChannel, momoPhoneNumber, escrowStatus, doorstepPin, isDoorstepVerified, materialAdvanceRequested, materialAdvanceAmount, materialAdvanceReceiptUrl, materialAdvanceStatus, isSosTriggered, calloutFee, jobType, recurringSchedule, recurringStartDate, recurringContractProposal, recurringNegotiatedRate, recurringProposalStatus, '[]', 0 FROM job_posts"
                )
                database.execSQL("DROP TABLE job_posts")
                database.execSQL("ALTER TABLE job_posts_new RENAME TO job_posts")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_job_posts_assignedProviderId ON job_posts(assignedProviderId)")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_job_posts_status ON job_posts(status)")

                // Recreate chat_messages with foreign key
                database.execSQL("""
                    CREATE TABLE IF NOT EXISTS chat_messages_new (
                        id TEXT PRIMARY KEY NOT NULL,
                        jobId TEXT NOT NULL,
                        senderName TEXT NOT NULL,
                        isFromUser INTEGER NOT NULL,
                        message TEXT NOT NULL,
                        timestampText TEXT NOT NULL,
                        isSystemNotification INTEGER NOT NULL,
                        FOREIGN KEY (jobId) REFERENCES job_posts(id) ON DELETE CASCADE
                    )
                """.trimIndent())
                database.execSQL("INSERT INTO chat_messages_new SELECT * FROM chat_messages")
                database.execSQL("DROP TABLE chat_messages")
                database.execSQL("ALTER TABLE chat_messages_new RENAME TO chat_messages")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_chat_messages_jobId ON chat_messages(jobId)")

                // Recreate disputes with foreign key
                database.execSQL("""
                    CREATE TABLE IF NOT EXISTS disputes_new (
                        id TEXT PRIMARY KEY NOT NULL,
                        jobId TEXT NOT NULL,
                        reportedBy TEXT NOT NULL,
                        reportedUserId TEXT NOT NULL,
                        disputeReason TEXT NOT NULL,
                        description TEXT NOT NULL,
                        evidenceUrlsCsv TEXT NOT NULL DEFAULT '',
                        status TEXT NOT NULL DEFAULT 'OPEN',
                        adminNotes TEXT NOT NULL DEFAULT '',
                        resolutionType TEXT NOT NULL DEFAULT '',
                        resolutionAmount REAL NOT NULL DEFAULT 0.0,
                        createdAt INTEGER NOT NULL DEFAULT 0,
                        updatedAt INTEGER NOT NULL DEFAULT 0,
                        resolvedAt INTEGER NOT NULL DEFAULT 0,
                        resolvedBy TEXT NOT NULL DEFAULT '',
                        FOREIGN KEY (jobId) REFERENCES job_posts(id) ON DELETE CASCADE
                    )
                """.trimIndent())
                database.execSQL("INSERT INTO disputes_new SELECT * FROM disputes")
                database.execSQL("DROP TABLE disputes")
                database.execSQL("ALTER TABLE disputes_new RENAME TO disputes")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_disputes_jobId ON disputes(jobId)")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_disputes_status ON disputes(status)")

                // Recreate ratings with foreign key
                database.execSQL("""
                    CREATE TABLE IF NOT EXISTS ratings_new (
                        id TEXT PRIMARY KEY NOT NULL,
                        jobId TEXT NOT NULL,
                        fromUserId TEXT NOT NULL,
                        toUserId TEXT NOT NULL,
                        rating INTEGER NOT NULL,
                        review TEXT NOT NULL DEFAULT '',
                        isFromClient INTEGER NOT NULL DEFAULT 1,
                        createdAt INTEGER NOT NULL DEFAULT 0,
                        FOREIGN KEY (jobId) REFERENCES job_posts(id) ON DELETE CASCADE
                    )
                """.trimIndent())
                database.execSQL("INSERT INTO ratings_new SELECT * FROM ratings")
                database.execSQL("DROP TABLE ratings")
                database.execSQL("ALTER TABLE ratings_new RENAME TO ratings")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_ratings_jobId ON ratings(jobId)")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_ratings_toUserId ON ratings(toUserId)")

                // Recreate notifications with foreign key
                database.execSQL("""
                    CREATE TABLE IF NOT EXISTS notifications_new (
                        id TEXT PRIMARY KEY NOT NULL,
                        userId TEXT NOT NULL,
                        type TEXT NOT NULL,
                        title TEXT NOT NULL,
                        body TEXT NOT NULL,
                        jobId TEXT NOT NULL DEFAULT '',
                        isRead INTEGER NOT NULL DEFAULT 0,
                        createdAt INTEGER NOT NULL DEFAULT 0,
                        FOREIGN KEY (userId) REFERENCES user_profiles(id) ON DELETE CASCADE
                    )
                """.trimIndent())
                database.execSQL("INSERT INTO notifications_new SELECT * FROM notifications")
                database.execSQL("DROP TABLE notifications")
                database.execSQL("ALTER TABLE notifications_new RENAME TO notifications")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_notifications_userId ON notifications(userId)")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_notifications_createdAt ON notifications(createdAt)")

                // Recreate job_status_audit with foreign key
                database.execSQL("""
                    CREATE TABLE IF NOT EXISTS job_status_audit_new (
                        id TEXT PRIMARY KEY NOT NULL,
                        jobId TEXT NOT NULL,
                        fromStatus TEXT NOT NULL,
                        toStatus TEXT NOT NULL,
                        changedBy TEXT NOT NULL,
                        changedAt INTEGER NOT NULL DEFAULT 0,
                        reason TEXT NOT NULL DEFAULT '',
                        FOREIGN KEY (jobId) REFERENCES job_posts(id) ON DELETE CASCADE
                    )
                """.trimIndent())
                database.execSQL("INSERT INTO job_status_audit_new SELECT * FROM job_status_audit")
                database.execSQL("DROP TABLE job_status_audit")
                database.execSQL("ALTER TABLE job_status_audit_new RENAME TO job_status_audit")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_job_status_audit_jobId ON job_status_audit(jobId)")

                // Recreate reports with foreign keys
                database.execSQL("""
                    CREATE TABLE IF NOT EXISTS reports_new (
                        id TEXT PRIMARY KEY NOT NULL,
                        reportedBy TEXT NOT NULL,
                        reportedUserId TEXT NOT NULL,
                        reportedUserName TEXT NOT NULL,
                        reason TEXT NOT NULL,
                        description TEXT NOT NULL DEFAULT '',
                        evidenceUrlsCsv TEXT NOT NULL DEFAULT '',
                        status TEXT NOT NULL DEFAULT 'PENDING',
                        adminNotes TEXT NOT NULL DEFAULT '',
                        createdAt INTEGER NOT NULL DEFAULT 0,
                        updatedAt INTEGER NOT NULL DEFAULT 0,
                        resolvedAt INTEGER NOT NULL DEFAULT 0,
                        resolvedBy TEXT NOT NULL DEFAULT '',
                        FOREIGN KEY (reportedBy) REFERENCES user_profiles(id) ON DELETE CASCADE,
                        FOREIGN KEY (reportedUserId) REFERENCES user_profiles(id) ON DELETE CASCADE
                    )
                """.trimIndent())
                database.execSQL("INSERT INTO reports_new SELECT * FROM reports")
                database.execSQL("DROP TABLE reports")
                database.execSQL("ALTER TABLE reports_new RENAME TO reports")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_reports_reportedBy ON reports(reportedBy)")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_reports_reportedUserId ON reports(reportedUserId)")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_reports_status ON reports(status)")
            }
        }

        val MIGRATION_14_15 = object : Migration(14, 15) {
            override fun migrate(database: SupportSQLiteDatabase) {
                // AUTH-006: Add unique index on phoneNumber to prevent duplicate accounts
                database.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS index_user_profiles_phoneNumber ON user_profiles(phoneNumber)")
            }
        }

        val MIGRATION_15_16 = object : Migration(15, 16) {
            override fun migrate(database: SupportSQLiteDatabase) {
                // TASK-002: Add isOnboardingCompleted column to user_profiles with default 1 for existing data preservation
                database.execSQL("ALTER TABLE user_profiles ADD COLUMN isOnboardingCompleted INTEGER NOT NULL DEFAULT 1")
            }
        }

        val MIGRATION_16_17 = object : Migration(16, 17) {
            override fun migrate(database: SupportSQLiteDatabase) {
                // COMM-002: Community feature removal — drop the neighborhood_posts table
                database.execSQL("DROP TABLE IF EXISTS neighborhood_posts")
            }
        }

        val MIGRATION_17_18 = object : Migration(17, 18) {
            override fun migrate(database: SupportSQLiteDatabase) {
                // REG-003: Worker backup contact fields — optional, default empty for existing users
                database.execSQL("ALTER TABLE user_profiles ADD COLUMN backupContactName TEXT NOT NULL DEFAULT ''")
                database.execSQL("ALTER TABLE user_profiles ADD COLUMN backupContactPhone TEXT NOT NULL DEFAULT ''")
            }
        }

        /**
         * REG-002: Guarantor verification requirements.
         *
         * Additive only — the KYC-003 columns are untouched. Every new column defaults to
         * an empty/neutral value so previously registered workers keep working and simply
         * see the guarantor step as NOT_STARTED until they complete it.
         */
        val MIGRATION_18_19 = object : Migration(18, 19) {
            override fun migrate(database: SupportSQLiteDatabase) {
                // Guarantor NIN + the two required photographs + consent + admin NIN state.
                database.execSQL("ALTER TABLE guarantors ADD COLUMN nationalIdNumber TEXT NOT NULL DEFAULT ''")
                database.execSQL("ALTER TABLE guarantors ADD COLUMN guarantorPhotoStoragePath TEXT NOT NULL DEFAULT ''")
                database.execSQL("ALTER TABLE guarantors ADD COLUMN workerWithGuarantorPhotoStoragePath TEXT NOT NULL DEFAULT ''")
                database.execSQL("ALTER TABLE guarantors ADD COLUMN consentProvided INTEGER NOT NULL DEFAULT 0")
                database.execSQL("ALTER TABLE guarantors ADD COLUMN ninVerificationStatus TEXT NOT NULL DEFAULT 'PENDING'")
                database.execSQL("ALTER TABLE guarantors ADD COLUMN submittedAt INTEGER NOT NULL DEFAULT 0")
                database.execSQL("ALTER TABLE guarantors ADD COLUMN updatedAt INTEGER NOT NULL DEFAULT 0")
                // Guarantor contact-number lookups (duplicate-guarantor detection).
                database.execSQL("CREATE INDEX IF NOT EXISTS index_guarantors_phoneNumber ON guarantors(phoneNumber)")
                // Group photograph + guarantor step state on the worker's KYC record.
                database.execSQL("ALTER TABLE worker_kyc ADD COLUMN groupPhotoStoragePath TEXT NOT NULL DEFAULT ''")
                database.execSQL("ALTER TABLE worker_kyc ADD COLUMN guarantorStatus TEXT NOT NULL DEFAULT 'NOT_STARTED'")
                database.execSQL("ALTER TABLE worker_kyc ADD COLUMN guarantorsSubmittedAt INTEGER NOT NULL DEFAULT 0")
                database.execSQL("ALTER TABLE worker_kyc ADD COLUMN guarantorReviewFeedback TEXT NOT NULL DEFAULT ''")
            }
        }

        /**
         * C2-2 Fix #4 (audit finding **F4**): job authorship / `postedByUid`.
         *
         * Additive only — no existing job data is deleted, moved or rewritten. The column is
         * NULLABLE and deliberately added without a default:
         *
         * Pre-existing jobs have NO trustworthy owner. Their `postedByResident` is display text
         * ("Robert K. (Sunnyside)"), not an identity, and the device's newest Room profile is not
         * evidence of who posted a job weeks ago. Back-filling either one would silently hand
         * historical jobs to a random account — an ownership/earnings/liability forgery. So the
         * column stays NULL for them, which means "unknown owner": such a job is nobody's job,
         * and ownership comparisons fail closed.
         *
         * Every NEW job created after this migration carries a validated
         * `FirebaseAuth.currentUser.uid` (addJobPost fails closed when there is none).
         */
        val MIGRATION_19_20 = object : Migration(19, 20) {
            override fun migrate(database: SupportSQLiteDatabase) {
                database.execSQL("ALTER TABLE job_posts ADD COLUMN postedByUid TEXT")
                // Ownership lookups ("my jobs", can this user manage this job) are indexed.
                database.execSQL("CREATE INDEX IF NOT EXISTS index_job_posts_postedByUid ON job_posts(postedByUid)")
            }
        }

        /**
         * C2-2 Fix #5 (audit finding **F5**): chat sender identity.
         *
         * Additive only — no existing message is deleted or rewritten. `senderId` is NULLABLE and
         * deliberately added with no default: pre-F5 messages and system/notification rows have NO
         * provable author, so they stay unknown rather than being back-filled from `senderName`
         * (a display string) or from the device's newest Room profile. A null senderId must never
         * be read as "this is my message".
         */
        val MIGRATION_20_21 = object : Migration(20, 21) {
            override fun migrate(database: SupportSQLiteDatabase) {
                database.execSQL("ALTER TABLE chat_messages ADD COLUMN senderId TEXT")
                // Authorship lookups ("my messages", can this user moderate/edit this message").
                database.execSQL("CREATE INDEX IF NOT EXISTS index_chat_messages_senderId ON chat_messages(senderId)")
            }
        }

        /**
         * AUDIT-W-CASHOUT: wallet ledger + worker withdrawal (cashout) tables.
         *
         * Additive only — no existing table or column is altered. The wallet ledger makes every
         * movement of money auditable (the available balance is derived from it, never read from a
         * mutable field), and the withdrawal table carries the explicit cashout state machine.
         */
        val MIGRATION_21_22 = object : Migration(21, 22) {
            override fun migrate(database: SupportSQLiteDatabase) {
                database.execSQL(
                    "CREATE TABLE IF NOT EXISTS wallet_ledger (" +
                        "id TEXT PRIMARY KEY NOT NULL, " +
                        "workerId TEXT NOT NULL, " +
                        "entryType TEXT NOT NULL, " +
                        "amount REAL NOT NULL, " +
                        "withdrawalId TEXT, " +
                        "description TEXT NOT NULL DEFAULT '', " +
                        "createdAt INTEGER NOT NULL DEFAULT 0, " +
                        "FOREIGN KEY(workerId) REFERENCES user_profiles(id) ON DELETE CASCADE)"
                )
                database.execSQL("CREATE INDEX IF NOT EXISTS index_wallet_ledger_workerId ON wallet_ledger(workerId)")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_wallet_ledger_withdrawalId ON wallet_ledger(withdrawalId)")
                database.execSQL(
                    "CREATE TABLE IF NOT EXISTS wallet_withdrawals (" +
                        "id TEXT PRIMARY KEY NOT NULL, " +
                        "workerId TEXT NOT NULL, " +
                        "amount REAL NOT NULL, " +
                        "destinationMomoNumber TEXT NOT NULL, " +
                        "status TEXT NOT NULL, " +
                        "idempotencyKey TEXT NOT NULL, " +
                        "createdAt INTEGER NOT NULL DEFAULT 0, " +
                        "updatedAt INTEGER NOT NULL DEFAULT 0, " +
                        "FOREIGN KEY(workerId) REFERENCES user_profiles(id) ON DELETE CASCADE)"
                )
                database.execSQL("CREATE INDEX IF NOT EXISTS index_wallet_withdrawals_workerId ON wallet_withdrawals(workerId)")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_wallet_withdrawals_idempotencyKey ON wallet_withdrawals(idempotencyKey)")
            }
        }

        /**
         * AUDIT-A-SOS: sos_incidents table (authoritative local incident record).
         * Additive only — no existing table or column is altered.
         */
        val MIGRATION_22_23 = object : Migration(22, 23) {
            override fun migrate(database: SupportSQLiteDatabase) {
                // R04-P2-02: the table must match `SosIncidentEntity` exactly. Two defects were
                // fixed here: `jobId TEXT NOT NULL UNIQUE` created an implicit, unnamed unique
                // index in addition to the named one below, and the named index was created
                // non-unique although the entity declares `Index(value = ["jobId"], unique =
                // true)`. Room validated neither, so an upgraded database failed
                // `Migration didn't properly handle: sos_incidents` on open. The column-level
                // UNIQUE is gone; uniqueness lives only in the named index Room expects.
                database.execSQL(
                    "CREATE TABLE IF NOT EXISTS sos_incidents (" +
                        "id TEXT PRIMARY KEY NOT NULL, " +
                        "jobId TEXT NOT NULL, " +
                        "postedByUid TEXT NOT NULL, " +
                        "assignedProviderId TEXT, " +
                        "status TEXT NOT NULL, " +
                        "latitude REAL NOT NULL, " +
                        "longitude REAL NOT NULL, " +
                        "district TEXT NOT NULL, " +
                        "raisedAt INTEGER NOT NULL, " +
                        "acknowledgedAt INTEGER NOT NULL, " +
                        "clearedAt INTEGER NOT NULL, " +
                        "clearedBy TEXT, " +
                        "firestoreMirrored INTEGER NOT NULL, " +
                        "FOREIGN KEY(jobId) REFERENCES job_posts(id) ON DELETE CASCADE)"
                )
                database.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS index_sos_incidents_jobId ON sos_incidents(jobId)")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_sos_incidents_status ON sos_incidents(status)")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_sos_incidents_postedByUid ON sos_incidents(postedByUid)")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_sos_incidents_assignedProviderId ON sos_incidents(assignedProviderId)")
            }
        }

        /**
         * AUDIT-A-SOS: additive migrations for the canonical provider -> Firebase UID
         * authorization model (H7). Additive only — no existing column is altered or dropped.
         */
        val MIGRATION_23_24 = object : Migration(23, 24) {
            override fun migrate(database: SupportSQLiteDatabase) {
                database.execSQL("ALTER TABLE job_posts ADD COLUMN assignedProviderUid TEXT")
            }
        }

        val MIGRATION_24_25 = object : Migration(24, 25) {
            override fun migrate(database: SupportSQLiteDatabase) {
                database.execSQL("ALTER TABLE sos_incidents ADD COLUMN assignedProviderUid TEXT")
            }
        }

        /**
         * AUDIT-C-ADDRESS: Add streetAddress, apartmentSuite, and landmarkDirections columns to job_posts.
         * Additive only — no existing column is altered or dropped.
         */
        val MIGRATION_25_26 = object : Migration(25, 26) {
            override fun migrate(database: SupportSQLiteDatabase) {
                database.execSQL("ALTER TABLE job_posts ADD COLUMN streetAddress TEXT NOT NULL DEFAULT ''")
                database.execSQL("ALTER TABLE job_posts ADD COLUMN apartmentSuite TEXT NOT NULL DEFAULT ''")
                database.execSQL("ALTER TABLE job_posts ADD COLUMN landmarkDirections TEXT NOT NULL DEFAULT ''")
            }
        }

        /**
         * AUDIT-C-TRACKING: Add workerLatitude, workerLongitude, workerLocationUpdatedAt columns to job_posts.
         * Additive only — no existing column is altered or dropped.
         */
        val MIGRATION_26_27 = object : Migration(26, 27) {
            override fun migrate(database: SupportSQLiteDatabase) {
                database.execSQL("ALTER TABLE job_posts ADD COLUMN workerLatitude REAL")
                database.execSQL("ALTER TABLE job_posts ADD COLUMN workerLongitude REAL")
                database.execSQL("ALTER TABLE job_posts ADD COLUMN workerLocationUpdatedAt INTEGER NOT NULL DEFAULT 0")
            }
        }

        /** Convert exactly representable values; quarantine accounts with incompatible legacy amounts. */
        val MIGRATION_27_28 = object : Migration(27, 28) {
            override fun migrate(database: SupportSQLiteDatabase) {
                createWalletRecoveryTables(database)
                val invalid = "typeof(amount) NOT IN ('real', 'integer') " +
                    "OR ABS(amount) >= 90071992547409.0 " +
                    "OR ROUND(amount * 100.0) / 100.0 != amount"
                for (table in listOf("wallet_ledger", "wallet_withdrawals")) {
                    database.execSQL("INSERT OR IGNORE INTO wallet_quarantine (workerId, reason) SELECT DISTINCT workerId, 'LEGACY_AMOUNT_REVIEW' FROM `$table` WHERE $invalid")
                    database.execSQL("""INSERT INTO wallet_amount_recovery (sourceTable, sourceId, workerId, valueType, originalReal, originalInteger, originalText, originalBlob)
                        SELECT '$table', id, workerId, typeof(amount),
                            CASE WHEN typeof(amount) = 'real' THEN amount END,
                            CASE WHEN typeof(amount) = 'integer' THEN amount END,
                            CASE WHEN typeof(amount) = 'text' THEN amount END,
                            CASE WHEN typeof(amount) = 'blob' THEN amount END
                        FROM `$table` WHERE $invalid""")
                }
                database.execSQL(
                    "CREATE TABLE IF NOT EXISTS wallet_ledger_new (" +
                        "id TEXT PRIMARY KEY NOT NULL, " +
                        "workerId TEXT NOT NULL, " +
                        "entryType TEXT NOT NULL, " +
                        "amountMinor INTEGER, " +
                        "withdrawalId TEXT, " +
                        "description TEXT NOT NULL DEFAULT '', " +
                        "createdAt INTEGER NOT NULL DEFAULT 0, " +
                        "FOREIGN KEY(workerId) REFERENCES user_profiles(id) ON DELETE CASCADE)"
                )
                database.execSQL(
                    "INSERT INTO wallet_ledger_new " +
                        "(id, workerId, entryType, amountMinor, withdrawalId, description, createdAt) " +
                        "SELECT id, workerId, entryType, CASE WHEN $invalid THEN NULL ELSE CAST(ROUND(amount * 100) AS INTEGER) END, " +
                        "withdrawalId, description, createdAt FROM wallet_ledger"
                )
                database.execSQL("DROP TABLE wallet_ledger")
                database.execSQL("ALTER TABLE wallet_ledger_new RENAME TO wallet_ledger")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_wallet_ledger_workerId ON wallet_ledger(workerId)")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_wallet_ledger_withdrawalId ON wallet_ledger(withdrawalId)")

                database.execSQL(
                    "CREATE TABLE IF NOT EXISTS wallet_withdrawals_new (" +
                        "id TEXT PRIMARY KEY NOT NULL, " +
                        "workerId TEXT NOT NULL, " +
                        "amountMinor INTEGER, " +
                        "destinationMomoNumber TEXT NOT NULL, " +
                        "status TEXT NOT NULL, " +
                        "idempotencyKey TEXT NOT NULL, " +
                        "createdAt INTEGER NOT NULL DEFAULT 0, " +
                        "updatedAt INTEGER NOT NULL DEFAULT 0, " +
                        "FOREIGN KEY(workerId) REFERENCES user_profiles(id) ON DELETE CASCADE)"
                )
                database.execSQL(
                    "INSERT INTO wallet_withdrawals_new " +
                        "(id, workerId, amountMinor, destinationMomoNumber, status, idempotencyKey, createdAt, updatedAt) " +
                        "SELECT id, workerId, CASE WHEN $invalid THEN NULL ELSE CAST(ROUND(amount * 100) AS INTEGER) END, destinationMomoNumber, " +
                        "status, idempotencyKey, createdAt, updatedAt FROM wallet_withdrawals"
                )
                database.execSQL("DROP TABLE wallet_withdrawals")
                database.execSQL("ALTER TABLE wallet_withdrawals_new RENAME TO wallet_withdrawals")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_wallet_withdrawals_workerId ON wallet_withdrawals(workerId)")
                database.execSQL("CREATE INDEX IF NOT EXISTS index_wallet_withdrawals_idempotencyKey ON wallet_withdrawals(idempotencyKey)")
            }
        }

        /**
         * R10-P2-01: the shared PIN default, removed from every device that has it.
         *
         * `MIGRATION_*` that created `job_posts` gave `doorstepPin` the literal default '4829', so a
         * row inserted without a PIN carried a value every reader of this repository knew. Room always
         * binds every column, and the entity default is now `""` (R07), so no *new* row can inherit it —
         * but the rows already written by that migration still hold the shared value. Blanking them is
         * safe: the PIN is verified server-side from the server's own record, so the local column is
         * presentation only, and a blank value is honest ("not available on this device") rather than a
         * candidate the worker could type in.
         */
        val MIGRATION_28_29 = object : Migration(28, 29) {
            override fun migrate(database: SupportSQLiteDatabase) {
                database.execSQL("UPDATE job_posts SET doorstepPin = '' WHERE doorstepPin = '4829'")
            }
        }

        /**
         * VC-05: rename legacy balance columns without requiring SQLite 3.25's RENAME COLUMN.
         * Room runs migrations in a transaction. Snapshot all v29 descendants before deleting them,
         * then rebuild both parents and restore descendants in foreign-key order. This avoids
         * ON DELETE CASCADE / SET NULL silently destroying or changing dependent data.
         * The snapshots are transaction-local; any failure aborts the whole migration.
         */
        val MIGRATION_29_30 = object : Migration(29, 30) {
            override fun migrate(database: SupportSQLiteDatabase) {
                createWalletRecoveryOrQuarantineUnknownHistory(database)
                val descendants = listOf(
                    "job_posts", "skill_endorsements", "worker_kyc",
                    "worker_training", "notifications", "reports",
                    "wallet_ledger", "wallet_withdrawals", "wallet_quarantine", "wallet_amount_recovery", "chat_messages",
                    "guarantors", "job_quotes", "disputes",
                    "ratings", "job_status_audit", "sos_incidents"
                )
                for (table in descendants) {
                    database.execSQL("CREATE TEMP TABLE `r04_backup_$table` AS SELECT * FROM `$table`")
                }
                // Reverse topological order: grandchildren before their parents.
                for (table in descendants.asReversed()) database.execSQL("DELETE FROM `$table`")

                database.execSQL("""CREATE TABLE IF NOT EXISTS `service_providers_r04_new` (`id` TEXT NOT NULL, `name` TEXT NOT NULL, `tagline` TEXT NOT NULL, `category` TEXT NOT NULL, `neighborhood` TEXT NOT NULL, `residenceYears` INTEGER NOT NULL, `hourlyRate` REAL NOT NULL, `distanceMiles` REAL NOT NULL, `rating` REAL NOT NULL, `completedJobsCount` INTEGER NOT NULL, `avgResponseTime` TEXT NOT NULL, `isVerifiedResident` INTEGER NOT NULL, `isBackgroundChecked` INTEGER NOT NULL, `bio` TEXT NOT NULL, `skillsCsv` TEXT NOT NULL, `latitude` REAL NOT NULL, `longitude` REAL NOT NULL, `endorsementsCount` INTEGER NOT NULL, `nationalIdNumber` TEXT NOT NULL, `idDocumentUrl` TEXT NOT NULL, `selfieVerificationUrl` TEXT NOT NULL, `kycStatus` TEXT NOT NULL, `isActivated` INTEGER NOT NULL, `momoNumber` TEXT NOT NULL, `momoProvider` TEXT NOT NULL, `walletBalanceDisplay` REAL NOT NULL, PRIMARY KEY(`id`))""")
                database.execSQL("""INSERT INTO `service_providers_r04_new` (`id`, `name`, `tagline`, `category`, `neighborhood`, `residenceYears`, `hourlyRate`, `distanceMiles`, `rating`, `completedJobsCount`, `avgResponseTime`, `isVerifiedResident`, `isBackgroundChecked`, `bio`, `skillsCsv`, `latitude`, `longitude`, `endorsementsCount`, `nationalIdNumber`, `idDocumentUrl`, `selfieVerificationUrl`, `kycStatus`, `isActivated`, `momoNumber`, `momoProvider`, `walletBalanceDisplay`) SELECT `id`, `name`, `tagline`, `category`, `neighborhood`, `residenceYears`, `hourlyRate`, `distanceMiles`, `rating`, `completedJobsCount`, `avgResponseTime`, `isVerifiedResident`, `isBackgroundChecked`, `bio`, `skillsCsv`, `latitude`, `longitude`, `endorsementsCount`, `nationalIdNumber`, `idDocumentUrl`, `selfieVerificationUrl`, `kycStatus`, `isActivated`, `momoNumber`, `momoProvider`, `walletBalance` FROM `service_providers`""")
                database.execSQL("DROP TABLE `service_providers`")
                database.execSQL("ALTER TABLE `service_providers_r04_new` RENAME TO `service_providers`")
                database.execSQL("""CREATE TABLE IF NOT EXISTS `user_profiles_r04_new` (`id` TEXT NOT NULL, `phoneNumber` TEXT NOT NULL, `fullName` TEXT NOT NULL, `district` TEXT NOT NULL, `initialRole` TEXT NOT NULL, `currentActiveMode` TEXT NOT NULL, `workerKycStatus` TEXT NOT NULL, `isWorkerActivated` INTEGER NOT NULL, `trainingCompleted` INTEGER NOT NULL, `nationalIdNumber` TEXT NOT NULL, `primarySkill` TEXT, `additionalSkillsCsv` TEXT NOT NULL, `avatarUrl` TEXT NOT NULL, `backupContactName` TEXT NOT NULL, `backupContactPhone` TEXT NOT NULL, `momoNumber` TEXT NOT NULL, `momoProvider` TEXT NOT NULL, `walletBalanceDisplay` REAL NOT NULL, `latitude` REAL, `longitude` REAL, `address` TEXT, `isOnboardingCompleted` INTEGER NOT NULL, `createdAtTimestamp` INTEGER NOT NULL, `updatedAtTimestamp` INTEGER NOT NULL, PRIMARY KEY(`id`))""")
                database.execSQL("""INSERT INTO `user_profiles_r04_new` (`id`, `phoneNumber`, `fullName`, `district`, `initialRole`, `currentActiveMode`, `workerKycStatus`, `isWorkerActivated`, `trainingCompleted`, `nationalIdNumber`, `primarySkill`, `additionalSkillsCsv`, `avatarUrl`, `backupContactName`, `backupContactPhone`, `momoNumber`, `momoProvider`, `walletBalanceDisplay`, `latitude`, `longitude`, `address`, `isOnboardingCompleted`, `createdAtTimestamp`, `updatedAtTimestamp`) SELECT `id`, `phoneNumber`, `fullName`, `district`, `initialRole`, `currentActiveMode`, `workerKycStatus`, `isWorkerActivated`, `trainingCompleted`, `nationalIdNumber`, `primarySkill`, `additionalSkillsCsv`, `avatarUrl`, `backupContactName`, `backupContactPhone`, `momoNumber`, `momoProvider`, `walletBalance`, `latitude`, `longitude`, `address`, `isOnboardingCompleted`, `createdAtTimestamp`, `updatedAtTimestamp` FROM `user_profiles`""")
                database.execSQL("DROP TABLE `user_profiles`")
                database.execSQL("ALTER TABLE `user_profiles_r04_new` RENAME TO `user_profiles`")
                database.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_user_profiles_phoneNumber` ON `user_profiles` (`phoneNumber`)")
                for (table in descendants) {
                    database.execSQL("INSERT INTO `$table` SELECT * FROM `r04_backup_$table`")
                    database.execSQL("DROP TABLE `r04_backup_$table`")
                }
            }
        }

        /**
         * Preserve out-of-range or fractional-minor legacy values in a typed recovery record.
         * Their quotes are quarantined, not given a fabricated price. A new quote can be requested.
         * These operations run in Room's migration transaction, so failure rolls everything back.
         */
        val MIGRATION_30_31 = object : Migration(30, 31) {
            override fun migrate(database: SupportSQLiteDatabase) {
                val invalid = "typeof(totalQuote) NOT IN ('real', 'integer') " +
                    "OR ABS(totalQuote) >= 90071992547409.0 " +
                    "OR ROUND(totalQuote * 100.0) / 100.0 != totalQuote"
                database.execSQL("CREATE TEMP TABLE `r04_quote_recovery` AS SELECT id, totalQuote, status FROM job_quotes WHERE $invalid")
                database.execSQL("""CREATE TABLE IF NOT EXISTS `job_quotes_r04_new` (`id` TEXT NOT NULL, `jobId` TEXT NOT NULL, `workerId` TEXT NOT NULL, `workerName` TEXT NOT NULL, `proposedRate` REAL NOT NULL, `proposedHours` REAL NOT NULL, `totalQuoteMinor` INTEGER, `notes` TEXT NOT NULL, `status` TEXT NOT NULL, `submittedAt` INTEGER NOT NULL, `respondedAt` INTEGER NOT NULL, PRIMARY KEY(`id`), FOREIGN KEY(`jobId`) REFERENCES `job_posts`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE , FOREIGN KEY(`workerId`) REFERENCES `service_providers`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE )""")
                database.execSQL("""INSERT INTO `job_quotes_r04_new` (`id`, `jobId`, `workerId`, `workerName`, `proposedRate`, `proposedHours`, `totalQuoteMinor`, `notes`, `status`, `submittedAt`, `respondedAt`) SELECT `id`, `jobId`, `workerId`, `workerName`, `proposedRate`, `proposedHours`, CASE WHEN $invalid THEN NULL ELSE CAST(ROUND(`totalQuote` * 100.0) AS INTEGER) END, `notes`, CASE WHEN $invalid THEN 'AMOUNT_REVIEW_REQUIRED' ELSE `status` END, `submittedAt`, `respondedAt` FROM `job_quotes`""")
                database.execSQL("DROP TABLE `job_quotes`")
                database.execSQL("ALTER TABLE `job_quotes_r04_new` RENAME TO `job_quotes`")
                database.execSQL("CREATE INDEX IF NOT EXISTS `index_job_quotes_jobId` ON `job_quotes` (`jobId`)")
                database.execSQL("CREATE INDEX IF NOT EXISTS `index_job_quotes_workerId` ON `job_quotes` (`workerId`)")
                createQuoteRecoveryTable(database)
                database.execSQL("""INSERT INTO quote_amount_recovery (quoteId, valueType, originalReal, originalInteger, originalText, originalBlob, originalStatus)
                    SELECT id, typeof(totalQuote),
                        CASE WHEN typeof(totalQuote) = 'real' THEN totalQuote END,
                        CASE WHEN typeof(totalQuote) = 'integer' THEN totalQuote END,
                        CASE WHEN typeof(totalQuote) = 'text' THEN totalQuote END,
                        CASE WHEN typeof(totalQuote) = 'blob' THEN totalQuote END,
                        status FROM r04_quote_recovery""")
                database.execSQL("DROP TABLE `r04_quote_recovery`")
            }
        }

        private fun createQuoteRecoveryTable(database: SupportSQLiteDatabase) {
            database.execSQL("""CREATE TABLE IF NOT EXISTS `quote_amount_recovery` (`quoteId` TEXT NOT NULL, `valueType` TEXT NOT NULL, `originalReal` REAL, `originalInteger` INTEGER, `originalText` TEXT, `originalBlob` BLOB, `originalStatus` TEXT NOT NULL, PRIMARY KEY(`quoteId`), FOREIGN KEY(`quoteId`) REFERENCES `job_quotes`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE)""")
        }

        /** v31 installations already converted all their rows and need an empty recovery table. */
        val MIGRATION_31_32 = object : Migration(31, 32) {
            override fun migrate(database: SupportSQLiteDatabase) {
                createQuoteRecoveryTable(database)
            }
        }

        /** Preserve incompatible legacy resolution amounts and prevent them being synced as zero. */
        val MIGRATION_32_33 = object : Migration(32, 33) {
            override fun migrate(database: SupportSQLiteDatabase) {
                val invalid = "typeof(resolutionAmount) NOT IN ('real', 'integer') " +
                    "OR ABS(resolutionAmount) >= 90071992547409.0 " +
                    "OR ROUND(resolutionAmount * 100.0) / 100.0 != resolutionAmount"
                database.execSQL("CREATE TEMP TABLE `r04_dispute_recovery` AS SELECT id, resolutionAmount FROM disputes WHERE $invalid")
                database.execSQL("""CREATE TABLE IF NOT EXISTS `disputes_r04_new` (`id` TEXT NOT NULL, `jobId` TEXT NOT NULL, `reportedBy` TEXT NOT NULL, `reportedUserId` TEXT NOT NULL, `disputeReason` TEXT NOT NULL, `description` TEXT NOT NULL, `evidenceUrlsCsv` TEXT NOT NULL, `status` TEXT NOT NULL, `adminNotes` TEXT NOT NULL, `resolutionType` TEXT NOT NULL, `resolutionAmountMinor` INTEGER, `createdAt` INTEGER NOT NULL, `updatedAt` INTEGER NOT NULL, `resolvedAt` INTEGER NOT NULL, `resolvedBy` TEXT NOT NULL, PRIMARY KEY(`id`), FOREIGN KEY(`jobId`) REFERENCES `job_posts`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE )""")
                database.execSQL("""INSERT INTO `disputes_r04_new` (`id`, `jobId`, `reportedBy`, `reportedUserId`, `disputeReason`, `description`, `evidenceUrlsCsv`, `status`, `adminNotes`, `resolutionType`, `resolutionAmountMinor`, `createdAt`, `updatedAt`, `resolvedAt`, `resolvedBy`) SELECT `id`, `jobId`, `reportedBy`, `reportedUserId`, `disputeReason`, `description`, `evidenceUrlsCsv`, `status`, `adminNotes`, `resolutionType`, CASE WHEN $invalid THEN NULL ELSE CAST(ROUND(`resolutionAmount` * 100.0) AS INTEGER) END, `createdAt`, `updatedAt`, `resolvedAt`, `resolvedBy` FROM `disputes`""")
                database.execSQL("DROP TABLE `disputes`")
                database.execSQL("ALTER TABLE `disputes_r04_new` RENAME TO `disputes`")
                database.execSQL("CREATE INDEX IF NOT EXISTS `index_disputes_jobId` ON `disputes` (`jobId`)")
                database.execSQL("CREATE INDEX IF NOT EXISTS `index_disputes_status` ON `disputes` (`status`)")
                database.execSQL("""CREATE TABLE IF NOT EXISTS `dispute_amount_recovery` (`disputeId` TEXT NOT NULL, `valueType` TEXT NOT NULL, `originalReal` REAL, `originalInteger` INTEGER, `originalText` TEXT, `originalBlob` BLOB, PRIMARY KEY(`disputeId`), FOREIGN KEY(`disputeId`) REFERENCES `disputes`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE)""")
                database.execSQL("""INSERT INTO dispute_amount_recovery (disputeId, valueType, originalReal, originalInteger, originalText, originalBlob)
                    SELECT id, typeof(resolutionAmount),
                        CASE WHEN typeof(resolutionAmount) = 'real' THEN resolutionAmount END,
                        CASE WHEN typeof(resolutionAmount) = 'integer' THEN resolutionAmount END,
                        CASE WHEN typeof(resolutionAmount) = 'text' THEN resolutionAmount END,
                        CASE WHEN typeof(resolutionAmount) = 'blob' THEN resolutionAmount END
                    FROM r04_dispute_recovery""")
                database.execSQL("DROP TABLE `r04_dispute_recovery`")
            }
        }

        private fun createWalletRecoveryTables(database: SupportSQLiteDatabase) {
            database.execSQL("""CREATE TABLE IF NOT EXISTS `wallet_quarantine` (`workerId` TEXT NOT NULL, `reason` TEXT NOT NULL, PRIMARY KEY(`workerId`), FOREIGN KEY(`workerId`) REFERENCES `user_profiles`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE)""")
            database.execSQL("""CREATE TABLE IF NOT EXISTS `wallet_amount_recovery` (`sourceTable` TEXT NOT NULL, `sourceId` TEXT NOT NULL, `workerId` TEXT NOT NULL, `valueType` TEXT NOT NULL, `originalReal` REAL, `originalInteger` INTEGER, `originalText` TEXT, `originalBlob` BLOB, PRIMARY KEY(`sourceTable`, `sourceId`), FOREIGN KEY(`workerId`) REFERENCES `user_profiles`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE)""")
            database.execSQL("CREATE INDEX IF NOT EXISTS `index_wallet_amount_recovery_workerId` ON `wallet_amount_recovery` (`workerId`)")
        }

        /** Databases upgraded by older releases have already lost conversion provenance.
         * Quarantine wallets with existing local activity rather than trusting potentially coerced
         * amounts. A new v27 conversion creates the tables first, marking its provenance.
         */
        private fun createWalletRecoveryOrQuarantineUnknownHistory(database: SupportSQLiteDatabase) {
            val existed = database.query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'wallet_quarantine'").use { it.moveToFirst() }
            createWalletRecoveryTables(database)
            if (!existed) {
                for (table in listOf("wallet_ledger", "wallet_withdrawals")) {
                    database.execSQL("INSERT OR IGNORE INTO wallet_quarantine (workerId, reason) SELECT DISTINCT workerId, 'CONVERSION_HISTORY_UNKNOWN' FROM `$table`")
                }
            }
        }

        /** Existing v28–v33 databases cannot reconstruct already converted values. */
        val MIGRATION_33_34 = object : Migration(33, 34) {
            override fun migrate(database: SupportSQLiteDatabase) {
                createWalletRecoveryOrQuarantineUnknownHistory(database)
            }
        }

        /**
         * D-2026-11-24-2: a job carries the point it is dispatched around.
         *
         * `JobPostEntity` gained `latitude`/`longitude`, and without this the whole database fails to
         * open for anyone upgrading -- `JobPostEntity` would be expected with two columns the table
         * does not have. The migration chain test caught exactly that, which is what it is for.
         *
         * ADD COLUMN with no default and no backfill: every existing job genuinely has no pinned
         * location, and this column must NOT be 0.0. (0, 0) is a real point in the Gulf of Guinea,
         * and the dispatcher's `resolveCentre` accepts it -- a zero default would make every old job
         * look as if it were posted there and dispatch workers around it. NULL is the honest value and
         * the one the entity already defaults to.
         */
        val MIGRATION_34_35 = object : Migration(34, 35) {
            override fun migrate(database: SupportSQLiteDatabase) {
                database.execSQL("ALTER TABLE job_posts ADD COLUMN latitude REAL")
                database.execSQL("ALTER TABLE job_posts ADD COLUMN longitude REAL")
            }
        }

        /** Exact-only conversion of the 16 remaining v35 REAL money columns. */
        val MIGRATION_35_36 = MoneySchemaMigration.MIGRATION_35_36

        /** Removes legacy zero placeholders only where the original typed recovery is present. */
        val MIGRATION_36_37 = MoneySchemaMigration.MIGRATION_36_37

        /**
         * A2-L: durable job mirror acknowledgements, failure codes and per-photo upload journals.
         * Existing job rows are considered mirrored, so upgrading never replays a stale cached job.
         * New posts explicitly write `firestoreMirrored = 0` in the same transaction as their
         * stable retry action and selected-photo records.
         */
        val MIGRATION_37_38 = object : Migration(37, 38) {
            override fun migrate(database: SupportSQLiteDatabase) {
                database.execSQL("ALTER TABLE `job_posts` ADD COLUMN `firestoreMirrored` INTEGER NOT NULL DEFAULT 1")
                database.execSQL("ALTER TABLE `pending_actions` ADD COLUMN `failureReason` TEXT")
                database.execSQL("""CREATE TABLE IF NOT EXISTS `job_photo_uploads` (
                    `id` TEXT NOT NULL,
                    `jobId` TEXT NOT NULL,
                    `ordinal` INTEGER NOT NULL,
                    `sourceUri` TEXT NOT NULL,
                    `objectName` TEXT NOT NULL,
                    `status` TEXT NOT NULL,
                    `downloadUrl` TEXT,
                    `objectPath` TEXT,
                    `failureReason` TEXT,
                    `createdAt` INTEGER NOT NULL,
                    PRIMARY KEY(`id`),
                    FOREIGN KEY(`jobId`) REFERENCES `job_posts`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE
                )""".trimIndent())
                database.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_job_photo_uploads_jobId_ordinal` ON `job_photo_uploads` (`jobId`, `ordinal`)")
                database.execSQL("CREATE INDEX IF NOT EXISTS `index_job_photo_uploads_jobId_status` ON `job_photo_uploads` (`jobId`, `status`)")
            }
        }

        /**
         * R04-P2-02: every retained migration, in order. `getDatabase` applies this array and the
         * migration test walks it, so a migration cannot exist without being exercised.
         */
        val ALL_MIGRATIONS: Array<Migration> = arrayOf(
            MIGRATION_11_12, MIGRATION_12_13, MIGRATION_13_14, MIGRATION_14_15,
            MIGRATION_15_16, MIGRATION_16_17, MIGRATION_17_18, MIGRATION_18_19,
            MIGRATION_19_20, MIGRATION_20_21, MIGRATION_21_22, MIGRATION_22_23,
            MIGRATION_23_24, MIGRATION_24_25, MIGRATION_25_26, MIGRATION_26_27, MIGRATION_27_28,
            MIGRATION_28_29, MIGRATION_29_30, MIGRATION_30_31, MIGRATION_31_32, MIGRATION_32_33, MIGRATION_33_34,
            MIGRATION_34_35, MIGRATION_35_36, MIGRATION_36_37, MIGRATION_37_38
        )

        fun getDatabase(context: Context): AppDatabase {
            return INSTANCE ?: synchronized(this) {
                val instance = Room.databaseBuilder(
                    context.applicationContext,
                    AppDatabase::class.java,
                    "skills_exchange_database"
                )
                    .addMigrations(*ALL_MIGRATIONS)
                    .build()
                INSTANCE = instance
                instance
            }
        }
    }
}
