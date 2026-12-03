import { createFileRoute } from '@tanstack/react-router';
import { ResetView } from '@/components/genesis/views';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/reset-password')({head:()=>head('Obnova hesla','Obnova hesla v Genesis Together. Vlastní účet, vlastní hranice a dobrovolná rozhodnutí.'),component:ResetView});