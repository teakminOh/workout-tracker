import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { File as ExpoFile, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import {
  exportSensorHistory,
  replaceSensorHistory,
  type SensorStepHistory,
} from '@/modules/step-tracker';
import {
  migrateWorkoutState,
  preImportRecoveryStorageKey,
  replacePersistedWorkoutState,
  savePreImportRecovery,
} from '@/features/workouts/workout-storage';
import { validateWorkoutState } from '@/features/workouts/workout-storage-validation';
import type { WorkoutState } from '@/types/workout';

const BACKUP_SCHEMA_VERSION = 1;
const PRE_IMPORT_SENSOR_RECOVERY_KEY =
  'workout-tracker:sensor-history:pre-import';

type WorkoutBackupPayload = {
  appVersion: string;
  createdAt: string;
  sensorHistory: SensorStepHistory;
  workoutState: WorkoutState;
};

export type WorkoutBackupEnvelope = {
  checksum: string;
  data: WorkoutBackupPayload;
  format: 'workout-tracker-backup';
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
};

export type WorkoutBackupPreview = {
  completedWorkouts: number;
  createdAt: string;
  customExercises: number;
  programs: number;
  sensorStepDays: number;
};

export type ParsedWorkoutBackup = {
  envelope: WorkoutBackupEnvelope;
  preview: WorkoutBackupPreview;
};

export type BackupExportResult = 'download-started' | 'share-sheet-closed';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const validateSensorHistory = (value: unknown): value is SensorStepHistory => {
  if (!isRecord(value)) {
    return false;
  }

  return Object.entries(value).every(([date, steps]) => {
    const parsedDate = new Date(`${date}T00:00:00`);
    return (
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      !Number.isNaN(parsedDate.getTime()) &&
      Number.isInteger(steps) &&
      (steps as number) >= 0
    );
  });
};

const getPayloadChecksum = (payload: WorkoutBackupPayload) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, JSON.stringify(payload));

export async function createWorkoutBackupEnvelope(
  workoutState: WorkoutState,
  sensorHistory: SensorStepHistory,
  createdAt = new Date().toISOString()
): Promise<WorkoutBackupEnvelope> {
  const data: WorkoutBackupPayload = {
    appVersion: Constants.expoConfig?.version ?? 'unknown',
    createdAt,
    sensorHistory,
    workoutState,
  };

  return {
    checksum: await getPayloadChecksum(data),
    data,
    format: 'workout-tracker-backup',
    schemaVersion: BACKUP_SCHEMA_VERSION,
  };
}

export async function parseWorkoutBackup(raw: string): Promise<ParsedWorkoutBackup> {
  const parsed = JSON.parse(raw) as unknown;

  if (
    !isRecord(parsed) ||
    parsed.format !== 'workout-tracker-backup' ||
    parsed.schemaVersion !== BACKUP_SCHEMA_VERSION ||
    typeof parsed.checksum !== 'string' ||
    !isRecord(parsed.data)
  ) {
    throw new Error('This is not a supported Workout Tracker backup.');
  }

  const data = parsed.data;
  if (
    typeof data.appVersion !== 'string' ||
    typeof data.createdAt !== 'string' ||
    Number.isNaN(new Date(data.createdAt).getTime()) ||
    !validateWorkoutState(data.workoutState) ||
    !validateSensorHistory(data.sensorHistory)
  ) {
    throw new Error('The backup contains invalid or incomplete data.');
  }

  const envelope = parsed as WorkoutBackupEnvelope;
  if ((await getPayloadChecksum(envelope.data)) !== envelope.checksum) {
    throw new Error('The backup failed its integrity check and was not restored.');
  }

  const state = envelope.data.workoutState;
  return {
    envelope: {
      ...envelope,
      data: {
        ...envelope.data,
        workoutState: migrateWorkoutState(state),
      },
    },
    preview: {
      completedWorkouts: Object.values(state.workoutSessions).filter(
        (session) => session.status === 'completed'
      ).length,
      createdAt: envelope.data.createdAt,
      customExercises: Object.values(state.exercises).filter(
        (exercise) => exercise.source === 'custom'
      ).length,
      programs: Object.keys(state.programs).length,
      sensorStepDays: Object.keys(envelope.data.sensorHistory).length,
    },
  };
}

const getBackupFilename = (createdAt: string) =>
  `workout-tracker-backup-${createdAt.slice(0, 10)}-${createdAt.slice(11, 19).replaceAll(':', '-')}.json`;

export async function exportWorkoutBackup(workoutState: WorkoutState) {
  const sensorHistory = await exportSensorHistory();
  const envelope = await createWorkoutBackupEnvelope(workoutState, sensorHistory);
  const contents = JSON.stringify(envelope, null, 2);
  const filename = getBackupFilename(envelope.data.createdAt);

  if (Platform.OS === 'web') {
    const blob = new Blob([contents], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
    return 'download-started' satisfies BackupExportResult;
  }

  const file = new ExpoFile(Paths.cache, filename);
  file.create({ overwrite: true });
  file.write(contents);

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('File sharing is unavailable on this device.');
  }

  await Sharing.shareAsync(file.uri, {
    dialogTitle: 'Save Workout Tracker backup',
    mimeType: 'application/json',
    UTI: 'public.json',
  });
  return 'share-sheet-closed' satisfies BackupExportResult;
}

export async function pickWorkoutBackup() {
  const result = await DocumentPicker.getDocumentAsync({
    copyToCacheDirectory: true,
    multiple: false,
    type: 'application/json',
  });

  if (result.canceled) {
    return null;
  }

  const asset = result.assets[0];
  const raw =
    Platform.OS === 'web' && asset.file
      ? await asset.file.text()
      : await new ExpoFile(asset.uri).text();

  return parseWorkoutBackup(raw);
}

const forceImportedActiveWorkoutPaused = (
  workoutState: WorkoutState,
  backupCreatedAt: string
) => {
  const cloned = JSON.parse(JSON.stringify(workoutState)) as WorkoutState;
  const activeSession = cloned.activeWorkoutSessionId
    ? cloned.workoutSessions[cloned.activeWorkoutSessionId]
    : null;

  if (activeSession?.status === 'active') {
    const latestPause = activeSession.pausePeriods?.at(-1);
    if (!latestPause || latestPause.resumedAt) {
      activeSession.pausePeriods ??= [];
      activeSession.pausePeriods.push({ pausedAt: backupCreatedAt });
    }
  }

  return cloned;
};

export async function restoreWorkoutBackup(
  parsedBackup: ParsedWorkoutBackup,
  currentWorkoutState: WorkoutState
) {
  const currentSensorHistory = await exportSensorHistory();
  await savePreImportRecovery(currentWorkoutState);
  await AsyncStorage.setItem(
    PRE_IMPORT_SENSOR_RECOVERY_KEY,
    JSON.stringify(currentSensorHistory)
  );

  const restoredState = forceImportedActiveWorkoutPaused(
    parsedBackup.envelope.data.workoutState,
    parsedBackup.envelope.data.createdAt
  );

  try {
    await replacePersistedWorkoutState(restoredState);
    await replaceSensorHistory(parsedBackup.envelope.data.sensorHistory);
    return restoredState;
  } catch (error) {
    await Promise.allSettled([
      replacePersistedWorkoutState(currentWorkoutState),
      replaceSensorHistory(currentSensorHistory),
    ]);
    throw error;
  }
}

export const backupRecoveryKeys = {
  workout: preImportRecoveryStorageKey,
  sensor: PRE_IMPORT_SENSOR_RECOVERY_KEY,
};
