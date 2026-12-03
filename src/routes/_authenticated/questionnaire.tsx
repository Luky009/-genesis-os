import { createFileRoute } from '@tanstack/react-router';
import { QuestionnaireView } from '@/components/genesis/views';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/_authenticated/questionnaire')({head:()=>head('Můj dotazník','Můj dotazník v Genesis Together. Vlastní účet, vlastní hranice a dobrovolná rozhodnutí.'),component:QuestionnaireView});