import { createFileRoute } from '@tanstack/react-router';
import { ExplainerView } from '@/components/genesis/views';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/_authenticated/explainer')({head:()=>head('Proč takto?','Proč takto? v Genesis Together. Vlastní účet, vlastní hranice a dobrovolná rozhodnutí.'),component:ExplainerView});