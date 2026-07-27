package expo.modules.steptracker

import org.junit.Assert.assertEquals
import org.junit.Test

class StepAccumulatorTest {
  @Test
  fun firstReadingEstablishesBaseline() {
    val result = StepAccumulator.applyReading(emptyState(), 1_000, "2026-07-27")

    assertEquals(1_000, result.lastSensorReading)
    assertEquals(0, result.totals["2026-07-27"] ?: 0)
  }

  @Test
  fun laterReadingAddsOnlyDelta() {
    val state = StepAccumulatorState(1_000, "2026-07-27", mapOf("2026-07-27" to 50))
    val result = StepAccumulator.applyReading(state, 1_125, "2026-07-27")

    assertEquals(175, result.totals["2026-07-27"])
  }

  @Test
  fun lowerReadingAfterRebootResetsBaselineWithoutAddingSteps() {
    val state = StepAccumulatorState(8_000, "2026-07-27", mapOf("2026-07-27" to 400))
    val result = StepAccumulator.applyReading(state, 25, "2026-07-27")

    assertEquals(25, result.lastSensorReading)
    assertEquals(400, result.totals["2026-07-27"])
  }

  @Test
  fun firstReadingOnNewDayAssignsDeltaToPreviousReadingDate() {
    val state = StepAccumulatorState(2_000, "2026-07-27", mapOf("2026-07-27" to 500))
    val result = StepAccumulator.applyReading(state, 2_010, "2026-07-28")

    assertEquals(510, result.totals["2026-07-27"])
    assertEquals(0, result.totals["2026-07-28"] ?: 0)
    assertEquals("2026-07-28", result.lastSensorReadingDate)
  }

  @Test
  fun clearedBaselineDoesNotBackfillDisabledSteps() {
    val result = StepAccumulator.applyReading(emptyState(), 9_000, "2026-07-27")

    assertEquals(0, result.totals["2026-07-27"] ?: 0)
  }

  private fun emptyState() = StepAccumulatorState(null, null, emptyMap())
}
