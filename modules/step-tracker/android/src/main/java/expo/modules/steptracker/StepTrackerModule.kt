package expo.modules.steptracker

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorManager
import android.os.Build
import androidx.core.content.ContextCompat
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.time.TimeRangeFilter
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.time.LocalDate

class StepTrackerModule : Module() {
  private val healthConnectPermissionContract by lazy {
    PermissionController.createRequestPermissionResultContract()
  }
  private var pendingHealthConnectPermissionPromise: Promise? = null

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
      pendingHealthConnectPermissionPromise?.reject(
        "ERR_HEALTH_CONNECT_PERMISSION_CANCELLED",
        "The Health Connect permission request was interrupted.",
        null
      )
      pendingHealthConnectPermissionPromise = null
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode != HEALTH_CONNECT_PERMISSION_REQUEST_CODE) {
        return@OnActivityResult
      }

      val grantedPermissions = healthConnectPermissionContract.parseResult(
        payload.resultCode,
        payload.data
      )
      pendingHealthConnectPermissionPromise?.resolve(
        grantedPermissions.contains(READ_STEPS_PERMISSION)
      )
      pendingHealthConnectPermissionPromise = null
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

    AsyncFunction("exportSensorHistoryAsync") {
      StepStorage(requireContext()).exportHistory()
    }

    AsyncFunction("replaceSensorHistoryAsync") { totals: Map<String, Int> ->
      StepStorage(requireContext()).replaceHistory(totals)
    }

    AsyncFunction("getHealthConnectStatusAsync").SuspendBody<Map<String, Any>> {
      getHealthConnectStatus()
    }

    AsyncFunction("requestHealthConnectPermissionAsync") { promise: Promise ->
      val context = requireContext()
      if (getHealthConnectAvailability(context) != HEALTH_CONNECT_AVAILABLE) {
        promise.resolve(false)
        return@AsyncFunction
      }
      if (pendingHealthConnectPermissionPromise != null) {
        promise.reject(
          "ERR_HEALTH_CONNECT_PERMISSION_IN_PROGRESS",
          "A Health Connect permission request is already open.",
          null
        )
        return@AsyncFunction
      }

      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject(
          "ERR_HEALTH_CONNECT_ACTIVITY_UNAVAILABLE",
          "The app must be active to request Health Connect access.",
          null
        )
        return@AsyncFunction
      }

      pendingHealthConnectPermissionPromise = promise
      try {
        activity.startActivityForResult(
          healthConnectPermissionContract.createIntent(context, HEALTH_PERMISSIONS),
          HEALTH_CONNECT_PERMISSION_REQUEST_CODE
        )
      } catch (error: Exception) {
        pendingHealthConnectPermissionPromise = null
        promise.reject(
          "ERR_HEALTH_CONNECT_PERMISSION_REQUEST",
          "Unable to open the Health Connect permission screen.",
          error
        )
      }
    }

    AsyncFunction("getHealthConnectDailyStepsAsync")
      .SuspendBody<List<Map<String, Any>>, String, String> {
        startDate: String,
        endDate: String ->
      val context = requireContext()
      require(getHealthConnectAvailability(context) == HEALTH_CONNECT_AVAILABLE) {
        "Health Connect is unavailable."
      }

      val client = HealthConnectClient.getOrCreate(context)
      require(client.permissionController.getGrantedPermissions().contains(READ_STEPS_PERMISSION)) {
        "Health Connect step permission is not granted."
      }

      val start = LocalDate.parse(startDate)
      val end = LocalDate.parse(endDate)
      validateDateRange(start, end)

      buildList<Map<String, Any>> {
        var date = start
        while (!date.isAfter(end)) {
          val result = client.aggregate(
            AggregateRequest(
              metrics = setOf(StepsRecord.COUNT_TOTAL),
              timeRangeFilter = TimeRangeFilter.between(
                date.atStartOfDay(),
                date.plusDays(1).atStartOfDay()
              )
            )
          )
          val steps = (result[StepsRecord.COUNT_TOTAL] ?: 0L)
            .coerceIn(0L, Int.MAX_VALUE.toLong())
            .toInt()
          add(mapOf("date" to date.toString(), "steps" to steps))
          date = date.plusDays(1)
        }
      }
    }

    AsyncFunction("openHealthConnectSettingsAsync") {
      val context = requireContext()
      context.startActivity(
        Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
      )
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

  private suspend fun getHealthConnectStatus(): Map<String, Any> {
    val context = requireContext()
    val availability = getHealthConnectAvailability(context)
    val isPermissionGranted =
      if (availability == HEALTH_CONNECT_AVAILABLE) {
        HealthConnectClient
          .getOrCreate(context)
          .permissionController
          .getGrantedPermissions()
          .contains(READ_STEPS_PERMISSION)
      } else {
        false
      }

    return mapOf(
      "availability" to availability,
      "isPermissionGranted" to isPermissionGranted
    )
  }

  private fun getHealthConnectAvailability(context: Context): String =
    when (HealthConnectClient.getSdkStatus(context)) {
      HealthConnectClient.SDK_AVAILABLE -> HEALTH_CONNECT_AVAILABLE
      HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED ->
        HEALTH_CONNECT_UPDATE_REQUIRED
      else -> HEALTH_CONNECT_UNAVAILABLE
    }

  private fun validateDateRange(start: LocalDate, end: LocalDate) {
    require(!end.isBefore(start)) { "endDate must be on or after startDate." }
    require(start.plusDays(MAX_DATE_RANGE_DAYS).isAfter(end)) {
      "Date range cannot exceed $MAX_DATE_RANGE_DAYS days."
    }
  }

  companion object {
    private const val MAX_DATE_RANGE_DAYS = 366L
    private const val HEALTH_CONNECT_PERMISSION_REQUEST_CODE = 8410
    private const val HEALTH_CONNECT_AVAILABLE = "available"
    private const val HEALTH_CONNECT_UPDATE_REQUIRED = "updateRequired"
    private const val HEALTH_CONNECT_UNAVAILABLE = "unavailable"
    private val READ_STEPS_PERMISSION = HealthPermission.getReadPermission(StepsRecord::class)
    private val HEALTH_PERMISSIONS = setOf(READ_STEPS_PERMISSION)
  }
}
