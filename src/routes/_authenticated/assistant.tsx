import { createFileRoute } from '@tanstack/react-router';
import { AssistantView } from '@/components/genesis/screens-4';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/_authenticated/assistant')({head:()=>head('Genesis – Asistent','Rychlé akce a hlasový vstup Genesis. Asistent nasměruje na správný modul, odpovědi nevymýšlí.'),component:AssistantView});
