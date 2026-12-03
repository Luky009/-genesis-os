import { createFileRoute } from '@tanstack/react-router';
import { ImportView } from '@/components/genesis/views';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/_authenticated/import')({head:()=>head('Ruční import','Ruční import v Genesis Together. Vlastní účet, vlastní hranice a dobrovolná rozhodnutí.'),component:ImportView});