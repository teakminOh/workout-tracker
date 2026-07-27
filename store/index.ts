import { configureStore } from '@reduxjs/toolkit';

import workoutReducer, { hydrateWorkoutState } from '@/features/workouts/workout-slice';
import {
  loadWorkoutState,
  queueWorkoutStateSave,
} from '@/features/workouts/workout-storage';

export const store = configureStore({
  reducer: {
    workout: workoutReducer,
  },
});

let hasHydratedWorkoutState = false;

export function markWorkoutStoreHydrated() {
  hasHydratedWorkoutState = true;
}

export async function hydrateWorkoutStore() {
  const result = await loadWorkoutState();

  if (result.state) {
    store.dispatch(hydrateWorkoutState(result.state));
  }

  hasHydratedWorkoutState = result.kind !== 'corrupt';
  return result;
}

store.subscribe(() => {
  if (!hasHydratedWorkoutState) {
    return;
  }

  queueWorkoutStateSave(store.getState().workout);
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
export type AppStore = typeof store;
