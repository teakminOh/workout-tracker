import type { DailyStepTotal } from '@/modules/step-tracker';

export const PREVIEW_BODYWEIGHT_KG = 75;
export const PREVIEW_HISTORY_DAYS = 90;

export function shouldUseExpoGoActivityPreview({
  isDevelopment,
  executionEnvironment,
}: {
  isDevelopment: boolean;
  executionEnvironment: string;
}) {
  return isDevelopment && executionEnvironment === 'storeClient';
}

function dateFromKey(key: string) {
  return new Date(`${key}T12:00:00`);
}

function toLocalDateKey(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getExpoGoPreviewStepHistory(startDate: string, endDate: string): DailyStepTotal[] {
  const start = dateFromKey(startDate);
  const end = dateFromKey(endDate);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start > end) return [];

  const days: DailyStepTotal[] = [];
  for (const date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
    const dayNumber = Math.floor(date.getTime() / 86_400_000);
    const weekdayAdjustment = date.getDay() === 0 || date.getDay() === 6 ? -900 : 650;
    const variation = ((dayNumber * 1543) % 4200) - 1400;
    days.push({ date: toLocalDateKey(date), steps: Math.max(2_400, 7_600 + weekdayAdjustment + variation) });
  }
  return days;
}

export function getExpoGoPreviewStartDate(endDate: string, dayCount = PREVIEW_HISTORY_DAYS) {
  const start = dateFromKey(endDate);
  start.setDate(start.getDate() - Math.max(0, dayCount - 1));
  return toLocalDateKey(start);
}
