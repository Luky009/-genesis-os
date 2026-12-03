import { createFileRoute } from '@tanstack/react-router';
import { DuelView } from '@/components/genesis/views';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/_authenticated/duel')({head:()=>head('Dobrovolný Duel','Dobrovolný Duel v Genesis Together. Vlastní účet, vlastní hranice a dobrovolná rozhodnutí.'),component:DuelView});