package com.example.data.remote

/**
 * An appeal is confirmed only when the party-scoped server projection names the exact request that
 * this client sent. Grounds/status alone can describe an older submission and are not proof that a
 * retry with a different idempotency key landed.
 */
internal fun DisputeAppealSnapshot.matchesSubmissionIdentity(
    expectedRequestId: String,
    expectedGrounds: String
): Boolean =
    submittedByMe &&
        appealStatus in setOf("PENDING", "UPHELD", "OVERTURNED") &&
        requestId == expectedRequestId &&
        grounds == expectedGrounds

internal fun DisputeAppealSnapshot.confirmsSubmission(
    expectedRequestId: String,
    expectedGrounds: String
): Boolean = matchesSubmissionIdentity(expectedRequestId, expectedGrounds) && appealStatus == "PENDING"
