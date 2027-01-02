package com.example.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * MATCH-010: the customer's matching state is read from the backend, never invented.
 *
 * The failures these guard against are the ones users notice and companies deny: a spinner that runs
 * forever because the app entered "searching" locally, a progress bar that fills on a timer, a
 * "0 workers found" that was never a real count.
 */
class CustomerMatchingStateTest {

    private fun read(
        status: String? = "POSTED",
        uid: String? = null,
        name: String? = null,
        dispatchEnabled: Boolean = true,
        outcome: String? = null,
    ) = CustomerMatchingStateReader.read(status, uid, name, dispatchEnabled, outcome)

    @Test
    fun `a posted dispatchable job with no outcome is searching`() {
        assertEquals(CustomerMatchingState.Searching, read())
    }

    @Test
    fun `a job that never enabled dispatch is not shown as searching`() {
        // The lie this prevents: a customer posts without dispatch, sees a spinner forever, and
        // concludes the app is broken rather than that they did not turn matching on.
        assertEquals(CustomerMatchingState.NotDispatched, read(dispatchEnabled = false))
    }

    @Test
    fun `server opt out outranks a stale outcome from an earlier dispatch cycle`() {
        // The attempt history remains server-side evidence, but an old outcome must not make a
        // disabled job appear to still be searching or awaiting a new worker response.
        assertEquals(
            CustomerMatchingState.NotDispatched,
            read(dispatchEnabled = false, outcome = "NO_LOCATION")
        )
    }

    @Test
    fun `an assignment outranks a stale outcome`() {
        // A job that was dispatched, exhausted, re-dispatched and filled carries both fields. The
        // customer is waiting for a worker, not for an explanation of an older cycle.
        val state = read(uid = "worker_1", name = "Aisha", outcome = "ALL_DECLINED")
        assertTrue(state is CustomerMatchingState.Assigned)
        assertEquals("Aisha", (state as CustomerMatchingState.Assigned).workerName)
    }

    @Test
    fun `an assignment without a catalogued name still reads as assigned`() {
        val state = read(uid = "worker_1", name = null)
        assertTrue(state is CustomerMatchingState.Assigned)
        assertEquals(null, (state as CustomerMatchingState.Assigned).workerName)
    }

    @Test
    fun `a blank name is treated as missing rather than shown as an empty name`() {
        val state = read(uid = "worker_1", name = "   ")
        assertEquals(null, (state as CustomerMatchingState.Assigned).workerName)
    }

    @Test
    fun `every unsuccessful outcome is distinguished, not collapsed`() {
        // "nobody was available" and "everybody said no" need different words and different follow-up.
        val expected = mapOf(
            "NO_ELIGIBLE_WORKERS" to NotMatchedReason.NO_ELIGIBLE_WORKERS,
            "ALL_DECLINED" to NotMatchedReason.ALL_DECLINED,
            "ALL_TIMED_OUT" to NotMatchedReason.ALL_TIMED_OUT,
            "RADII_EXHAUSTED" to NotMatchedReason.RADII_EXHAUSTED,
            "ATTEMPTS_EXHAUSTED" to NotMatchedReason.ATTEMPTS_EXHAUSTED,
            "NO_LOCATION" to NotMatchedReason.NO_LOCATION,
            "ERROR" to NotMatchedReason.ERROR,
        )
        for ((wire, reason) in expected) {
            val state = read(outcome = wire)
            assertEquals("outcome $wire", CustomerMatchingState.NotMatched(reason), state)
        }
    }

    @Test
    fun `an unrecognised outcome is a neutral failure, never success and never searching`() {
        // A backend that adds an outcome must not make the app spin forever or claim it worked.
        assertEquals(
            CustomerMatchingState.NotMatched(NotMatchedReason.UNKNOWN),
            read(outcome = "SOMETHING_NEW")
        )
    }

    @Test
    fun `an outcome of ASSIGNED with no worker uid is surfaced, not rendered as searching`() {
        // The two fields disagree. Neither "searching" nor "assigned" is true, so the honest state is
        // the unknown failure -- which is visible and reportable.
        assertEquals(
            CustomerMatchingState.NotMatched(NotMatchedReason.UNKNOWN),
            read(uid = null, outcome = "ASSIGNED")
        )
    }

    @Test
    fun `a cancelled job is cancelled whatever the outcome says`() {
        assertEquals(CustomerMatchingState.Cancelled, read(status = "CANCELLED"))
        assertEquals(CustomerMatchingState.Cancelled, read(status = "CANCELED"))
        assertEquals(CustomerMatchingState.Cancelled, read(status = "POSTED", outcome = "CANCELLED"))
    }

    @Test
    fun `an expired job is expired`() {
        assertEquals(CustomerMatchingState.Expired, read(status = "EXPIRED"))
        assertEquals(CustomerMatchingState.Expired, read(status = "POSTED", outcome = "JOB_EXPIRED"))
    }

    @Test
    fun `status and outcome are matched whatever their casing or padding`() {
        // These cross the wire from Firestore and from a callable; a stray space must not turn a
        // cancelled job into a searching one.
        assertEquals(CustomerMatchingState.Cancelled, read(status = "cancelled "))
        assertEquals(
            CustomerMatchingState.NotMatched(NotMatchedReason.ALL_DECLINED),
            read(outcome = " all_declined ")
        )
    }

    @Test
    fun `cancelling is offered only while nothing is assigned`() {
        assertTrue(CustomerMatchingStateReader.canCancel(CustomerMatchingState.Searching))
        assertTrue(CustomerMatchingStateReader.canCancel(CustomerMatchingState.NotDispatched))
        assertFalse(CustomerMatchingStateReader.canCancel(CustomerMatchingState.Assigned("Aisha")))
        assertFalse(CustomerMatchingStateReader.canCancel(CustomerMatchingState.Cancelled))
    }

    @Test
    fun `only searching and not-dispatched are non-terminal`() {
        assertFalse(CustomerMatchingStateReader.isTerminal(CustomerMatchingState.Searching))
        assertFalse(CustomerMatchingStateReader.isTerminal(CustomerMatchingState.NotDispatched))
        assertTrue(CustomerMatchingStateReader.isTerminal(CustomerMatchingState.Assigned(null)))
        assertTrue(CustomerMatchingStateReader.isTerminal(CustomerMatchingState.Cancelled))
        assertTrue(CustomerMatchingStateReader.isTerminal(CustomerMatchingState.Expired))
        assertTrue(
            CustomerMatchingStateReader.isTerminal(
                CustomerMatchingState.NotMatched(NotMatchedReason.ALL_DECLINED)
            )
        )
    }

    @Test
    fun `no state carries a worker count or a progress fraction`() {
        // The backend never sends a count. The moment one appears on this type, someone will fill it
        // with a guess, so the type must have nowhere to put one.
        //
        // Checked over the rendered text of every state rather than by reflection: `sealedSubclasses`
        // needs kotlin-reflect, which is not a dependency, and a test that silently needs a library
        // the module does not ship is a test that fails in CI for the wrong reason.
        val rendered = listOf(
            CustomerMatchingState.Searching.toString(),
            CustomerMatchingState.Assigned("Aisha").toString(),
            CustomerMatchingState.Cancelled.toString(),
            CustomerMatchingState.Expired.toString(),
            CustomerMatchingState.NotMatched(NotMatchedReason.ALL_DECLINED).toString(),
            CustomerMatchingState.NotDispatched.toString()
        )
        for (text in rendered) {
            assertFalse("no state may render a count: $text", text.contains("count", ignoreCase = true))
            assertFalse("no state may render progress: $text", text.contains("progress", ignoreCase = true))
            assertFalse("no state may render a percentage: $text", text.contains("%"))
        }
    }
}
