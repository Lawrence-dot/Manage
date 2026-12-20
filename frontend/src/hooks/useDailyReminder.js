import { useEffect, useRef } from 'react';

const KEY_WELCOME = 'lmanage.welcomed_at';
const KEY_OVERDUE = 'lmanage.overdue_reminder_at';

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

export function useDailyReminder({ enabled, onWelcome, onDailyReminder }) {
  const welcomeFiredRef = useRef(false);
  const dailyFiredRef = useRef(false);

  useEffect(() => {
    if (!enabled) return;

    // Welcome — fire once ever
    if (!welcomeFiredRef.current) {
      try {
        if (!localStorage.getItem(KEY_WELCOME)) {
          welcomeFiredRef.current = true;
          localStorage.setItem(KEY_WELCOME, new Date().toISOString());
          onWelcome?.();
        } else {
          welcomeFiredRef.current = true;
        }
      } catch {
        // localStorage unavailable — skip
      }
    }

    // Daily reminder — fire once per calendar day
    if (!dailyFiredRef.current) {
      try {
        const last = localStorage.getItem(KEY_OVERDUE);
        const today = todayKey();
        if (last !== today) {
          dailyFiredRef.current = true;
          localStorage.setItem(KEY_OVERDUE, today);
          onDailyReminder?.();
        } else {
          dailyFiredRef.current = true;
        }
      } catch {
        // skip
      }
    }
  }, [enabled, onWelcome, onDailyReminder]);
}
