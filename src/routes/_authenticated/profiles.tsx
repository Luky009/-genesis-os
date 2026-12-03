import { createFileRoute } from '@tanstack/react-router';
import { ProfilesView } from '@/components/genesis/views';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/_authenticated/profiles')({head:()=>head('Soukromé profily','Soukromé profily v Genesis Together. Vlastní účet, vlastní hranice a dobrovolná rozhodnutí.'),component:ProfilesView});