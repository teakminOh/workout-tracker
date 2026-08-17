const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const permissions = [
  'android.permission.ACTIVITY_RECOGNITION',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_HEALTH',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.health.READ_STEPS',
  'android.permission.health.READ_DISTANCE',
  'android.permission.health.READ_EXERCISE',
  'android.permission.health.READ_HEALTH_DATA_HISTORY',
  'android.permission.health.READ_WEIGHT',
  'android.permission.health.WRITE_ACTIVE_CALORIES_BURNED',
  'android.permission.health.WRITE_EXERCISE',
];

const serviceName = 'expo.modules.steptracker.StepTrackerService';
const bootReceiverName = 'expo.modules.steptracker.StepTrackerBootReceiver';
const stopReceiverName = 'expo.modules.steptracker.StepTrackerStopReceiver';
const rationaleActivityName = 'expo.modules.steptracker.HealthConnectRationaleActivity';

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

    application.activity = upsertNamedEntry(application.activity, rationaleActivityName, {
      $: {
        'android:name': rationaleActivityName,
        'android:exported': 'true',
      },
      'intent-filter': [
        {
          action: [
            {
              $: {
                'android:name': 'androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE',
              },
            },
          ],
        },
      ],
    });

    application['activity-alias'] = upsertNamedEntry(
      application['activity-alias'],
      'HealthConnectPermissionUsageActivity',
      {
        $: {
          'android:name': 'HealthConnectPermissionUsageActivity',
          'android:exported': 'true',
          'android:targetActivity': rationaleActivityName,
          'android:permission': 'android.permission.START_VIEW_PERMISSION_USAGE',
        },
        'intent-filter': [
          {
            action: [{ $: { 'android:name': 'android.intent.action.VIEW_PERMISSION_USAGE' } }],
            category: [
              {
                $: {
                  'android:name': 'android.intent.category.HEALTH_PERMISSIONS',
                },
              },
            ],
          },
        ],
      }
    );

    const manifest = manifestConfig.modResults.manifest;
    manifest.queries = manifest.queries ?? [{}];
    const queries = manifest.queries[0];
    queries.package = upsertNamedEntry(
      queries.package,
      'com.google.android.apps.healthdata',
      {
        $: { 'android:name': 'com.google.android.apps.healthdata' },
      }
    );

    return manifestConfig;
  });
}

module.exports = function withStepTracker(config) {
  return withStepTrackerManifest(AndroidConfig.Permissions.withPermissions(config, permissions));
};
