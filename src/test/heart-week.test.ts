import { describe, expect, it } from 'vitest';
import { canRedeem, heartBalance, heartActionSchema, isExempt, nextMonday, perfectWeek } from '@/lib/genesis/heart';
const requestId = '00000000-0000-4000-8000-000000000001';
describe('Heart Week rules', () => {
  it('keeps individual ledger balances separate, including reversals and refunds', () => {
    expect(heartBalance([{delta:2},{delta:3},{delta:-5},{delta:5},{delta:-2}])).toBe(3);
    expect(heartBalance([])).toBe(0);
  });
  for (const reason of ['illness','work','childcare','emergency','other_obstacle']) it(`${reason} is an objective exception, never a penalty`, () => expect(isExempt(reason)).toBe(true));
  it('does not silently excuse personal non-fulfilment', () => expect(isExempt('personal')).toBe(false));
  it('Perfect Week requires a pre-agreed plan and completed eligible agreements', () => {
    expect(perfectWeek(2,['completed','exempt'])).toBe(true);
    expect(perfectWeek(2,['completed'])).toBe(false);
    expect(perfectWeek(2,['completed','missed'])).toBe(false);
    expect(perfectWeek(2,['exempt','exempt'])).toBe(false);
  });
  it('either partners pause prevents Perfect Week bonus, not a debit', () => expect(perfectWeek(2,['completed','completed'],true)).toBe(false));
  it('Vault unlocks only with the individual balance and configured Perfect Weeks', () => {
    const reward = {active:true,cost:15,perfect_required:1};
    expect(canRedeem(14,1,reward)).toBe(false);
    expect(canRedeem(15,0,reward)).toBe(false);
    expect(canRedeem(15,1,reward)).toBe(true);
    expect(canRedeem(15,1,{...reward,active:false})).toBe(false);
  });
  it('criteria become effective no earlier than the next UTC Monday', () => {
    expect(nextMonday(new Date('2026-11-25T23:00:00Z'))).toBe('2026-11-30');
    expect(nextMonday(new Date('2026-11-30T00:00:00Z'))).toBe('2026-12-07');
  });
  it('only safe reward activities and three tiers are accepted', () => {
    expect(heartActionSchema.safeParse({requestId,operation:'reward',input:{kind:'sex',tier:1,cost:1,perfect_required:0}}).success).toBe(false);
    expect(heartActionSchema.safeParse({requestId,operation:'reward',input:{kind:'tea',tier:4,cost:1,perfect_required:0}}).success).toBe(false);
    expect(heartActionSchema.safeParse({requestId,operation:'reward',input:{kind:'tea',tier:3,cost:1,perfect_required:0}}).success).toBe(true);
  });
});