package com.sjcallai.assistant

import android.content.Context
import android.database.Cursor
import android.net.Uri
import android.provider.ContactsContract
import android.telecom.Call
import android.telecom.CallScreeningService

/**
 * Truecaller-style CallScreeningService for SJ Call AI Assistant.
 * Looks up incoming numbers against Contacts + saved caller rules:
 * - allow_human_only: rings phone normally without AI takeover
 * - block: rejects & skips notification
 * - ai_immediate: silences ringer so SJ AI backend/forwarding picks up right away
 * - ring_then_ai: allows ring so SjInCallService can start the timeout timer
 */
class SjCallScreeningService : CallScreeningService() {

    override fun onScreenCall(callDetails: Call.Details) {
        val rawNumber = callDetails.handle?.schemeSpecificPart.orEmpty()
        val matchKey = normalizePhoneKey(rawNumber)
        val rule = lookupSavedRule(matchKey)
        val contactName = lookupDeviceContactName(rawNumber)

        val response = when (rule) {
            "block" -> CallResponse.Builder()
                .setDisallowCall(true)
                .setRejectCall(true)
                .setSkipCallLog(false)
                .setSkipNotification(true)
                .build()

            "ai_immediate" -> CallResponse.Builder()
                .setDisallowCall(false)
                .setSilenceCall(true)
                .build()

            // "allow_human_only" or "ring_then_ai" (and unknown callers)
            else -> CallResponse.Builder()
                .setDisallowCall(false)
                .setSilenceCall(false)
                .build()
        }

        // Persist last screened caller for the in-app overlay / WebView sync
        getSharedPreferences("sj_call_ai_prefs", Context.MODE_PRIVATE)
            .edit()
            .putString("last_caller_number", rawNumber)
            .putString("last_caller_name", contactName ?: rawNumber)
            .putString("last_caller_rule", rule)
            .apply()

        respondToCall(callDetails, response)
    }

    private fun lookupSavedRule(matchKey: String): String {
        if (matchKey.length < 7) return "ring_then_ai"
        val prefs = getSharedPreferences("sj_caller_rules", Context.MODE_PRIVATE)
        return prefs.getString(matchKey, "ring_then_ai") ?: "ring_then_ai"
    }

    private fun lookupDeviceContactName(phoneNumber: String): String? {
        if (phoneNumber.isBlank()) return null
        val uri = Uri.withAppendedPath(
            ContactsContract.PhoneLookup.CONTENT_FILTER_URI,
            Uri.encode(phoneNumber)
        )
        var cursor: Cursor? = null
        return try {
            cursor = contentResolver.query(
                uri,
                arrayOf(ContactsContract.PhoneLookup.DISPLAY_NAME),
                null,
                null,
                null
            )
            if (cursor != null && cursor.moveToFirst()) {
                cursor.getString(0)
            } else {
                null
            }
        } catch (_: SecurityException) {
            null
        } finally {
            cursor?.close()
        }
    }

    private fun normalizePhoneKey(raw: String): String {
        val digits = raw.filter { it.isDigit() }
        return if (digits.length >= 10) digits.takeLast(10) else digits
    }
}
