import { createFileRoute } from '@tanstack/react-router';
import { Dashboard } from '@/components/genesis/views';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/')({head:()=>head('Přehled','Bezpečný dobrovolný prostor pro vlastní reflexi a výslovné sdílení ve dvou.'),component:Dashboard});