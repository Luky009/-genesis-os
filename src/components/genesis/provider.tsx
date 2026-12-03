import { createContext,useContext,useEffect,type ReactNode } from 'react';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { useRouter,useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { dataOptions, identityOptions } from '@/lib/genesis/data';
import { createDoorbell, pairTopic } from '@/lib/genesis/chat-realtime';
import { friendlyError, errorCode } from '@/lib/genesis/errors';
import type { User } from '@supabase/supabase-js';
import type { TablesInsert } from '@/integrations/supabase/types';
async function logSecurity(kind:'sign_in'|'sign_out'|'password_changed'){try{await supabase.rpc('genesis_log_security_event',{event_kind:kind});}catch{/* audit must never block auth */}}
export { logSecurity };
const Context=createContext<ReturnType<typeof useGenesisState> | null>(null);
function useGenesisState(){
 const client=useQueryClient(); const router=useRouter(); const navigate=useNavigate();
 const auth=useQuery(identityOptions());
 const user:User|null=auth.data??null;
 const query=useQuery({...dataOptions(user?.id??''),enabled:Boolean(user)});
 useEffect(()=>{const {data}=supabase.auth.onAuthStateChange((event)=>{if(event==='SIGNED_IN')setTimeout(()=>void logSecurity('sign_in'),0);if(!['SIGNED_IN','SIGNED_OUT','USER_UPDATED'].includes(event))return; void client.invalidateQueries({queryKey:['identity']}); void router.invalidate(); if(event!=='SIGNED_OUT')void client.invalidateQueries({queryKey:['genesis']});});return()=>data.subscription.unsubscribe();},[client,router]);
 const pairId=query.data?.members.find(m=>m.user_id===user?.id)?.couple_id??null; const uid=user?.id??null;
 useEffect(()=>{if(!pairId||!uid)return; const key=['genesis',uid]; let channel:ReturnType<typeof supabase.channel>|null=null; let active=true;
  const bell=createDoorbell({refetch:()=>void client.invalidateQueries({queryKey:key}),dataAgeMs:()=>Date.now()-(client.getQueryState(key)?.dataUpdatedAt??0),fetching:()=>client.getQueryState(key)?.fetchStatus==='fetching',schedule:(f,ms)=>setTimeout(f,ms),cancel:h=>clearTimeout(h as ReturnType<typeof setTimeout>)});
  void (async()=>{const {data}=await supabase.auth.getSession(); if(!active)return; await supabase.realtime.setAuth(data.session?.access_token??null); if(!active)return;
   channel=supabase.channel(pairTopic(pairId),{config:{private:true}}).on('broadcast',{event:'message'},()=>bell.ring()).subscribe(s=>bell.status(s));})();
  return()=>{active=false;bell.dispose();if(channel)void supabase.removeChannel(channel);};},[client,pairId,uid]);
 async function refresh(){await client.invalidateQueries({queryKey:['genesis']});}
 async function run(job:()=>Promise<unknown>,message='Uloženo.'){try{await job();await refresh();toast.success(message);return true;}catch(e){const f=friendlyError(e);console.error('[genesis] action failed',f.kind,errorCode(e));toast.error(f.message);return false;}}
 async function add(entry:Omit<TablesInsert<'entries'>,'owner_id'>){if(!user)throw new Error('Nejdříve se přihlaste.');const {error}=await supabase.from('entries').insert({...entry,owner_id:user.id});if(error)throw error;}
 async function signOut(){await logSecurity('sign_out');await client.cancelQueries();client.clear();await supabase.auth.signOut();await navigate({to:'/auth',replace:true});}
 return {user,data:query.data,loading:auth.isPending || Boolean(user&&query.isPending),error:query.error??auth.error,refresh,run,add,signOut,pair:query.data?.members.find(m=>m.user_id===user?.id)?.couple_id??null};
}
export function GenesisProvider({children}:{children:ReactNode}){const state=useGenesisState();return <Context.Provider value={state}>{children}</Context.Provider>;}
export function useGenesis(){const state=useContext(Context);if(!state)throw new Error('Genesis provider missing');return state;}