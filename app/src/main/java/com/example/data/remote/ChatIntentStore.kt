package com.example.data.remote

/** Local recovery evidence only, never server acknowledgement or participant authority. */
interface ChatIntentStore {
    /** Atomically return an existing intent for this exact account/job/text, or persist candidate. */
    suspend fun getOrCreate(candidate: ChatSendRequest): ChatSendRequest
    /** Delete only this acknowledged intent, never a newer replacement. */
    suspend fun acknowledge(request: ChatSendRequest)
}

/** Default for isolated callers/tests. The production repository explicitly supplies its Room store. */
object VolatileChatIntentStore : ChatIntentStore {
    override suspend fun getOrCreate(candidate: ChatSendRequest) = candidate
    override suspend fun acknowledge(request: ChatSendRequest) = Unit
}
