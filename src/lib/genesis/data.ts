import { queryOptions } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Tables, Json } from '@/integrations/supabase/types';
export const identityOptions = () => queryOptions({ queryKey:['identity'], queryFn:async()=>{ const {data,error}=await supabase.auth.getUser(); if(error && error.name!=='AuthSessionMissingError') throw error; return data.user; }, retry:false, staleTime:60000 });
export type Entry = Tables<'entries'>;
export function object(value: Json): Record<string, Json | undefined> { return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; }
export function dataOptions(userId: string) { return queryOptions({ queryKey:['genesis',userId], queryFn:async()=>{
 const results = await Promise.all([supabase.from('profiles').select('*').eq('id',userId).maybeSingle(),supabase.from('consents').select('*').eq('user_id',userId).maybeSingle(),supabase.from('members').select('*'),supabase.from('entries').select('*').order('created_at',{ascending:false}),supabase.from('answers').select('*').eq('user_id',userId),supabase.from('audit_events').select('*').order('created_at',{ascending:false}).limit(200),supabase.from('invitations').select('*').is('accepted_at',null),supabase.from('consent_history').select('*').eq('user_id',userId).order('created_at',{ascending:false}).limit(50)]);
 for(const r of results) if(r.error) throw new Error(r.error.message);
 const profile=results[0]; const consent=results[1]; const members=results[2]; const entries=results[3]; const answers=results[4]; const audit=results[5]; const invitations=results[6]; const consentHistory=results[7];
 return {profile:profile.data,consent:consent.data,members:members.data ?? [],entries:entries.data ?? [],answers:answers.data ?? [],audit:audit.data ?? [],invitations:invitations.data ?? [],consentHistory:consentHistory.data ?? []};
 }}); }