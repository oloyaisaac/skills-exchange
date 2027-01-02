package com.example.data.remote

/**
 * A worker-performance request as it appears in a provider card.
 *
 * Missing data and a failed read are not the same as a zero. `Loading` covers the in-flight request,
 * `Unavailable` is a failed or malformed server response, and `Loaded` carries the server response even
 * when its completed-job or review counts are genuinely zero.
 */
sealed interface WorkerPerformanceCardState {
    data object Loading : WorkerPerformanceCardState
    data object Unavailable : WorkerPerformanceCardState
    data class Loaded(val performance: FirebaseService.WorkerPerformance) : WorkerPerformanceCardState
}
