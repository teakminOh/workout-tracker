package expo.modules.steptracker

import android.content.Context
import org.json.JSONObject
import java.time.LocalDate

class StepStorage(context: Context) {
  private val preferences =
    context.getSharedPreferences(PREFERENCES_NAME, Context.MODE_PRIVATE)

  @Synchronized
  fun isTrackingEnabled(): Boolean =
    preferences.getBoolean(KEY_TRACKING_ENABLED, false)

  @Synchronized
  fun setTrackingEnabled(enabled: Boolean) {
    preferences.edit().putBoolean(KEY_TRACKING_ENABLED, enabled).commit()
  }

  @Synchronized
  fun applySensorReading(sensorReading: Long, dateKey: String): Int =
    synchronized(STORAGE_LOCK) {
      val currentState = readState()
      val nextState = StepAccumulator.applyReading(currentState, sensorReading, dateKey)
      writeState(nextState)
      nextState.totals[dateKey] ?: 0
    }

  @Synchronized
  fun getSteps(dateKey: String): Int =
    readTotals()[dateKey] ?: 0

  @Synchronized
  fun getDailySteps(startDate: LocalDate, endDate: LocalDate): List<Map<String, Any>> {
    val totals = readTotals()
    val results = mutableListOf<Map<String, Any>>()
    var date = startDate

    while (!date.isAfter(endDate)) {
      val dateKey = date.toString()
      results.add(mapOf("date" to dateKey, "steps" to (totals[dateKey] ?: 0)))
      date = date.plusDays(1)
    }

    return results
  }

  @Synchronized
  fun clearHistory() {
    preferences
      .edit()
      .remove(KEY_TOTALS)
      .remove(KEY_LAST_SENSOR_READING)
      .remove(KEY_LAST_SENSOR_READING_DATE)
      .commit()
  }

  @Synchronized
  fun exportHistory(): Map<String, Int> =
    synchronized(STORAGE_LOCK) {
      readTotals()
    }

  @Synchronized
  fun replaceHistory(totals: Map<String, Int>) {
    synchronized(STORAGE_LOCK) {
      val totalsJson = JSONObject()
      totals
        .toSortedMap()
        .forEach { (date, steps) ->
          LocalDate.parse(date)
          require(steps >= 0) { "Step totals cannot be negative." }
          totalsJson.put(date, steps)
        }

      preferences
        .edit()
        .putString(KEY_TOTALS, totalsJson.toString())
        .remove(KEY_LAST_SENSOR_READING)
        .remove(KEY_LAST_SENSOR_READING_DATE)
        .commit()
    }
  }

  @Synchronized
  fun resetBaseline() {
    preferences
      .edit()
      .remove(KEY_LAST_SENSOR_READING)
      .remove(KEY_LAST_SENSOR_READING_DATE)
      .commit()
  }

  private fun readState(): StepAccumulatorState =
    StepAccumulatorState(
      lastSensorReading =
        if (preferences.contains(KEY_LAST_SENSOR_READING)) {
          preferences.getLong(KEY_LAST_SENSOR_READING, 0L)
        } else {
          null
        },
      lastSensorReadingDate = preferences.getString(KEY_LAST_SENSOR_READING_DATE, null),
      totals = readTotals()
    )

  private fun writeState(state: StepAccumulatorState) {
    val totalsJson = JSONObject()
    state.totals.forEach { (date, steps) -> totalsJson.put(date, steps) }

    val editor = preferences.edit().putString(KEY_TOTALS, totalsJson.toString())
    if (state.lastSensorReading == null) {
      editor.remove(KEY_LAST_SENSOR_READING)
      editor.remove(KEY_LAST_SENSOR_READING_DATE)
    } else {
      editor.putLong(KEY_LAST_SENSOR_READING, state.lastSensorReading)
      if (state.lastSensorReadingDate == null) {
        editor.remove(KEY_LAST_SENSOR_READING_DATE)
      } else {
        editor.putString(KEY_LAST_SENSOR_READING_DATE, state.lastSensorReadingDate)
      }
    }
    editor.commit()
  }

  private fun readTotals(): Map<String, Int> {
    val rawTotals = preferences.getString(KEY_TOTALS, null) ?: return emptyMap()

    return try {
      val json = JSONObject(rawTotals)
      json.keys().asSequence().associateWith { date -> json.optInt(date, 0).coerceAtLeast(0) }
    } catch (_: Exception) {
      emptyMap()
    }
  }

  companion object {
    private val STORAGE_LOCK = Any()
    private const val PREFERENCES_NAME = "step-tracker"
    private const val KEY_TRACKING_ENABLED = "tracking-enabled"
    private const val KEY_LAST_SENSOR_READING = "last-sensor-reading"
    private const val KEY_LAST_SENSOR_READING_DATE = "last-sensor-reading-date"
    private const val KEY_TOTALS = "daily-totals"
  }
}
