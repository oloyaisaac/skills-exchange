package com.example.util

import android.content.Context
import android.content.Intent

/**
 * Share-sheet text builders.
 *
 * R04: `shareJob` rendered the stored amount as `$$budget` — a dollar sign in a shilling app and the
 * raw Double behind it — so a shared job advertised a price that is not the one stored. It now uses
 * the same formatter as the screens. Note that `shareJob` currently has no caller in the app; the
 * fix is so that wiring it later cannot publish a wrong price, not evidence that sharing a job works.
 */
object ShareHelper {

    fun shareJob(context: Context, jobTitle: String, district: String, budget: Double, description: String) {
        val shareText = """
            🛠️ Neighborhood Job Opportunity on Skills Exchange:
            📌 Title: $jobTitle
            📍 Location: $district District
            💰 Budget / Reward: ${CurrencyRegion.format(budget)}
            📝 Details: $description
            
            📲 Open in Skills Exchange or reply with your verified trade ID to bid.
        """.trimIndent()

        val sendIntent = Intent().apply {
            action = Intent.ACTION_SEND
            putExtra(Intent.EXTRA_TEXT, shareText)
            putExtra(Intent.EXTRA_TITLE, "Job: $jobTitle")
            type = "text/plain"
        }

        val shareIntent = Intent.createChooser(sendIntent, "Share Job via")
        shareIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(shareIntent)
    }

    fun shareProviderProfile(context: Context, name: String, skill: String?, district: String?) {
        val displayName = name.trim().ifEmpty { "Provider" }
        val details = buildList {
            add("Name: $displayName")
            skill?.trim()?.takeIf { it.isNotEmpty() }?.let { add("Main skill: $it") }
            district?.trim()?.takeIf { it.isNotEmpty() }?.let { add("Area: $it") }
        }
        val shareText = "Skills Exchange provider profile:\n${details.joinToString("\n")}"

        val sendIntent = Intent().apply {
            action = Intent.ACTION_SEND
            putExtra(Intent.EXTRA_TEXT, shareText)
            putExtra(Intent.EXTRA_TITLE, "$displayName on Skills Exchange")
            type = "text/plain"
        }

        val shareIntent = Intent.createChooser(sendIntent, "Share provider profile")
        shareIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(shareIntent)
    }

    fun shareApp(context: Context) {
        val shareText = """
            🏘️ Join Skills Exchange - The hyperlocal peer-to-peer trade network and services marketplace with Mobile Money escrow protection and verified local craftsmen.
            
            Download & connect with your neighbors today!
        """.trimIndent()

        val sendIntent = Intent().apply {
            action = Intent.ACTION_SEND
            putExtra(Intent.EXTRA_TEXT, shareText)
            putExtra(Intent.EXTRA_TITLE, "Invite to Skills Exchange")
            type = "text/plain"
        }

        val shareIntent = Intent.createChooser(sendIntent, "Share Skills Exchange via")
        shareIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(shareIntent)
    }
}
