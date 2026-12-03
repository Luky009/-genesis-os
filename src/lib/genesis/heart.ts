import { z } from 'zod';

export const activityLabels = { reflection: 'Chvíle pro vlastní reflexi', walk: 'Dobrovolná procházka', household: 'Domluvený domácí úkol', rest: 'Čas na odpočinek', care: 'Domluvená péče' } as const;
export const rewardLabels = { tea: 'Chvíle s čajem', book: 'Čas na knihu', walk: 'Procházka podle mého výběru', rest: 'Vlastní odpočinek', hobby: 'Čas na koníček' } as const;
export const reasonLabels = { none: 'Bez překážky', illness: 'Nemoc', work: 'Práce', childcare: 'Péče o děti', emergency: 'Nouze', other_obstacle: 'Jiná objektivní překážka', personal: 'Osobní důvod' } as const;
export const statusLabels: Record<string, string> = { planned: 'Naplánováno', completed: 'Splněno', missed: 'Nesplněno · černý puntík', postponed: 'Odloženo · černý puntík', exempt: 'Omluvená překážka · bez puntíku' };
export const ledgerLabels: Record<string, string> = { agreement: 'Splněná dohoda', perfect_week: 'Perfect Week', redemption: 'Čerpání odměny', refund: 'Vrácení odměny', reversal: 'Dobrovolné vrácení přírůstku' };
const id = z.string().uuid();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const activities = z.enum(['reflection', 'walk', 'household', 'rest', 'care']);
const request = { requestId: id };
export const heartActionSchema = z.discriminatedUnion('operation', [
  z.object({ ...request, operation: z.literal('pause'), input: z.object({ paused: z.boolean() }) }),
  z.object({ ...request, operation: z.literal('propose'), input: z.object({ effective_on: day, target: z.number().int().min(1).max(21), points: z.number().int().min(1).max(10), bonus: z.number().int().min(0).max(20), activities: z.array(activities).min(1).max(5) }) }),
  z.object({ ...request, operation: z.literal('approve'), input: z.object({ id }) }),
  z.object({ ...request, operation: z.literal('week'), input: z.object({ week_start: day }) }),
  z.object({ ...request, operation: z.literal('plan'), input: z.object({ week_id: id, activity: activities, due_on: day }) }),
  z.object({ ...request, operation: z.literal('outcome'), input: z.object({ id, status: z.enum(['completed', 'missed', 'postponed', 'exempt']), reason: z.enum(['none', 'illness', 'work', 'childcare', 'emergency', 'other_obstacle', 'personal']), explanation: z.string().trim().max(2000) }) }),
  z.object({ ...request, operation: z.literal('explain'), input: z.object({ id, explanation: z.string().trim().min(1).max(2000) }) }),
  z.object({ ...request, operation: z.literal('undo'), input: z.object({ id }) }),
  z.object({ ...request, operation: z.literal('reward'), input: z.object({ kind: z.enum(['tea', 'book', 'walk', 'rest', 'hobby']), tier: z.number().int().min(1).max(3), cost: z.number().int().min(1).max(10000), perfect_required: z.number().int().min(0).max(52), previous_id: id.optional() }) }),
  z.object({ ...request, operation: z.literal('archive_reward'), input: z.object({ id }) }),
  z.object({ ...request, operation: z.literal('redeem'), input: z.object({ id }) }),
  z.object({ ...request, operation: z.literal('refund'), input: z.object({ id }) }),
  z.object({ ...request, operation: z.literal('finalize'), input: z.object({ id }) }),
]);
export type HeartAction = z.infer<typeof heartActionSchema>;
export function nextMonday(now: Date) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + (8 - (d.getUTCDay() || 7)));
  return d.toISOString().slice(0, 10);
}
export function heartBalance(ledger: { delta: number }[]) { return ledger.reduce((total, row) => total + row.delta, 0); }
export function isExempt(reason: string) { return ['illness', 'work', 'childcare', 'emergency', 'other_obstacle'].includes(reason); }
export function perfectWeek(target: number, states: string[], paused = false) {
  const eligible = states.filter(s => s !== 'exempt');
  return !paused && states.length >= target && eligible.length > 0 && eligible.every(s => s === 'completed');
}
export function canRedeem(balance: number, perfect: number, reward: { active: boolean; cost: number; perfect_required: number }) { return reward.active && balance >= reward.cost && perfect >= reward.perfect_required; }