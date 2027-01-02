package com.example.data.remote

/** Caller-provided location may support a rounded distance only for two minutes after a fresh fix. */
const val PUBLIC_ORIGIN_FIX_MAX_AGE_MILLIS = 120_000L

/** Monotonic-clock freshness check; wall-clock edits cannot make an old caller location current. */
fun isFreshPublicOriginFix(isCurrentLocation: Boolean, fixElapsedRealtimeMillis: Long?, nowElapsedRealtimeMillis: Long): Boolean {
    if (!isCurrentLocation || fixElapsedRealtimeMillis == null || fixElapsedRealtimeMillis < 0 || nowElapsedRealtimeMillis < 0) return false
    val age = nowElapsedRealtimeMillis - fixElapsedRealtimeMillis
    return age in 0L..PUBLIC_ORIGIN_FIX_MAX_AGE_MILLIS
}

/** A field-level, server-issued description of where a public value came from and what may be disclosed. */
data class PublicField<T>(
    val value: T?,
    val source: String?,
    val sourceUpdatedAtMillis: Long?,
    val freshness: Freshness,
    val visibility: String,
    val privacy: String
) {
    enum class Freshness { CURRENT, STALE, UNKNOWN }

    val isCurrent: Boolean get() = freshness == Freshness.CURRENT && value != null
}

data class PublicProviderPrice(val priceMinor: Long, val unit: String)

data class PublicProviderMapLocation(val latitude: Double, val longitude: Double)

data class PublicProviderSkill(
    val id: String,
    val name: String,
    val category: String,
    val skillFamily: String,
    val verification: PublicField<Boolean>,
    val licensedTrade: PublicField<Boolean>,
    val publishedPriceMinor: PublicField<Long>,
    val publishedPriceUnit: PublicField<String>
)

data class PublicProviderDirectoryEntry(
    val uid: String,
    val publishedAtMillis: Long,
    val displayName: PublicField<String>,
    val category: PublicField<String>,
    val tagline: PublicField<String>,
    val bio: PublicField<String>,
    val serviceArea: PublicField<List<String>>,
    val photoUrl: PublicField<String>,
    val mapLocation: PublicField<PublicProviderMapLocation>,
    val identityVerified: PublicField<Boolean>,
    val skills: PublicField<List<PublicProviderSkill>>,
    val distanceKm: PublicField<Double>,
    val ratingAverage: PublicField<Double>,
    val reviewCount: PublicField<Int>,
    val completedJobs: PublicField<Int>,
    val availableNow: PublicField<Boolean>,
    val publishedStartingPrice: PublicField<PublicProviderPrice>
) {
    val name: String get() = displayName.value.orEmpty()
    val mainSkill: PublicProviderSkill? get() = skills.value?.firstOrNull()
}

data class PublicProviderDirectoryPage(
    val providers: List<PublicProviderDirectoryEntry>,
    val nextCursor: String?,
    val serverNowMillis: Long,
    val scanned: Int,
    val pageLimit: Int
)

data class PublicProviderReview(
    val publicReviewId: String,
    val stars: Int,
    val text: String,
    val createdAtMillis: Long,
    val source: String,
    val freshness: PublicField.Freshness,
    val visibility: String,
    val privacy: String,
    /** GAP-013: the provider's single response, when the server projected a valid one. */
    val providerResponse: String? = null,
    val providerResponseAtMillis: Long? = null
)

data class PublicRatingBreakdown(
    val stars: Map<Int, PublicField<Int>>,
    val total: PublicField<Int>,
    val scope: String
)

data class PublicProviderProfileDetails(
    val provider: PublicProviderDirectoryEntry,
    val ratingBreakdown: PublicRatingBreakdown,
    val reviews: List<PublicProviderReview>,
    val reviewsLimitedTo: Int,
    val serverNowMillis: Long
)

data class PublicProviderServiceOfferDraft(
    val serviceId: String,
    val priceMinor: Long?,
    val priceUnit: String?
)

data class PublicProviderProfileDraft(
    val displayName: String,
    val category: String,
    val tagline: String,
    val bio: String,
    val serviceArea: List<String>,
    val services: List<PublicProviderServiceOfferDraft>,
    val showApproximateDistance: Boolean,
    val showApproximateMapLocation: Boolean,
    val photoStoragePath: String?,
    val publishPhoto: Boolean,
    val published: Boolean,
    val profileUpdatedAtMillis: Long?
)

sealed interface PublicProviderDirectoryState {
    data object NotLoaded : PublicProviderDirectoryState
    data object Loading : PublicProviderDirectoryState
    data object SignInRequired : PublicProviderDirectoryState
    data class Loaded(
        val entries: List<PublicProviderDirectoryEntry>,
        val nextCursor: String?,
        val isLoadingMore: Boolean = false,
        val errorMessage: String? = null,
        val isRefreshing: Boolean = false,
        val lastCheckedServerNowMillis: Long? = null
    ) : PublicProviderDirectoryState
    data class Unavailable(val message: String) : PublicProviderDirectoryState
}

sealed interface PublicProviderProfileState {
    data object NotLoaded : PublicProviderProfileState
    data object Loading : PublicProviderProfileState
    data class Loaded(val profile: PublicProviderProfileDetails) : PublicProviderProfileState
    data class Refreshing(val profile: PublicProviderProfileDetails) : PublicProviderProfileState
    data class Unavailable(val message: String) : PublicProviderProfileState
}

data class PublicProviderPhotoUploadState(
    val isUploading: Boolean = false,
    val uploadedPath: String? = null,
    val errorMessage: String? = null
)

data class PublicProviderServiceRequest(
    val requestId: String,
    val requesterUid: String,
    val providerUid: String,
    val serviceId: String,
    val serviceName: String,
    val message: String,
    val status: String,
    val createdAtMillis: Long,
    val viewerRole: String
)

data class PublicProviderContactThread(
    val threadId: String,
    val requesterUid: String,
    val providerUid: String,
    val providerDisplayName: String,
    val lastMessagePreview: String,
    val lastMessageAtMillis: Long,
    val viewerRole: String
)

data class PublicProviderContactMessage(
    val messageId: String,
    val authorUid: String,
    val body: String,
    val createdAtMillis: Long
)

data class PublicProviderInboxState(
    val isLoading: Boolean = false,
    val requests: List<PublicProviderServiceRequest> = emptyList(),
    val threads: List<PublicProviderContactThread> = emptyList(),
    val errorMessage: String? = null
)

data class PublicProviderActionState(
    val isWorking: Boolean = false,
    val message: String? = null,
    val isError: Boolean = false,
    val completionRef: String? = null
)

data class PublicProviderContactThreadState(
    val threadId: String? = null,
    val messages: List<PublicProviderContactMessage> = emptyList(),
    val isLoading: Boolean = false,
    val errorMessage: String? = null
)

sealed interface MyPublicProviderProfileState {
    data object Idle : MyPublicProviderProfileState
    data object Loading : MyPublicProviderProfileState
    data class Loaded(val draft: PublicProviderProfileDraft?) : MyPublicProviderProfileState
    data class Saving(val draft: PublicProviderProfileDraft) : MyPublicProviderProfileState
    data class Saved(val draft: PublicProviderProfileDraft) : MyPublicProviderProfileState
    data class Unavailable(val message: String, val draft: PublicProviderProfileDraft? = null) : MyPublicProviderProfileState
}
