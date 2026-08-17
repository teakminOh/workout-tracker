package expo.modules.steptracker

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorManager
import android.os.Build
import android.os.ext.SdkExtensions
import androidx.core.content.ContextCompat
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.records.metadata.Device
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import androidx.health.connect.client.units.Energy
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.Period
import java.time.ZoneId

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
        getHealthConnectStatusFromPermissions(grantedPermissions)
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
      require(!end.isBefore(start)) { "endDate must be on or after startDate." }

      client.aggregateGroupByPeriod(
        AggregateGroupByPeriodRequest(
          metrics = setOf(StepsRecord.COUNT_TOTAL),
          timeRangeFilter = TimeRangeFilter.between(
            start.atStartOfDay(),
            end.plusDays(1).atStartOfDay()
          ),
          timeRangeSlicer = Period.ofDays(1)
        )
      ).map { result ->
        val steps = (result.result[StepsRecord.COUNT_TOTAL] ?: 0L)
          .coerceIn(0L, Int.MAX_VALUE.toLong())
          .toInt()
        mapOf("date" to result.startTime.toLocalDate().toString(), "steps" to steps)
      }
    }

    AsyncFunction("getHealthConnectDailyActivityAsync")
      .SuspendBody<List<Map<String, Any?>>, String, String> {
        startDate: String,
        endDate: String ->
      val context = requireContext()
      require(getHealthConnectAvailability(context) == HEALTH_CONNECT_AVAILABLE) {
        "Health Connect is unavailable."
      }

      val start = LocalDate.parse(startDate)
      val end = LocalDate.parse(endDate)
      validateDateRange(start, end)
      val client = HealthConnectClient.getOrCreate(context)
      val grantedPermissions = client.permissionController.getGrantedPermissions()
      val distancesByDate = mutableMapOf<LocalDate, Double>()
      val exerciseSecondsByDate = mutableMapOf<LocalDate, Double>()

      if (grantedPermissions.contains(READ_DISTANCE_PERMISSION)) {
        client.aggregateGroupByPeriod(
          AggregateGroupByPeriodRequest(
            metrics = setOf(DistanceRecord.DISTANCE_TOTAL),
            timeRangeFilter = TimeRangeFilter.between(
              start.atStartOfDay(),
              end.plusDays(1).atStartOfDay()
            ),
            timeRangeSlicer = Period.ofDays(1)
          )
        ).forEach { result ->
          result.result[DistanceRecord.DISTANCE_TOTAL]?.let { distance ->
            distancesByDate[result.startTime.toLocalDate()] = distance.inMeters.coerceAtLeast(0.0)
          }
        }
      }

      if (grantedPermissions.contains(READ_EXERCISE_PERMISSION)) {
        var pageToken: String? = null
        do {
          val response = client.readRecords(
            ReadRecordsRequest(
              recordType = ExerciseSessionRecord::class,
              timeRangeFilter = TimeRangeFilter.between(
                start.atStartOfDay(ZoneId.systemDefault()).toInstant(),
                end.plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant()
              ),
              pageToken = pageToken
            )
          )
          response.records
            .filterNot { it.metadata.clientRecordId?.startsWith(APP_CLIENT_RECORD_PREFIX) == true }
            .forEach { session ->
              addIntervalSecondsByLocalDay(
                exerciseSecondsByDate,
                session.startTime,
                session.endTime,
                start,
                end
              )
            }
          pageToken = response.pageToken
        } while (pageToken != null)
      }

      generateSequence(start) { current ->
        current.plusDays(1).takeUnless { it.isAfter(end) }
      }.map { date ->
        mapOf(
          "date" to date.toString(),
          "distanceMeters" to distancesByDate[date],
          "externalExerciseMinutes" to exerciseSecondsByDate[date]?.div(60.0)
        )
      }.toList()
    }

    AsyncFunction("getLatestHealthConnectWeightAsync")
      .SuspendBody<Map<String, Any>?> {
        val context = requireContext()
        require(getHealthConnectAvailability(context) == HEALTH_CONNECT_AVAILABLE) {
          "Health Connect is unavailable."
        }

        val client = HealthConnectClient.getOrCreate(context)
        require(client.permissionController.getGrantedPermissions().contains(READ_WEIGHT_PERMISSION)) {
          "Health Connect weight permission is not granted."
        }

        val now = Instant.now()
        val response = client.readRecords(
          ReadRecordsRequest(
            recordType = WeightRecord::class,
            timeRangeFilter = TimeRangeFilter.between(
              now.minus(Duration.ofDays(HEALTH_CONNECT_WEIGHT_LOOKBACK_DAYS)),
              now.plus(Duration.ofMinutes(1))
            ),
            ascendingOrder = false,
            pageSize = 1
          )
        )
        val latest = response.records.firstOrNull()
        if (latest == null) {
          null
        } else {
          mapOf(
            "kilograms" to latest.weight.inKilograms,
            "measuredAt" to latest.time.toString()
          )
        }
      }

    AsyncFunction("writeHealthConnectWorkoutAsync")
      .SuspendBody<Boolean, String, String, String, String, Double?, Double?> {
        sessionId: String,
        title: String,
        startedAt: String,
        endedAt: String,
        activeCalories: Double?,
        revision: Double? ->
        val context = requireContext()
        require(getHealthConnectAvailability(context) == HEALTH_CONNECT_AVAILABLE) {
          "Health Connect is unavailable."
        }

        val client = HealthConnectClient.getOrCreate(context)
        val grantedPermissions = client.permissionController.getGrantedPermissions()
        require(
          grantedPermissions.contains(WRITE_EXERCISE_PERMISSION) &&
            grantedPermissions.contains(WRITE_ACTIVE_CALORIES_PERMISSION)
        ) {
          "Health Connect workout and active calorie permissions are required."
        }

        val startTime = Instant.parse(startedAt)
        val endTime = Instant.parse(endedAt)
        require(endTime.isAfter(startTime)) { "Workout end time must be after its start time." }

        val zoneRules = ZoneId.systemDefault().rules
        val device = Device(type = Device.TYPE_PHONE)
        val recordVersion = revision?.toLong()?.coerceAtLeast(1L) ?: HEALTH_CONNECT_SYNC_VERSION
        deleteWorkoutRecords(client, sessionId)
        val records = mutableListOf<Record>()
        records.add(
          ExerciseSessionRecord(
            startTime = startTime,
            startZoneOffset = zoneRules.getOffset(startTime),
            endTime = endTime,
            endZoneOffset = zoneRules.getOffset(endTime),
            exerciseType = ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING,
            title = title,
            metadata = Metadata.activelyRecorded(
              clientRecordId = "workout-tracker:$sessionId:exercise",
              clientRecordVersion = recordVersion,
              device = device
            )
          )
        )

        if (activeCalories != null && activeCalories > 0.0 && activeCalories.isFinite()) {
          records.add(
            ActiveCaloriesBurnedRecord(
              startTime = startTime,
              startZoneOffset = zoneRules.getOffset(startTime),
              endTime = endTime,
              endZoneOffset = zoneRules.getOffset(endTime),
              energy = Energy.kilocalories(activeCalories),
              metadata = Metadata.activelyRecorded(
                clientRecordId = "workout-tracker:$sessionId:active-calories",
                clientRecordVersion = recordVersion,
                device = device
              )
            )
          )
        }

        client.insertRecords(records)
        true
      }

    AsyncFunction("deleteHealthConnectWorkoutAsync")
      .SuspendBody<Boolean, String> { sessionId: String ->
        val context = requireContext()
        require(getHealthConnectAvailability(context) == HEALTH_CONNECT_AVAILABLE) {
          "Health Connect is unavailable."
        }
        val client = HealthConnectClient.getOrCreate(context)
        deleteWorkoutRecords(client, sessionId)
        true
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

  private suspend fun deleteWorkoutRecords(client: HealthConnectClient, sessionId: String) {
    client.deleteRecords(
      ExerciseSessionRecord::class,
      emptyList(),
      listOf("workout-tracker:$sessionId:exercise")
    )
    client.deleteRecords(
      ActiveCaloriesBurnedRecord::class,
      emptyList(),
      listOf("workout-tracker:$sessionId:active-calories")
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
    val grantedPermissions =
      if (availability == HEALTH_CONNECT_AVAILABLE) {
        HealthConnectClient
          .getOrCreate(context)
          .permissionController
          .getGrantedPermissions()
      } else {
        emptySet()
      }

    return getHealthConnectStatusFromPermissions(grantedPermissions, availability)
  }

  private fun getHealthConnectStatusFromPermissions(
    grantedPermissions: Set<String>,
    availability: String = HEALTH_CONNECT_AVAILABLE
  ): Map<String, Any> {
    val canReadSteps = grantedPermissions.contains(READ_STEPS_PERMISSION)
    return mapOf(
      "availability" to availability,
      "canReadHistory" to grantedPermissions.contains(READ_HISTORY_PERMISSION),
      "canReadDistance" to grantedPermissions.contains(READ_DISTANCE_PERMISSION),
      "canReadExercise" to grantedPermissions.contains(READ_EXERCISE_PERMISSION),
      "canReadSteps" to canReadSteps,
      "canReadWeight" to grantedPermissions.contains(READ_WEIGHT_PERMISSION),
      "canWriteActiveCalories" to
        grantedPermissions.contains(WRITE_ACTIVE_CALORIES_PERMISSION),
      "canWriteExercise" to grantedPermissions.contains(WRITE_EXERCISE_PERMISSION),
      "isPermissionGranted" to canReadSteps,
      "supportsOnDeviceSteps" to supportsOnDeviceSteps()
    )
  }

  private fun supportsOnDeviceSteps(): Boolean =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE &&
      SdkExtensions.getExtensionVersion(Build.VERSION_CODES.UPSIDE_DOWN_CAKE) >= 20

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

  private fun addIntervalSecondsByLocalDay(
    totals: MutableMap<LocalDate, Double>,
    startTime: Instant,
    endTime: Instant,
    rangeStart: LocalDate,
    rangeEnd: LocalDate
  ) {
    if (!endTime.isAfter(startTime)) return
    val zone = ZoneId.systemDefault()
    var cursor = startTime.atZone(zone)
    val end = endTime.atZone(zone)
    while (cursor.isBefore(end)) {
      val date = cursor.toLocalDate()
      val boundary = date.plusDays(1).atStartOfDay(zone)
      val segmentEnd = if (boundary.isBefore(end)) boundary else end
      if (!date.isBefore(rangeStart) && !date.isAfter(rangeEnd)) {
        totals[date] = (totals[date] ?: 0.0) +
          Duration.between(cursor.toInstant(), segmentEnd.toInstant()).toMillis() / 1000.0
      }
      cursor = segmentEnd
    }
  }

  companion object {
    private const val MAX_DATE_RANGE_DAYS = 366L
    private const val HEALTH_CONNECT_WEIGHT_LOOKBACK_DAYS = 30L
    private const val HEALTH_CONNECT_SYNC_VERSION = 1L
    private const val HEALTH_CONNECT_PERMISSION_REQUEST_CODE = 8410
    private const val HEALTH_CONNECT_AVAILABLE = "available"
    private const val HEALTH_CONNECT_UPDATE_REQUIRED = "updateRequired"
    private const val HEALTH_CONNECT_UNAVAILABLE = "unavailable"
    private val READ_STEPS_PERMISSION = HealthPermission.getReadPermission(StepsRecord::class)
    private val READ_DISTANCE_PERMISSION = HealthPermission.getReadPermission(DistanceRecord::class)
    private val READ_EXERCISE_PERMISSION = HealthPermission.getReadPermission(ExerciseSessionRecord::class)
    private val READ_HISTORY_PERMISSION = HealthPermission.PERMISSION_READ_HEALTH_DATA_HISTORY
    private val READ_WEIGHT_PERMISSION = HealthPermission.getReadPermission(WeightRecord::class)
    private val WRITE_ACTIVE_CALORIES_PERMISSION =
      HealthPermission.getWritePermission(ActiveCaloriesBurnedRecord::class)
    private val WRITE_EXERCISE_PERMISSION =
      HealthPermission.getWritePermission(ExerciseSessionRecord::class)
    private val HEALTH_PERMISSIONS = setOf(
      READ_STEPS_PERMISSION,
      READ_DISTANCE_PERMISSION,
      READ_EXERCISE_PERMISSION,
      READ_HISTORY_PERMISSION,
      READ_WEIGHT_PERMISSION,
      WRITE_ACTIVE_CALORIES_PERMISSION,
      WRITE_EXERCISE_PERMISSION
    )
    private const val APP_CLIENT_RECORD_PREFIX = "workout-tracker:"
  }
}
