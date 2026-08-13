import type { WorkoutProgram, WorkoutState } from '@/types/workout';

const programTime = (program: WorkoutProgram) => {
  const value = new Date(program.updatedAt || program.createdAt).getTime();
  return Number.isFinite(value) ? value : 0;
};

const newestProgram = (programs: WorkoutProgram[]) =>
  [...programs].sort((a, b) => programTime(b) - programTime(a) || a.id.localeCompare(b.id))[0];

export const setActiveProgram = (state: WorkoutState, programId: string | null) => {
  Object.values(state.programs).forEach((program) => {
    program.isActive = program.id === programId;
  });
};

/** Repairs legacy or conflicting active-program flags without changing program dates. */
export const normalizeActiveProgram = (state: WorkoutState) => {
  const programs = Object.values(state.programs);
  if (programs.length === 0) return null;

  const flagged = programs.filter((program) => program.isActive);
  let selected = flagged.length === 1 ? flagged[0] : undefined;

  if (!selected) {
    const latestProgramSession = Object.values(state.workoutSessions)
      .filter(
        (session) =>
          session.status === 'completed' &&
          session.programId !== undefined &&
          state.programs[session.programId] !== undefined
      )
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())[0];

    selected = latestProgramSession?.programId
      ? state.programs[latestProgramSession.programId]
      : newestProgram(programs);
  }

  setActiveProgram(state, selected?.id ?? null);
  return selected?.id ?? null;
};

export const selectNewestProgramId = (state: WorkoutState) =>
  newestProgram(Object.values(state.programs))?.id ?? null;
