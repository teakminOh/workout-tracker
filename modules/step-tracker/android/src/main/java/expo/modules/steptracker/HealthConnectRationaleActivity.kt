package expo.modules.steptracker

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle

class HealthConnectRationaleActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    startActivity(
      Intent(Intent.ACTION_VIEW, Uri.parse("workouttracker://health-connect-rationale")).apply {
        setPackage(packageName)
        addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      }
    )
    finish()
  }
}
