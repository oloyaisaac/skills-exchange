package com.example.data.db

import androidx.room.Dao
import androidx.room.Query

/**
 * SEC-008 / AUDIT-C-PHOTO: the only writer of a job's proof-photo columns.
 *
 * A separate DAO rather than more methods on [JobPostDao] for a specific reason: the query that used
 * to live there took BOTH columns and BOTH values from the caller
 * (`updateJobPhotos(jobId, beforeUrl, afterUrl)`), which is precisely how the escrow sheet came to
 * record the literal `"img_after_repair"` as proof of a repair. These queries write one slot at a
 * time with a value that came back from Storage, so there is no shape of call that can invent one.
 *
 * Room binds these against `job_posts`; the entity is shared, so adding a DAO needs no schema change
 * and no migration. That matters: a version bump here would invalidate every existing install for a
 * story that only adds write paths.
 */
@Dao
interface JobProofPhotoDao {

    @Query("UPDATE job_posts SET beforePhotoUrl = :url WHERE id = :jobId")
    suspend fun setBeforeProof(jobId: String, url: String)

    @Query("UPDATE job_posts SET afterPhotoUrl = :url WHERE id = :jobId")
    suspend fun setAfterProof(jobId: String, url: String)

    /** The URLs Storage returned for a job posted with attachments (empty at insert). */
    @Query("UPDATE job_posts SET photos = :urls WHERE id = :jobId")
    suspend fun attachPhotoUrls(jobId: String, urls: List<String>)
}
