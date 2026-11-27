package com.guardpulse.child.service

import android.app.*
import android.content.Context
import android.content.Intent
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import com.guardpulse.child.MainActivity
import com.guardpulse.child.network.SocketManager
import org.json.JSONObject

class ScreenCaptureService : Service(), SocketManager.SocketListener {

    companion object {
        const val CHANNEL_ID = "GuardPulseServiceChannel"
        const val NOTIFICATION_ID = 1001
        const val ACTION_START = "ACTION_START"
        const val ACTION_STOP = "ACTION_STOP"
        const val EXTRA_RESULT_CODE = "EXTRA_RESULT_CODE"
        const val EXTRA_RESULT_DATA = "EXTRA_RESULT_DATA"
        const val EXTRA_SERVER_URL = "EXTRA_SERVER_URL"
        const val EXTRA_PAIRING_CODE = "EXTRA_PAIRING_CODE"
    }

    private var socketManager: SocketManager? = null
    private var mediaProjection: MediaProjection? = null

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent == null) return START_NOT_STICKY

        when (intent.action) {
            ACTION_START -> {
                val resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED)
                val resultData = intent.getParcelableExtra<Intent>(EXTRA_RESULT_DATA)
                val serverUrl = intent.getStringExtra(EXTRA_SERVER_URL) ?: "ws://10.0.2.2:3000/ws"
                val pairingCode = intent.getStringExtra(EXTRA_PAIRING_CODE) ?: "778899"

                startForeground(NOTIFICATION_ID, buildNotification())

                if (resultData != null && resultCode == Activity.RESULT_OK) {
                    val projectionManager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
                    mediaProjection = projectionManager.getMediaProjection(resultCode, resultData)
                }

                // Connect Socket
                socketManager = SocketManager(serverUrl, pairingCode, this)
                socketManager?.connect()
            }
            ACTION_STOP -> {
                stopSelf()
            }
        }

        return START_STICKY
    }

    private fun buildNotification(): Notification {
        val notificationIntent = Intent(this, MainActivity::class.java)
        val pendingIntent = PendingIntent.getActivity(
            this, 0, notificationIntent,
            PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("GuardPulse Active")
            .setContentText("Parental monitoring service is running in background.")
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentIntent(pendingIntent)
            .setOngoing(true)
            .build()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val serviceChannel = NotificationChannel(
                CHANNEL_ID,
                "GuardPulse Background Service",
                NotificationManager.IMPORTANCE_LOW
            )
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(serviceChannel)
        }
    }

    override fun onConnected() {
        // Send initial battery status
        val batteryStatus: Intent? = IntentFilter(Intent.ACTION_BATTERY_CHANGED).let { filter ->
            applicationContext.registerReceiver(null, filter)
        }
        val level: Int = batteryStatus?.getIntExtra(android.os.BatteryManager.EXTRA_LEVEL, -1) ?: 50
        val scale: Int = batteryStatus?.getIntExtra(android.os.BatteryManager.EXTRA_SCALE, -1) ?: 100
        val pct = (level * 100 / scale.toFloat()).toInt()

        socketManager?.sendTelemetry(pct, false, "Wi-Fi")
    }

    override fun onDisconnected() {}

    override fun onCommandReceived(action: String, params: JSONObject) {
        when (action) {
            "switch-mode" -> {
                val mode = params.optString("mode", "screen")
                // Toggle between MediaProjection screen capture and Camera capture
            }
            "flip-camera" -> {
                val facing = params.optString("facing", "front")
                // Switch between front and back camera
            }
        }
    }

    override fun onWebRtcMessage(type: String, data: JSONObject) {
        // Handle answer / ICE candidates
    }

    override fun onDestroy() {
        super.onDestroy()
        mediaProjection?.stop()
        mediaProjection = null
        socketManager?.disconnect()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
