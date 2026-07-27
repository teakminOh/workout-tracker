const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const permissions = [
  'android.permission.ACTIVITY_RECOGNITION',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_HEALTH',
  'android.permission.RECEIVE_BOOT_COMPLETED',
];

const serviceName = 'expo.modules.steptracker.StepTrackerService';
const bootReceiverName = 'expo.modules.steptracker.StepTrackerBootReceiver';
const stopReceiverName = 'expo.modules.steptracker.StepTrackerStopReceiver';

function upsertNamedEntry(entries, name, entry) {
  const nextEntries = entries ?? [];
  const index = nextEntries.findIndex((candidate) => candidate?.$?.['android:name'] === name);

  if (index >= 0) {
    nextEntries[index] = entry;
  } else {
    nextEntries.push(entry);
  }

  return nextEntries;
}

function withStepTrackerManifest(config) {
  return withAndroidManifest(config, (manifestConfig) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(
      manifestConfig.modResults
    );

    application.service = upsertNamedEntry(application.service, serviceName, {
      $: {
        'android:name': serviceName,
        'android:enabled': 'true',
        'android:exported': 'false',
        'android:foregroundServiceType': 'health',
        'android:stopWithTask': 'false',
      },
    });

    application.receiver = upsertNamedEntry(application.receiver, bootReceiverName, {
      $: {
        'android:name': bootReceiverName,
        'android:enabled': 'true',
        'android:exported': 'false',
      },
      'intent-filter': [
        {
          action: [{ $: { 'android:name': 'android.intent.action.BOOT_COMPLETED' } }],
        },
      ],
    });

    application.receiver = upsertNamedEntry(application.receiver, stopReceiverName, {
      $: {
        'android:name': stopReceiverName,
        'android:enabled': 'true',
        'android:exported': 'false',
      },
    });

    return manifestConfig;
  });
}

module.exports = function withStepTracker(config) {
  return withStepTrackerManifest(AndroidConfig.Permissions.withPermissions(config, permissions));
};
