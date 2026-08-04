import type { DailyStepTotal } from '@/modules/step-tracker';

function toLocalDateKey(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function fillDailyStepRange(
  startDate: string,
  endDate: string,
  records: DailyStepTotal[]
) {
  const totals = new Map(records.map((day) => [day.date, day.steps]));
  const result: DailyStepTotal[] = [];
  const cursor = new Date(`${startDate}T12:00:00`);
  const end = new Date(`${endDate}T12:00:00`);

  while (cursor <= end) {
    const date = toLocalDateKey(cursor);
    result.push({ date, steps: Math.max(0, totals.get(date) ?? 0) });
    cursor.setDate(cursor.getDate() + 1);
  }

  return result;
}
