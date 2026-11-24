package com.example.util

import com.example.data.db.JobPostEntity
import com.example.data.db.ServiceProviderEntity
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/**
 * R04: the device catalogue export must say what it is.
 *
 * The sheet that offered this file used to call it the user's full on-device database and cite
 * GDPR Art. 20, while the JSON carried two tables and no chat, wallet, withdrawal, quote or
 * recovery data. These tests pin the caption to the contents so the claim cannot drift again, and
 * pin the money fields to explicit legacy names rather than bare `budget`/`hourlyRate` keys that
 * read like settled amounts.
 *
 * Runs under Robolectric because `org.json` is only a stub on the plain-JVM classpath — every method
 * throws "not mocked", so the export would fail inside `JSONObject.toString` rather than in the code
 * under test.
 */
@RunWith(RobolectricTestRunner::class)
class DataBackupHelperTest {

    private fun provider(momo: String = "+256 772 198 420") = ServiceProviderEntity(
        id = "prov_1",
        name = "Elena Rostova",
        tagline = "Electrician",
        category = "Electrical",
        neighborhood = "Nakawa",
        residenceYears = 5,
        hourlyRate = 25_000.5,
        distanceMiles = 1.2,
        rating = 4.9,
        completedJobsCount = 28,
        avgResponseTime = "15m",
        isVerifiedResident = true,
        isBackgroundChecked = true,
        bio = "b",
        skillsCsv = "Wiring",
        latitude = 0.33,
        longitude = 32.61,
        endorsementsCount = 12,
        momoNumber = momo
    )

    private fun job(budget: Double = 12_345.6) = JobPostEntity(
        id = "job_1",
        title = "Repair sink",
        category = "Plumbing",
        description = "d",
        postedByUid = "uid_owner",
        postedByResident = "Owner",
        district = "Nakawa",
        budget = budget,
        urgency = "Today",
        status = "POSTED",
        assignedProviderId = null,
        assignedProviderName = null,
        createdTimestamp = 1_000L,
        estimatedHours = 2.0,
        materialsCost = 0.0,
        safetyFee = 0.0
    )

    @Test
    fun `the export declares its scope and is not presented as a subject-access export`() {
        val root = JSONObject(DataBackupHelper.generateBackupJson(listOf(provider()), listOf(job())))
        assertEquals(2, root.getInt("version"))
        assertEquals("device_catalogue", root.getString("exportKind"))
        val note = root.getString("exportScopeNote")
        assertTrue("scope note must name what is absent: $note", note.contains("not the subject-access export"))
        for (absent in listOf("chat", "wallet", "withdrawal", "quote", "dispute", "reconciliation")) {
            assertTrue("scope note must name $absent as absent", note.contains(absent))
        }
        // And the data itself matches the caption: no chat/wallet collections are emitted.
        assertFalse(root.has("chat_messages"))
        assertFalse(root.has("wallet_ledger"))
        assertFalse(root.has("wallet_withdrawals"))
        assertFalse(root.has("quotes"))
    }

    @Test
    fun `legacy REAL amounts are exported under names that do not claim settled money`() {
        val root = JSONObject(
            DataBackupHelper.generateBackupJson(listOf(provider()), listOf(job(12_345.6)))
        )
        val exportedJob = root.getJSONArray("jobs").getJSONObject(0)
        assertFalse("a bare budget key reads as a settled amount", exportedJob.has("budget"))
        assertEquals("12345.6", exportedJob.getString("budgetLegacyReal"))
        val exportedProvider = root.getJSONArray("providers").getJSONObject(0)
        assertFalse(exportedProvider.has("hourlyRate"))
        assertEquals("25000.5", exportedProvider.getString("hourlyRateLegacyReal"))
    }

    @Test
    fun `a seeded placeholder momo number is not exported as personal data`() {
        val seeded = JSONObject(DataBackupHelper.generateBackupJson(listOf(provider()), emptyList()))
        assertTrue(
            "the schema default is not a phone number and must not travel as one",
            seeded.getJSONArray("providers").getJSONObject(0).isNull("momoNumber")
        )
        val real = JSONObject(
            DataBackupHelper.generateBackupJson(listOf(provider("+256700000001")), emptyList())
        )
        assertEquals(
            "+256700000001",
            real.getJSONArray("providers").getJSONObject(0).getString("momoNumber")
        )
    }
}
