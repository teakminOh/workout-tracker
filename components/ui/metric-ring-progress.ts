export function getMetricRingProgress(progress: number) {
  const safeProgress = Number.isFinite(progress) ? Math.max(0, progress) : 0;

  return {
    visualProgress: Math.min(1, safeProgress),
    percentage: Math.round(safeProgress * 100),
  };
}
