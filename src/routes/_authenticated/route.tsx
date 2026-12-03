import {createFileRoute,redirect,Outlet} from '@tanstack/react-router';
import {identityOptions} from '@/lib/genesis/data';
export const Route=createFileRoute('/_authenticated')({ssr:false,beforeLoad:async({context})=>{const user=await context.queryClient.ensureQueryData(identityOptions()).catch(()=>null);if(!user)throw redirect({to:'/auth'});},component:()=> <Outlet/>});