import { createFileRoute } from '@tanstack/react-router';
import { CheckinView } from '@/components/genesis/views';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/_authenticated/checkin')({head:()=>head('Check-in','Check-in v Genesis Together. Vlastní účet, vlastní hranice a dobrovolná rozhodnutí.'),component:CheckinView});