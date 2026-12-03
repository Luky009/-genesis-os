import { describe, it, expect, vi } from 'vitest';
import { createDoorbell, pairTopic } from '@/lib/genesis/chat-realtime';
function setup(age = 0, fetching = false) {
  vi.useFakeTimers(); const refetch = vi.fn();
  const bell = createDoorbell({ refetch, dataAgeMs: () => age, fetching: () => fetching, schedule: (f, ms) => setTimeout(f, ms), cancel: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) });
  return { bell, refetch };
}
describe('chat doorbell', () => {
  it('a burst of rings causes exactly one refetch', () => { const { bell, refetch } = setup(); bell.ring(); bell.ring(); bell.ring(); vi.advanceTimersByTime(300); expect(refetch).toHaveBeenCalledTimes(1); });
  it('first subscribe with fresh data does not refetch', () => { const { bell, refetch } = setup(1000); bell.status('SUBSCRIBED'); vi.advanceTimersByTime(1000); expect(refetch).not.toHaveBeenCalled(); });
  it('first subscribe with data older than 10 s refetches', () => { const { bell, refetch } = setup(11_000); bell.status('SUBSCRIBED'); vi.advanceTimersByTime(300); expect(refetch).toHaveBeenCalledTimes(1); });
  it('stale data already being fetched is not refetched again', () => { const { bell, refetch } = setup(11_000, true); bell.status('SUBSCRIBED'); vi.advanceTimersByTime(300); expect(refetch).not.toHaveBeenCalled(); });
  it('reconnect always refetches', () => { const { bell, refetch } = setup(0); bell.status('SUBSCRIBED'); bell.status('CHANNEL_ERROR'); bell.status('SUBSCRIBED'); vi.advanceTimersByTime(300); expect(refetch).toHaveBeenCalledTimes(1); });
  it('dispose cancels a pending refetch', () => { const { bell, refetch } = setup(); bell.ring(); bell.dispose(); vi.advanceTimersByTime(1000); expect(refetch).not.toHaveBeenCalled(); });
  it('topic is per pair', () => { expect(pairTopic('abc')).toBe('pair:abc'); });
});