package com.sjcallai.assistant

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.telecom.Call
import android.telecom.InCallService
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * Ring-First -> AI Fallback InCallService.
 * When an incoming call rings:
 * 1. If the caller rule is "allow_human_only" (e.g., VIP family), AI stays disabled.
 * 2. If the user answers before timeoutSeconds, the pending AI takeover is cancelled immediately.
 * 3. If unanswered after timeoutSeconds, notifies the SJ Call AI backend webhook endpoint
 *    so cloud telephony / AI voice session handles the call.
 *
 * Note: Android restricts direct injection of app audio into cellular SIM uplink on non-rooted
 * devices, so real two-way caller audio uses your configured carrier conditional forwarding /
 * Exotel ExoPhone webhook rather than microphone-to-speaker coupling.
 */
class SjInCallService : InCallService() {

    private val handler = Handler(Looper.getMainLooper())
    private val networkExecutor = Executors.newSingleThreadExecutor()
    private var pendingTakeover: Runnable? = null

    private val callCallback = object : Call.Callback() {
        override fun onStateChanged(call: Call, state: Int) {
            when (state) {
                Call.STATE_ACTIVE,
                Call.STATE_DISCONNECTED,
                Call.STATE_DISCONNECTING -> {
                    cancelAiTakeover()
                }
            }
        }
    }

    override fun onCallAdded(call: Call) {
        super.onCallAdded(call)
        call.registerCallback(callCallback)

        if (call.state != Call.STATE_RINGING) return

        val prefs = getSharedPreferences("sj_call_ai_prefs", Context.MODE_PRIVATE)
        val callerRule = prefs.getString("last_caller_rule", "ring_then_ai") ?: "ring_then_ai"
        if (callerRule == "allow_human_only" || callerRule == "block") {
            return
        }

        val timeoutSeconds = prefs.getInt("ring_timeout_seconds", 15).coerceIn(5, 45)
        val webhookUrl = prefs.getString(
            "backend_webhook_url",
            "https://ais-pre-dtzklgauroesyrekdxjnnj-157133176008.asia-east1.run.app/api/v1/webhooks/telephony/incoming"
        ).orEmpty()

        val callerNumber = call.details.handle?.schemeSpecificPart.orEmpty()

        cancelAiTakeover()
        pendingTakeover = Runnable {
            if (call.state == Call.STATE_RINGING && webhookUrl.isNotBlank()) {
                notifyBackendForTakeover(webhookUrl, callerNumber, timeoutSeconds)
            }
        }
        handler.postDelayed(pendingTakeover!!, timeoutSeconds * 1000L)
    }

    override fun onCallRemoved(call: Call) {
        super.onCallRemoved(call)
        call.unregisterCallback(callCallback)
        cancelAiTakeover()
    }

    private fun cancelAiTakeover() {
        pendingTakeover?.let { handler.removeCallbacks(it) }
        pendingTakeover = null
    }

    private fun notifyBackendForTakeover(
        webhookUrl: String,
        callerNumber: String,
        waitedSeconds: Int
    ) {
        networkExecutor.execute {
            try {
                val url = URL(webhookUrl)
                val conn = url.openConnection() as HttpURLConnection
                conn.requestMethod = "POST"
                conn.setRequestProperty("Content-Type", "application/json")
                conn.connectTimeout = 5000
                conn.readTimeout = 5000
                conn.doOutput = true
                val body = """{"CallFrom":"$callerNumber","Direction":"incoming","Reason":"ring_timeout","WaitedSeconds":$waitedSeconds}"""
                conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
                conn.responseCode // trigger request
                conn.disconnect()
            } catch (_: Exception) {
                // Retry/fallback handled by carrier conditional forwarding (**61*...#)
            }
        }
    }
}
