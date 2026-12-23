/** full: dots, then letters. name: letters only. none: the finished name at once. */
export type OpeningMode = 'full' | 'name' | 'none';

const KEY = 'intro-seen';

export function openingMode(c: {
  reduced: boolean;
  skipped: boolean;
  hash: string;
  /** The heading is on screen (a restored scroll position may have left it above). */
  nameVisible: boolean;
  seen: boolean;
}): OpeningMode {
  if (c.reduced || c.skipped || c.hash.length > 1 || !c.nameVisible) return 'none';
  return c.seen ? 'name' : 'full';
}

/** The intro plays once per browser session. Blocked storage just means it plays each time. */
export function introSeen(): boolean {
  try {
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function markIntroSeen(): void {
  try {
    sessionStorage.setItem(KEY, '1');
  } catch {
    /* storage blocked */
  }
}

/** Play the whole intro again on the next load. */
export function forgetIntro(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* storage blocked: it plays each time anyway */
  }
}
