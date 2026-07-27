package expo.modules.steptracker

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import java.time.LocalDate

class StepTrackerService : Service(), SensorEventListener {
  private lateinit var storage: StepStorage
  private lateinit var sensorManager: SensorManager
  private var stepCounterSensor: Sensor? = null
  private var lastNotificationUpdateAt = 0L

  override fun onCreate() {
    super.onCreate()
    storage = StepStorage(this)
    sensorManager = getSystemService(Context.SENSOR_SERVICE) as SensorManager
    stepCounterSensor = sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)

    if (!hasActivityRecognitionPermission() || stepCounterSensor == null) {
      storage.setTrackingEnabled(false)
      stopSelf()
      return
    }

    createNotificationChannel()
    promoteToForeground(storage.getSteps(LocalDate.now().toString()))
    StepTrackerEvents.isServiceRunning = true
    sensorManager.registerListener(this, stepCounterSensor, SensorManager.SENSOR_DELAY_NORMAL)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      stopTracking()
      return START_NOT_STICKY
    }

    if (!storage.isTrackingEnabled()) {
      stopSelf()
      return START_NOT_STICKY
    }

    return START_STICKY
  }

  override fun onSensorChanged(event: SensorEvent) {
    if (event.sensor.type != Sensor.TYPE_STEP_COUNTER) {
      return
    }

    val dateKey = LocalDate.now().toString()
    val steps = storage.applySensorReading(event.values[0].toLong(), dateKey)
    StepTrackerEvents.emit(dateKey, steps)

    val now = System.currentTimeMillis()
    if (now - lastNotificationUpdateAt >= NOTIFICATION_UPDATE_INTERVAL_MS) {
      updateNotification(steps)
      lastNotificationUpdateAt = now
    }
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onDestroy() {
    sensorManager.unregisterListener(this)
    StepTrackerEvents.isServiceRunning = false
    super.onDestroy()
  }

  private fun stopTracking() {
    storage.setTrackingEnabled(false)
    storage.resetBaseline()
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  private fun promoteToForeground(steps: Int) {
    val serviceType =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH
      } else {
        0
      }

    ServiceCompat.startForeground(
      this,
      NOTIFICATION_ID,
      createNotification(steps),
      serviceType
    )
  }

  private fun updateNotification(steps: Int) {
    val notificationManager = getSystemService(NotificationManager::class.java)
    notificationManager.notify(NOTIFICATION_ID, createNotification(steps))
  }

  private fun createNotification(steps: Int) =
    NotificationCompat.Builder(this, NOTIFICATION_CHANNEL_ID)
      .setSmallIcon(applicationInfo.icon)
      .setContentTitle("Step tracking active")
      .setContentText("$steps steps today")
      .setContentIntent(createOpenAppIntent())
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setCategory(NotificationCompat.CATEGORY_SERVICE)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .addAction(0, "Stop", createStopIntent())
      .build()

  private fun createOpenAppIntent(): PendingIntent? {
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName) ?: return null
    launchIntent.flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
    return PendingIntent.getActivity(
      this,
      OPEN_APP_REQUEST_CODE,
      launchIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  private fun createStopIntent(): PendingIntent {
    val stopIntent = Intent(this, StepTrackerStopReceiver::class.java)
    return PendingIntent.getBroadcast(
      this,
      STOP_REQUEST_CODE,
      stopIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      return
    }

    val notificationManager = getSystemService(NotificationManager::class.java)
    val channel = NotificationChannel(
      NOTIFICATION_CHANNEL_ID,
      "Step tracking",
      NotificationManager.IMPORTANCE_LOW
    ).apply {
      description = "Shows the live daily step count while tracking is enabled."
      setShowBadge(false)
    }
    notificationManager.createNotificationChannel(channel)
  }

  private fun hasActivityRecognitionPermission(): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.Q ||
      ContextCompat.checkSelfPermission(this, Manifest.permission.ACTIVITY_RECOGNITION) ==
      PackageManager.PERMISSION_GRANTED

  companion object {
    const val ACTION_STOP = "expo.modules.steptracker.STOP"
    private const val NOTIFICATION_CHANNEL_ID = "step-tracking"
    private const val NOTIFICATION_ID = 8401
    private const val OPEN_APP_REQUEST_CODE = 8402
    private const val STOP_REQUEST_CODE = 8403
    private const val NOTIFICATION_UPDATE_INTERVAL_MS = 15_000L
  }
}
