package com.example.data.remote

/** Success means cancellation was recorded, not that any refund or payout was settled. */
fun cancellationDisplayMessage(cancelled: Boolean, serverMessage: String?): String =
    if (cancelled) {
        // Older servers promise that money will be returned without verified settlement evidence.
        // Do not relay a success sentence whose contract cannot be distinguished by client version.
        "The job was cancelled. Payment and refund outcomes require review."
    } else {
        serverMessage?.takeIf { it.isNotBlank() } ?: "Cancellation could not be confirmed."
    }
