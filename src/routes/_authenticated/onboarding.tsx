import { createFileRoute } from '@tanstack/react-router';
import { OnboardingView } from '@/components/genesis/views';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/_authenticated/onboarding')({head:()=>head('Vlastní souhlas','Vlastní souhlas v Genesis Together. Vlastní účet, vlastní hranice a dobrovolná rozhodnutí.'),component:OnboardingView});