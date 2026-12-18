import { createFileRoute } from '@tanstack/react-router';
import { AnalyticsView } from '@/components/genesis/screens-4';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/_authenticated/analytics')({head:()=>head('Analýzy & Vzorec','Přehled z vlastních check-inů, zpráv, analýz a Heart Week. Žádné skóre vztahu.'),component:AnalyticsView});
