package expo.modules.steptracker

data class StepAccumulatorState(
  val lastSensorReading: Long?,
  val lastSensorReadingDate: String?,
  val totals: Map<String, Int>
)

object StepAccumulator {
  fun applyReading(
    state: StepAccumulatorState,
    sensorReading: Long,
    dateKey: String
  ): StepAccumulatorState {
    val previousReading = state.lastSensorReading
    val delta = if (previousReading != null && sensorReading >= previousReading) {
      (sensorReading - previousReading).coerceAtMost(Int.MAX_VALUE.toLong()).toInt()
    } else {
      0
    }

    val nextTotals = state.totals.toMutableMap()
    if (delta > 0) {
      val deltaDate = state.lastSensorReadingDate ?: dateKey
      nextTotals[deltaDate] = (nextTotals[deltaDate] ?: 0) + delta
    }

    return StepAccumulatorState(
      lastSensorReading = sensorReading,
      lastSensorReadingDate = dateKey,
      totals = nextTotals
    )
  }
}
