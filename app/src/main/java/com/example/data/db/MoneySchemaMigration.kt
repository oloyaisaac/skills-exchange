package com.example.data.db

import android.database.Cursor
import androidx.sqlite.db.SupportSQLiteDatabase
import androidx.room.migration.Migration
import java.math.BigDecimal

/**
 * R04 35→36 migration. Every legacy major-unit REAL field becomes nullable INTEGER minor units.
 *
 * The nullable target is intentional: an unknown, non-numeric, out-of-range or fractional-minor
 * source has no safe integer value to put in the entity. Its original SQLite storage class and value
 * are copied to `money_amount_recovery`; the row is never rounded, zeroed, repriced or promoted to
 * transaction evidence. Room runs this migration in one transaction, so a failed copy leaves v35
 * intact.
 */
internal object MoneySchemaMigration {
    val MIGRATION_35_36 = object : Migration(35, 36) {
        override fun migrate(database: SupportSQLiteDatabase) {
            createRecoveryTable(database)

            val childTablesParentFirst = listOf(
                "job_posts",
                "skill_endorsements",
                "chat_messages",
                "job_quotes",
                "quote_amount_recovery",
                "disputes",
                "dispute_amount_recovery",
                "ratings",
                "job_status_audit",
                "sos_incidents",
                "worker_kyc",
                "guarantors",
                "worker_training",
                "notifications",
                "reports",
                "wallet_ledger",
                "wallet_withdrawals",
                "wallet_quarantine",
                "wallet_amount_recovery"
            )
            val rebuiltParents = listOf("service_providers", "user_profiles", "job_posts", "job_quotes")
            val tablesToSnapshot = (rebuiltParents + childTablesParentFirst).distinct()

            // Snapshot all foreign-key descendants before deleting any parent. In particular this
            // preserves existing wallet quarantine/recovery rows and every quote/dispute recovery
            // row while the parent tables are rebuilt. These temporary copies are transaction-local.
            for (table in tablesToSnapshot) {
                val backup = backupTable(table)
                database.execSQL("DROP TABLE IF EXISTS temp.`$backup`")
                database.execSQL("CREATE TEMP TABLE `$backup` AS SELECT * FROM `$table`")
            }

            // Delete leaf-first. A parent drop must not cascade-delete descendants or SET NULL an
            // assigned-provider link as a side effect of changing only the parent's column layout.
            for (table in childTablesParentFirst.asReversed()) {
                database.execSQL("DELETE FROM `$table`")
            }
            for (table in listOf("job_quotes", "job_posts", "service_providers", "user_profiles")) {
                database.execSQL("DROP TABLE `$table`")
            }

            createServiceProvidersTable(database, "service_providers_r04_new")
            copyAndConvert(
                database = database,
                sourceTable = "service_providers",
                targetTable = "service_providers_r04_new",
                columns = SERVICE_PROVIDER_COLUMNS,
                fields = listOf(
                    MoneyField("hourlyRate", "hourlyRateMinor"),
                    MoneyField("walletBalanceDisplay", "walletBalanceDisplayMinor")
                )
            )
            database.execSQL("ALTER TABLE `service_providers_r04_new` RENAME TO `service_providers`")

            createUserProfilesTable(database, "user_profiles_r04_new")
            copyAndConvert(
                database = database,
                sourceTable = "user_profiles",
                targetTable = "user_profiles_r04_new",
                columns = USER_PROFILE_COLUMNS,
                fields = listOf(MoneyField("walletBalanceDisplay", "walletBalanceDisplayMinor"))
            )
            database.execSQL("ALTER TABLE `user_profiles_r04_new` RENAME TO `user_profiles`")
            database.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_user_profiles_phoneNumber` ON `user_profiles` (`phoneNumber`)")

            createJobPostsTable(database, "job_posts_r04_new")
            copyAndConvert(
                database = database,
                sourceTable = "job_posts",
                targetTable = "job_posts_r04_new",
                columns = JOB_POST_COLUMNS,
                fields = listOf(
                    MoneyField("budget", "budgetMinor"),
                    MoneyField("materialsCost", "materialsCostMinor"),
                    MoneyField("safetyFee", "safetyFeeMinor"),
                    MoneyField("laborRate", "laborRateMinor"),
                    MoneyField("laborTotal", "laborTotalMinor"),
                    MoneyField("materialsSubtotal", "materialsSubtotalMinor"),
                    MoneyField("platformFee", "platformFeeMinor"),
                    MoneyField("grandTotal", "grandTotalMinor"),
                    MoneyField("emergencyAddonAmount", "emergencyAddonAmountMinor"),
                    MoneyField("materialAdvanceAmount", "materialAdvanceAmountMinor"),
                    MoneyField("calloutFee", "calloutFeeMinor"),
                    MoneyField("recurringNegotiatedRate", "recurringNegotiatedRateMinor")
                )
            )
            database.execSQL("ALTER TABLE `job_posts_r04_new` RENAME TO `job_posts`")
            database.execSQL("CREATE INDEX IF NOT EXISTS `index_job_posts_assignedProviderId` ON `job_posts` (`assignedProviderId`)")
            database.execSQL("CREATE INDEX IF NOT EXISTS `index_job_posts_status` ON `job_posts` (`status`)")
            database.execSQL("CREATE INDEX IF NOT EXISTS `index_job_posts_postedByUid` ON `job_posts` (`postedByUid`)")

            createJobQuotesTable(database, "job_quotes_r04_new")
            copyAndConvert(
                database = database,
                sourceTable = "job_quotes",
                targetTable = "job_quotes_r04_new",
                columns = JOB_QUOTE_COLUMNS,
                fields = listOf(MoneyField("proposedRate", "proposedRateMinor")),
                statusColumn = "status",
                markQuoteForReviewOnUnrepresentableRate = true
            )
            database.execSQL("ALTER TABLE `job_quotes_r04_new` RENAME TO `job_quotes`")
            database.execSQL("CREATE INDEX IF NOT EXISTS `index_job_quotes_jobId` ON `job_quotes` (`jobId`)")
            database.execSQL("CREATE INDEX IF NOT EXISTS `index_job_quotes_workerId` ON `job_quotes` (`workerId`)")

            // All rebuilt parents now exist. Restore the original descendants in parent-first order;
            // the existing quarantine/recovery records are copied byte-for-byte and not reinterpreted.
            val rebuilt = setOf("job_posts", "job_quotes")
            for (table in childTablesParentFirst.filterNot { it in rebuilt }) {
                database.execSQL("INSERT INTO `$table` SELECT * FROM `${backupTable(table)}`")
            }

            for (table in tablesToSnapshot) {
                database.execSQL("DROP TABLE `${backupTable(table)}`")
            }
        }
    }

    /**
     * v36 used zero placeholders for values already copied to typed recovery by migrations 27→28
     * and 30→31. Rebuild the amount-bearing rows with nullable minor-unit columns and replace those
     * placeholders with NULL. Recovery/quarantine rows stay intact; unknown-provenance history is
     * not guessed at or rewritten.
     */
    val MIGRATION_36_37 = object : Migration(36, 37) {
        override fun migrate(database: SupportSQLiteDatabase) {
            database.execSQL(
                "INSERT OR IGNORE INTO wallet_quarantine (workerId, reason) " +
                    "SELECT DISTINCT workerId, 'LEGACY_AMOUNT_REVIEW' FROM wallet_amount_recovery"
            )
            database.execSQL(
                "INSERT OR IGNORE INTO wallet_quarantine (workerId, reason) " +
                    "SELECT DISTINCT workerId, 'LEGACY_AMOUNT_REVIEW' FROM wallet_ledger WHERE amountMinor IS NULL " +
                    "UNION SELECT DISTINCT workerId, 'LEGACY_AMOUNT_REVIEW' FROM wallet_withdrawals WHERE amountMinor IS NULL"
            )

            database.execSQL(
                """CREATE TABLE `wallet_ledger_v37` (
                    `id` TEXT NOT NULL, `workerId` TEXT NOT NULL, `entryType` TEXT NOT NULL,
                    `amountMinor` INTEGER, `withdrawalId` TEXT, `description` TEXT NOT NULL,
                    `createdAt` INTEGER NOT NULL, PRIMARY KEY(`id`),
                    FOREIGN KEY(`workerId`) REFERENCES `user_profiles`(`id`)
                        ON UPDATE NO ACTION ON DELETE CASCADE
                )""".trimIndent()
            )
            database.execSQL(
                """INSERT INTO `wallet_ledger_v37` (`id`, `workerId`, `entryType`, `amountMinor`, `withdrawalId`, `description`, `createdAt`)
                    SELECT ledger.`id`, ledger.`workerId`, ledger.`entryType`,
                        CASE WHEN EXISTS (
                            SELECT 1 FROM wallet_amount_recovery recovery
                            WHERE recovery.sourceTable = 'wallet_ledger' AND recovery.sourceId = ledger.`id`
                        ) THEN NULL ELSE ledger.`amountMinor` END,
                        ledger.`withdrawalId`, ledger.`description`, ledger.`createdAt`
                    FROM `wallet_ledger` ledger"""
            )
            database.execSQL("DROP TABLE `wallet_ledger`")
            database.execSQL("ALTER TABLE `wallet_ledger_v37` RENAME TO `wallet_ledger`")
            database.execSQL("CREATE INDEX `index_wallet_ledger_workerId` ON `wallet_ledger` (`workerId`)")
            database.execSQL("CREATE INDEX `index_wallet_ledger_withdrawalId` ON `wallet_ledger` (`withdrawalId`)")

            database.execSQL(
                """CREATE TABLE `wallet_withdrawals_v37` (
                    `id` TEXT NOT NULL, `workerId` TEXT NOT NULL, `amountMinor` INTEGER,
                    `destinationMomoNumber` TEXT NOT NULL, `status` TEXT NOT NULL,
                    `idempotencyKey` TEXT NOT NULL, `createdAt` INTEGER NOT NULL,
                    `updatedAt` INTEGER NOT NULL, PRIMARY KEY(`id`),
                    FOREIGN KEY(`workerId`) REFERENCES `user_profiles`(`id`)
                        ON UPDATE NO ACTION ON DELETE CASCADE
                )""".trimIndent()
            )
            database.execSQL(
                """INSERT INTO `wallet_withdrawals_v37` (`id`, `workerId`, `amountMinor`, `destinationMomoNumber`, `status`, `idempotencyKey`, `createdAt`, `updatedAt`)
                    SELECT withdrawal.`id`, withdrawal.`workerId`,
                        CASE WHEN EXISTS (
                            SELECT 1 FROM wallet_amount_recovery recovery
                            WHERE recovery.sourceTable = 'wallet_withdrawals' AND recovery.sourceId = withdrawal.`id`
                        ) THEN NULL ELSE withdrawal.`amountMinor` END,
                        withdrawal.`destinationMomoNumber`, withdrawal.`status`, withdrawal.`idempotencyKey`,
                        withdrawal.`createdAt`, withdrawal.`updatedAt`
                    FROM `wallet_withdrawals` withdrawal"""
            )
            database.execSQL("DROP TABLE `wallet_withdrawals`")
            database.execSQL("ALTER TABLE `wallet_withdrawals_v37` RENAME TO `wallet_withdrawals`")
            database.execSQL("CREATE INDEX `index_wallet_withdrawals_workerId` ON `wallet_withdrawals` (`workerId`)")
            database.execSQL("CREATE INDEX `index_wallet_withdrawals_idempotencyKey` ON `wallet_withdrawals` (`idempotencyKey`)")

            // Preserve the recovery row contents before rebuilding their referenced quote parent.
            database.execSQL(
                "CREATE TEMP TABLE `r04_quote_recovery_v37` AS SELECT * FROM `quote_amount_recovery`"
            )
            database.execSQL("DROP TABLE `quote_amount_recovery`")
            database.execSQL(
                """CREATE TABLE `job_quotes_v37` (
                    `id` TEXT NOT NULL, `jobId` TEXT NOT NULL, `workerId` TEXT NOT NULL,
                    `workerName` TEXT NOT NULL, `proposedRateMinor` INTEGER, `proposedHours` REAL NOT NULL,
                    `totalQuoteMinor` INTEGER, `notes` TEXT NOT NULL, `status` TEXT NOT NULL,
                    `submittedAt` INTEGER NOT NULL, `respondedAt` INTEGER NOT NULL,
                    PRIMARY KEY(`id`),
                    FOREIGN KEY(`jobId`) REFERENCES `job_posts`(`id`)
                        ON UPDATE NO ACTION ON DELETE CASCADE,
                    FOREIGN KEY(`workerId`) REFERENCES `service_providers`(`id`)
                        ON UPDATE NO ACTION ON DELETE CASCADE
                )""".trimIndent()
            )
            database.execSQL(
                """INSERT INTO `job_quotes_v37` (`id`, `jobId`, `workerId`, `workerName`, `proposedRateMinor`, `proposedHours`, `totalQuoteMinor`, `notes`, `status`, `submittedAt`, `respondedAt`)
                    SELECT quote.`id`, quote.`jobId`, quote.`workerId`, quote.`workerName`, quote.`proposedRateMinor`,
                        quote.`proposedHours`,
                        CASE WHEN EXISTS (
                            SELECT 1 FROM `r04_quote_recovery_v37` recovery WHERE recovery.`quoteId` = quote.`id`
                        ) THEN NULL ELSE quote.`totalQuoteMinor` END,
                        quote.`notes`, quote.`status`, quote.`submittedAt`, quote.`respondedAt`
                    FROM `job_quotes` quote"""
            )
            database.execSQL("DROP TABLE `job_quotes`")
            database.execSQL("ALTER TABLE `job_quotes_v37` RENAME TO `job_quotes`")
            database.execSQL("CREATE INDEX `index_job_quotes_jobId` ON `job_quotes` (`jobId`)")
            database.execSQL("CREATE INDEX `index_job_quotes_workerId` ON `job_quotes` (`workerId`)")
            database.execSQL(
                """CREATE TABLE `quote_amount_recovery` (
                    `quoteId` TEXT NOT NULL, `valueType` TEXT NOT NULL, `originalReal` REAL,
                    `originalInteger` INTEGER, `originalText` TEXT, `originalBlob` BLOB,
                    `originalStatus` TEXT NOT NULL, PRIMARY KEY(`quoteId`),
                    FOREIGN KEY(`quoteId`) REFERENCES `job_quotes`(`id`)
                        ON UPDATE NO ACTION ON DELETE CASCADE
                )""".trimIndent()
            )
            database.execSQL("INSERT INTO `quote_amount_recovery` SELECT * FROM `r04_quote_recovery_v37`")
            database.execSQL("DROP TABLE `r04_quote_recovery_v37`")
            database.execSQL(
                """UPDATE `job_quotes` SET `status` = 'AMOUNT_REVIEW_REQUIRED'
                    WHERE `totalQuoteMinor` IS NULL OR EXISTS (
                        SELECT 1 FROM `quote_amount_recovery` recovery WHERE recovery.`quoteId` = job_quotes.`id`
                    )"""
            )
        }
    }

    private const val MAX_SAFE_MINOR_UNITS = 9_007_199_254_740_991L
    private const val MINOR_UNIT_DECIMAL_PLACES = 2

    /** Exact SQLite legacy conversion belongs at the schema boundary, not in a higher app layer. */
    private fun toMinorUnitsExact(amount: Double): Long? {
        if (!amount.isFinite()) return null
        val minor = try {
            BigDecimal.valueOf(amount)
                .movePointRight(MINOR_UNIT_DECIMAL_PLACES)
                .longValueExact()
        } catch (_: ArithmeticException) {
            return null
        }
        return minor.takeIf { it in -MAX_SAFE_MINOR_UNITS..MAX_SAFE_MINOR_UNITS }
    }

    private fun toMinorUnitsExact(amount: Long): Long? {
        val minor = try {
            BigDecimal.valueOf(amount)
                .movePointRight(MINOR_UNIT_DECIMAL_PLACES)
                .longValueExact()
        } catch (_: ArithmeticException) {
            return null
        }
        return minor.takeIf { it in -MAX_SAFE_MINOR_UNITS..MAX_SAFE_MINOR_UNITS }
    }

    private data class MoneyField(val legacyName: String, val minorName: String)

    private fun backupTable(table: String) = "r04_money_backup_$table"

    private fun createRecoveryTable(database: SupportSQLiteDatabase) {
        database.execSQL(
            """CREATE TABLE IF NOT EXISTS `money_amount_recovery` (
                `sourceTable` TEXT NOT NULL,
                `sourceId` TEXT NOT NULL,
                `fieldName` TEXT NOT NULL,
                `valueType` TEXT NOT NULL,
                `originalReal` REAL,
                `originalInteger` INTEGER,
                `originalText` TEXT,
                `originalBlob` BLOB,
                `originalStatus` TEXT,
                PRIMARY KEY(`sourceTable`, `sourceId`, `fieldName`)
            )""".trimIndent()
        )
    }

    private fun copyAndConvert(
        database: SupportSQLiteDatabase,
        sourceTable: String,
        targetTable: String,
        columns: List<String>,
        fields: List<MoneyField>,
        statusColumn: String? = null,
        markQuoteForReviewOnUnrepresentableRate: Boolean = false
    ) {
        val mappedFields = fields.associateBy { it.minorName }
        val targetColumns = columns.joinToString(", ") { "`$it`" }
        val sourceValues = columns.joinToString(", ") { targetColumn ->
            if (targetColumn in mappedFields) "NULL"
            else "`${targetColumn}`"
        }
        database.execSQL(
            "INSERT INTO `$targetTable` ($targetColumns) " +
                "SELECT $sourceValues FROM `${backupTable(sourceTable)}`"
        )

        for (field in fields) {
            convertOneColumn(
                database = database,
                sourceTable = sourceTable,
                sourceColumn = field.legacyName,
                sourceBackup = backupTable(sourceTable),
                targetTable = targetTable,
                targetColumn = field.minorName,
                statusColumn = statusColumn,
                markQuoteForReviewOnUnrepresentableRate =
                    markQuoteForReviewOnUnrepresentableRate && field.legacyName == "proposedRate"
            )
        }
    }

    /**
     * Converts only SQLite INTEGER/REAL values that are exactly hundredths and JavaScript-safe.
     * TEXT, BLOB, NULL, non-finite, fractional-minor and out-of-range values are retained verbatim
     * in typed recovery and left NULL in the new money column.
     */
    private fun convertOneColumn(
        database: SupportSQLiteDatabase,
        sourceTable: String,
        sourceColumn: String,
        sourceBackup: String,
        targetTable: String,
        targetColumn: String,
        statusColumn: String?,
        markQuoteForReviewOnUnrepresentableRate: Boolean
    ) {
        val statusProjection = statusColumn?.let { ", `$it`" } ?: ""
        database.query(
            "SELECT `id`, typeof(`$sourceColumn`), `$sourceColumn`$statusProjection " +
                "FROM `$sourceBackup`"
        ).use { cursor ->
            while (cursor.moveToNext()) {
                val sourceId = cursor.getString(0)
                    ?: error("Missing primary key while converting $sourceTable.$sourceColumn")
                val valueType = cursor.getString(1)
                    ?: error("Missing SQLite type while converting $sourceTable.$sourceColumn/$sourceId")
                val originalStatus = if (statusColumn == null || cursor.isNull(3)) null else cursor.getString(3)

                var originalReal: Double? = null
                var originalInteger: Long? = null
                var originalText: String? = null
                var originalBlob: ByteArray? = null
                val minorUnits = when (cursor.getType(2)) {
                    Cursor.FIELD_TYPE_FLOAT -> {
                        originalReal = cursor.getDouble(2)
                        check(valueType == "real") { "SQLite type mismatch for $sourceTable.$sourceColumn/$sourceId" }
                        toMinorUnitsExact(originalReal)
                    }
                    Cursor.FIELD_TYPE_INTEGER -> {
                        originalInteger = cursor.getLong(2)
                        check(valueType == "integer") { "SQLite type mismatch for $sourceTable.$sourceColumn/$sourceId" }
                        toMinorUnitsExact(originalInteger)
                    }
                    Cursor.FIELD_TYPE_STRING -> {
                        originalText = cursor.getString(2)
                        check(valueType == "text") { "SQLite type mismatch for $sourceTable.$sourceColumn/$sourceId" }
                        null
                    }
                    Cursor.FIELD_TYPE_BLOB -> {
                        originalBlob = cursor.getBlob(2)
                        check(valueType == "blob") { "SQLite type mismatch for $sourceTable.$sourceColumn/$sourceId" }
                        null
                    }
                    Cursor.FIELD_TYPE_NULL -> {
                        check(valueType == "null") { "SQLite type mismatch for $sourceTable.$sourceColumn/$sourceId" }
                        null
                    }
                    else -> error("Unknown SQLite storage class for $sourceTable.$sourceColumn/$sourceId")
                }

                if (minorUnits != null) {
                    database.execSQL(
                        "UPDATE `$targetTable` SET `$targetColumn` = ? WHERE `id` = ?",
                        arrayOf<Any?>(minorUnits, sourceId)
                    )
                } else {
                    database.execSQL(
                        "INSERT OR REPLACE INTO `money_amount_recovery` " +
                            "(`sourceTable`, `sourceId`, `fieldName`, `valueType`, `originalReal`, " +
                            "`originalInteger`, `originalText`, `originalBlob`, `originalStatus`) " +
                            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                        arrayOf<Any?>(
                            sourceTable,
                            sourceId,
                            sourceColumn,
                            valueType,
                            originalReal,
                            originalInteger,
                            originalText,
                            originalBlob,
                            originalStatus
                        )
                    )
                    if (markQuoteForReviewOnUnrepresentableRate) {
                        database.execSQL(
                            "UPDATE `$targetTable` SET `status` = 'AMOUNT_REVIEW_REQUIRED' WHERE `id` = ?",
                            arrayOf<Any?>(sourceId)
                        )
                    }
                }
            }
        }
    }

    private fun createServiceProvidersTable(database: SupportSQLiteDatabase, table: String) {
        database.execSQL(
            """CREATE TABLE `$table` (
                `id` TEXT NOT NULL, `name` TEXT NOT NULL, `tagline` TEXT NOT NULL,
                `category` TEXT NOT NULL, `neighborhood` TEXT NOT NULL, `residenceYears` INTEGER NOT NULL,
                `hourlyRateMinor` INTEGER, `distanceMiles` REAL NOT NULL, `rating` REAL NOT NULL,
                `completedJobsCount` INTEGER NOT NULL, `avgResponseTime` TEXT NOT NULL,
                `isVerifiedResident` INTEGER NOT NULL, `isBackgroundChecked` INTEGER NOT NULL,
                `bio` TEXT NOT NULL, `skillsCsv` TEXT NOT NULL, `latitude` REAL NOT NULL,
                `longitude` REAL NOT NULL, `endorsementsCount` INTEGER NOT NULL,
                `nationalIdNumber` TEXT NOT NULL, `idDocumentUrl` TEXT NOT NULL,
                `selfieVerificationUrl` TEXT NOT NULL, `kycStatus` TEXT NOT NULL,
                `isActivated` INTEGER NOT NULL, `momoNumber` TEXT NOT NULL, `momoProvider` TEXT NOT NULL,
                `walletBalanceDisplayMinor` INTEGER, PRIMARY KEY(`id`)
            )""".trimIndent()
        )
    }

    private fun createUserProfilesTable(database: SupportSQLiteDatabase, table: String) {
        database.execSQL(
            """CREATE TABLE `$table` (
                `id` TEXT NOT NULL, `phoneNumber` TEXT NOT NULL, `fullName` TEXT NOT NULL,
                `district` TEXT NOT NULL, `initialRole` TEXT NOT NULL, `currentActiveMode` TEXT NOT NULL,
                `workerKycStatus` TEXT NOT NULL, `isWorkerActivated` INTEGER NOT NULL,
                `trainingCompleted` INTEGER NOT NULL, `nationalIdNumber` TEXT NOT NULL,
                `primarySkill` TEXT, `additionalSkillsCsv` TEXT NOT NULL, `avatarUrl` TEXT NOT NULL,
                `backupContactName` TEXT NOT NULL, `backupContactPhone` TEXT NOT NULL,
                `momoNumber` TEXT NOT NULL, `momoProvider` TEXT NOT NULL,
                `walletBalanceDisplayMinor` INTEGER, `latitude` REAL, `longitude` REAL,
                `address` TEXT, `isOnboardingCompleted` INTEGER NOT NULL,
                `createdAtTimestamp` INTEGER NOT NULL, `updatedAtTimestamp` INTEGER NOT NULL,
                PRIMARY KEY(`id`)
            )""".trimIndent()
        )
    }

    private fun createJobPostsTable(database: SupportSQLiteDatabase, table: String) {
        database.execSQL(
            """CREATE TABLE `$table` (
                `id` TEXT NOT NULL, `title` TEXT NOT NULL, `latitude` REAL, `longitude` REAL,
                `streetAddress` TEXT NOT NULL, `apartmentSuite` TEXT NOT NULL,
                `landmarkDirections` TEXT NOT NULL, `photos` TEXT NOT NULL, `scheduledAt` INTEGER NOT NULL,
                `category` TEXT NOT NULL, `description` TEXT NOT NULL, `postedByUid` TEXT,
                `postedByResident` TEXT NOT NULL, `district` TEXT NOT NULL, `budgetMinor` INTEGER,
                `urgency` TEXT NOT NULL, `status` TEXT NOT NULL, `assignedProviderId` TEXT,
                `assignedProviderName` TEXT, `assignedProviderUid` TEXT, `workerLatitude` REAL,
                `workerLongitude` REAL, `workerLocationUpdatedAt` INTEGER NOT NULL,
                `createdTimestamp` INTEGER NOT NULL, `estimatedHours` REAL NOT NULL,
                `materialsCostMinor` INTEGER, `safetyFeeMinor` INTEGER,
                `materialsProvidedBy` TEXT NOT NULL, `laborHours` REAL NOT NULL,
                `laborRateMinor` INTEGER, `laborTotalMinor` INTEGER, `materialsSubtotalMinor` INTEGER,
                `platformFeeMinor` INTEGER, `grandTotalMinor` INTEGER,
                `materialReceiptsCsv` TEXT NOT NULL, `beforePhotoUrl` TEXT, `afterPhotoUrl` TEXT,
                `emergencyAddonRequested` INTEGER NOT NULL, `emergencyAddonAmountMinor` INTEGER,
                `emergencyAddonReason` TEXT NOT NULL, `emergencyAddonReceiptUrl` TEXT NOT NULL,
                `emergencyAddonStatus` TEXT NOT NULL, `paymentChannel` TEXT NOT NULL,
                `momoPhoneNumber` TEXT NOT NULL, `escrowStatus` TEXT NOT NULL,
                `doorstepPin` TEXT NOT NULL, `isDoorstepVerified` INTEGER NOT NULL,
                `materialAdvanceRequested` INTEGER NOT NULL, `materialAdvanceAmountMinor` INTEGER,
                `materialAdvanceReceiptUrl` TEXT NOT NULL, `materialAdvanceStatus` TEXT NOT NULL,
                `isSosTriggered` INTEGER NOT NULL, `calloutFeeMinor` INTEGER,
                `jobType` TEXT NOT NULL, `recurringSchedule` TEXT NOT NULL,
                `recurringStartDate` TEXT NOT NULL, `recurringContractProposal` TEXT NOT NULL,
                `recurringNegotiatedRateMinor` INTEGER, `recurringProposalStatus` TEXT NOT NULL,
                PRIMARY KEY(`id`),
                FOREIGN KEY(`assignedProviderId`) REFERENCES `service_providers`(`id`)
                    ON UPDATE NO ACTION ON DELETE SET NULL
            )""".trimIndent()
        )
    }

    private fun createJobQuotesTable(database: SupportSQLiteDatabase, table: String) {
        database.execSQL(
            """CREATE TABLE `$table` (
                `id` TEXT NOT NULL, `jobId` TEXT NOT NULL, `workerId` TEXT NOT NULL,
                `workerName` TEXT NOT NULL, `proposedRateMinor` INTEGER, `proposedHours` REAL NOT NULL,
                `totalQuoteMinor` INTEGER, `notes` TEXT NOT NULL, `status` TEXT NOT NULL,
                `submittedAt` INTEGER NOT NULL, `respondedAt` INTEGER NOT NULL,
                PRIMARY KEY(`id`),
                FOREIGN KEY(`jobId`) REFERENCES `job_posts`(`id`)
                    ON UPDATE NO ACTION ON DELETE CASCADE,
                FOREIGN KEY(`workerId`) REFERENCES `service_providers`(`id`)
                    ON UPDATE NO ACTION ON DELETE CASCADE
            )""".trimIndent()
        )
    }

    private val SERVICE_PROVIDER_COLUMNS = listOf(
        "id", "name", "tagline", "category", "neighborhood", "residenceYears", "hourlyRateMinor",
        "distanceMiles", "rating", "completedJobsCount", "avgResponseTime", "isVerifiedResident",
        "isBackgroundChecked", "bio", "skillsCsv", "latitude", "longitude", "endorsementsCount",
        "nationalIdNumber", "idDocumentUrl", "selfieVerificationUrl", "kycStatus", "isActivated",
        "momoNumber", "momoProvider", "walletBalanceDisplayMinor"
    )

    private val USER_PROFILE_COLUMNS = listOf(
        "id", "phoneNumber", "fullName", "district", "initialRole", "currentActiveMode",
        "workerKycStatus", "isWorkerActivated", "trainingCompleted", "nationalIdNumber", "primarySkill",
        "additionalSkillsCsv", "avatarUrl", "backupContactName", "backupContactPhone", "momoNumber",
        "momoProvider", "walletBalanceDisplayMinor", "latitude", "longitude", "address",
        "isOnboardingCompleted", "createdAtTimestamp", "updatedAtTimestamp"
    )

    private val JOB_POST_COLUMNS = listOf(
        "id", "title", "latitude", "longitude", "streetAddress", "apartmentSuite", "landmarkDirections",
        "photos", "scheduledAt", "category", "description", "postedByUid", "postedByResident", "district",
        "budgetMinor", "urgency", "status", "assignedProviderId", "assignedProviderName", "assignedProviderUid",
        "workerLatitude", "workerLongitude", "workerLocationUpdatedAt", "createdTimestamp", "estimatedHours",
        "materialsCostMinor", "safetyFeeMinor", "materialsProvidedBy", "laborHours", "laborRateMinor",
        "laborTotalMinor", "materialsSubtotalMinor", "platformFeeMinor", "grandTotalMinor", "materialReceiptsCsv",
        "beforePhotoUrl", "afterPhotoUrl", "emergencyAddonRequested", "emergencyAddonAmountMinor",
        "emergencyAddonReason", "emergencyAddonReceiptUrl", "emergencyAddonStatus", "paymentChannel",
        "momoPhoneNumber", "escrowStatus", "doorstepPin", "isDoorstepVerified", "materialAdvanceRequested",
        "materialAdvanceAmountMinor", "materialAdvanceReceiptUrl", "materialAdvanceStatus", "isSosTriggered",
        "calloutFeeMinor", "jobType", "recurringSchedule", "recurringStartDate", "recurringContractProposal",
        "recurringNegotiatedRateMinor", "recurringProposalStatus"
    )

    private val JOB_QUOTE_COLUMNS = listOf(
        "id", "jobId", "workerId", "workerName", "proposedRateMinor", "proposedHours", "totalQuoteMinor",
        "notes", "status", "submittedAt", "respondedAt"
    )
}
