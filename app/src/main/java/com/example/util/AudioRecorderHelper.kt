package com.example.util

import android.content.Context
import android.media.MediaRecorder
import android.os.Build
import android.util.Log
import com.example.util.CrashSafeReporting
import java.io.File
import java.io.FileInputStream

class AudioRecorderHelper(private val context: Context) {

    private var mediaRecorder: MediaRecorder? = null
    private var outputFile: File? = null

    fun startRecording(): Boolean {
        return try {
            outputFile = File(context.cacheDir, "voice_req_${System.currentTimeMillis()}.m4a")
            
            mediaRecorder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                MediaRecorder(context)
            } else {
                @Suppress("DEPRECATION")
                MediaRecorder()
            }.apply {
                setAudioSource(MediaRecorder.AudioSource.MIC)
                setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
                setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
                setAudioSamplingRate(16000)
                setAudioEncodingBitRate(64000)
                setOutputFile(outputFile?.absolutePath)
                prepare()
                start()
            }
            true
        } catch (e: Exception) {
            Log.e("AudioRecorderHelper", "Failed to start recording: ${CrashSafeReporting.message(e)}")
            false
        }
    }

    /**
     * The MIME type of what [startRecording] actually produces.
     *
     * The recorder is configured for MPEG_4/AAC, so the bytes are `audio/mp4`. The transcription
     * callable used to be called with a bare `audio/mp4` default while this helper could return a
     * different format, which made the model decode the wrong container. The caller sends this value
     * so the two cannot drift apart.
     */
    val mimeType: String = "audio/mp4"

    /**
     * Reads the recorded audio, or returns null when there is nothing usable to send.
     *
     * ACCURACY: this used to return a synthetic 2-second 440 Hz sine tone whenever recording failed
     * or the file was missing, and the ViewModel sent that tone to Gemini as if the user had spoken.
     * The model then transcribed silence into a plausible-sounding job, which the user could post as
     * if it were their own words. A missing recording is now reported as a failure so the user is
     * prompted to type instead; nothing is fabricated.
     */
    fun stopRecording(): ByteArray? {
        try {
            mediaRecorder?.apply {
                stop()
                release()
            }
        } catch (e: Exception) {
            // stop() throws when the recording was shorter than the encoder's minimum frame.
            Log.e("AudioRecorderHelper", "Recording could not be stopped cleanly: ${CrashSafeReporting.message(e)}")
        } finally {
            mediaRecorder = null
        }

        val file = outputFile
        if (file == null || !file.exists() || file.length() <= MIN_USABLE_AUDIO_BYTES) {
            Log.e("AudioRecorderHelper", "No usable recording was captured")
            return null
        }
        return try {
            FileInputStream(file).use { it.readBytes() }
        } catch (e: Exception) {
            Log.e("AudioRecorderHelper", "Could not read the recording: ${CrashSafeReporting.message(e)}")
            null
        } finally {
            file.delete()
        }
    }

    private companion object {
        /** Below this, the file is an empty container rather than speech. */
        const val MIN_USABLE_AUDIO_BYTES = 1024L
    }
}
