import { createFileRoute } from '@tanstack/react-router';
import { AuditView } from '@/components/genesis/views';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/_authenticated/audit')({head:()=>head('Vlastní audit','Vlastní audit v Genesis Together. Vlastní účet, vlastní hranice a dobrovolná rozhodnutí.'),component:AuditView});