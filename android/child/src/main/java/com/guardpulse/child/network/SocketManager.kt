package com.guardpulse.child.network

import android.util.Log
import okhttp3.*
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class SocketManager(
    private val serverUrl: String,
    private val pairingCode: String,
    private val listener: SocketListener
) {
    interface SocketListener {
        fun onConnected()
        fun onDisconnected()
        fun onCommandReceived(action: String, params: JSONObject)
        fun onWebRtcMessage(type: String, data: JSONObject)
    }

    private val client = OkHttpClient.Builder()
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .build()

    private var webSocket: WebSocket? = null
    private var isConnected = false

    fun connect() {
        val request = Request.Builder()
            .url(serverUrl)
            .build()

        webSocket = client.newWebSocket(request, object : WebSocketListener() {
            override fun onOpen(ws: WebSocket, response: Response) {
                isConnected = true
                Log.d("GuardPulseSocket", "Connected to signaling server")

                // Register as Child
                val regMsg = JSONObject().apply {
                    put("type", "register")
                    put("role", "child")
                    put("code", pairingCode)
                }
                ws.send(regMsg.toString())
                listener.onConnected()
            }

            override fun onMessage(ws: WebSocket, text: String) {
                try {
                    val json = JSONObject(text)
                    when (val type = json.optString("type")) {
                        "command" -> {
                            val action = json.optString("action")
                            listener.onCommandReceived(action, json)
                        }
                        "webrtc-answer", "ice-candidate" -> {
                            listener.onWebRtcMessage(type, json)
                        }
                    }
                } catch (e: Exception) {
                    Log.e("GuardPulseSocket", "JSON parsing error: ${e.message}")
                }
            }

            override fun onClosed(ws: WebSocket, code: Int, reason: String) {
                isConnected = false
                listener.onDisconnected()
            }

            override fun onFailure(ws: WebSocket, t: Throwable, response: Response?) {
                isConnected = false
                Log.e("GuardPulseSocket", "WS Error: ${t.message}")
                listener.onDisconnected()
            }
        })
    }

    fun sendTelemetry(batteryLevel: Int, isCharging: Boolean, networkType: String) {
        if (!isConnected || webSocket == null) return
        val data = JSONObject().apply {
            put("battery", batteryLevel)
            put("isCharging", isCharging)
            put("network", networkType)
        }
        val msg = JSONObject().apply {
            put("type", "telemetry")
            put("data", data)
        }
        webSocket?.send(msg.toString())
    }

    fun sendWebRtcMessage(type: String, payload: JSONObject) {
        if (!isConnected || webSocket == null) return
        val msg = JSONObject().apply {
            put("type", type)
            for (key in payload.keys()) {
                put(key, payload.get(key))
            }
        }
        webSocket?.send(msg.toString())
    }

    fun disconnect() {
        webSocket?.close(1000, "Normal Closure")
        webSocket = null
        isConnected = false
    }
}
