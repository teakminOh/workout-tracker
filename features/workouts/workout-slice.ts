import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import { initialWorkoutState } from '@/features/workouts/seed-data';
import {
  clearExerciseBestSets,
  considerWorkoutSetForExerciseBests,
  deleteExerciseBestSets,
  ensureCurrentExerciseBestSets,
  isWorkoutSetCachedAsBest,
  recalculateExerciseBestSets,
} from '@/features/workouts/workout-best-set';
import {
  createWorkoutRestTimer,
  REST_TIMER_EXTENSION_SECONDS,
} from '@/features/workouts/workout-rest-timer';
import {
  getWorkoutAutoPauseTime,
  isWorkoutPaused,
} from '@/features/workouts/workout-timing';
import {
  createId,
  getProgramExerciseFields,
  getVisibleProgramDays,
  getVisibleProgramExercisesForDay,
  hasLoggedSetsForProgramExercise,
  isSameProgramExerciseInput,
} from '@/features/workouts/workout-domain';
import type {
  AddExerciseToSessionInput,
  AddProgramExerciseInput,
  AddSetInput,
  AddWorkoutDayInput,
  ArchiveProgramExerciseInput,
  ArchiveWorkoutDayInput,
  CreateExerciseInput,
  CreateWorkoutProgramExerciseInput,
  DismissExerciseMergeSuggestionInput,
  DeleteExerciseInput,
  DeleteCompletedWorkoutInput,
  CreateWorkoutProgramInput,
  DeleteSetInput,
  DeleteWorkoutProgramInput,
  ExtendRestTimerInput,
  FinishWorkoutSessionInput,
  MarkRestTimerHandledInput,
  MarkHealthConnectDeletionCompleteInput,
  MergeExerciseInput,
  MarkWorkoutHealthConnectSyncedInput,
  PauseWorkoutSessionInput,
  RemoveExerciseFromSessionInput,
  RepeatWorkoutSessionInput,
  ReplaceCompletedWorkoutInput,
  ResumeWorkoutSessionInput,
  ReorderProgramExercisesInput,
  ReorderWorkoutDaysInput,
  SetExerciseHiddenInput,
  StartWorkoutSessionInput,
  UpdateExerciseInput,
  UpdateProfileInput,
  UpdateProgramExerciseInput,
  UpdateSetInput,
  UpdateWorkoutDayInput,
  UpdateWorkoutProgramInput,
  WorkoutState,
} from '@/types/workout';

type PreparedAddSetInput = AddSetInput & {
  completedAt: string;
  setId: string;
};

const renumberSessionSets = (state: WorkoutState, session: WorkoutState['workoutSessions'][string]) => {
  const setCounts: Record<string, number> = {};

  session.setIds.forEach((setId) => {
    const set = state.workoutSets[setId];

    if (!set) {
      return;
    }

    const setGroupId = set.programExerciseId ?? set.exerciseId;

    setCounts[setGroupId] = (setCounts[setGroupId] ?? 0) + 1;
    set.setNumber = setCounts[setGroupId];
  });
};

const pauseIfWorkoutInactivityExpired = (
  state: WorkoutState,
  session: WorkoutState['workoutSessions'][string],
  attemptedAt: string
) => {
  if (isWorkoutPaused(session)) {
    return true;
  }

  const sessionSets = session.setIds.flatMap((setId) => {
    const completedAt = state.workoutSets[setId]?.completedAt;
    return completedAt ? [{ completedAt }] : [];
  });
  const autoPauseTime = getWorkoutAutoPauseTime(session, sessionSets);
  const attemptedTime = new Date(attemptedAt).getTime();

  if (
    !Number.isFinite(autoPauseTime) ||
    !Number.isFinite(attemptedTime) ||
    attemptedTime < autoPauseTime
  ) {
    return false;
  }

  session.pausePeriods ??= [];
  session.pausePeriods.push({ pausedAt: new Date(autoPauseTime).toISOString() });
  delete session.restTimer;
  return true;
};

const getSessionExerciseIdsInOrder = (
  session: WorkoutState['workoutSessions'][string],
  state: WorkoutState
) => {
  const fromList = (session.exerciseIds ?? []).filter((exerciseId) => state.exercises[exerciseId]);
  const ordered: string[] = [...fromList];
  const seen = new Set(ordered);

  // Fall back to (and union with) exercises that only appear in logged sets,
  // so repeating a program session captures everything that was trained.
  session.setIds.forEach((setId) => {
    const exerciseId = state.workoutSets[setId]?.exerciseId;

    if (exerciseId && state.exercises[exerciseId] && !seen.has(exerciseId)) {
      seen.add(exerciseId);
      ordered.push(exerciseId);
    }
  });

  return ordered;
};

const createProgramExercise = ({
  exerciseInput,
  order,
  state,
  workoutDayTemplateId,
}: {
  exerciseInput: CreateWorkoutProgramExerciseInput;
  now: string;
  order: number;
  state: WorkoutState;
  workoutDayTemplateId: string;
}) => {
  const day = state.workoutDayTemplates[workoutDayTemplateId];
  const exercise = state.exercises[exerciseInput.exerciseId];
  const programExerciseId = createId('program-exercise');

  state.programExercises[programExerciseId] = getProgramExerciseFields({
    exerciseInput,
    id: programExerciseId,
    order,
    trackingMode: exercise?.trackingMode ?? 'reps',
    trainingGoal: exercise?.trainingGoal ?? 'strength',
    workoutDayTemplateId,
  });
  day?.exerciseIds.push(exerciseInput.exerciseId);

  return programExerciseId;
};

const renumberProgramExercises = (
  state: WorkoutState,
  workoutDayTemplateId: string,
  orderedProgramExerciseIds?: string[]
) => {
  const visibleExercises = getVisibleProgramExercisesForDay(state, workoutDayTemplateId);
  const orderedIds = orderedProgramExerciseIds ?? visibleExercises.map((exercise) => exercise.id);

  orderedIds.forEach((programExerciseId, index) => {
    const programExercise = state.programExercises[programExerciseId];

    if (
      programExercise &&
      programExercise.workoutDayTemplateId === workoutDayTemplateId &&
      !programExercise.isArchived
    ) {
      programExercise.order = index + 1;
    }
  });
};

export const workoutSlice = createSlice({
  name: 'workout',
  initialState: initialWorkoutState,
  reducers: {
    hydrateWorkoutState(_state, action: PayloadAction<WorkoutState>) {
      const hydratedState: WorkoutState = {
        ...initialWorkoutState,
        ...action.payload,
        exercises: {
          ...initialWorkoutState.exercises,
          ...action.payload.exercises,
        },
        progressionRules: {
          ...initialWorkoutState.progressionRules,
          ...action.payload.progressionRules,
        },
        activeWorkoutSessionId: action.payload.activeWorkoutSessionId ?? null,
        exerciseBestSets: action.payload.exerciseBestSets,
        exerciseBestSetCalculationVersion:
          action.payload.exerciseBestSetCalculationVersion,
      };
      ensureCurrentExerciseBestSets(hydratedState);
      return hydratedState;
    },
    createWorkoutProgram(state, action: PayloadAction<CreateWorkoutProgramInput>) {
      const now = new Date().toISOString();
      const programId = createId('program');
      const dayIds: string[] = [];

      state.programs[programId] = {
        id: programId,
        name: action.payload.name.trim(),
        dayIds,
        isActive: false,
        startDate: now,
        createdAt: now,
        updatedAt: now,
      };

      action.payload.days.forEach((dayInput, dayIndex) => {
        const dayId = createId('day');
        const exerciseIds: string[] = [];

        dayIds.push(dayId);
        state.workoutDayTemplates[dayId] = {
          id: dayId,
          programId,
          name: dayInput.name.trim() || `Day ${dayIndex + 1}`,
          order: dayIndex + 1,
          exerciseIds,
          createdAt: now,
          updatedAt: now,
        };

        dayInput.exercises.forEach((exerciseInput, exerciseIndex) => {
          createProgramExercise({
            exerciseInput,
            now,
            order: exerciseIndex + 1,
            state,
            workoutDayTemplateId: dayId,
          });
        });
      });
    },
    updateWorkoutProgram(state, action: PayloadAction<UpdateWorkoutProgramInput>) {
      const program = state.programs[action.payload.programId];

      if (!program) {
        return;
      }

      program.name = action.payload.name.trim();
      program.updatedAt = new Date().toISOString();
    },
    deleteWorkoutProgram(state, action: PayloadAction<DeleteWorkoutProgramInput>) {
      const program = state.programs[action.payload.programId];

      if (!program) {
        return;
      }

      // Remove the program template (days + their program exercises) but keep
      // logged history. Completed sessions reference the gone IDs, yet the
      // history/detail selectors read session.name + exercises directly.
      const dayIds = new Set<string>(program.dayIds);

      Object.values(state.workoutDayTemplates).forEach((day) => {
        if (day.programId === program.id) {
          dayIds.add(day.id);
        }
      });

      Object.values(state.programExercises).forEach((programExercise) => {
        if (dayIds.has(programExercise.workoutDayTemplateId)) {
          delete state.programExercises[programExercise.id];
        }
      });

      dayIds.forEach((dayId) => {
        delete state.workoutDayTemplates[dayId];
      });

      delete state.programs[program.id];

      // Discard any in-progress workout that belonged to this program.
      const activeSession = state.activeWorkoutSessionId
        ? state.workoutSessions[state.activeWorkoutSessionId]
        : null;

      if (activeSession && activeSession.programId === program.id) {
        const exerciseIdsToRecalculate = new Set<string>();

        activeSession.setIds.forEach((setId) => {
          const set = state.workoutSets[setId];

          if (set && isWorkoutSetCachedAsBest(state, setId)) {
            exerciseIdsToRecalculate.add(set.exerciseId);
          }
        });
        activeSession.status = 'discarded';
        activeSession.endedAt = new Date().toISOString();
        state.activeWorkoutSessionId = null;
        exerciseIdsToRecalculate.forEach((exerciseId) =>
          recalculateExerciseBestSets(state, exerciseId)
        );
      }
    },
    addWorkoutDay(state, action: PayloadAction<AddWorkoutDayInput>) {
      const program = state.programs[action.payload.programId];

      if (!program) {
        return;
      }

      const now = new Date().toISOString();
      const dayId = createId('day');
      const visibleDays = getVisibleProgramDays(state, program.id);
      const insertAfterIndex =
        action.payload.insertAfterWorkoutDayTemplateId === null ||
        action.payload.insertAfterWorkoutDayTemplateId === undefined
          ? -1
          : visibleDays.findIndex(
              (day) => day.id === action.payload.insertAfterWorkoutDayTemplateId
            );
      const insertIndex = Math.max(0, insertAfterIndex + 1);

      program.dayIds.push(dayId);
      program.updatedAt = now;
      state.workoutDayTemplates[dayId] = {
        id: dayId,
        programId: program.id,
        name: action.payload.name?.trim() || `Day ${visibleDays.length + 1}`,
        order: insertIndex + 1,
        exerciseIds: [],
        createdAt: now,
        updatedAt: now,
      };

      // Splice the new day into position and resequence every visible day's order.
      const orderedDayIds = visibleDays.map((day) => day.id);
      orderedDayIds.splice(insertIndex, 0, dayId);
      orderedDayIds.forEach((id, index) => {
        const day = state.workoutDayTemplates[id];

        if (day) {
          day.order = index + 1;
        }
      });
    },
    updateWorkoutDay(state, action: PayloadAction<UpdateWorkoutDayInput>) {
      const day = state.workoutDayTemplates[action.payload.workoutDayTemplateId];

      if (!day) {
        return;
      }

      const now = new Date().toISOString();
      day.name = action.payload.name.trim();
      day.updatedAt = now;
      state.programs[day.programId].updatedAt = now;
    },
    archiveWorkoutDay(state, action: PayloadAction<ArchiveWorkoutDayInput>) {
      const day = state.workoutDayTemplates[action.payload.workoutDayTemplateId];

      if (!day || day.isArchived) {
        return;
      }

      const now = new Date().toISOString();
      day.isArchived = true;
      day.archivedAt = now;
      day.updatedAt = now;
      state.programs[day.programId].updatedAt = now;

      getVisibleProgramDays(state, day.programId).forEach((programDay, index) => {
        programDay.order = index + 1;
      });
    },
    reorderWorkoutDays(state, action: PayloadAction<ReorderWorkoutDaysInput>) {
      const program = state.programs[action.payload.programId];

      if (!program) {
        return;
      }

      const visibleIds = getVisibleProgramDays(state, program.id).map((day) => day.id);
      const requestedIds = action.payload.workoutDayTemplateIds.filter((dayId) =>
        visibleIds.includes(dayId)
      );

      if (requestedIds.length !== visibleIds.length) {
        return;
      }

      const archivedIds = program.dayIds.filter((dayId) => !requestedIds.includes(dayId));
      program.dayIds = [...requestedIds, ...archivedIds];
      program.updatedAt = new Date().toISOString();
      requestedIds.forEach((dayId, index) => {
        const day = state.workoutDayTemplates[dayId];

        if (day) {
          day.order = index + 1;
        }
      });
    },
    addProgramExercise(state, action: PayloadAction<AddProgramExerciseInput>) {
      const day = state.workoutDayTemplates[action.payload.workoutDayTemplateId];

      if (!day || day.isArchived) {
        return;
      }

      const now = new Date().toISOString();
      const visibleExercises = getVisibleProgramExercisesForDay(state, day.id);
      const insertAfterIndex =
        action.payload.insertAfterProgramExerciseId === null ||
        action.payload.insertAfterProgramExerciseId === undefined
          ? -1
          : visibleExercises.findIndex(
              (exercise) => exercise.id === action.payload.insertAfterProgramExerciseId
            );
      const insertIndex = Math.max(0, insertAfterIndex + 1);
      const programExerciseId = createProgramExercise({
        exerciseInput: action.payload.exercise,
        now,
        order: insertIndex + 1,
        state,
        workoutDayTemplateId: day.id,
      });
      const orderedIds = visibleExercises.map((exercise) => exercise.id);

      orderedIds.splice(insertIndex, 0, programExerciseId);
      renumberProgramExercises(state, day.id, orderedIds);
      day.updatedAt = now;
      state.programs[day.programId].updatedAt = now;
    },
    updateProgramExercise(state, action: PayloadAction<UpdateProgramExerciseInput>) {
      const programExercise = state.programExercises[action.payload.programExerciseId];

      if (!programExercise || programExercise.isArchived) {
        return;
      }

      if (isSameProgramExerciseInput(state, programExercise, action.payload.exercise)) {
        return;
      }

      const now = new Date().toISOString();
      const day = state.workoutDayTemplates[programExercise.workoutDayTemplateId];
      const hasHistory = hasLoggedSetsForProgramExercise(state, programExercise.id);

      if (hasHistory) {
        const visibleExerciseIds = getVisibleProgramExercisesForDay(
          state,
          programExercise.workoutDayTemplateId
        ).map((exercise) => exercise.id);
        const newIndex = Math.max(0, visibleExerciseIds.indexOf(programExercise.id));

        programExercise.isArchived = true;
        programExercise.archivedAt = now;
        const newProgramExerciseId = createProgramExercise({
          exerciseInput: action.payload.exercise,
          now,
          order: programExercise.order,
          state,
          workoutDayTemplateId: programExercise.workoutDayTemplateId,
        });
        const nextOrder = visibleExerciseIds.map((exerciseId) =>
          exerciseId === programExercise.id ? newProgramExerciseId : exerciseId
        );

        if (!nextOrder.includes(newProgramExerciseId)) {
          nextOrder.splice(newIndex, 0, newProgramExerciseId);
        }

        renumberProgramExercises(state, programExercise.workoutDayTemplateId, nextOrder);
      } else {
        const exercise = state.exercises[action.payload.exercise.exerciseId];

        state.programExercises[programExercise.id] = {
          ...getProgramExerciseFields({
            exerciseInput: action.payload.exercise,
            id: programExercise.id,
            order: programExercise.order,
            trackingMode: exercise?.trackingMode ?? 'reps',
            trainingGoal: exercise?.trainingGoal ?? 'strength',
            workoutDayTemplateId: programExercise.workoutDayTemplateId,
          }),
          archivedAt: programExercise.archivedAt,
          isArchived: programExercise.isArchived,
        };
      }

      if (day) {
        day.updatedAt = now;
        state.programs[day.programId].updatedAt = now;
      }
    },
    archiveProgramExercise(state, action: PayloadAction<ArchiveProgramExerciseInput>) {
      const programExercise = state.programExercises[action.payload.programExerciseId];

      if (!programExercise || programExercise.isArchived) {
        return;
      }

      const now = new Date().toISOString();
      const day = state.workoutDayTemplates[programExercise.workoutDayTemplateId];

      programExercise.isArchived = true;
      programExercise.archivedAt = now;
      renumberProgramExercises(state, programExercise.workoutDayTemplateId);

      if (day) {
        day.updatedAt = now;
        state.programs[day.programId].updatedAt = now;
      }
    },
    reorderProgramExercises(state, action: PayloadAction<ReorderProgramExercisesInput>) {
      const visibleExerciseIds = getVisibleProgramExercisesForDay(
        state,
        action.payload.workoutDayTemplateId
      ).map((exercise) => exercise.id);
      const requestedIds = action.payload.programExerciseIds.filter((programExerciseId) =>
        visibleExerciseIds.includes(programExerciseId)
      );

      if (requestedIds.length !== visibleExerciseIds.length) {
        return;
      }

      renumberProgramExercises(state, action.payload.workoutDayTemplateId, requestedIds);
      const day = state.workoutDayTemplates[action.payload.workoutDayTemplateId];

      if (day) {
        const now = new Date().toISOString();

        day.updatedAt = now;
        state.programs[day.programId].updatedAt = now;
      }
    },
    startWorkoutSession(state, action: PayloadAction<StartWorkoutSessionInput>) {
      const currentActiveSession = state.activeWorkoutSessionId
        ? state.workoutSessions[state.activeWorkoutSessionId]
        : null;
      const program = state.programs[action.payload.programId];
      const workoutDayTemplate = state.workoutDayTemplates[action.payload.workoutDayTemplateId];

      if (currentActiveSession?.status === 'active' || !program || !workoutDayTemplate) {
        return;
      }

      const sessionId = createId('session');
      const now = new Date().toISOString();

      state.workoutSessions[sessionId] = {
        id: sessionId,
        programId: program.id,
        workoutDayTemplateId: workoutDayTemplate.id,
        name: workoutDayTemplate.name,
        startedAt: now,
        lastActivityAt: now,
        setIds: [],
        status: 'active',
      };
      state.activeWorkoutSessionId = sessionId;
    },
    startFreestyleWorkoutSession(state) {
      const currentActiveSession = state.activeWorkoutSessionId
        ? state.workoutSessions[state.activeWorkoutSessionId]
        : null;

      if (currentActiveSession?.status === 'active') {
        return;
      }

      const sessionId = createId('session');
      const now = new Date().toISOString();

      state.workoutSessions[sessionId] = {
        id: sessionId,
        name: 'Quick Workout',
        startedAt: now,
        lastActivityAt: now,
        setIds: [],
        exerciseIds: [],
        status: 'active',
      };
      state.activeWorkoutSessionId = sessionId;
    },
    repeatWorkoutSession(state, action: PayloadAction<RepeatWorkoutSessionInput>) {
      const currentActiveSession = state.activeWorkoutSessionId
        ? state.workoutSessions[state.activeWorkoutSessionId]
        : null;
      const source = state.workoutSessions[action.payload.sessionId];

      if (currentActiveSession?.status === 'active' || !source) {
        return;
      }

      const sessionId = createId('session');
      const now = new Date().toISOString();

      state.workoutSessions[sessionId] = {
        id: sessionId,
        name: source.name,
        startedAt: now,
        lastActivityAt: now,
        setIds: [],
        exerciseIds: getSessionExerciseIdsInOrder(source, state),
        status: 'active',
      };
      state.activeWorkoutSessionId = sessionId;
    },
    addExerciseToActiveSession(state, action: PayloadAction<AddExerciseToSessionInput>) {
      const activeSession = state.activeWorkoutSessionId
        ? state.workoutSessions[state.activeWorkoutSessionId]
        : null;

      if (
        !activeSession ||
        pauseIfWorkoutInactivityExpired(state, activeSession, new Date().toISOString()) ||
        !state.exercises[action.payload.exerciseId]
      ) {
        return;
      }

      if (!activeSession.exerciseIds) {
        activeSession.exerciseIds = [];
      }

      if (!activeSession.exerciseIds.includes(action.payload.exerciseId)) {
        activeSession.exerciseIds.push(action.payload.exerciseId);
      }
    },
    removeExerciseFromActiveSession(
      state,
      action: PayloadAction<RemoveExerciseFromSessionInput>
    ) {
      const activeSession = state.activeWorkoutSessionId
        ? state.workoutSessions[state.activeWorkoutSessionId]
        : null;

      if (
        !activeSession ||
        pauseIfWorkoutInactivityExpired(state, activeSession, new Date().toISOString())
      ) {
        return;
      }

      const { exerciseId } = action.payload;

      activeSession.exerciseIds = (activeSession.exerciseIds ?? []).filter(
        (id) => id !== exerciseId
      );

      const removedSetIds = new Set(
        activeSession.setIds.filter((setId) => {
          const set = state.workoutSets[setId];

          return set?.exerciseId === exerciseId && !set.programExerciseId;
        })
      );
      const shouldRecalculateBest = [...removedSetIds].some((setId) =>
        isWorkoutSetCachedAsBest(state, setId)
      );

      removedSetIds.forEach((setId) => {
        delete state.workoutSets[setId];
      });
      activeSession.setIds = activeSession.setIds.filter((setId) => !removedSetIds.has(setId));
      if (
        activeSession.restTimer &&
        removedSetIds.has(activeSession.restTimer.sourceSetId)
      ) {
        delete activeSession.restTimer;
      }
      renumberSessionSets(state, activeSession);
      if (shouldRecalculateBest) {
        recalculateExerciseBestSets(state, exerciseId);
      }
    },
    addSet: {
      prepare(input: AddSetInput) {
        return {
          payload: {
            ...input,
            completedAt: new Date().toISOString(),
            setId: createId('set'),
          },
        };
      },
      reducer(state, action: PayloadAction<PreparedAddSetInput>) {
        const activeSession = state.activeWorkoutSessionId
          ? state.workoutSessions[state.activeWorkoutSessionId]
          : null;
        const exercise = state.exercises[action.payload.exerciseId];
        const { completedAt, setId } = action.payload;

        if (
          !activeSession ||
          pauseIfWorkoutInactivityExpired(state, activeSession, completedAt) ||
          !exercise
        ) {
          return;
        }

        const matchingSetCount = activeSession.setIds.filter((matchingSetId) => {
          const set = state.workoutSets[matchingSetId];

          return action.payload.programExerciseId
            ? set?.programExerciseId === action.payload.programExerciseId
            : set?.exerciseId === action.payload.exerciseId;
        }).length;

        state.workoutSets[setId] = {
          id: setId,
          workoutSessionId: activeSession.id,
          exerciseId: action.payload.exerciseId,
          programExerciseId: action.payload.programExerciseId,
          setNumber: matchingSetCount + 1,
          weight: action.payload.weight,
          bodyweightKg: action.payload.bodyweightKg,
          addedWeight: action.payload.addedWeight,
          unit: exercise.defaultUnit,
          powerQuality: action.payload.powerQuality,
          completedAt,
          notes: action.payload.notes,
        };
        if (action.payload.durationSeconds !== undefined) {
          state.workoutSets[setId].durationSeconds = action.payload.durationSeconds;
        } else {
          state.workoutSets[setId].reps = action.payload.reps;
        }
        activeSession.setIds.push(setId);
        activeSession.lastActivityAt = completedAt;
        activeSession.restTimer = createWorkoutRestTimer(
          state.workoutSets[setId],
          action.payload.programExerciseId
            ? state.programExercises[action.payload.programExerciseId]?.restSeconds
            : undefined
        );
        considerWorkoutSetForExerciseBests(state, setId);
      },
    },
    updateSet(state, action: PayloadAction<UpdateSetInput>) {
      const activeSession = state.activeWorkoutSessionId
        ? state.workoutSessions[state.activeWorkoutSessionId]
        : null;

      if (
        !activeSession ||
        pauseIfWorkoutInactivityExpired(state, activeSession, new Date().toISOString()) ||
        !activeSession.setIds.includes(action.payload.setId)
      ) {
        return;
      }

      const set = state.workoutSets[action.payload.setId];

      if (!set) {
        return;
      }

      const wasCachedAsBest = isWorkoutSetCachedAsBest(state, set.id);

      if (action.payload.durationSeconds !== undefined) {
        set.durationSeconds = action.payload.durationSeconds;
        delete set.reps;
      } else {
        set.reps = action.payload.reps;
        delete set.durationSeconds;
      }
      set.weight = action.payload.weight;
      set.bodyweightKg = action.payload.bodyweightKg;
      set.addedWeight = action.payload.addedWeight;
      set.powerQuality = action.payload.powerQuality;
      if (wasCachedAsBest) {
        recalculateExerciseBestSets(state, set.exerciseId);
      } else {
        considerWorkoutSetForExerciseBests(state, set.id);
      }
    },
    deleteSet(state, action: PayloadAction<DeleteSetInput>) {
      const activeSession = state.activeWorkoutSessionId
        ? state.workoutSessions[state.activeWorkoutSessionId]
        : null;

      if (
        !activeSession ||
        pauseIfWorkoutInactivityExpired(state, activeSession, new Date().toISOString()) ||
        !activeSession.setIds.includes(action.payload.setId)
      ) {
        return;
      }

      const set = state.workoutSets[action.payload.setId];
      if (!set) {
        return;
      }
      const exerciseId = set.exerciseId;
      const wasCachedAsBest = isWorkoutSetCachedAsBest(state, set.id);

      delete state.workoutSets[action.payload.setId];
      activeSession.setIds = activeSession.setIds.filter((setId) => setId !== action.payload.setId);
      if (activeSession.restTimer?.sourceSetId === action.payload.setId) {
        delete activeSession.restTimer;
      }

      renumberSessionSets(state, activeSession);
      if (wasCachedAsBest) {
        recalculateExerciseBestSets(state, exerciseId);
      }
    },
    extendCurrentRestTimer(state, action: PayloadAction<ExtendRestTimerInput>) {
      const activeSession = state.activeWorkoutSessionId
        ? state.workoutSessions[state.activeWorkoutSessionId]
        : null;
      const timer = activeSession?.restTimer;

      if (!activeSession || !timer || isWorkoutPaused(activeSession)) {
        return;
      }

      const extendedAtTime = new Date(action.payload.extendedAt).getTime();
      const currentEndsAtTime = new Date(timer.endsAt).getTime();
      if (!Number.isFinite(extendedAtTime) || !Number.isFinite(currentEndsAtTime)) {
        return;
      }

      timer.endsAt = new Date(
        Math.max(extendedAtTime, currentEndsAtTime) + REST_TIMER_EXTENSION_SECONDS * 1000
      ).toISOString();
      delete timer.handledAt;
    },
    skipCurrentRestTimer(state) {
      const activeSession = state.activeWorkoutSessionId
        ? state.workoutSessions[state.activeWorkoutSessionId]
        : null;

      if (activeSession) {
        delete activeSession.restTimer;
      }
    },
    markCurrentRestTimerHandled(state, action: PayloadAction<MarkRestTimerHandledInput>) {
      const activeSession = state.activeWorkoutSessionId
        ? state.workoutSessions[state.activeWorkoutSessionId]
        : null;
      const timer = activeSession?.restTimer;
      const handledAtTime = new Date(action.payload.handledAt).getTime();
      const endsAtTime = timer ? new Date(timer.endsAt).getTime() : Number.NaN;

      if (
        !timer ||
        !Number.isFinite(handledAtTime) ||
        !Number.isFinite(endsAtTime) ||
        handledAtTime < endsAtTime
      ) {
        return;
      }

      timer.handledAt = action.payload.handledAt;
    },
    clearCurrentWorkout(state) {
      const exerciseIdsToRecalculate = new Set<string>();
      if (state.activeWorkoutSessionId) {
        const activeSession = state.workoutSessions[state.activeWorkoutSessionId];

        if (
          activeSession &&
          !pauseIfWorkoutInactivityExpired(state, activeSession, new Date().toISOString())
        ) {
          activeSession.setIds.forEach((setId) => {
            const set = state.workoutSets[setId];
            if (set && isWorkoutSetCachedAsBest(state, setId)) {
              exerciseIdsToRecalculate.add(set.exerciseId);
            }
          });
          delete activeSession.restTimer;
          activeSession.status = 'discarded';
          activeSession.endedAt = new Date().toISOString();
        } else if (activeSession) {
          return;
        }
      }

      state.activeWorkoutSessionId = null;
      exerciseIdsToRecalculate.forEach((exerciseId) =>
        recalculateExerciseBestSets(state, exerciseId)
      );
    },
    finishCurrentWorkout(state, action: PayloadAction<FinishWorkoutSessionInput>) {
      if (!state.activeWorkoutSessionId) {
        return;
      }

      const activeSession = state.workoutSessions[state.activeWorkoutSessionId];

      if (!activeSession) {
        state.activeWorkoutSessionId = null;
        return;
      }

      if (action.payload.finishAtPause) {
        const latestPause = activeSession.pausePeriods?.at(-1);
        if (
          !latestPause ||
          latestPause.resumedAt ||
          latestPause.pausedAt !== action.payload.endedAt
        ) {
          return;
        }
        // The final open pause begins at the workout's new end, so it has no
        // duration and should not remain on the completed session.
        activeSession.pausePeriods = activeSession.pausePeriods?.slice(0, -1);
      } else if (
        pauseIfWorkoutInactivityExpired(state, activeSession, action.payload.endedAt)
      ) {
        return;
      }

      activeSession.status = 'completed';
      activeSession.contentRevision = 1;
      activeSession.endedAt = action.payload.endedAt;
      delete activeSession.restTimer;
      if (!activeSession.workoutDayTemplateId && action.payload.inferredName?.trim()) {
        activeSession.name = action.payload.inferredName.trim();
      }
      if (
        action.payload.activeCalories !== undefined &&
        Number.isFinite(action.payload.activeCalories)
      ) {
        activeSession.activeCalories = Math.max(0, Math.round(action.payload.activeCalories));
        activeSession.calorieSource = 'workout_estimate';
        activeSession.calorieCalculationVersion = 1;
      }
      state.activeWorkoutSessionId = null;
    },
    pauseCurrentWorkout(state, action: PayloadAction<PauseWorkoutSessionInput>) {
      const activeSession = state.activeWorkoutSessionId
        ? state.workoutSessions[state.activeWorkoutSessionId]
        : null;

      if (!activeSession || activeSession.status !== 'active' || isWorkoutPaused(activeSession)) {
        return;
      }

      const pausedAt = new Date(action.payload.pausedAt).getTime();
      const lastActivityAt = new Date(
        activeSession.lastActivityAt ?? activeSession.startedAt
      ).getTime();

      if (!Number.isFinite(pausedAt) || pausedAt < lastActivityAt) {
        return;
      }

      activeSession.pausePeriods ??= [];
      activeSession.pausePeriods.push({ pausedAt: action.payload.pausedAt });
      delete activeSession.restTimer;
    },
    resumeCurrentWorkout(state, action: PayloadAction<ResumeWorkoutSessionInput>) {
      const activeSession = state.activeWorkoutSessionId
        ? state.workoutSessions[state.activeWorkoutSessionId]
        : null;
      const latestPause = activeSession?.pausePeriods?.at(-1);

      if (!activeSession || !latestPause || latestPause.resumedAt) {
        return;
      }

      const resumedAt = new Date(action.payload.resumedAt).getTime();
      const pausedAt = new Date(latestPause.pausedAt).getTime();

      if (!Number.isFinite(resumedAt) || resumedAt < pausedAt) {
        return;
      }

      latestPause.resumedAt = action.payload.resumedAt;
      activeSession.lastActivityAt = action.payload.resumedAt;
    },
    restoreWorkoutState(_state, action: PayloadAction<WorkoutState>) {
      // Replace the whole slice with a previously captured snapshot. Used to
      // discard in-editor changes back to how the program was when opened.
      const restoredState: WorkoutState = {
        ...action.payload,
        exerciseBestSets: action.payload.exerciseBestSets
          ? { ...action.payload.exerciseBestSets }
          : undefined,
      };
      ensureCurrentExerciseBestSets(restoredState);
      return restoredState;
    },
    createExercise(state, action: PayloadAction<CreateExerciseInput>) {
      const now = new Date().toISOString();
      const exerciseId = createId('exercise');

      const primaryMuscleGroups = action.payload.primaryMuscleGroups ?? action.payload.muscleGroups ?? [];
      const secondaryMuscleGroups = action.payload.secondaryMuscleGroups ?? [];

      state.exercises[exerciseId] = {
        id: exerciseId,
        name: action.payload.name.trim(),
        muscleGroups: [...primaryMuscleGroups, ...secondaryMuscleGroups],
        muscleContributions: [
          ...primaryMuscleGroups.map((muscleGroup) => ({
            muscleGroup,
            role: 'primary' as const,
            coefficient: 1,
          })),
          ...secondaryMuscleGroups.map((muscleGroup) => ({
            muscleGroup,
            role: 'secondary' as const,
            coefficient: 0.5,
          })),
        ],
        source: 'custom',
        loadMode: action.payload.defaultUnit === 'bodyweight' ? 'bodyweight' : 'external',
        defaultUnit: action.payload.defaultUnit,
        trainingGoal: action.payload.trainingGoal,
        trackingMode: action.payload.trackingMode,
        createdAt: now,
        updatedAt: now,
      };
      state.lastCreatedExerciseId = exerciseId;
    },
    updateExercise(state, action: PayloadAction<UpdateExerciseInput>) {
      const exercise = state.exercises[action.payload.exerciseId];

      if (!exercise) {
        return;
      }

      if (exercise.source === 'built_in') {
        return;
      }

      const primaryMuscleGroups = action.payload.primaryMuscleGroups ?? action.payload.muscleGroups ?? [];
      const secondaryMuscleGroups = action.payload.secondaryMuscleGroups ?? [];

      exercise.name = action.payload.name.trim();
      exercise.muscleGroups = [...primaryMuscleGroups, ...secondaryMuscleGroups];
      exercise.muscleContributions = [
        ...primaryMuscleGroups.map((muscleGroup) => ({
          muscleGroup,
          role: 'primary' as const,
          coefficient: 1,
        })),
        ...secondaryMuscleGroups.map((muscleGroup) => ({
          muscleGroup,
          role: 'secondary' as const,
          coefficient: 0.5,
        })),
      ];
      exercise.defaultUnit = action.payload.defaultUnit;
      exercise.trainingGoal = action.payload.trainingGoal;
      exercise.trackingMode = action.payload.trackingMode;
      exercise.updatedAt = new Date().toISOString();
    },
    deleteExercise(state, action: PayloadAction<DeleteExerciseInput>) {
      const { exerciseId } = action.payload;

      if (!state.exercises[exerciseId]) {
        return;
      }

      if (state.exercises[exerciseId].source === 'built_in') {
        state.exercises[exerciseId].isHidden = true;
        return;
      }

      // Permanently purge the exercise from the library, every program that
      // uses it, and all logged history/analytics.
      delete state.exercises[exerciseId];
      deleteExerciseBestSets(state, exerciseId);

      const affectedDayIds = new Set<string>();
      Object.values(state.programExercises).forEach((programExercise) => {
        if (programExercise.exerciseId === exerciseId) {
          affectedDayIds.add(programExercise.workoutDayTemplateId);
          delete state.programExercises[programExercise.id];
        }
      });

      const removedSetIds = new Set<string>();
      Object.values(state.workoutSets).forEach((set) => {
        if (set.exerciseId === exerciseId) {
          removedSetIds.add(set.id);
          delete state.workoutSets[set.id];
        }
      });

      Object.values(state.workoutSessions).forEach((session) => {
        if (session.exerciseIds) {
          session.exerciseIds = session.exerciseIds.filter((id) => id !== exerciseId);
        }

        if (
          session.restTimer?.exerciseId === exerciseId ||
          (session.restTimer && removedSetIds.has(session.restTimer.sourceSetId))
        ) {
          delete session.restTimer;
        }
      });

      if (removedSetIds.size > 0) {
        Object.values(state.workoutSessions).forEach((session) => {
          if (session.setIds.some((setId) => removedSetIds.has(setId))) {
            session.setIds = session.setIds.filter((setId) => !removedSetIds.has(setId));
          }

          // Drop sessions left empty once this exercise's sets are gone, unless
          // they're still an explicit freestyle list of exercises.
          const isEmpty =
            session.setIds.length === 0 && (session.exerciseIds?.length ?? 0) === 0;

          if (isEmpty) {
            if (state.activeWorkoutSessionId === session.id) {
              state.activeWorkoutSessionId = null;
            }

            delete state.workoutSessions[session.id];
          }
        });
      }

      affectedDayIds.forEach((dayId) => {
        const day = state.workoutDayTemplates[dayId];

        if (day) {
          day.exerciseIds = day.exerciseIds.filter((id) => id !== exerciseId);
        }

        renumberProgramExercises(state, dayId);
      });
    },
    setExerciseHidden(state, action: PayloadAction<SetExerciseHiddenInput>) {
      const exercise = state.exercises[action.payload.exerciseId];

      if (exercise?.source === 'built_in') {
        exercise.isHidden = action.payload.isHidden;
      }
    },
    mergeExercise(state, action: PayloadAction<MergeExerciseInput>) {
      const { sourceExerciseId, targetExerciseId } = action.payload;
      const source = state.exercises[sourceExerciseId];
      const target = state.exercises[targetExerciseId];

      if (
        sourceExerciseId === targetExerciseId ||
        source?.source !== 'custom' ||
        target?.source !== 'built_in'
      ) {
        return;
      }

      Object.values(state.workoutSets).forEach((set) => {
        if (set.exerciseId === sourceExerciseId) {
          set.exerciseId = targetExerciseId;
        }
      });

      Object.values(state.programExercises).forEach((programExercise) => {
        if (programExercise.exerciseId === sourceExerciseId) {
          programExercise.exerciseId = targetExerciseId;
        }
      });

      Object.values(state.workoutDayTemplates).forEach((day) => {
        day.exerciseIds = day.exerciseIds.map((exerciseId) =>
          exerciseId === sourceExerciseId ? targetExerciseId : exerciseId
        );
      });

      Object.values(state.workoutSessions).forEach((session) => {
        if (session.restTimer?.exerciseId === sourceExerciseId) {
          session.restTimer.exerciseId = targetExerciseId;
        }

        if (!session.exerciseIds) {
          return;
        }

        session.exerciseIds = [
          ...new Set(
            session.exerciseIds.map((exerciseId) =>
              exerciseId === sourceExerciseId ? targetExerciseId : exerciseId
            )
          ),
        ];
      });

      target.isHidden = false;
      if (state.lastCreatedExerciseId === sourceExerciseId) {
        state.lastCreatedExerciseId = null;
      }
      state.dismissedExerciseMergePairs = (state.dismissedExerciseMergePairs ?? []).filter(
        (pair) => !pair.startsWith(`${sourceExerciseId}:`)
      );
      delete state.exercises[sourceExerciseId];
      deleteExerciseBestSets(state, sourceExerciseId);
      recalculateExerciseBestSets(state, targetExerciseId);
    },
    dismissExerciseMergeSuggestion(
      state,
      action: PayloadAction<DismissExerciseMergeSuggestionInput>
    ) {
      const { sourceExerciseId, targetExerciseId } = action.payload;
      const pair = `${sourceExerciseId}:${targetExerciseId}`;
      state.dismissedExerciseMergePairs ??= [];

      if (!state.dismissedExerciseMergePairs.includes(pair)) {
        state.dismissedExerciseMergePairs.push(pair);
      }
    },
    completeExerciseCatalogReview(state, action: PayloadAction<number>) {
      state.exerciseCatalogReviewVersion = Math.max(
        state.exerciseCatalogReviewVersion ?? 0,
        action.payload
      );
    },
    clearLastCreatedExercise(state) {
      state.lastCreatedExerciseId = null;
    },
    clearWorkoutHistory(state) {
      // Wipe all logged workouts; every analytic is derived from these, so this
      // resets stats too. Programs, exercises, and profile are preserved.
      state.workoutSets = {};
      state.workoutSessions = {};
      state.activeWorkoutSessionId = null;
      clearExerciseBestSets(state);
    },
    replaceCompletedWorkout(state, action: PayloadAction<ReplaceCompletedWorkoutInput>) {
      const input = action.payload;
      const session = state.workoutSessions[input.sessionId];
      const startTime = new Date(input.startedAt).getTime();
      const endTime = new Date(input.endedAt).getTime();
      if (
        !session ||
        session.status !== 'completed' ||
        !input.name.trim() ||
        !Number.isFinite(startTime) ||
        !Number.isFinite(endTime) ||
        endTime <= startTime ||
        input.sets.length === 0 ||
        input.sets.some((set) => {
          const completedAt = new Date(set.completedAt).getTime();
          const hasValidWork =
            (set.reps !== undefined && Number.isFinite(set.reps) && set.reps > 0) ||
            (set.durationSeconds !== undefined && Number.isFinite(set.durationSeconds) && set.durationSeconds > 0);
          return (
            !state.exercises[set.exerciseId] ||
            !hasValidWork ||
            !Number.isFinite(set.weight) ||
            set.weight < 0 ||
            !Number.isFinite(completedAt) ||
            completedAt < startTime ||
            completedAt > endTime
          );
        })
      ) {
        return;
      }

      const oldSetIds = new Set(session.setIds);
      const affectedExerciseIds = new Set<string>();
      session.setIds.forEach((setId) => {
        const set = state.workoutSets[setId];
        if (set) affectedExerciseIds.add(set.exerciseId);
      });

      const usedIds = new Set<string>();
      const nextIds = input.sets.map((setInput) => {
        const canReuse =
          setInput.id && oldSetIds.has(setInput.id) && !usedIds.has(setInput.id);
        const id = canReuse ? setInput.id as string : createId('set');
        usedIds.add(id);
        affectedExerciseIds.add(setInput.exerciseId);
        state.workoutSets[id] = {
          id,
          workoutSessionId: session.id,
          exerciseId: setInput.exerciseId,
          programExerciseId: setInput.programExerciseId,
          setNumber: 0,
          reps: setInput.durationSeconds === undefined ? setInput.reps : undefined,
          durationSeconds: setInput.durationSeconds,
          weight: setInput.weight,
          bodyweightKg: setInput.bodyweightKg,
          addedWeight: setInput.addedWeight,
          unit: setInput.unit,
          powerQuality: setInput.powerQuality,
          completedAt: setInput.completedAt,
          notes: setInput.notes?.trim() || undefined,
          excludedFromAnalytics: setInput.excludedFromAnalytics,
          excludedAt: setInput.excludedAt,
        };
        return id;
      });
      oldSetIds.forEach((id) => {
        if (!usedIds.has(id)) delete state.workoutSets[id];
      });

      session.name = input.name.trim();
      session.notes = input.notes?.trim() || undefined;
      session.startedAt = input.startedAt;
      session.endedAt = input.endedAt;
      session.setIds = nextIds;
      session.exerciseIds = [...new Set(input.sets.map((set) => set.exerciseId))];
      session.pausePeriods = input.pausePeriods;
      if (input.activeCalories !== undefined && Number.isFinite(input.activeCalories)) {
        session.activeCalories = Math.max(0, Math.round(input.activeCalories));
        session.calorieSource = 'workout_estimate';
        session.calorieCalculationVersion = 1;
      } else {
        delete session.activeCalories;
        delete session.calorieSource;
        delete session.calorieCalculationVersion;
      }
      session.contentRevision = (session.contentRevision ?? 1) + 1;
      renumberSessionSets(state, session);
      affectedExerciseIds.forEach((exerciseId) => recalculateExerciseBestSets(state, exerciseId));
    },
    deleteCompletedWorkout(state, action: PayloadAction<DeleteCompletedWorkoutInput>) {
      const session = state.workoutSessions[action.payload.sessionId];
      if (!session || session.status !== 'completed') return;
      const affectedExerciseIds = new Set<string>();
      session.setIds.forEach((setId) => {
        const set = state.workoutSets[setId];
        if (set) affectedExerciseIds.add(set.exerciseId);
        delete state.workoutSets[setId];
      });
      if (
        session.healthConnectSyncVersion !== undefined ||
        state.profile?.healthConnectWorkoutSyncEnabledAt
      ) {
        state.pendingHealthConnectWorkoutDeletions ??= {};
        state.pendingHealthConnectWorkoutDeletions[session.id] = new Date().toISOString();
      }
      delete state.workoutSessions[session.id];
      affectedExerciseIds.forEach((exerciseId) => recalculateExerciseBestSets(state, exerciseId));
    },
    markHealthConnectDeletionComplete(
      state,
      action: PayloadAction<MarkHealthConnectDeletionCompleteInput>
    ) {
      if (state.pendingHealthConnectWorkoutDeletions) {
        delete state.pendingHealthConnectWorkoutDeletions[action.payload.sessionId];
      }
    },
    hideWorkoutFromHistory(state, action: PayloadAction<string>) {
      // Soft-hide from the History list only — the session keeps feeding analytics.
      const session = state.workoutSessions[action.payload];

      if (!session) {
        return;
      }

      session.hiddenFromHistory = true;
      session.hiddenAt = new Date().toISOString();
    },
    unhideWorkoutFromHistory(state, action: PayloadAction<string>) {
      const session = state.workoutSessions[action.payload];

      if (!session) {
        return;
      }

      session.hiddenFromHistory = false;
      session.hiddenAt = undefined;
    },
    hideAllWorkoutsFromHistory(state) {
      // Empties the History list while every workout's analytics stay intact.
      const now = new Date().toISOString();

      Object.values(state.workoutSessions).forEach((session) => {
        if (session.status === 'completed') {
          session.hiddenFromHistory = true;
          session.hiddenAt = now;
        }
      });
    },
    excludeExerciseFromAnalytics(
      state,
      action: PayloadAction<{ sessionId: string; exerciseId: string }>
    ) {
      // Drop a mis-logged exercise (all its sets in this one workout) from analytics.
      const { sessionId, exerciseId } = action.payload;
      const now = new Date().toISOString();
      let shouldRecalculateBest = false;

      Object.values(state.workoutSets).forEach((set) => {
        if (set.workoutSessionId === sessionId && set.exerciseId === exerciseId) {
          shouldRecalculateBest ||= isWorkoutSetCachedAsBest(state, set.id);
          set.excludedFromAnalytics = true;
          set.excludedAt = now;
        }
      });
      if (shouldRecalculateBest) {
        recalculateExerciseBestSets(state, exerciseId);
      }
    },
    restoreExerciseToAnalytics(
      state,
      action: PayloadAction<{ sessionId: string; exerciseId: string }>
    ) {
      const { sessionId, exerciseId } = action.payload;
      let didRestore = false;

      Object.values(state.workoutSets).forEach((set) => {
        if (set.workoutSessionId === sessionId && set.exerciseId === exerciseId) {
          set.excludedFromAnalytics = false;
          set.excludedAt = undefined;
          didRestore = true;
        }
      });
      if (didRestore) {
        recalculateExerciseBestSets(state, exerciseId);
      }
    },
    resetAnalytics(state) {
      // The only destructive action: wipe all logged workouts and derived stats.
      // Programs, day templates, exercises, progression rules, and profile are kept.
      state.workoutSets = {};
      state.workoutSessions = {};
      state.activeWorkoutSessionId = null;
      clearExerciseBestSets(state);
    },
    markWorkoutHealthConnectSynced(
      state,
      action: PayloadAction<MarkWorkoutHealthConnectSyncedInput>
    ) {
      const session = state.workoutSessions[action.payload.sessionId];

      if (!session || session.status !== 'completed') {
        return;
      }

      if ((session.contentRevision ?? 1) !== action.payload.revision) return;
      session.healthConnectSyncVersion = action.payload.revision;
      session.healthConnectSyncedAt = action.payload.syncedAt;
    },
    updateProfile(state, action: PayloadAction<UpdateProfileInput>) {
      const includesBodyweight = action.payload.bodyweightKg !== undefined;
      const nextBodyweightMetadata = includesBodyweight
        ? action.payload.bodyweightSource === 'healthConnect' &&
          action.payload.bodyweightUpdatedAt
          ? {
              bodyweightSource: 'healthConnect' as const,
              bodyweightUpdatedAt: action.payload.bodyweightUpdatedAt,
            }
          : {
              bodyweightSource: 'manual' as const,
              bodyweightUpdatedAt: new Date().toISOString(),
            }
        : {};

      state.profile = {
        ...state.profile,
        ...action.payload,
        ...nextBodyweightMetadata,
      };
    },
  },
});

export const {
  addExerciseToActiveSession,
  addProgramExercise,
  addSet,
  addWorkoutDay,
  archiveProgramExercise,
  archiveWorkoutDay,
  clearCurrentWorkout,
  completeExerciseCatalogReview,
  clearLastCreatedExercise,
  clearWorkoutHistory,
  createExercise,
  createWorkoutProgram,
  deleteExercise,
  deleteCompletedWorkout,
  deleteSet,
  deleteWorkoutProgram,
  dismissExerciseMergeSuggestion,
  extendCurrentRestTimer,
  excludeExerciseFromAnalytics,
  finishCurrentWorkout,
  hideAllWorkoutsFromHistory,
  hideWorkoutFromHistory,
  hydrateWorkoutState,
  markCurrentRestTimerHandled,
  markHealthConnectDeletionComplete,
  markWorkoutHealthConnectSynced,
  mergeExercise,
  removeExerciseFromActiveSession,
  pauseCurrentWorkout,
  repeatWorkoutSession,
  replaceCompletedWorkout,
  resumeCurrentWorkout,
  reorderProgramExercises,
  reorderWorkoutDays,
  resetAnalytics,
  setExerciseHidden,
  skipCurrentRestTimer,
  restoreExerciseToAnalytics,
  restoreWorkoutState,
  startFreestyleWorkoutSession,
  unhideWorkoutFromHistory,
  startWorkoutSession,
  updateExercise,
  updateProfile,
  updateProgramExercise,
  updateSet,
  updateWorkoutDay,
  updateWorkoutProgram,
} =
  workoutSlice.actions;

export default workoutSlice.reducer;
