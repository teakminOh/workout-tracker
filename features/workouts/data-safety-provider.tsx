import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppButton } from '@/components/ui/app-button';
import { useAppDialog } from '@/components/ui/app-dialog';
import { BottomSafeAreaView } from '@/components/ui/bottom-safe-area-view';
import { Palette } from '@/constants/theme';
import { useStepTracker } from '@/features/steps/step-tracker-provider';
import { replaceSensorHistory } from '@/modules/step-tracker';
import {
  exportWorkoutBackup,
  pickWorkoutBackup,
  restoreWorkoutBackup,
  type BackupExportResult,
  type ParsedWorkoutBackup,
} from '@/features/workouts/workout-backup';
import { initialWorkoutState } from '@/features/workouts/seed-data';
import {
  enableWorkoutPersistence,
  flushWorkoutStateSave,
  getWorkoutPersistenceStatus,
  loadWorkoutState,
  replacePersistedWorkoutState,
  retryWorkoutStateSave,
  subscribeToWorkoutPersistence,
  type WorkoutPersistenceStatus,
} from '@/features/workouts/workout-storage';
import { hydrateWorkoutState } from '@/features/workouts/workout-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { markWorkoutStoreHydrated } from '@/store';

type DataSafetyContextValue = {
  blockingError: string | null;
  exportBackup: () => Promise<BackupExportResult>;
  persistence: WorkoutPersistenceStatus;
  pickBackup: () => Promise<ParsedWorkoutBackup | null>;
  restoreBackup: (backup: ParsedWorkoutBackup) => Promise<void>;
  retryLoad: () => Promise<boolean>;
  retrySave: () => Promise<void>;
  startFresh: () => Promise<void>;
};

const DataSafetyContext = createContext<DataSafetyContextValue | null>(null);

export function DataSafetyProvider({
  children,
  initialBlockingError = null,
}: PropsWithChildren<{ initialBlockingError?: string | null }>) {
  const dispatch = useAppDispatch();
  const { refresh: refreshSteps } = useStepTracker();
  const workoutState = useAppSelector((state) => state.workout);
  const [blockingError, setBlockingError] = useState(initialBlockingError);
  const [persistence, setPersistence] = useState(getWorkoutPersistenceStatus);

  useEffect(() => {
    return subscribeToWorkoutPersistence(setPersistence);
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        void flushWorkoutStateSave();
      }
    });
    return () => subscription.remove();
  }, []);

  const exportBackup = useCallback(async () => {
    await flushWorkoutStateSave();
    return exportWorkoutBackup(workoutState);
  }, [workoutState]);

  const pickBackup = useCallback(() => pickWorkoutBackup(), []);

  const restoreBackup = useCallback(
    async (backup: ParsedWorkoutBackup) => {
      const restoredState = await restoreWorkoutBackup(backup, workoutState);
      dispatch(hydrateWorkoutState(restoredState));
      await refreshSteps();
      markWorkoutStoreHydrated();
      enableWorkoutPersistence();
      setBlockingError(null);
    },
    [dispatch, refreshSteps, workoutState]
  );

  const retryLoad = useCallback(async () => {
    try {
      const result = await loadWorkoutState();
      if (!result.state) {
        setBlockingError(result.kind === 'corrupt' ? result.message : null);
        if (result.kind === 'fresh') {
          markWorkoutStoreHydrated();
          enableWorkoutPersistence();
        }
        return result.kind === 'fresh';
      }
      dispatch(hydrateWorkoutState(result.state));
      markWorkoutStoreHydrated();
      enableWorkoutPersistence();
      setBlockingError(null);
      return true;
    } catch (error) {
      setBlockingError(
        error instanceof Error ? error.message : 'Local recovery could not be read.'
      );
      return false;
    }
  }, [dispatch]);

  const startFresh = useCallback(async () => {
    await replacePersistedWorkoutState(initialWorkoutState);
    await replaceSensorHistory({});
    dispatch(hydrateWorkoutState(initialWorkoutState));
    await refreshSteps();
    markWorkoutStoreHydrated();
    enableWorkoutPersistence();
    setBlockingError(null);
  }, [dispatch, refreshSteps]);

  const value = useMemo(
    () => ({
      blockingError,
      exportBackup,
      persistence,
      pickBackup,
      restoreBackup,
      retryLoad,
      retrySave: retryWorkoutStateSave,
      startFresh,
    }),
    [
      blockingError,
      exportBackup,
      persistence,
      pickBackup,
      restoreBackup,
      retryLoad,
      startFresh,
    ]
  );

  return <DataSafetyContext.Provider value={value}>{children}</DataSafetyContext.Provider>;
}

export function useDataSafety() {
  const value = useContext(DataSafetyContext);
  if (!value) {
    throw new Error('useDataSafety must be used within DataSafetyProvider.');
  }
  return value;
}

export function DataSafetyGate({ children }: PropsWithChildren) {
  const showDialog = useAppDialog();
  const { blockingError, pickBackup, restoreBackup, retryLoad, startFresh } = useDataSafety();
  const [isWorking, setIsWorking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (!blockingError) {
    return children;
  }

  const handleRestore = async () => {
    setIsWorking(true);
    setMessage(null);
    try {
      const backup = await pickBackup();
      if (!backup) {
        return;
      }
      showDialog({
        title: 'Replace damaged data?',
        message: `Backup from ${new Date(backup.preview.createdAt).toLocaleString()} contains ${backup.preview.completedWorkouts} completed workouts and ${backup.preview.programs} programs.`,
        buttons: [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Restore Backup',
            onPress: () => {
              setIsWorking(true);
              void restoreBackup(backup)
                .catch((error) =>
                  setMessage(error instanceof Error ? error.message : 'Restore failed.')
                )
                .finally(() => setIsWorking(false));
            },
          },
        ],
      });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to read the backup.');
    } finally {
      setIsWorking(false);
    }
  };

  return (
    <BottomSafeAreaView>
      <View className="flex-1 justify-center gap-6 px-5 py-10">
        <View className="gap-2">
          <ThemedText type="title">Your data needs recovery</ThemedText>
          <ThemedText className="opacity-60">{blockingError}</ThemedText>
          <ThemedText className="opacity-60">
            Automatic saving is disabled so the damaged copy cannot be overwritten.
          </ThemedText>
        </View>
        {message ? <ThemedText style={{ color: Palette.danger }}>{message}</ThemedText> : null}
        <AppButton
          title="Restore Backup File"
          disabled={isWorking}
          onPress={() => void handleRestore()}
        />
        <AppButton
          title="Retry Local Recovery"
          variant="secondary"
          disabled={isWorking}
          onPress={() => void retryLoad()}
        />
        <AppButton
          title="Start Fresh"
          variant="danger"
          disabled={isWorking}
          onPress={() =>
            showDialog({
              title: 'Start with empty data?',
              message:
                'Only do this if you have no usable backup. The damaged local data will be replaced.',
              buttons: [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Start Fresh', style: 'destructive', onPress: () => void startFresh() },
              ],
            })
          }
        />
      </View>
    </BottomSafeAreaView>
  );
}

export function PersistenceErrorBanner() {
  const { persistence, retrySave } = useDataSafety();
  const [recoveryNoticeDismissed, setRecoveryNoticeDismissed] = useState(false);

  if (persistence.error) {
    return (
      <View
        className="flex-row items-center gap-3 px-5 py-3"
        style={{ backgroundColor: 'rgba(217, 101, 91, 0.14)' }}>
        <ThemedText className="flex-1 text-[13px]" style={{ color: Palette.danger }}>
          Changes are not saved: {persistence.error}
        </ThemedText>
        <AppButton title="Retry" variant="danger" onPress={() => void retrySave()} />
      </View>
    );
  }

  if (persistence.recoveredFrom && !recoveryNoticeDismissed) {
    return (
      <View className="flex-row items-center gap-3 bg-accent-soft px-5 py-3">
        <ThemedText className="flex-1 text-[13px]" style={{ color: Palette.accent }}>
          Damaged local data was replaced with the latest valid recovery copy.
        </ThemedText>
        <AppButton
          title="OK"
          variant="secondary"
          onPress={() => setRecoveryNoticeDismissed(true)}
        />
      </View>
    );
  }

  return null;
}
