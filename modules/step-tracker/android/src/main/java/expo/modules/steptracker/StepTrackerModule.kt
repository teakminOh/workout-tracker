package expo.modules.steptracker

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorManager
import android.os.Build
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.time.LocalDate

class StepTrackerModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("StepTracker")
    Events("onStepCountChanged")

    OnCreate {
      StepTrackerEvents.listener = { date, steps ->
        sendEvent("onStepCountChanged", mapOf("date" to date, "steps" to steps))
      }
    }

    OnDestroy {
      StepTrackerEvents.listener = null
    }

    AsyncFunction("getStatusAsync") {
      getStatus()
    }

    AsyncFunction("startTrackingAsync") {
      val context = requireContext()
      val storage = StepStorage(context)

      if (!hasStepCounter(context)) {
        throw IllegalStateException("This device does not have a step counter sensor.")
      }
      if (!hasActivityRecognitionPermission(context)) {
        throw SecurityException("Activity recognition permission is required.")
      }

      storage.setTrackingEnabled(true)
      ContextCompat.startForegroundService(
        context,
        Intent(context, StepTrackerService::class.java)
      )
      getStatus()
    }

    AsyncFunction("stopTrackingAsync") {
      val context = requireContext()
      val storage = StepStorage(context)
      storage.setTrackingEnabled(false)
      storage.resetBaseline()
      context.stopService(Intent(context, StepTrackerService::class.java))
      getStatus()
    }

    AsyncFunction("getDailyStepsAsync") { startDate: String, endDate: String ->
      val start = LocalDate.parse(startDate)
      val end = LocalDate.parse(endDate)

      require(!end.isBefore(start)) { "endDate must be on or after startDate." }
      require(start.plusDays(MAX_DATE_RANGE_DAYS).isAfter(end)) {
        "Date range cannot exceed $MAX_DATE_RANGE_DAYS days."
      }

      StepStorage(requireContext()).getDailySteps(start, end)
    }

    AsyncFunction("clearHistoryAsync") {
      StepStorage(requireContext()).clearHistory()
    }
  }

  private fun getStatus(): Map<String, Boolean> {
    val context = requireContext()
    val storage = StepStorage(context)
    return mapOf(
      "isSupported" to hasStepCounter(context),
      "isPermissionGranted" to hasActivityRecognitionPermission(context),
      "isTrackingEnabled" to storage.isTrackingEnabled(),
      "isServiceRunning" to StepTrackerEvents.isServiceRunning
    )
  }

  private fun requireContext(): Context =
    appContext.reactContext?.applicationContext
      ?: throw IllegalStateException("React application context is unavailable.")

  private fun hasStepCounter(context: Context): Boolean {
    val sensorManager = context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
    return sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null
  }

  private fun hasActivityRecognitionPermission(context: Context): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.Q ||
      ContextCompat.checkSelfPermission(context, Manifest.permission.ACTIVITY_RECOGNITION) ==
      PackageManager.PERMISSION_GRANTED

  companion object {
    private const val MAX_DATE_RANGE_DAYS = 366L
  }
}
