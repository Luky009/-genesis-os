"""LOCAL fixed-socket DB ONLY; never uses production credentials for writes.
Two committed synthetic fixtures are necessary for cross-connection races.
Run only after local/run.sh; cleanup deletes only these fixtures in this disposable DB.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import subprocess
import uuid

CMD = ['psql', '-X', '-q', '-A', '-t', '-h', '/tmp/pgtest', '-p', '55432', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1']

def sql(query, check=True):
    return subprocess.run(CMD + ['-c', query], text=True, capture_output=True, check=check)

def claims(user):
    return "SET ROLE authenticated; SELECT set_config('request.jwt.claims','" + json.dumps({'sub': user, 'role': 'authenticated'}) + "',false);"

def redeem(user, reward, request):
    return sql(claims(user) + f"SELECT public.genesis_heart_action('redeem','{request}','{{\"id\":\"{reward}\"}}');", check=False)

def main():
    a, b, pair, r1, r2 = [str(uuid.uuid4()) for _ in range(5)]
    if sql('SELECT count(*) FROM auth.users;').stdout.strip() != '0':
        raise RuntimeError('Disposable DB must be empty; refusing to run on nonempty DB.')
    try:
        sql(f"""
        INSERT INTO auth.users(id,email,aud,role) VALUES('{a}','race-a@genesis.test','authenticated','authenticated'),('{b}','race-b@genesis.test','authenticated','authenticated');
        INSERT INTO public.consents(user_id,accepted) VALUES('{a}',true),('{b}',true);
        INSERT INTO public.couples(id,created_by,name) VALUES('{pair}','{a}','synthetic race');
        INSERT INTO public.members(couple_id,user_id,display_name) VALUES('{pair}','{a}','synthetic A'),('{pair}','{b}','synthetic B');
        INSERT INTO public.heart_rewards(id,owner_id,kind,tier,cost,perfect_required) VALUES('{r1}','{a}','tea',1,2,0),('{r2}','{a}','book',1,2,0);
        INSERT INTO public.heart_ledger(owner_id,delta,category) VALUES('{a}',2,'agreement');
        """)
        key = str(uuid.uuid4())
        with ThreadPoolExecutor(2) as pool:
            runs = list(pool.map(lambda _: redeem(a, r1, key), range(2)))
        assert all(r.returncode == 0 for r in runs), 'same request should return successfully twice'
        assert sql(f"SELECT count(*) FROM public.heart_redemptions WHERE owner_id='{a}';").stdout.strip() == '1', 'duplicate redemption'
        assert sql(f"SELECT sum(delta) FROM public.heart_ledger WHERE owner_id='{a}';").stdout.strip() == '0', 'duplicate debit'
        # LOCAL privileged fixture reset, not a product action.
        sql(f"DELETE FROM public.heart_requests WHERE owner_id='{a}'; DELETE FROM public.heart_ledger WHERE owner_id='{a}'; DELETE FROM public.heart_redemptions WHERE owner_id='{a}'; INSERT INTO public.heart_ledger(owner_id,delta,category) VALUES('{a}',2,'agreement');")
        with ThreadPoolExecutor(2) as pool:
            runs = list(pool.map(lambda reward: redeem(a, reward, str(uuid.uuid4())), [r1, r2]))
        assert sum(r.returncode == 0 for r in runs) == 1, 'two distinct rewards spent the same balance'
        assert sql(f"SELECT sum(delta) FROM public.heart_ledger WHERE owner_id='{a}';").stdout.strip() == '0', 'negative concurrent balance'
        assert sql(f"SELECT count(*) FROM public.heart_redemptions WHERE owner_id='{a}';").stdout.strip() == '1', 'two concurrent redemptions'
        print('HEART CONCURRENCY PASSED: same-key retry debits once; competing rewards cannot overspend.')
    finally:
        for who in [a,b]:
            sql(claims(who) + 'SELECT public.genesis_delete_data();')
        sql(f"DELETE FROM public.profiles WHERE id IN ('{a}','{b}'); DELETE FROM auth.users WHERE id IN ('{a}','{b}');")
        left = sql("SELECT sum((xpath('/row/n/text()',query_to_xml(format('SELECT count(*) n FROM %I.%I',table_schema,table_name),false,true,'')))[1]::text::bigint) FROM information_schema.tables WHERE table_type='BASE TABLE' AND table_schema IN ('public','auth','storage');").stdout.strip()
        assert left == '0', 'local fixture cleanup incomplete'
        print('LOCAL CONCURRENCY FIXTURES CLEANED: all table row counts zero.')

if __name__ == '__main__':
    main()