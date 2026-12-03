import { createFileRoute } from '@tanstack/react-router';
import { ChatView } from '@/components/genesis/views';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/_authenticated/chat')({head:()=>head('Dialog','Dialog v Genesis Together. Vlastní účet, vlastní hranice a dobrovolná rozhodnutí.'),component:ChatView});