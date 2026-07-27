package expo.modules.steptracker

object StepTrackerEvents {
  @Volatile
  var isServiceRunning = false

  @Volatile
  var listener: ((String, Int) -> Unit)? = null

  fun emit(date: String, steps: Int) {
    listener?.invoke(date, steps)
  }
}
