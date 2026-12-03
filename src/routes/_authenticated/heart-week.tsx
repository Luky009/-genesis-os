import { createFileRoute } from '@tanstack/react-router';
import { HeartWeekView } from '@/components/genesis/heart-week';
import { head } from '@/lib/genesis/domain';
export const Route = createFileRoute('/_authenticated/heart-week')({ head: () => head('Heart Week', 'Individuální srdíčka, dobrovolné dohody a osobní Reward Vault s oboustranně potvrzenými pravidly.'), component: HeartWeekView });