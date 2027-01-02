/** Page-local guard: no persisted guest data or invitation credentials. */
export function createRsvpRequestGuard(makeKey: () => string = () => crypto.randomUUID()) {
  let inFlight = false;
  const attempts = new Map<string, { fingerprint: string; key: string }>();
  return {
    acquire() {
      if (inFlight) return false;
      inFlight = true;
      return true;
    },
    keyFor(scope: string, fingerprint: string) {
      const previous = attempts.get(scope);
      if (previous?.fingerprint === fingerprint) return previous.key;
      const key = makeKey();
      attempts.set(scope, { fingerprint, key });
      return key;
    },
    complete(scope: string) {
      attempts.delete(scope);
    },
    release() {
      inFlight = false;
    },
  };
}
