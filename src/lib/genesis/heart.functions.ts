import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { heartActionSchema } from './heart';

export const getHeartData = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { supabase, userId } = context;
  const [rules, approvals, controls, weeks, agreements, outcomes, rewards, redemptions, ledger] = await Promise.all([
    supabase.from('heart_rules').select('*').order('created_at', { ascending: false }),
    supabase.from('heart_approvals').select('*'),
    supabase.from('heart_controls').select('*').order('seq', { ascending: false }),
    supabase.from('heart_weeks').select('*').eq('owner_id', userId).order('week_start', { ascending: false }),
    supabase.from('heart_agreements').select('*').eq('owner_id', userId).order('due_on'),
    supabase.from('heart_outcomes').select('*').eq('owner_id', userId).order('seq', { ascending: false }),
    supabase.from('heart_rewards').select('*').eq('owner_id', userId).order('created_at', { ascending: false }),
    supabase.from('heart_redemptions').select('*').eq('owner_id', userId).order('created_at', { ascending: false }),
    supabase.from('heart_ledger').select('*').eq('owner_id', userId).order('created_at', { ascending: false }),
  ]);
  for (const r of [rules, approvals, controls, weeks, agreements, outcomes, rewards, redemptions, ledger]) if (r.error) throw new Error('Heart Week se nepodařilo načíst.');
  return { rules: rules.data ?? [], approvals: approvals.data ?? [], controls: controls.data ?? [], weeks: weeks.data ?? [], agreements: agreements.data ?? [], outcomes: outcomes.data ?? [], rewards: rewards.data ?? [], redemptions: redemptions.data ?? [], ledger: ledger.data ?? [] };
});
export const heartAction = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((x: unknown) => heartActionSchema.parse(x)).handler(async ({ data, context }) => {
  const { data: result, error } = await context.supabase.rpc('genesis_heart_action', { operation: data.operation, request_uuid: data.requestId, input: data.input });
  if (error) throw new Error(error.message);
  return result;
});