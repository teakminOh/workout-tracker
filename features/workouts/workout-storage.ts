import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

import {
  PERSONAL_EXERCISE_CATALOG,
  PERSONAL_EXERCISE_IDS,
} from '@/features/workouts/exercise-catalog';
import {
  ensureCurrentExerciseBestSets,
  needsExerciseBestSetRebuild,
} from '@/features/workouts/workout-best-set';
import { backfillRecentQuickWorkoutNames } from '@/features/workouts/workout-name';
import { removeRetiredWorkoutStateFields } from '@/features/workouts/workout-storage-migrations';
import {
  hasStoredRecoveryData,
  isRecord,
  validateWorkoutState,
} from '@/features/workouts/workout-storage-validation';
import type { MuscleGroup, WorkoutState } from '@/types/workout';

const legacyWorkoutStorageKey = 'workout-tracker:workout-state:v1';
const primaryWorkoutStorageKey = 'workout-tracker:workout-state:v2';
const recoveryStorageKeys = [0, 1, 2].map(
  (index) => `workout-tracker:workout-state:v2:recovery:${index}`
);
export const preImportRecoveryStorageKey =
  'workout-tracker:workout-state:v2:pre-import';

const STORAGE_SCHEMA_VERSION = 2;
const SAVE_DEBOUNCE_MS = 500;

type StoredWorkoutPayload = {
  savedAt: string;
  schemaVersion: typeof STORAGE_SCHEMA_VERSION;
  workoutState: WorkoutState;
};

export type StoredWorkoutEnvelope = StoredWorkoutPayload & {
  checksum: string;
  format: 'workout-tracker-storage';
};

export type WorkoutStorageLoadResult =
  | { kind: 'fresh'; state: null }
  | { kind: 'loaded'; state: WorkoutState }
  | { kind: 'recovered'; state: WorkoutState; recoveredFrom: string }
  | { kind: 'corrupt'; state: null; message: string };

export type WorkoutPersistenceStatus = {
  error: string | null;
  isSaving: boolean;
  lastSavedAt: string | null;
  recoveredFrom: string | null;
};

const initialPersistenceStatus: WorkoutPersistenceStatus = {
  error: null,
  isSaving: false,
  lastSavedAt: null,
  recoveredFrom: null,
};

let persistenceStatus = initialPersistenceStatus;
const persistenceListeners = new Set<(status: WorkoutPersistenceStatus) => void>();
let persistenceEnabled = false;
let pendingWorkoutState: WorkoutState | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let saveChain: Promise<void> = Promise.resolve();

const setPersistenceStatus = (update: Partial<WorkoutPersistenceStatus>) => {
  persistenceStatus = { ...persistenceStatus, ...update };
  persistenceListeners.forEach((listener) => listener(persistenceStatus));
};

export const getWorkoutPersistenceStatus = () => persistenceStatus;

export const subscribeToWorkoutPersistence = (
  listener: (status: WorkoutPersistenceStatus) => void
) => {
  persistenceListeners.add(listener);
  return () => {
    persistenceListeners.delete(listener);
  };
};

const legacyMuscleGroups: Record<string, MuscleGroup[]> = {
  back: ['lats', 'upper_back'],
  shoulders: ['front_delts', 'side_delts', 'rear_delts'],
  core: ['abs', 'obliques'],
  full_body: ['quads', 'glutes', 'upper_back'],
};

const legacyBuiltInIds = new Set([
  'barbell-row',
  'lateral-raises',
  'leg-press',
  'romanian-deadlift',
]);

const normalizeMuscleGroups = (groups: string[] = []): MuscleGroup[] =>
  [...new Set(groups.flatMap((group) => legacyMuscleGroups[group] ?? [group as MuscleGroup]))];

export function migrateWorkoutState(state: WorkoutState): WorkoutState {
  removeRetiredWorkoutStateFields(state);

  const exercises = state.exercises ?? {};
  const referencedExerciseIds = new Set<string>();

  Object.values(state.programExercises ?? {}).forEach((exercise) =>
    referencedExerciseIds.add(exercise.exerciseId)
  );
  Object.values(state.workoutSets ?? {}).forEach((set) => referencedExerciseIds.add(set.exerciseId));
  Object.values(state.workoutSessions ?? {}).forEach((session) =>
    session.exerciseIds?.forEach((exerciseId) => referencedExerciseIds.add(exerciseId))
  );

  Object.entries(exercises).forEach(([exerciseId, exercise]) => {
    const legacy = exercise as typeof exercise & {
      muscleGroup?: string;
      muscleGroups?: string[];
    };

    if (PERSONAL_EXERCISE_IDS.has(exerciseId)) {
      exercises[exerciseId] = {
        ...legacy,
        ...PERSONAL_EXERCISE_CATALOG[exerciseId],
        isHidden: legacy.isHidden,
      };
      delete (exercises[exerciseId] as typeof legacy).muscleGroup;
      return;
    }

    const normalizedGroups = normalizeMuscleGroups(
      legacy.muscleGroups ?? (legacy.muscleGroup ? [legacy.muscleGroup] : [])
    );
    exercise.muscleGroups = normalizedGroups;
    legacy.muscleContributions ??= normalizedGroups.map((muscleGroup, index) => ({
      muscleGroup,
      role: index === 0 ? 'primary' : 'secondary',
      coefficient: index === 0 ? 1 : 0.5,
    }));
    legacy.source ??= legacyBuiltInIds.has(exerciseId) ? 'built_in' : 'custom';
    legacy.loadMode ??= legacy.defaultUnit === 'bodyweight' ? 'bodyweight' : 'external';
    if (legacyBuiltInIds.has(exerciseId) && !referencedExerciseIds.has(exerciseId)) {
      legacy.isHidden = true;
    }

    delete legacy.muscleGroup;
  });

  Object.entries(PERSONAL_EXERCISE_CATALOG).forEach(([exerciseId, exercise]) => {
    exercises[exerciseId] ??= exercise;
  });

  Object.values(state.workoutSets ?? {}).forEach((set) => {
    if (set.unit === 'bodyweight' && set.bodyweightKg === undefined) {
      set.bodyweightKg = set.weight;
      set.addedWeight = 0;
    }
  });

  if (state.profile?.bodyweightKg && !state.profile.bodyweightUpdatedAt) {
    state.profile.bodyweightSource = 'manual';
    state.profile.bodyweightUpdatedAt = new Date().toISOString();
  }

  state.exerciseCatalogReviewVersion ??= 0;
  state.dismissedExerciseMergePairs ??= [];
  backfillRecentQuickWorkoutNames(state);
  ensureCurrentExerciseBestSets(state);

  return state;
}

const getPayloadChecksum = (payload: StoredWorkoutPayload) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, JSON.stringify(payload));

export async function createStoredWorkoutEnvelope(
  workoutState: WorkoutState,
  savedAt = new Date().toISOString()
): Promise<StoredWorkoutEnvelope> {
  const payload: StoredWorkoutPayload = {
    savedAt,
    schemaVersion: STORAGE_SCHEMA_VERSION,
    workoutState,
  };

  return {
    format: 'workout-tracker-storage',
    ...payload,
    checksum: await getPayloadChecksum(payload),
  };
}

export async function parseStoredWorkoutEnvelope(raw: string) {
  const parsed = JSON.parse(raw) as unknown;

  if (
    !isRecord(parsed) ||
    parsed.format !== 'workout-tracker-storage' ||
    parsed.schemaVersion !== STORAGE_SCHEMA_VERSION ||
    typeof parsed.savedAt !== 'string' ||
    typeof parsed.checksum !== 'string' ||
    !validateWorkoutState(parsed.workoutState)
  ) {
    throw new Error('The saved workout data has an invalid structure.');
  }

  const payload: StoredWorkoutPayload = {
    savedAt: parsed.savedAt,
    schemaVersion: STORAGE_SCHEMA_VERSION,
    workoutState: parsed.workoutState,
  };
  const checksum = await getPayloadChecksum(payload);

  if (checksum !== parsed.checksum) {
    throw new Error('The saved workout data failed its integrity check.');
  }

  const workoutState = JSON.parse(JSON.stringify(parsed.workoutState)) as WorkoutState;
  const didMigrate = needsExerciseBestSetRebuild(workoutState);

  return {
    envelope: parsed as StoredWorkoutEnvelope,
    state: migrateWorkoutState(workoutState),
    didMigrate,
  };
}

const tryReadStoredState = async (key: string) => {
  const raw = await AsyncStorage.getItem(key);
  return raw ? parseStoredWorkoutEnvelope(raw) : null;
};

export async function loadWorkoutState(): Promise<WorkoutStorageLoadResult> {
  const primaryRaw = await AsyncStorage.getItem(primaryWorkoutStorageKey);

  if (primaryRaw) {
    try {
      const stored = await parseStoredWorkoutEnvelope(primaryRaw);
      const envelope = stored.didMigrate
        ? await rotateAndWriteState(stored.state, primaryRaw)
        : stored.envelope;
      setPersistenceStatus({
        error: null,
        lastSavedAt: envelope.savedAt,
        recoveredFrom: null,
      });
      persistenceEnabled = true;
      return { kind: 'loaded', state: stored.state };
    } catch {
      for (const recoveryKey of recoveryStorageKeys) {
        try {
          const recovery = await tryReadStoredState(recoveryKey);
          if (!recovery) {
            continue;
          }

          const envelope = recovery.didMigrate
            ? await createStoredWorkoutEnvelope(recovery.state)
            : recovery.envelope;
          await AsyncStorage.setItem(primaryWorkoutStorageKey, JSON.stringify(envelope));
          setPersistenceStatus({
            error: null,
            lastSavedAt: envelope.savedAt,
            recoveredFrom: recoveryKey,
          });
          persistenceEnabled = true;
          return {
            kind: 'recovered',
            state: recovery.state,
            recoveredFrom: recoveryKey,
          };
        } catch {
          // Try the next recovery slot.
        }
      }

      const legacyRaw = await AsyncStorage.getItem(legacyWorkoutStorageKey);
      if (legacyRaw) {
        try {
          const legacyState = JSON.parse(legacyRaw) as unknown;
          if (!validateWorkoutState(legacyState)) {
            throw new Error('Invalid legacy workout data.');
          }
          const state = migrateWorkoutState(legacyState);
          const envelope = await createStoredWorkoutEnvelope(state);
          await AsyncStorage.setItem(primaryWorkoutStorageKey, JSON.stringify(envelope));
          setPersistenceStatus({
            error: null,
            lastSavedAt: envelope.savedAt,
            recoveredFrom: legacyWorkoutStorageKey,
          });
          persistenceEnabled = true;
          return {
            kind: 'recovered',
            state,
            recoveredFrom: legacyWorkoutStorageKey,
          };
        } catch {
          // Fall through to the blocking corruption result.
        }
      }

      persistenceEnabled = false;
      return {
        kind: 'corrupt',
        state: null,
        message: 'Workout data is damaged and no valid local recovery copy was found.',
      };
    }
  }

  const recoveryEntries = await AsyncStorage.multiGet(recoveryStorageKeys);
  for (const [recoveryKey, rawRecovery] of recoveryEntries) {
    try {
      if (!rawRecovery) {
        continue;
      }
      const recovery = await parseStoredWorkoutEnvelope(rawRecovery);

      const envelope = recovery.didMigrate
        ? await createStoredWorkoutEnvelope(recovery.state)
        : recovery.envelope;
      await AsyncStorage.setItem(primaryWorkoutStorageKey, JSON.stringify(envelope));
      setPersistenceStatus({
        error: null,
        lastSavedAt: envelope.savedAt,
        recoveredFrom: recoveryKey,
      });
      persistenceEnabled = true;
      return {
        kind: 'recovered',
        state: recovery.state,
        recoveredFrom: recoveryKey,
      };
    } catch {
      // Try the next recovery slot before treating this as a fresh install.
    }
  }

  const legacyRaw = await AsyncStorage.getItem(legacyWorkoutStorageKey);
  if (legacyRaw) {
    try {
      const legacyState = JSON.parse(legacyRaw) as unknown;
      if (!validateWorkoutState(legacyState)) {
        throw new Error('Invalid legacy workout data.');
      }
      const state = migrateWorkoutState(legacyState);
      const envelope = await createStoredWorkoutEnvelope(state);
      await AsyncStorage.setItem(primaryWorkoutStorageKey, JSON.stringify(envelope));
      setPersistenceStatus({ error: null, lastSavedAt: envelope.savedAt });
      persistenceEnabled = true;
      return { kind: 'loaded', state };
    } catch {
      persistenceEnabled = false;
      return {
        kind: 'corrupt',
        state: null,
        message: 'Legacy workout data is damaged and could not be migrated.',
      };
    }
  }

  if (hasStoredRecoveryData(recoveryEntries)) {
    persistenceEnabled = false;
    return {
      kind: 'corrupt',
      state: null,
      message: 'Workout recovery data exists but no valid local copy could be read.',
    };
  }

  persistenceEnabled = true;
  return { kind: 'fresh', state: null };
}

const rotateAndWriteState = async (
  workoutState: WorkoutState,
  validatedPrimaryRaw?: string
) => {
  const envelope = await createStoredWorkoutEnvelope(workoutState);
  const [primary, recovery0, recovery1] = await AsyncStorage.multiGet([
    primaryWorkoutStorageKey,
    recoveryStorageKeys[0],
    recoveryStorageKeys[1],
  ]);
  const rotation: [string, string][] = [];

  if (recovery1[1]) {
    rotation.push([recoveryStorageKeys[2], recovery1[1]]);
  }
  if (recovery0[1]) {
    rotation.push([recoveryStorageKeys[1], recovery0[1]]);
  }
  if (primary[1]) {
    if (primary[1] === validatedPrimaryRaw) {
      rotation.push([recoveryStorageKeys[0], primary[1]]);
    } else {
      try {
        await parseStoredWorkoutEnvelope(primary[1]);
        rotation.push([recoveryStorageKeys[0], primary[1]]);
      } catch {
        // Never rotate a corrupt primary over a valid recovery snapshot.
      }
    }
  }

  if (rotation.length > 0) {
    await AsyncStorage.multiSet(rotation);
  }
  await AsyncStorage.setItem(primaryWorkoutStorageKey, JSON.stringify(envelope));
  setPersistenceStatus({
    error: null,
    isSaving: false,
    lastSavedAt: envelope.savedAt,
  });
  return envelope;
};

const drainPendingSave = () => {
  const operation = saveChain.catch(() => undefined).then(async () => {
    while (pendingWorkoutState) {
      const state = pendingWorkoutState;
      pendingWorkoutState = null;
      setPersistenceStatus({ error: null, isSaving: true });
      try {
        await rotateAndWriteState(state);
      } catch (error) {
        pendingWorkoutState = state;
        setPersistenceStatus({
          error: error instanceof Error ? error.message : 'Unable to save workout data.',
          isSaving: false,
        });
        throw error;
      }
    }
  });
  saveChain = operation.catch(() => undefined);
  return operation;
};

export function queueWorkoutStateSave(workoutState: WorkoutState) {
  if (!persistenceEnabled) {
    return;
  }

  pendingWorkoutState = workoutState;
  if (saveTimer) {
    clearTimeout(saveTimer);
  }
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void drainPendingSave();
  }, SAVE_DEBOUNCE_MS);
}

export async function flushWorkoutStateSave() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  await drainPendingSave();
}

export async function retryWorkoutStateSave() {
  if (!pendingWorkoutState) {
    return;
  }
  await drainPendingSave();
}

export async function savePreImportRecovery(workoutState: WorkoutState) {
  const envelope = await createStoredWorkoutEnvelope(workoutState);
  await AsyncStorage.setItem(preImportRecoveryStorageKey, JSON.stringify(envelope));
}

export async function replacePersistedWorkoutState(workoutState: WorkoutState) {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  persistenceEnabled = false;
  pendingWorkoutState = null;

  const operation = saveChain.catch(() => undefined).then(async () => {
    // A save that was already running is complete now. Drop anything queued while
    // waiting so stale Redux state cannot overwrite the explicit replacement.
    pendingWorkoutState = null;
    const envelope = await createStoredWorkoutEnvelope(workoutState);
    await AsyncStorage.setItem(primaryWorkoutStorageKey, JSON.stringify(envelope));
    persistenceEnabled = true;
    setPersistenceStatus({
      error: null,
      isSaving: false,
      lastSavedAt: envelope.savedAt,
    });
  });

  saveChain = operation.catch(() => undefined);
  try {
    await operation;
  } catch (error) {
    setPersistenceStatus({
      error: error instanceof Error ? error.message : 'Unable to replace workout data.',
      isSaving: false,
    });
    throw error;
  }
}

export function enableWorkoutPersistence() {
  persistenceEnabled = true;
}
