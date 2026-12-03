import { supabase } from '@/integrations/supabase/client';
export type ConsentKey = 'accepted' | 'ai' | 'clone_learning' | 'spotify' | 'voice' | 'historical_archive' | 'shared_analysis';
/** Send only the changed field, never a stale snapshot. RLS remains authoritative. */
export async function updateOwnConsent(expectedUid: string, key: ConsentKey, value: boolean | string) {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user || data.user.id !== expectedUid) throw new Error('Přihlaste se znovu ke svému účtu.');
  const result = await supabase.from('consents').update({ [key]: value, updated_at: new Date().toISOString() } as never).eq('user_id', data.user.id).select('user_id').single();
  if (result.error) throw result.error;
}