import { createFileRoute } from '@tanstack/react-router';
import { MemoryEngineView } from '@/components/genesis/memory-engine';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/_authenticated/memory')({head:()=>head('Genesis Memory','Soukromá paměť v Genesis Together: zdroje, chronologie a provenience pod vaší kontrolou.'),component:MemoryEngineView});