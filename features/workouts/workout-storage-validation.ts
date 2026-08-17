import type { WorkoutState } from '@/types/workout';

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const isOptionalString = (value: unknown) =>
  value === undefined || typeof value === 'string';

const isOptionalBoolean = (value: unknown) =>
  value === undefined || typeof value === 'boolean';

const isOptionalFiniteNumber = (value: unknown) =>
  value === undefined || isFiniteNumber(value);

const isOneOf = <T extends string>(value: unknown, values: readonly T[]): value is T =>
  typeof value === 'string' && values.includes(value as T);

const everyEntity = (
  collection: Record<string, unknown>,
  validate: (id: string, entity: Record<string, unknown>) => boolean
) =>
  Object.entries(collection).every(
    ([id, entity]) => isRecord(entity) && validate(id, entity)
  );

const isValidRestTimer = ({
  exercises,
  sessionId,
  sets,
  value,
}: {
  exercises: Record<string, unknown>;
  sessionId: string;
  sets: Record<string, unknown>;
  value: unknown;
}) => {
  if (value === undefined) {
    return true;
  }

  if (
    !isRecord(value) ||
    typeof value.sourceSetId !== 'string' ||
    typeof value.exerciseId !== 'string'
  ) {
    return false;
  }

  const sourceSet = sets[value.sourceSetId];
  return Boolean(
    isRecord(sourceSet) &&
      sourceSet.workoutSessionId === sessionId &&
      sourceSet.exerciseId === value.exerciseId &&
      value.exerciseId in exercises &&
      typeof value.startedAt === 'string' &&
      typeof value.endsAt === 'string' &&
      isOptionalString(value.handledAt)
  );
};

export const hasStoredRecoveryData = (
  entries: readonly (readonly [string, string | null])[]
) => entries.some(([, raw]) => raw !== null);

export function validateWorkoutState(value: unknown): value is WorkoutState {
  if (!isRecord(value)) {
    return false;
  }

  const recordFields = [
    'exercises',
    'programs',
    'workoutDayTemplates',
    'programExercises',
    'workoutSessions',
    'workoutSets',
    'progressionRules',
  ];

  if (!recordFields.every((field) => isRecord(value[field]))) {
    return false;
  }

  if (
    value.activeWorkoutSessionId !== null &&
    typeof value.activeWorkoutSessionId !== 'string'
  ) {
    return false;
  }

  const sessions = value.workoutSessions as Record<string, unknown>;
  const sets = value.workoutSets as Record<string, unknown>;
  const exercises = value.exercises as Record<string, unknown>;
  const programs = value.programs as Record<string, unknown>;
  const templates = value.workoutDayTemplates as Record<string, unknown>;
  const programExercises = value.programExercises as Record<string, unknown>;
  const progressionRules = value.progressionRules as Record<string, unknown>;
  const exerciseBestSets = value.exerciseBestSets;
  const activeSession =
    typeof value.activeWorkoutSessionId === 'string'
      ? sessions[value.activeWorkoutSessionId]
      : null;

  const exercisesValid = everyEntity(exercises, (id, exercise) => {
    const contributions = exercise.muscleContributions;
    return (
      exercise.id === id &&
      typeof exercise.name === 'string' &&
      isOneOf(exercise.defaultUnit, ['kg', 'lb', 'bodyweight']) &&
      typeof exercise.createdAt === 'string' &&
      typeof exercise.updatedAt === 'string' &&
      (exercise.muscleGroups === undefined || isStringArray(exercise.muscleGroups)) &&
      (contributions === undefined ||
        (Array.isArray(contributions) &&
          contributions.every(
            (contribution) =>
              isRecord(contribution) &&
              typeof contribution.muscleGroup === 'string' &&
              isOneOf(contribution.role, ['primary', 'secondary']) &&
              isFiniteNumber(contribution.coefficient)
          ))) &&
      (exercise.source === undefined ||
        isOneOf(exercise.source, ['built_in', 'custom'])) &&
      (exercise.loadMode === undefined ||
        isOneOf(exercise.loadMode, [
          'external',
          'bodyweight',
          'bodyweight_plus_added',
        ])) &&
      (exercise.trainingGoal === undefined ||
        isOneOf(exercise.trainingGoal, [
          'strength',
          'hypertrophy',
          'power',
          'untracked',
        ])) &&
      (exercise.trackingMode === undefined ||
        isOneOf(exercise.trackingMode, ['reps', 'time'])) &&
      isOptionalString(exercise.notes) &&
      isOptionalString(exercise.archivedAt) &&
      isOptionalBoolean(exercise.isArchived) &&
      isOptionalBoolean(exercise.isHidden)
    );
  });

  const programsValid = everyEntity(programs, (id, program) =>
    Boolean(
      program.id === id &&
        typeof program.name === 'string' &&
        isStringArray(program.dayIds) &&
        typeof program.isActive === 'boolean' &&
        typeof program.createdAt === 'string' &&
        typeof program.updatedAt === 'string' &&
        isOptionalString(program.description) &&
        isOptionalString(program.startDate) &&
        (program.phase === undefined ||
          isOneOf(program.phase, ['hypertrophy', 'strength', 'power', 'deload']))
    )
  );

  const templatesValid = everyEntity(templates, (id, template) =>
    Boolean(
      template.id === id &&
        typeof template.programId === 'string' &&
        template.programId in programs &&
        typeof template.name === 'string' &&
        isFiniteNumber(template.order) &&
        isStringArray(template.exerciseIds) &&
        template.exerciseIds.every((exerciseId) => exerciseId in exercises) &&
        typeof template.createdAt === 'string' &&
        typeof template.updatedAt === 'string' &&
        isOptionalBoolean(template.isArchived) &&
        isOptionalString(template.archivedAt)
    )
  );

  const programExercisesValid = everyEntity(programExercises, (id, programExercise) =>
    Boolean(
      programExercise.id === id &&
        typeof programExercise.workoutDayTemplateId === 'string' &&
        programExercise.workoutDayTemplateId in templates &&
        typeof programExercise.exerciseId === 'string' &&
        programExercise.exerciseId in exercises &&
        isFiniteNumber(programExercise.order) &&
        isFiniteNumber(programExercise.targetSets) &&
        (programExercise.trackingMode === undefined ||
          isOneOf(programExercise.trackingMode, ['reps', 'time'])) &&
        (programExercise.trainingGoal === undefined ||
          isOneOf(programExercise.trainingGoal, [
            'strength',
            'hypertrophy',
            'power',
            'untracked',
          ])) &&
        isOptionalFiniteNumber(programExercise.targetRepMin) &&
        isOptionalFiniteNumber(programExercise.targetRepMax) &&
        isOptionalFiniteNumber(programExercise.targetSecondsMin) &&
        isOptionalFiniteNumber(programExercise.targetSecondsMax) &&
        isOptionalFiniteNumber(programExercise.targetWeight) &&
        isOptionalFiniteNumber(programExercise.restSeconds) &&
        isOptionalString(programExercise.notes) &&
        isOptionalString(programExercise.archivedAt) &&
        isOptionalBoolean(programExercise.isArchived) &&
        (programExercise.progressionRuleId === undefined ||
          (typeof programExercise.progressionRuleId === 'string' &&
            programExercise.progressionRuleId in progressionRules))
    )
  );

  const progressionRulesValid = everyEntity(progressionRules, (id, rule) =>
    Boolean(
      rule.id === id &&
        typeof rule.name === 'string' &&
        rule.type === 'doubleProgression' &&
        isFiniteNumber(rule.repMin) &&
        isFiniteNumber(rule.repMax) &&
        isFiniteNumber(rule.weightIncrement) &&
        isOneOf(rule.unit, ['kg', 'lb'])
    )
  );

  const exerciseBestSetsValid =
    exerciseBestSets === undefined ||
    (isRecord(exerciseBestSets) &&
      Object.entries(exerciseBestSets).every(([exerciseId, record]) => {
        if (!isRecord(record) || !(exerciseId in exercises)) {
          return false;
        }

        const bestSet =
          typeof record.bestSetId === 'string' ? sets[record.bestSetId] : undefined;
        const testedSet =
          typeof record.testedOneRepMaxSetId === 'string'
            ? sets[record.testedOneRepMaxSetId]
            : undefined;

        return Boolean(
          typeof record.bestSetId === 'string' &&
            isRecord(bestSet) &&
            bestSet.exerciseId === exerciseId &&
            (record.testedOneRepMaxSetId === undefined ||
              (isRecord(testedSet) &&
                testedSet.exerciseId === exerciseId &&
                testedSet.reps === 1))
        );
      }));

  return (
    exercisesValid &&
    programsValid &&
    templatesValid &&
    programExercisesValid &&
    progressionRulesValid &&
    exerciseBestSetsValid &&
    everyEntity(sessions, (id, session) =>
      Boolean(
        session.id === id &&
        typeof session.name === 'string' &&
        isOptionalString(session.notes) &&
        typeof session.startedAt === 'string' &&
        Array.isArray(session.setIds) &&
        session.setIds.every((setId) => typeof setId === 'string' && setId in sets) &&
        isOneOf(session.status, ['active', 'completed', 'discarded']) &&
        isOptionalString(session.programId) &&
        isOptionalString(session.workoutDayTemplateId) &&
        isOptionalString(session.endedAt) &&
        isOptionalString(session.lastActivityAt) &&
        isValidRestTimer({ exercises, sessionId: id, sets, value: session.restTimer }) &&
        (session.exerciseIds === undefined ||
          (isStringArray(session.exerciseIds) &&
            session.exerciseIds.every((exerciseId) => exerciseId in exercises))) &&
        (session.pausePeriods === undefined ||
          (Array.isArray(session.pausePeriods) &&
            session.pausePeriods.every(
              (pause) =>
                isRecord(pause) &&
                typeof pause.pausedAt === 'string' &&
                isOptionalString(pause.resumedAt)
            ))) &&
        isOptionalFiniteNumber(session.activeCalories) &&
        (session.calorieSource === undefined ||
          session.calorieSource === 'workout_estimate') &&
        (session.calorieCalculationVersion === undefined ||
          session.calorieCalculationVersion === 1) &&
        isOptionalFiniteNumber(session.contentRevision) &&
        ((session.healthConnectSyncVersion === undefined &&
          session.healthConnectSyncedAt === undefined) ||
          (isFiniteNumber(session.healthConnectSyncVersion) &&
            typeof session.healthConnectSyncedAt === 'string')) &&
        isOptionalBoolean(session.hiddenFromHistory) &&
        isOptionalString(session.hiddenAt)
      )
    ) &&
    everyEntity(sets, (id, set) =>
      Boolean(
        set.id === id &&
        typeof set.workoutSessionId === 'string' &&
        set.workoutSessionId in sessions &&
        typeof set.exerciseId === 'string' &&
        set.exerciseId in exercises &&
        isFiniteNumber(set.setNumber) &&
        isOptionalFiniteNumber(set.reps) &&
        isOptionalFiniteNumber(set.durationSeconds) &&
        isFiniteNumber(set.weight) &&
        isOptionalFiniteNumber(set.bodyweightKg) &&
        isOptionalFiniteNumber(set.addedWeight) &&
        isOneOf(set.unit, ['kg', 'lb', 'bodyweight']) &&
        (set.powerQuality === undefined ||
          isOneOf(set.powerQuality, ['fast', 'good', 'slow', 'failed'])) &&
        typeof set.completedAt === 'string' &&
        isOptionalString(set.programExerciseId) &&
        isOptionalString(set.notes) &&
        isOptionalBoolean(set.excludedFromAnalytics) &&
        isOptionalString(set.excludedAt)
      )
    ) &&
    (value.activeWorkoutSessionId === null ||
      (isRecord(activeSession) && activeSession.status === 'active')) &&
    (value.lastCreatedExerciseId === undefined ||
      value.lastCreatedExerciseId === null ||
      (typeof value.lastCreatedExerciseId === 'string' &&
        value.lastCreatedExerciseId in exercises)) &&
    (value.profile === undefined ||
      (isRecord(value.profile) &&
        isOptionalFiniteNumber(value.profile.bodyweightKg) &&
        (value.profile.bodyweightSource === undefined ||
          isOneOf(value.profile.bodyweightSource, ['manual', 'healthConnect'])) &&
        isOptionalString(value.profile.bodyweightUpdatedAt) &&
        (value.profile.sex === undefined ||
          isOneOf(value.profile.sex, ['male', 'female'])) &&
        isOptionalFiniteNumber(value.profile.dailyStepGoal) &&
        isOptionalFiniteNumber(value.profile.dailyActiveCalorieGoal) &&
        isOptionalString(value.profile.healthConnectWorkoutSyncEnabledAt))) &&
    (value.earnedAchievementIds === undefined ||
      isStringArray(value.earnedAchievementIds)) &&
    isOptionalFiniteNumber(value.exerciseCatalogReviewVersion) &&
    isOptionalFiniteNumber(value.quickWorkoutNamingVersion) &&
    isOptionalFiniteNumber(value.exerciseBestSetCalculationVersion) &&
    (value.dismissedExerciseMergePairs === undefined ||
      isStringArray(value.dismissedExerciseMergePairs)) &&
    (value.pendingHealthConnectWorkoutDeletions === undefined ||
      (isRecord(value.pendingHealthConnectWorkoutDeletions) &&
        Object.values(value.pendingHealthConnectWorkoutDeletions).every(
          (deletedAt) => typeof deletedAt === 'string'
        )))
  );
}
