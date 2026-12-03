import { createFileRoute } from '@tanstack/react-router';
import { IntelligenceView } from '@/components/genesis/intelligence';
import { head } from '@/lib/genesis/domain';
export const Route=createFileRoute('/_authenticated/intelligence')({head:()=>head('Genesis Intelligence','Mirror Logic, Emotional Processor a AI klon na vyžádání — soukromé návrhy AI, nikoli fakta.'),component:IntelligenceView});