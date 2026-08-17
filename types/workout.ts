export type ExerciseCategory =
  | 'chest'
  | 'back'
  | 'legs'
  | 'shoulders'
  | 'arms'
  | 'core'
  | 'other';

export type WeightUnit = 'kg' | 'lb' | 'bodyweight';

export type TrainingGoal = 'strength' | 'hypertrophy' | 'power' | 'untracked';

export type ExerciseTrackingMode = 'reps' | 'time';

export type MuscleGroup =
  | 'chest'
  | 'lats'
  | 'upper_back'
  | 'traps'
  | 'front_delts'
  | 'side_delts'
  | 'rear_delts'
  | 'rotator_cuff'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'adductors'
  | 'hip_flexors'
  | 'abs'
  | 'obliques'
  | 'lower_back';

export type MuscleContributionRole = 'primary' | 'secondary';

export type MuscleContribution = {
  muscleGroup: MuscleGroup;
  role: MuscleContributionRole;
  /** Estimated set-equivalent contribution from 0 to 1. */
  coefficient: number;
};

export type ExerciseSource = 'built_in' | 'custom';
export type ExerciseLoadMode = 'external' | 'bodyweight' | 'bodyweight_plus_added';

export type PowerQuality = 'fast' | 'good' | 'slow' | 'failed';

export type ProgramPhase = 'hypertrophy' | 'strength' | 'power' | 'deload';

/** Big barbell lifts that map to population strength standards. */
export type StandardLiftKey =
  | 'bench'
  | 'squat'
  | 'deadlift'
  | 'overhead_press'
  | 'barbell_row';

export type BiologicalSex = 'male' | 'female';

export type UserProfile = {
  bodyweightKg?: number;
  bodyweightSource?: 'manual' | 'healthConnect';
  bodyweightUpdatedAt?: string;
  sex?: BiologicalSex;
  dailyStepGoal?: number;
  dailyActiveCalorieGoal?: number;
  healthConnectWorkoutSyncEnabledAt?: string;
};

export type Exercise = {
  id: string;
  name: string;
  category?: ExerciseCategory;
  muscleGroups?: MuscleGroup[];
  muscleContributions?: MuscleContribution[];
  source?: ExerciseSource;
  loadMode?: ExerciseLoadMode;
  defaultUnit: WeightUnit;
  /** Analytics category — what the Stats screen tracks for this exercise. */
  trainingGoal?: TrainingGoal;
  /** Whether the exercise is logged in reps or time. */
  trackingMode?: ExerciseTrackingMode;
  /** Links a big barbell lift to the strength-standards table for level scoring. */
  standardLift?: StandardLiftKey;
  notes?: string;
  isArchived?: boolean;
  archivedAt?: string;
  isHidden?: boolean;
  createdAt: string;
  updatedAt: string;
};

export type WorkoutProgram = {
  id: string;
  name: string;
  description?: string;
  dayIds: string[];
  isActive: boolean;
  phase?: ProgramPhase;
  startDate?: string;
  createdAt: string;
  updatedAt: string;
};

export type WorkoutDayTemplate = {
  id: string;
  programId: string;
  name: string;
  order: number;
  exerciseIds: string[];
  isArchived?: boolean;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
};

export type ProgramExercise = {
  id: string;
  workoutDayTemplateId: string;
  exerciseId: string;
  order: number;
  targetSets: number;
  trackingMode?: ExerciseTrackingMode;
  targetRepMin?: number;
  targetRepMax?: number;
  targetSecondsMin?: number;
  targetSecondsMax?: number;
  trainingGoal?: TrainingGoal;
  targetWeight?: number;
  restSeconds?: number;
  progressionRuleId?: string;
  notes?: string;
  isArchived?: boolean;
  archivedAt?: string;
};

export type WorkoutSessionStatus = 'active' | 'completed' | 'discarded';

export type WorkoutPausePeriod = {
  pausedAt: string;
  resumedAt?: string;
};

export type WorkoutRestTimer = {
  /** Set that started this recovery window. */
  sourceSetId: string;
  exerciseId: string;
  startedAt: string;
  endsAt: string;
  /** Prevents foreground completion feedback from replaying after navigation or hydration. */
  handledAt?: string;
};

export type WorkoutSession = {
  id: string;
  programId?: string;
  workoutDayTemplateId?: string;
  name: string;
  notes?: string;
  startedAt: string;
  endedAt?: string;
  setIds: string[];
  /** Ordered ad-hoc exercise list for a freestyle (program-less) session. */
  exerciseIds?: string[];
  status: WorkoutSessionStatus;
  /** Start of the current inactivity window; reset by a logged set or resume. */
  lastActivityAt?: string;
  /** Recovery countdown started by the most recently logged set. */
  restTimer?: WorkoutRestTimer;
  /** Persisted pause spans; a missing `resumedAt` means the workout is paused. */
  pausePeriods?: WorkoutPausePeriod[];
  /** Final active-calorie snapshot for workouts completed after estimator launch. */
  activeCalories?: number;
  calorieSource?: 'workout_estimate';
  calorieCalculationVersion?: 1;
  /** Local content revision; increments whenever a completed workout is corrected. */
  contentRevision?: number;
  /** Content revision successfully written to Health Connect with stable client record IDs. */
  healthConnectSyncVersion?: number;
  healthConnectSyncedAt?: string;
  /** Hidden from the History list while still counting in analytics. */
  hiddenFromHistory?: boolean;
  hiddenAt?: string;
};

export type WorkoutSet = {
  id: string;
  workoutSessionId: string;
  exerciseId: string;
  programExerciseId?: string;
  setNumber: number;
  reps?: number;
  durationSeconds?: number;
  weight: number;
  /** Bodyweight snapshot and optional external load for adaptive bodyweight exercises. */
  bodyweightKg?: number;
  addedWeight?: number;
  unit: WeightUnit;
  powerQuality?: PowerQuality;
  completedAt: string;
  notes?: string;
  /** Excluded from analytics (a mis-logged exercise in this workout). */
  excludedFromAnalytics?: boolean;
  excludedAt?: string;
};

export type ExerciseBestSetRecord = {
  /** Logged set with the highest all-time estimated one-rep max. */
  bestSetId: string;
  /** Heaviest logged one-rep set, when one exists. */
  testedOneRepMaxSetId?: string;
};

export type ProgressionRule = {
  id: string;
  name: string;
  type: 'doubleProgression';
  repMin: number;
  repMax: number;
  weightIncrement: number;
  unit: 'kg' | 'lb';
};

export type WorkoutState = {
  exercises: Record<string, Exercise>;
  programs: Record<string, WorkoutProgram>;
  workoutDayTemplates: Record<string, WorkoutDayTemplate>;
  programExercises: Record<string, ProgramExercise>;
  workoutSessions: Record<string, WorkoutSession>;
  workoutSets: Record<string, WorkoutSet>;
  /** Materialized all-time bests so workout logging does not rescan history. */
  exerciseBestSets?: Record<string, ExerciseBestSetRecord>;
  /** Rebuild trigger when best-set scoring rules change. */
  exerciseBestSetCalculationVersion?: number;
  progressionRules: Record<string, ProgressionRule>;
  activeWorkoutSessionId: string | null;
  /** Set after creating a library exercise so the picker can auto-select it. */
  lastCreatedExerciseId?: string | null;
  /** Bodyweight + sex, used for strength-level scoring. */
  profile?: UserProfile;
  /** Achievements that have ever been earned — kept sticky across data deletion. */
  earnedAchievementIds?: string[];
  /** Last built-in catalog version whose duplicate suggestions were fully reviewed. */
  exerciseCatalogReviewVersion?: number;
  /** One-time version for assigning inferred names to recent legacy Quick Workouts. */
  quickWorkoutNamingVersion?: number;
  /** Custom/built-in pairs the user explicitly chose to keep separate. */
  dismissedExerciseMergePairs?: string[];
  /** Deleted app-owned sessions that still need removing from Health Connect. */
  pendingHealthConnectWorkoutDeletions?: Record<string, string>;
};

export type CompletedWorkoutSetInput = {
  id?: string;
  exerciseId: string;
  programExerciseId?: string;
  reps?: number;
  durationSeconds?: number;
  weight: number;
  bodyweightKg?: number;
  addedWeight?: number;
  unit: WeightUnit;
  powerQuality?: PowerQuality;
  completedAt: string;
  notes?: string;
  excludedFromAnalytics?: boolean;
  excludedAt?: string;
};

export type ReplaceCompletedWorkoutInput = {
  sessionId: string;
  name: string;
  notes?: string;
  startedAt: string;
  endedAt: string;
  activeCalories?: number;
  pausePeriods?: WorkoutPausePeriod[];
  sets: CompletedWorkoutSetInput[];
};

export type DeleteCompletedWorkoutInput = { sessionId: string };

export type MarkHealthConnectDeletionCompleteInput = { sessionId: string };

export type UpdateProfileInput = UserProfile;

export type MarkWorkoutHealthConnectSyncedInput = {
  sessionId: string;
  syncedAt: string;
  revision: number;
};

export type CreateExerciseInput = {
  name: string;
  muscleGroups?: MuscleGroup[];
  primaryMuscleGroups?: MuscleGroup[];
  secondaryMuscleGroups?: MuscleGroup[];
  defaultUnit: WeightUnit;
  trainingGoal: TrainingGoal;
  trackingMode: ExerciseTrackingMode;
};

export type UpdateExerciseInput = CreateExerciseInput & {
  exerciseId: string;
};

export type DeleteExerciseInput = {
  exerciseId: string;
};

export type SetExerciseHiddenInput = {
  exerciseId: string;
  isHidden: boolean;
};

export type MergeExerciseInput = {
  sourceExerciseId: string;
  targetExerciseId: string;
};

export type DismissExerciseMergeSuggestionInput = MergeExerciseInput;

export type StartWorkoutSessionInput = {
  programId: string;
  workoutDayTemplateId: string;
};

export type AddExerciseToSessionInput = {
  exerciseId: string;
};

export type RemoveExerciseFromSessionInput = {
  exerciseId: string;
};

export type RepeatWorkoutSessionInput = {
  sessionId: string;
};

export type FinishWorkoutSessionInput = {
  activeCalories?: number;
  endedAt: string;
  inferredName?: string;
};

export type PauseWorkoutSessionInput = {
  pausedAt: string;
};

export type ResumeWorkoutSessionInput = {
  resumedAt: string;
};

export type ExtendRestTimerInput = {
  extendedAt: string;
};

export type MarkRestTimerHandledInput = {
  handledAt: string;
};

export type CreateWorkoutProgramExerciseInput = {
  /** References an existing library exercise (goal/unit/mode come from it). */
  exerciseId: string;
  targetSets: number;
  targetRepMin?: number;
  targetRepMax?: number;
  targetSecondsMin?: number;
  targetSecondsMax?: number;
  targetWeight?: number;
  restSeconds: number;
};

export type CreateWorkoutProgramDayInput = {
  name: string;
  exercises: CreateWorkoutProgramExerciseInput[];
};

export type CreateWorkoutProgramInput = {
  name: string;
  days: CreateWorkoutProgramDayInput[];
};

export type UpdateWorkoutProgramInput = {
  programId: string;
  name: string;
};

export type DeleteWorkoutProgramInput = {
  programId: string;
};

export type AddWorkoutDayInput = {
  programId: string;
  name?: string;
  insertAfterWorkoutDayTemplateId?: string | null;
};

export type UpdateWorkoutDayInput = {
  workoutDayTemplateId: string;
  name: string;
};

export type ArchiveWorkoutDayInput = {
  workoutDayTemplateId: string;
};

export type ReorderWorkoutDaysInput = {
  programId: string;
  workoutDayTemplateIds: string[];
};

export type AddProgramExerciseInput = {
  workoutDayTemplateId: string;
  insertAfterProgramExerciseId?: string | null;
  exercise: CreateWorkoutProgramExerciseInput;
};

export type UpdateProgramExerciseInput = {
  programExerciseId: string;
  exercise: CreateWorkoutProgramExerciseInput;
};

export type ArchiveProgramExerciseInput = {
  programExerciseId: string;
};

export type ReorderProgramExercisesInput = {
  workoutDayTemplateId: string;
  programExerciseIds: string[];
};

export type AddSetInput = {
  exerciseId: string;
  programExerciseId?: string;
  reps?: number;
  durationSeconds?: number;
  weight: number;
  bodyweightKg?: number;
  addedWeight?: number;
  powerQuality?: PowerQuality;
  notes?: string;
};

export type UpdateSetInput = {
  setId: string;
  reps?: number;
  durationSeconds?: number;
  weight: number;
  bodyweightKg?: number;
  addedWeight?: number;
  powerQuality?: PowerQuality;
};

export type DeleteSetInput = {
  setId: string;
};
