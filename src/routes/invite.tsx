import { createFileRoute } from '@tanstack/react-router';
import { InviteView } from '@/components/genesis/views';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/invite')({head:()=>head('Přijetí pozvánky','Přijetí pozvánky v Genesis Together. Vlastní účet, vlastní hranice a dobrovolná rozhodnutí.'),component:InviteView});