package com.example.data.remote

import android.content.ContentResolver
import android.net.Uri
import kotlinx.coroutines.CancellationException

/**
 * F-14.1: read an image URI, refusing to hold more than [atMost]'s limit bytes.
 *
 * Extracted from `FirebaseService` unchanged (SEC-008 needed the same bounded read from the new
 * proof-photo uploader, and duplicating a memory-safety primitive is how one copy stops being safe).
 *
 * The previous code called `readBytes()` and then compared `bytes.size` against the limit. By the
 * time the comparison ran, the allocation had already happened, so the limit governed only whether
 * the object was uploaded and not how much memory the app spent deciding. A `Uri` comes from
 * whatever content provider answers it, which may be a hostile app or simply a user who picked a
 * large file by mistake; on a low-memory Android device an unbounded read is an
 * `OutOfMemoryError`, which is not catchable in any useful way and takes the process down.
 *
 * Reads up to `limit + 1` bytes, so "too large" is detectable without reading the rest. Returns null
 * for an empty file, an unreadable URI, or anything over the limit -- the same fail-closed shape the
 * callers already use.
 */
object BoundedImageRead {

    fun atMost(resolver: ContentResolver?, uri: Uri, limit: Int): ByteArray? {
        if (resolver == null) return null
        return try {
            resolver.openInputStream(uri)?.use { stream ->
                val buffer = ByteArray(limit + 1)
                var total = 0
                while (total <= limit) {
                    val read = stream.read(buffer, total, buffer.size - total)
                    if (read <= 0) break
                    total += read
                }
                when {
                    total == 0 -> null
                    total > limit -> null
                    else -> buffer.copyOf(total)
                }
            }
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (e: Exception) {
            null
        }
    }
}
