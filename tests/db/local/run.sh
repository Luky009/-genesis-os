#!/bin/sh
# Loads production SCHEMA ONLY into the fixed throwaway socket; never uses a remote URL for writes.
# Never writes to production: the only production access is a read-only `pg_dump --schema-only --schema=public`.
set -e
PGBIN=${PGBIN:?set PGBIN to a full PostgreSQL 17 bin dir}
export PATH="$PGBIN:$PATH"
D=/tmp/pgtest; L="psql -X -q -h $D -p 55432 -U postgres -d postgres -v ON_ERROR_STOP=1"
HERE=$(cd "$(dirname "$0")" && pwd)
$L -c "select 1" >/dev/null 2>&1 || { echo "start local server first (see README)"; exit 1; }
$L -c "DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS auth CASCADE; CREATE SCHEMA public;"
pg_dump "$SUPABASE_DB_URL" --schema-only --schema=public --no-owner > $D/public.sql
$L -f "$HERE/auth_stub.sql"
$L -c "DROP SCHEMA IF EXISTS realtime CASCADE"; $L -f "$HERE/realtime_stub.sql"
$L -c "DROP SCHEMA public CASCADE" ; $L -f $D/public.sql >/dev/null
$L -f "$HERE/after_schema.sql"
$L -f "$HERE/../../../drizzle/pending/0009_chat_realtime_doorbell.sql"
before=$($L -Atc "select (select count(*) from auth.users)+(select count(*) from public.profiles)+(select count(*) from public.audit_events)+(select count(*) from public.entries)")
out=$($L -v ON_ERROR_STOP=0 -f "$HERE/../foundation.sql" 2>&1 || true)
echo "$out" | grep -E "ERROR" | head -3
after=$($L -Atc "select (select count(*) from auth.users)+(select count(*) from public.profiles)+(select count(*) from public.audit_events)+(select count(*) from public.entries)")
echo "rows before=$before after=$after (must be equal: rollback check)"
echo "$out" | grep -q "FOUNDATION TESTS PASSED" && [ "$before" = "$after" ] && echo RESULT: PASS || { echo RESULT: FAIL; exit 1; }
out2=$($L -v ON_ERROR_STOP=0 -f "$HERE/../intelligence.sql" 2>&1 || true)
echo "$out2" | grep -E "ERROR" | head -3
after2=$($L -Atc "select (select count(*) from auth.users)+(select count(*) from public.intelligence_runs)+(select count(*) from public.ai_clones)")
echo "$out2" | grep -q "INTELLIGENCE TESTS PASSED" && [ "$after2" = "0" ] && echo RESULT2: PASS || { echo RESULT2: FAIL; exit 1; }
out3=$($L -v ON_ERROR_STOP=0 -f "$HERE/../heart_week.sql" 2>&1 || true)
printf '%s\n' "$out3"
# Test ends in a deliberate exception, which rolls the entire DO block back.
echo "$out3" | grep -q "HEART AND ARCHIVE TESTS PASSED" && echo "$out3" | grep -q "ROLLBACK HEART TEST" || { echo RESULT3: FAIL; exit 1; }
left=$($L -Atc "SELECT sum((xpath('/row/n/text()',query_to_xml(format('SELECT count(*) n FROM %I.%I',table_schema,table_name),false,true,'')))[1]::text::bigint) FROM information_schema.tables WHERE table_type='BASE TABLE' AND table_schema IN ('public','auth','storage')")
[ "$left" = "0" ] && echo "RESULT3: PASS (all fixture rows rolled back)" || { echo "RESULT3: FAIL (remaining fixture rows)"; exit 1; }
out4=$($L -v ON_ERROR_STOP=0 -f "$HERE/../chat_realtime.sql" 2>&1 || true)
echo "$out4" | grep -E "ERROR" | head -3
left4=$($L -Atc "select (select count(*) from realtime.messages)+(select count(*) from public.entries)+(select count(*) from auth.users)")
echo "$out4" | grep -q "CHAT REALTIME TESTS PASSED" && [ "$left4" = "0" ] && echo "RESULT4: PASS" || { echo RESULT4: FAIL; exit 1; }
$L -f "$HERE/../../../drizzle/pending/0010_clone_learning.sql" >/dev/null
out5=$($L -v ON_ERROR_STOP=0 -f "$HERE/../clone_learning.sql" 2>&1 || true)
echo "$out5" | grep -E "ERROR" | head -3
left5=$($L -Atc "select (select count(*) from public.memory_records)+(select count(*) from public.entries)+(select count(*) from auth.users)")
echo "$out5" | grep -q "CLONE LEARNING TESTS PASSED" && [ "$left5" = "0" ] && echo "RESULT5: PASS" || { echo RESULT5: FAIL; exit 1; }
$L -f "$HERE/../../../drizzle/pending/0011_historical_foundation.sql" >/dev/null
out6=$($L -v ON_ERROR_STOP=0 -f "$HERE/../historical_foundation.sql" 2>&1 || true)
echo "$out6" | grep -E "ERROR" | head -3
left6=$($L -Atc "select (select count(*) from public.memory_records)+(select count(*) from public.entries)+(select count(*) from auth.users)")
echo "$out6" | grep -q "HISTORICAL FOUNDATION TESTS PASSED" && [ "$left6" = "0" ] && echo "RESULT6: PASS" || { echo RESULT6: FAIL; exit 1; }
$L -f "$HERE/../../../drizzle/pending/0012_shared_foundation_reports.sql" >/dev/null
out7=$($L -v ON_ERROR_STOP=0 -f "$HERE/../shared_foundation_reports.sql" 2>&1 || true)
echo "$out7" | grep -E "ERROR" | head -3
left7=$($L -Atc "select (select count(*) from public.shared_foundation_reports)+(select count(*) from public.shared_foundation_comments)+(select count(*) from public.entries)+(select count(*) from public.members)+(select count(*) from public.couples)+(select count(*) from public.consents)+(select count(*) from public.profiles)+(select count(*) from auth.users)")
echo "$out7" | grep -q "SHARED FOUNDATION REPORT TESTS PASSED" && [ "$left7" = "0" ] && echo "RESULT7: PASS" || { echo RESULT7: FAIL; exit 1; }