package com.sjcallai.assistant

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject

/**
 * Main launcher activity for the SJ Call AI Assistant Android APK.
 * Automatically prompts for call, contacts, microphone, notification,
 * Call Screening role, and Default Dialer role on first launch after install.
 */
class MainActivity : Activity() {

    private lateinit var webView: WebView
    private var onboardingTriggered = false

    companion object {
        private const val APP_URL =
            "https://ais-pre-dtzklgauroesyrekdxjnnj-157133176008.asia-east1.run.app"
        private const val PREFS_NAME = "sj_call_ai_prefs"
        private const val KEY_FIRST_LAUNCH_ASKED = "first_launch_permissions_asked"
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            webViewClient = WebViewClient()
            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest) {
                    runOnUiThread {
                        if (PermissionHelper.hasPermission(this@MainActivity, Manifest.permission.RECORD_AUDIO)) {
                            request.grant(request.resources)
                        } else {
                            request.deny()
                        }
                    }
                }
            }
            addJavascriptInterface(NativeBridge(), "SJNativeAndroid")
            loadUrl(APP_URL)
        }
        setContentView(webView)

        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (!prefs.getBoolean(KEY_FIRST_LAUNCH_ASKED, false)) {
            prefs.edit().putBoolean(KEY_FIRST_LAUNCH_ASKED, true).apply()
            startAutomaticCallPermissionSequence()
        }
    }

    private fun startAutomaticCallPermissionSequence() {
        onboardingTriggered = true
        if (!PermissionHelper.hasAllRuntimePermissions(this)) {
            PermissionHelper.requestMissingRuntimePermissions(this)
        } else {
            chainSystemRolePrompts()
        }
    }

    private fun chainSystemRolePrompts() {
        if (!PermissionHelper.hasCallScreeningRole(this)) {
            val launched = PermissionHelper.requestCallScreeningRole(this)
            if (launched) return
        }
        if (!PermissionHelper.hasDefaultDialerRole(this)) {
            PermissionHelper.requestDefaultDialerRole(this)
        }
        notifyWebPermissionStateChanged()
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == PermissionHelper.REQUEST_RUNTIME_PERMISSIONS) {
            if (onboardingTriggered) {
                chainSystemRolePrompts()
            } else {
                notifyWebPermissionStateChanged()
            }
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == PermissionHelper.REQUEST_CALL_SCREENING_ROLE && onboardingTriggered) {
            onboardingTriggered = false
            PermissionHelper.requestDefaultDialerRole(this)
        }
        notifyWebPermissionStateChanged()
    }

    private fun notifyWebPermissionStateChanged() {
        runOnUiThread {
            if (::webView.isInitialized) {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new Event('sj-native-permissions-updated'));",
                    null
                )
            }
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }

    inner class NativeBridge {
        @JavascriptInterface
        fun getPermissionStatusJson(): String {
            val status = JSONObject().apply {
                put("readContacts", PermissionHelper.hasPermission(this@MainActivity, Manifest.permission.READ_CONTACTS))
                put("readPhoneState", PermissionHelper.hasPermission(this@MainActivity, Manifest.permission.READ_PHONE_STATE))
                put("readCallLog", PermissionHelper.hasPermission(this@MainActivity, Manifest.permission.READ_CALL_LOG))
                put("answerPhoneCalls", PermissionHelper.hasPermission(this@MainActivity, Manifest.permission.ANSWER_PHONE_CALLS))
                put("callPhone", PermissionHelper.hasPermission(this@MainActivity, Manifest.permission.CALL_PHONE))
                put("recordAudio", PermissionHelper.hasPermission(this@MainActivity, Manifest.permission.RECORD_AUDIO))
                put("callScreeningRole", PermissionHelper.hasCallScreeningRole(this@MainActivity))
                put("defaultDialerRole", PermissionHelper.hasDefaultDialerRole(this@MainActivity))
            }
            return status.toString()
        }

        @JavascriptInterface
        fun requestAllCallPermissions() {
            runOnUiThread {
                startAutomaticCallPermissionSequence()
            }
        }

        @JavascriptInterface
        fun requestCallScreeningRole() {
            runOnUiThread {
                onboardingTriggered = false
                PermissionHelper.requestCallScreeningRole(this@MainActivity)
            }
        }

        @JavascriptInterface
        fun requestDefaultDialerRole() {
            runOnUiThread {
                onboardingTriggered = false
                PermissionHelper.requestDefaultDialerRole(this@MainActivity)
            }
        }

        @JavascriptInterface
        fun syncCallerRulesJson(json: String) {
            try {
                val obj = JSONObject(json)
                val prefs = getSharedPreferences("sj_caller_rules", Context.MODE_PRIVATE)
                val editor = prefs.edit().clear()
                val keys = obj.keys()
                while (keys.hasNext()) {
                    val key = keys.next()
                    editor.putString(key, obj.optString(key, "ring_then_ai"))
                }
                editor.apply()
            } catch (_: Exception) {
                // Ignore malformed payload
            }
        }

        @JavascriptInterface
        fun syncRingTimeoutSeconds(seconds: Int) {
            getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putInt("ring_timeout_seconds", seconds.coerceIn(5, 45))
                .apply()
        }
    }
}
