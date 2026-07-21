import type {
  Exercise,
  ExerciseCategory,
  ExerciseLoadMode,
  MuscleGroup,
  StandardLiftKey,
  TrainingGoal,
  WeightUnit,
} from '@/types/workout';

const catalogTimestamp = '2026-07-21T00:00:00.000Z';

export const EXERCISE_CATALOG_VERSION = 1;

type CatalogExerciseInput = {
  id: string;
  name: string;
  category: ExerciseCategory;
  contributions: [MuscleGroup, number][];
  goal: TrainingGoal;
  unit?: WeightUnit;
  loadMode?: ExerciseLoadMode;
  standardLift?: StandardLiftKey;
};

const defineExercise = ({
  id,
  name,
  category,
  contributions,
  goal,
  unit = 'kg',
  loadMode = unit === 'bodyweight' ? 'bodyweight' : 'external',
  standardLift,
}: CatalogExerciseInput): Exercise => ({
  id,
  name,
  category,
  muscleGroups: contributions.map(([muscleGroup]) => muscleGroup),
  muscleContributions: contributions.map(([muscleGroup, coefficient]) => ({
    muscleGroup,
    coefficient,
    role: coefficient >= 0.75 ? 'primary' : 'secondary',
  })),
  source: 'built_in',
  loadMode,
  defaultUnit: unit,
  trainingGoal: goal,
  trackingMode: 'reps',
  standardLift,
  createdAt: catalogTimestamp,
  updatedAt: catalogTimestamp,
});

const catalog = [
  defineExercise({ id: 'bench-press', name: 'Bench Press', category: 'chest', goal: 'strength', standardLift: 'bench', contributions: [['chest', 1], ['triceps', 0.5], ['front_delts', 0.4]] }),
  defineExercise({ id: 'box-jump', name: 'Box Jump', category: 'legs', goal: 'power', unit: 'bodyweight', contributions: [['quads', 1], ['glutes', 0.75], ['calves', 0.5], ['hamstrings', 0.25]] }),
  defineExercise({ id: 'bulgarian-split-squat', name: 'Bulgarian Split Squat', category: 'legs', goal: 'hypertrophy', contributions: [['quads', 1], ['glutes', 0.75], ['hamstrings', 0.25], ['adductors', 0.25]] }),
  defineExercise({ id: 'calf-raise', name: 'Calf Raise', category: 'legs', goal: 'hypertrophy', contributions: [['calves', 1]] }),
  defineExercise({ id: 'power-clean', name: 'Power Clean', category: 'legs', goal: 'power', contributions: [['glutes', 1], ['quads', 0.75], ['traps', 0.75], ['hamstrings', 0.5], ['calves', 0.25], ['upper_back', 0.25]] }),
  defineExercise({ id: 'deadlift', name: 'Deadlift', category: 'back', goal: 'strength', standardLift: 'deadlift', contributions: [['glutes', 1], ['hamstrings', 0.75], ['lower_back', 0.75], ['forearms', 0.4], ['quads', 0.4], ['traps', 0.3]] }),
  defineExercise({ id: 'explosive-pull-up', name: 'Explosive Pull-up', category: 'back', goal: 'power', unit: 'bodyweight', contributions: [['lats', 1], ['biceps', 0.6], ['upper_back', 0.5], ['forearms', 0.4], ['abs', 0.25]] }),
  defineExercise({ id: 'rope-face-pull', name: 'Rope Face Pull', category: 'shoulders', goal: 'hypertrophy', contributions: [['rear_delts', 1], ['upper_back', 0.75], ['traps', 0.5], ['rotator_cuff', 0.4]] }),
  defineExercise({ id: 'hip-thrust', name: 'Hip Thrust', category: 'legs', goal: 'hypertrophy', contributions: [['glutes', 1], ['hamstrings', 0.35], ['quads', 0.2]] }),
  defineExercise({ id: 'chest-supported-row', name: 'Chest-Supported Row', category: 'back', goal: 'hypertrophy', contributions: [['upper_back', 1], ['lats', 0.75], ['biceps', 0.5], ['rear_delts', 0.4]] }),
  defineExercise({ id: 'incline-dumbbell-press', name: 'Incline Dumbbell Press', category: 'chest', goal: 'hypertrophy', contributions: [['chest', 1], ['front_delts', 0.65], ['triceps', 0.4]] }),
  defineExercise({ id: 'machine-lateral-raise', name: 'Machine Lateral Raise', category: 'shoulders', goal: 'hypertrophy', contributions: [['side_delts', 1], ['traps', 0.25]] }),
  defineExercise({ id: 'leg-curl', name: 'Leg Curl', category: 'legs', goal: 'hypertrophy', contributions: [['hamstrings', 1], ['calves', 0.15]] }),
  defineExercise({ id: 'leg-extension', name: 'Leg Extension', category: 'legs', goal: 'hypertrophy', contributions: [['quads', 1]] }),
  defineExercise({ id: 'shoulder-press', name: 'Overhead Press (OHP)', category: 'shoulders', goal: 'strength', standardLift: 'overhead_press', contributions: [['front_delts', 1], ['side_delts', 0.5], ['triceps', 0.5], ['chest', 0.2]] }),
  defineExercise({ id: 'overhead-triceps-extension', name: 'Overhead Triceps Extension', category: 'arms', goal: 'hypertrophy', contributions: [['triceps', 1]] }),
  defineExercise({ id: 'pec-fly', name: 'Pec Fly', category: 'chest', goal: 'hypertrophy', contributions: [['chest', 1], ['front_delts', 0.2]] }),
  defineExercise({ id: 'plyometric-push-up', name: 'Plyometric Push-up', category: 'chest', goal: 'power', unit: 'bodyweight', contributions: [['chest', 1], ['triceps', 0.6], ['front_delts', 0.4], ['abs', 0.2]] }),
  defineExercise({ id: 'machine-preacher-curl', name: 'Machine Preacher Curl', category: 'arms', goal: 'hypertrophy', contributions: [['biceps', 1], ['forearms', 0.25]] }),
  defineExercise({ id: 'pull-up', name: 'Pull-up / Weighted Pull-up', category: 'back', goal: 'strength', unit: 'bodyweight', loadMode: 'bodyweight_plus_added', contributions: [['lats', 1], ['biceps', 0.6], ['upper_back', 0.4], ['forearms', 0.35], ['abs', 0.2]] }),
  defineExercise({ id: 'reverse-fly', name: 'Reverse Fly', category: 'shoulders', goal: 'hypertrophy', contributions: [['rear_delts', 1], ['upper_back', 0.6], ['traps', 0.3], ['rotator_cuff', 0.25]] }),
  defineExercise({ id: 'curl', name: 'Seated Biceps Curl', category: 'arms', goal: 'hypertrophy', contributions: [['biceps', 1], ['forearms', 0.25]] }),
  defineExercise({ id: 'squat', name: 'Squat', category: 'legs', goal: 'strength', standardLift: 'squat', contributions: [['quads', 1], ['glutes', 0.75], ['adductors', 0.4], ['lower_back', 0.3], ['abs', 0.25], ['hamstrings', 0.2]] }),
  defineExercise({ id: 'triceps-pushdown', name: 'Triceps Pushdown', category: 'arms', goal: 'hypertrophy', contributions: [['triceps', 1]] }),
  defineExercise({ id: 'dip', name: 'Dip / Weighted Dip', category: 'chest', goal: 'strength', unit: 'bodyweight', loadMode: 'bodyweight_plus_added', contributions: [['triceps', 1], ['chest', 0.8], ['front_delts', 0.4]] }),
];

export const PERSONAL_EXERCISE_CATALOG: Record<string, Exercise> = Object.fromEntries(
  catalog.map((exercise) => [exercise.id, exercise])
);

export const PERSONAL_EXERCISE_IDS = new Set(Object.keys(PERSONAL_EXERCISE_CATALOG));

export const PERSONAL_EXERCISE_ALIASES: Record<string, string[]> = {
  'bench-press': ['barbell bench press', 'flat bench', 'benchpress'],
  'box-jump': ['box jumps'],
  'bulgarian-split-squat': ['bulgarian split squats', 'split squat'],
  'calf-raise': ['calf raises'],
  'power-clean': ['power cleans'],
  deadlift: ['conventional deadlift'],
  'explosive-pull-up': ['explosive pullup', 'explosive pullups'],
  'rope-face-pull': ['face pull', 'face pulls', 'face pulls rope'],
  'hip-thrust': ['hip thrusts'],
  'chest-supported-row': ['chest supported rows'],
  'incline-dumbbell-press': ['incline dumbell press', 'incline db press'],
  'machine-lateral-raise': ['lateral raise machine', 'lateral raises machine'],
  'leg-curl': ['leg curls', 'hamstring curl'],
  'leg-extension': ['leg extensions'],
  'shoulder-press': ['ohp', 'overhead press', 'shoulder press'],
  'overhead-triceps-extension': ['overhead tricep extension', 'overhead triceps extensions'],
  'pec-fly': ['pec flies', 'chest fly'],
  'plyometric-push-up': ['plyo pushup', 'plyo pushups', 'plyometric pushups'],
  'machine-preacher-curl': ['preacher curl machine', 'preacher biceps curls machine'],
  'pull-up': ['pullup', 'pullups', 'pull up', 'pull ups', 'weighted pullup', 'weighted pull ups'],
  'reverse-fly': ['reverse flies', 'rear delt fly'],
  curl: ['seated bicep curl', 'seated bicep curls', 'seated dumbbell curl'],
  squat: ['barbell squat', 'back squat'],
  'triceps-pushdown': ['tricep pushdown', 'triceps pushdowns'],
  dip: ['dips', 'weighted dip', 'weighted dips'],
};
