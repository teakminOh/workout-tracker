import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

const toLocalDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const getDateForLocalDay = (dateKey: string) => {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
};

const millisecondsUntilTomorrow = (now: Date) => {
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(0, 0, 0, 0);
  return Math.max(1, tomorrow.getTime() - now.getTime() + 100);
};

export function useCurrentLocalDay() {
  const [dateKey, setDateKey] = useState(() => toLocalDateKey(new Date()));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    const refreshAndSchedule = () => {
      if (timer) {
        clearTimeout(timer);
      }

      const now = new Date();
      setDateKey(toLocalDateKey(now));
      timer = setTimeout(refreshAndSchedule, millisecondsUntilTomorrow(now));
    };

    refreshAndSchedule();
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        refreshAndSchedule();
      }
    });

    return () => {
      if (timer) {
        clearTimeout(timer);
      }
      subscription.remove();
    };
  }, []);

  return dateKey;
}
