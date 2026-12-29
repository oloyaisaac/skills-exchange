package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.JUnit4

/**
 * AUDIT-R38 (Notifications): the client and the backend describe a notification differently, and
 * nothing compared the two descriptions.
 *
 * These tests pin the parts of that contract this build owns: which types exist, where each one
 * navigates, how a server `Timestamp` becomes the epoch milliseconds the client stores, and which
 * `userId` values are real accounts.
 *
 * What they cannot pin — because it needs a deployed project — is that a document actually arrives.
 * See the read-path gap recorded in `docs/qa/NOTIFICATIONS.md`.
 */
@RunWith(JUnit4::class)
class NotificationVocabularyTest {

    // ---------------------------------------------------------------- type vocabulary

    @Test
    fun `every type the backend is known to write is declared`() {
        // The fifteen backend notification types, including the public-provider request/message
        // types. Kept exact rather than "at least": a type silently disappearing is as much a defect
        // as one appearing. A type the backend writes and this list does not know renders as a blank,
        // unroutable row.
        assertEquals(
            setOf(
                "ESCROW_LOCKED",
                "PAYOUT_RELEASED",
                "PAYOUT_PENDING",
                "WITHDRAWAL_PENDING",
                "REFUND_COMPLETED",
                "REFUND_PARTIAL",
                "VERIFICATION_DECISION",
                "ACTIVATED",
                "SUSPENDED",
                "DISPUTE_RESOLVED",
                "DISPUTE_FILED",
                "SAFETY_REPORT",
                "PUBLIC_PROVIDER_REQUEST",
                "PUBLIC_PROVIDER_REQUEST_UPDATE",
                "PUBLIC_PROVIDER_MESSAGE"
            ),
            NotificationVocabulary.SERVER_TYPES
        )
    }

    @Test
    fun `server and local vocabularies share only the verification decision`() {
        // The remaining overlap is exactly the locally-written verification decision; server-only
        // values, including the public-provider inbox events, are still independently declared.
        val overlap = NotificationVocabulary.SERVER_TYPES intersect NotificationVocabulary.LOCAL_TYPES
        assertEquals(setOf("VERIFICATION_DECISION"), overlap)
    }

    @Test
    fun `every declared type is routable or deliberately unrouted`() {
        // Nothing may be accidentally unroutable: a type either opens something or is named as
        // having nowhere to go.
        val deliberatelyUnrouted = setOf("TRAINING_REQUIREMENT")
        for (type in NotificationVocabulary.ALL_TYPES) {
            val routable = NotificationRouting.isRoutable(type)
            assertTrue(
                "'$type' is neither routable nor recorded as deliberately unrouted",
                routable || type in deliberatelyUnrouted
            )
        }
    }

    // ---------------------------------------------------------------- routing

    @Test
    fun `a payment notification opens the wallet instead of nothing`() {
        // The backend writes ESCROW_LOCKED on every fresh escrow lock and PAYOUT_RELEASED on every
        // release. Neither had a branch, so both fell through to NONE.
        assertEquals(NotificationTarget.WALLET, NotificationRouting.targetFor("ESCROW_LOCKED"))
        assertEquals(NotificationTarget.WALLET, NotificationRouting.targetFor("PAYOUT_RELEASED"))
        assertEquals(NotificationTarget.WALLET, NotificationRouting.targetFor("PAYOUT_PENDING"))
        assertEquals(NotificationTarget.WALLET, NotificationRouting.targetFor("WITHDRAWAL_PENDING"))
        assertEquals(NotificationTarget.WALLET, NotificationRouting.targetFor("REFUND_COMPLETED"))
        assertEquals(NotificationTarget.WALLET, NotificationRouting.targetFor("REFUND_PARTIAL"))
    }

    @Test
    fun `a dispute or safety notification opens trust and safety`() {
        assertEquals(NotificationTarget.TRUST_SAFETY, NotificationRouting.targetFor("DISPUTE_RESOLVED"))
        assertEquals(NotificationTarget.TRUST_SAFETY, NotificationRouting.targetFor("DISPUTE_UPDATE"))
        // Declaring a type without routing it is the same defect one layer down: it renders, and then
        // tapping it goes nowhere.
        assertEquals(NotificationTarget.TRUST_SAFETY, NotificationRouting.targetFor("DISPUTE_FILED"))
        assertEquals(NotificationTarget.TRUST_SAFETY, NotificationRouting.targetFor("SAFETY_REPORT"))
        assertEquals(NotificationTarget.TRUST_SAFETY, NotificationRouting.targetFor("SOS_EVENT"))
    }

    @Test
    fun `an account decision opens the identity sheet`() {
        assertEquals(NotificationTarget.IDENTITY, NotificationRouting.targetFor("VERIFICATION_DECISION"))
        assertEquals(NotificationTarget.IDENTITY, NotificationRouting.targetFor("ACTIVATED"))
        assertEquals(NotificationTarget.IDENTITY, NotificationRouting.targetFor("SUSPENDED"))
    }

    @Test
    fun `every quote outcome opens the comparison for its job`() {
        assertEquals(NotificationTarget.QUOTE_COMPARISON, NotificationRouting.targetFor("NEW_QUOTE"))
        assertEquals(NotificationTarget.QUOTE_COMPARISON, NotificationRouting.targetFor("QUOTE_ACCEPTED"))
        assertEquals(NotificationTarget.QUOTE_COMPARISON, NotificationRouting.targetFor("QUOTE_REJECTED"))
    }

    @Test
    fun `public provider requests and messages open the provider inbox`() {
        assertEquals(NotificationTarget.PROVIDER_INBOX, NotificationRouting.targetFor("PUBLIC_PROVIDER_REQUEST"))
        assertEquals(NotificationTarget.PROVIDER_INBOX, NotificationRouting.targetFor("PUBLIC_PROVIDER_REQUEST_UPDATE"))
        assertEquals(NotificationTarget.PROVIDER_INBOX, NotificationRouting.targetFor("PUBLIC_PROVIDER_MESSAGE"))
    }

    @Test
    fun `case and padding do not change the destination`() {
        // The sanitiser upper-cases incoming push types; a locally written row is already canonical.
        // Both must resolve the same way rather than the push path being the only one that works.
        assertEquals(NotificationTarget.WALLET, NotificationRouting.targetFor("  escrow_locked  "))
        assertEquals(NotificationTarget.WALLET, NotificationRouting.targetFor("Escrow_Locked"))
    }

    @Test
    fun `an unknown type is not treated as known and opens nothing`() {
        // A build that predates a backend type must not guess; it must also be able to tell the
        // difference between "unknown" and "known but nowhere to go".
        assertFalse(NotificationRouting.isKnown("SOMETHING_NEW"))
        assertFalse(NotificationRouting.isRoutable("SOMETHING_NEW"))
        assertEquals(NotificationTarget.NONE, NotificationRouting.targetFor("SOMETHING_NEW"))

        assertTrue(NotificationRouting.isKnown("TRAINING_REQUIREMENT"))
        assertFalse(NotificationRouting.isRoutable("TRAINING_REQUIREMENT"))
    }

    @Test
    fun `a blank type opens nothing`() {
        assertEquals(NotificationTarget.NONE, NotificationRouting.targetFor(""))
        assertEquals(NotificationTarget.NONE, NotificationRouting.targetFor("   "))
        assertFalse(NotificationRouting.isKnown(""))
    }

    // ---------------------------------------------------------------- timestamps

    @Test
    fun `an epoch-millisecond timestamp is accepted as-is`() {
        // A locally written row already carries epoch milliseconds and must survive unchanged.
        assertEquals(1_700_000_000_000L, NotificationVocabulary.createdAtMillis(1_700_000_000_000L))
    }

    @Test
    fun `a firestore timestamp becomes the same epoch milliseconds`() {
        // Server notification writers use FieldValue.serverTimestamp(), so this is the shape a
        // server-written notification arrives in — not an alternative to the one above.
        assertEquals(1_700_000_000_000L, NotificationVocabulary.createdAtMillis(1_700_000_000L, 0))
        // Sub-millisecond precision is truncated, not rounded: a row must not claim to be newer
        // than the value the server wrote.
        assertEquals(1_700_000_000_123L, NotificationVocabulary.createdAtMillis(1_700_000_000L, 123_999_999))
    }

    @Test
    fun `an absent or nonsensical time is null rather than an invented date`() {
        // Explicitly typed locals so the two overloads are chosen by the ARGUMENT TYPES rather
        // than by a cast: `null` alone matches both and would not compile, and `null as Long?` is
        // a cast the compiler can prove is always true.
        val absent: Long? = null
        assertNull(NotificationVocabulary.createdAtMillis(absent))
        assertNull(NotificationVocabulary.createdAtMillis(0L))
        assertNull(NotificationVocabulary.createdAtMillis(-1L))
        assertNull(NotificationVocabulary.createdAtMillis(absent, 5))
        assertNull(NotificationVocabulary.createdAtMillis(0L, 5))
    }

    // ---------------------------------------------------------------- addressing

    @Test
    fun `a real uid is an addressee`() {
        assertTrue(NotificationVocabulary.isAddressed("abc123"))
        assertTrue(NotificationVocabulary.isAddressed("  abc123  "))
    }

    @Test
    fun `the safety desk mailbox is not an account`() {
        // `fileReport` writes `userId: "safety_desk"`. No device registers a token for it and no
        // screen reads it. If the client ever does read the collection, this must not appear as a
        // personal notification belonging to a user who does not exist.
        assertFalse(NotificationVocabulary.isAddressed("safety_desk"))
        assertFalse(NotificationVocabulary.isAddressed("  safety_desk  "))
    }

    @Test
    fun `an unaddressed row is refused`() {
        // Two writers pass a value that can be absent (`job.postedByUid || ""`,
        // `disputeData?.reportedBy`), producing a row no user query can ever match.
        assertFalse(NotificationVocabulary.isAddressed(null))
        assertFalse(NotificationVocabulary.isAddressed(""))
        assertFalse(NotificationVocabulary.isAddressed("   "))
    }
}
