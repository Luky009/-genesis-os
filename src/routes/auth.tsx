import { createFileRoute } from '@tanstack/react-router';
import { AuthView } from '@/components/genesis/views';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/auth')({head:()=>head('Přihlášení','Přihlášení v Genesis Together. Vlastní účet, vlastní hranice a dobrovolná rozhodnutí.'),component:AuthView});