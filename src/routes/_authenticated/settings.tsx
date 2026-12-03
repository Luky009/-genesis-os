import { createFileRoute } from '@tanstack/react-router';
import { SettingsView } from '@/components/genesis/views';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/_authenticated/settings')({head:()=>head('Soukromí a nastavení','Soukromí a nastavení v Genesis Together. Vlastní účet, vlastní hranice a dobrovolná rozhodnutí.'),component:SettingsView});