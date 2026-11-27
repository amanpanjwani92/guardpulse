package com.guardpulse.parent

import android.annotation.SuppressLint
import android.os.Bundle
import android.webkit.*
import android.widget.EditText
import android.widget.LinearLayout
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var serverUrl = "http://10.0.2.2:3000" // Default emulator/local URL

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        webView = findViewById(R.id.parentWebView)
        setupWebView()

        showServerConfigDialog()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView() {
        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.loadsImagesAutomatically = true
        settings.allowFileAccess = true
        settings.allowContentAccess = true

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest?) {
                // Grant WebRTC camera & microphone permissions automatically
                request?.grant(request.resources)
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                return false
            }
        }
    }

    private fun showServerConfigDialog() {
        val input = EditText(this).apply {
            hint = "e.g. http://192.168.1.100:3000"
            setText(serverUrl)
            setSingleLine()
        }

        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(60, 20, 60, 10)
            addView(input)
        }

        AlertDialog.Builder(this)
            .setTitle("GuardPulse Server URL")
            .setMessage("Enter the IP / URL where your GuardPulse server is running:")
            .setView(container)
            .setCancelable(false)
            .setPositiveButton("Connect") { _, _ ->
                val entered = input.text.toString().trim()
                if (entered.isNotEmpty()) {
                    serverUrl = entered
                    webView.loadUrl(serverUrl)
                }
            }
            .setNegativeButton("Default (Localhost)") { _, _ ->
                webView.loadUrl("http://localhost:3000")
            }
            .show()
    }

    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }
}
