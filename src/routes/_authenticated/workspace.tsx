import { createFileRoute } from '@tanstack/react-router';
import { WorkspaceView } from '@/components/genesis/views';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/_authenticated/workspace')({head:()=>head('Náš prostor','Náš prostor v Genesis Together. Vlastní účet, vlastní hranice a dobrovolná rozhodnutí.'),component:WorkspaceView});