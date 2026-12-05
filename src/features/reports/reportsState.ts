/**
 * Reports page state that survives a visit to the dedicated Quiz review page (sessionStorage, this tab only).
 * The flag is set when the user comes back from a review, so a fresh visit to Reports starts clean.
 */
export const REPORTS_RESTORE_FLAG = "trainer.reports.restore";
export const REPORTS_STATE_KEY = "trainer.reports.state";
export const REPORTS_QUIZ_TABLE_KEY = "trainer.reports.quizTable";

export const readJson = <T>(key: string): T | null => {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};

export const writeJson = (key: string, value: unknown): void => {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
};

export const shouldRestoreReports = (): boolean => {
  try {
    return sessionStorage.getItem(REPORTS_RESTORE_FLAG) === "1";
  } catch {
    return false;
  }
};

/** Cleared shortly after mount (not immediately) so React strict-mode double effects can both restore. */
export const scheduleRestoreFlagClear = (): void => {
  window.setTimeout(() => {
    try {
      sessionStorage.removeItem(REPORTS_RESTORE_FLAG);
    } catch {
      /* ignore */
    }
  }, 1500);
};
