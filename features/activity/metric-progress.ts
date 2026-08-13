export const clampMetricProgress = (progress: number | null) =>
  progress === null || !Number.isFinite(progress) ? null : Math.min(1, Math.max(0, progress));
