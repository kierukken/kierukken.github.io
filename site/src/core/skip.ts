let skipped = false;
let subscribers = new Set<() => void>();

/** Subscribe to skip. Runs immediately if already skipped. Returns unsubscribe. */
export function onSkip(cb: () => void): () => void {
  if (skipped) {
    cb();
    return () => {};
  }
  // wrap so the same function subscribed twice gets independent entries
  const entry = () => cb();
  subscribers.add(entry);
  return () => {
    subscribers.delete(entry);
  };
}

/** Fire all subscribers once. Idempotent. */
export function triggerSkip(): void {
  if (skipped) return;
  skipped = true;
  const list = [...subscribers];
  subscribers.clear();
  const errors: unknown[] = [];
  for (const cb of list) {
    try {
      cb();
    } catch (e) {
      errors.push(e);
    }
  }
  if (errors.length > 0) {
    for (const e of errors) console.error(e);
    throw errors[0];
  }
}

export function isSkipped(): boolean {
  return skipped;
}

/** TEST ONLY: clears skipped state and all subscribers. */
export function resetSkipForTests(): void {
  skipped = false;
  subscribers = new Set();
}
