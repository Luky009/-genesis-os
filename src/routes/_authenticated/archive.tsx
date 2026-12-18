import { createFileRoute } from '@tanstack/react-router';
import { ArchiveView } from '@/components/genesis/screens-4';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/_authenticated/archive')({head:()=>head('Archiv','Přehled zpráv, vzpomínek, záznamů a zdrojů paměti. Jen vlastní a výslovně sdílené záznamy.'),component:ArchiveView});
