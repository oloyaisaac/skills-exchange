package com.example.data.db

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update

/** Narrow persistence surface for durable initial-job-photo upload recovery. */
@Dao
interface JobPhotoUploadDao {

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertUploads(uploads: List<JobPhotoUploadEntity>)

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertUpload(upload: JobPhotoUploadEntity)

    @Query("SELECT * FROM job_photo_uploads WHERE id = :id LIMIT 1")
    suspend fun getUploadById(id: String): JobPhotoUploadEntity?

    /** Keep a shared picker grant while any durable job still references its device-local URI. */
    @Query("SELECT COUNT(*) FROM job_photo_uploads WHERE sourceUri = :sourceUri")
    suspend fun countUploadsUsingSourceUri(sourceUri: String): Int

    @Query("SELECT * FROM job_photo_uploads WHERE jobId = :jobId ORDER BY ordinal ASC")
    suspend fun getUploadsForJob(jobId: String): List<JobPhotoUploadEntity>

    /** A process may stop after upload acknowledgement but before releasing the picker read grant. */
    @Query("SELECT * FROM job_photo_uploads WHERE status = 'UPLOADED' AND sourceUri != '' ORDER BY createdAt ASC")
    suspend fun getUploadedAwaitingGrantRelease(): List<JobPhotoUploadEntity>

    @Query("SELECT COUNT(*) FROM job_photo_uploads WHERE status = 'UPLOADED' AND sourceUri != ''")
    suspend fun countUploadedAwaitingGrantRelease(): Int

    /** Recovery input is scoped to the signed-in job participant; raw local URIs remain device-only. */
    @Query("""SELECT uploads.* FROM job_photo_uploads AS uploads
        INNER JOIN job_posts AS jobs ON jobs.id = uploads.jobId
        WHERE uploads.status != 'UPLOADED'
          AND (jobs.postedByUid = :uid OR jobs.assignedProviderUid = :uid)
        ORDER BY uploads.createdAt ASC LIMIT 100""")
    suspend fun getIncompleteUploads(uid: String): List<JobPhotoUploadEntity>

    @Query("SELECT COUNT(*) FROM job_photo_uploads WHERE status != 'UPLOADED'")
    suspend fun countIncompleteUploads(): Int

    @Update
    suspend fun updateUpload(upload: JobPhotoUploadEntity): Int

    @Query("DELETE FROM job_photo_uploads")
    suspend fun clearAll()

    @Query("DELETE FROM job_photo_uploads WHERE id = :id")
    suspend fun deleteUpload(id: String): Int
}
