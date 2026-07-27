package expo.modules.steptracker

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class StepTrackerStopReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val storage = StepStorage(context)
    storage.setTrackingEnabled(false)
    storage.resetBaseline()
    context.stopService(Intent(context, StepTrackerService::class.java))
  }
}
