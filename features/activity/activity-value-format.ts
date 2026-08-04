export function formatCompactActivityValue(value: number) {
  const normalizedValue = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;

  if (normalizedValue < 1_000) {
    return String(normalizedValue);
  }

  const divisor = normalizedValue >= 1_000_000 ? 1_000_000 : 1_000;
  const suffix = divisor === 1_000_000 ? 'm' : 'k';
  const compactValue = Math.round((normalizedValue / divisor) * 10) / 10;

  return `${compactValue}${suffix}`;
}
