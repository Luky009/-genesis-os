import { createFileRoute } from '@tanstack/react-router';
import { MemoriesView } from '@/components/genesis/views';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/_authenticated/memories')({head:()=>head('Vzpomínky','Vzpomínky v Genesis Together. Vlastní účet, vlastní hranice a dobrovolná rozhodnutí.'),component:MemoriesView});