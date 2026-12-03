// Pure doorbell logic: rings carry no data; every reaction is a refetch through normal RLS-protected queries.
export type DoorbellDeps = { refetch: () => void; dataAgeMs: () => number; fetching: () => boolean; schedule: (fn: () => void, ms: number) => unknown; cancel: (handle: unknown) => void };
export const DEBOUNCE_MS = 300;
export const STALE_ON_SUBSCRIBE_MS = 10_000;
export function createDoorbell(d: DoorbellDeps) {
  let timer: unknown = null; let subscribedBefore = false;
  const ring = () => { if (timer !== null) d.cancel(timer); timer = d.schedule(() => { timer = null; d.refetch(); }, DEBOUNCE_MS); };
  const status = (s: string) => {
    if (s !== 'SUBSCRIBED') return;
    if (subscribedBefore) ring(); // reconnect: missed rings are not replayed
    else if (d.dataAgeMs() > STALE_ON_SUBSCRIBE_MS && !d.fetching()) ring();
    subscribedBefore = true;
  };
  const dispose = () => { if (timer !== null) d.cancel(timer); timer = null; };
  return { ring, status, dispose };
}
export const pairTopic = (pair: string) => `pair:${pair}`;