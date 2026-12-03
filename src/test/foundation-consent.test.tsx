import { fireEvent, render, screen, waitFor, cleanup, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FoundationPanel } from '@/components/genesis/foundation';
import { updateOwnConsent } from '@/lib/genesis/consent-update';

const mock = vi.hoisted(() => ({ uid: 'a', pending: false, gate: 'pending', update: vi.fn(), eq: vi.fn(), single: vi.fn(), getUser: vi.fn(), rpc: vi.fn() }));
vi.mock('@/components/genesis/provider', () => ({ useGenesis: () => ({ user: { id: mock.uid }, pair: { id: 'pair' } }) }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: () => vi.fn() }));
vi.mock('@/lib/genesis/foundation.functions', () => ({ foundationBatch: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  auth: { getUser: mock.getUser }, rpc: mock.rpc,
  from: (table: string) => table === 'consents' ? { update: mock.update } : { select: () => ({ limit: async () => ({ data: [], error: mock.pending ? { code: 'PGRST205' } : null }) }) },
} }));
function mount(uid = 'a') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><FoundationPanel uid={uid} consentOnly /></QueryClientProvider>);
}
afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks(); mock.uid = 'a'; mock.pending = false; mock.gate = 'pending';
  mock.getUser.mockImplementation(async () => ({ data: { user: { id: mock.uid } }, error: null }));
  mock.single.mockResolvedValue({ data: { user_id: 'a' }, error: null });
  mock.eq.mockReturnValue({ select: () => ({ single: mock.single }) });
  mock.update.mockImplementation((value: Record<string, unknown>) => {
    if (typeof value['historical_archive'] === 'string') mock.gate = value['historical_archive'];
    return { eq: mock.eq };
  });
  mock.rpc.mockImplementation(async () => ({ data: [
    { me: true, name: 'A', ai: true, clone_learning: true, historical_archive: mock.gate, shared_analysis: 'pending' },
    { me: false, name: 'B', ai: true, clone_learning: true, historical_archive: 'pending', shared_analysis: 'pending' },
  ], error: null }));
});
describe('Foundation consent integration (synthetic identities, no network)', () => {
  it('grants and revokes only A and reloads both member states', async () => {
    mount();
    const group = await screen.findByRole('group', { name: 'Zpracování historického archivu' });
    fireEvent.click(within(group).getByRole('button', { name: 'Souhlasím' }));
    await waitFor(() => expect(mock.eq).toHaveBeenCalledWith('user_id', 'a'));
    const revoke = await within(group).findByRole('button', { name: 'Odvolat' });
    expect(screen.getAllByText('B:').length).toBe(2);
    fireEvent.click(revoke);
    await waitFor(() => expect(mock.update).toHaveBeenCalledWith(expect.objectContaining({ historical_archive: 'revoked' })));
    expect(mock.eq.mock.calls.every(call => call[1] === 'a')).toBe(true);
  });
  it('updates the separate sharing gate without replaying archive consent', async () => {
    mount();
    const group = await screen.findByRole('group', { name: 'Společné zpřístupnění výsledné analýzy' });
    fireEvent.click(within(group).getByRole('button', { name: 'Souhlasím' }));
    await waitFor(() => expect(mock.update).toHaveBeenCalled());
    expect(Object.keys(mock.update.mock.calls[0]?.[0] ?? {}).sort()).toEqual(['shared_analysis', 'updated_at']);
  });
  it('exposes no grant/revoke controls when schema is pending', async () => {
    mock.pending = true; mount();
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Čeká na databázovou aktualizaci'));
    expect(screen.queryByRole('button', { name: 'Souhlasím' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Odvolat' })).toBeNull();
    expect(mock.update).not.toHaveBeenCalled();
  });
  it('does not render controls for a different supplied identity', () => {
    mock.uid = 'outsider'; mount('a');
    expect(screen.queryByRole('button')).toBeNull(); expect(mock.rpc).not.toHaveBeenCalled();
  });
  it('rejects an identity switch before any write', async () => {
    mock.uid = 'b';
    await expect(updateOwnConsent('a', 'historical_archive', 'granted')).rejects.toThrow('Přihlaste se');
    expect(mock.update).not.toHaveBeenCalled();
  });
  it('preserves all other gates when an original boolean consent changes', async () => {
    await updateOwnConsent('a', 'ai', false);
    expect(Object.keys(mock.update.mock.calls[0]?.[0] ?? {}).sort()).toEqual(['ai', 'updated_at']);
    expect(mock.eq).toHaveBeenCalledWith('user_id', 'a');
  });
});