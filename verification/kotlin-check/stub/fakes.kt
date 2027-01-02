// Stand-ins for the app types the sheets touch. Signatures copied from the real declarations so a mismatch
// in the SHEET shows up here rather than hiding in a stub that was written to agree with the sheet.
package com.example.data.remote
class FirebaseService(context: Any? = null) {
    suspend fun getIncapacityReport(reportId: String): Result<Map<String, Any>?> = Result.success(null)
    suspend fun getIncapacityQueue(status: String = "OPEN"): Result<List<Map<String, Any>>> = Result.success(emptyList())
    suspend fun reportWorkerIncapacity(jobId: String, note: String): Triple<Boolean, String, String?> = Triple(false, "", null)
    suspend fun withdrawIncapacityReport(reportId: String): Pair<Boolean, String> = Pair(false, "")
    suspend fun getSupportContact(): Result<Map<String, Any>?> = Result.success(null)
    suspend fun checkSupportNumber(claimedNumber: String): Result<Pair<String, String>> = Result.success("" to "")
    suspend fun reportSupportImpersonation(lostMoney: Boolean, sharedPin: Boolean, sharedCode: Boolean,
        attackerContact: String, note: String): Triple<String?, String, String?> = Triple(null, "", null)
    suspend fun getImpersonationQueue(status: String = "OPEN"): Result<List<Map<String, Any>>> = Result.success(emptyList())
}
