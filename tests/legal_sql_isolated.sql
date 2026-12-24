\set ON_ERROR_STOP on
-- Run only on a disposable PostgreSQL database named wired_legal_ci.
-- Synthetic auth schema: tests SQL semantics, not Supabase Auth/JWT verification.
do $$begin
 if current_database()<>'wired_legal_ci' then raise exception 'Refusing non-test database'; end if;
end$$;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema wired_private;
create table auth.users(id uuid primary key,raw_user_meta_data jsonb,banned_until timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid references auth.users);
create function auth.jwt() returns jsonb language sql stable as $$
 select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
grant usage on schema auth to authenticated,anon,service_role;
create table public.profiles(id uuid primary key references auth.users,is_test_bot boolean default false);
create table public.wired_admins(user_id uuid primary key references auth.users,role text);
-- Existing member, human admin, bot with admin role, and community staff stand-in.
insert into auth.users(id) values
 ('00000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000002'),
 ('00000000-0000-0000-0000-000000000003'),
 ('00000000-0000-0000-0000-000000000004');
insert into public.profiles(id,is_test_bot) select id,id='00000000-0000-0000-0000-000000000003' from auth.users;
insert into public.wired_admins values ('00000000-0000-0000-0000-000000000002','admin'),('00000000-0000-0000-0000-000000000003','admin');
insert into auth.sessions select id,id from auth.users;
\ir ../docs/signup-terms-release.sql
\ir ../docs/existing-member-terms-release.sql
\ir ../docs/legal-intake-release.sql
\ir ../docs/legal-staff-queue-release.sql
\ir ../docs/legal-alerts-release.sql
create schema test;
grant usage on schema test to anon,authenticated,service_role;
create function test.ok(condition boolean, label text) returns void language plpgsql as $$
begin if condition is distinct from true then raise exception 'FAIL: %',label; end if; raise notice 'PASS: %',label; end$$;
create function test.denied(statement text,expected text,label text) returns void language plpgsql as $$
begin
 begin execute statement; exception when others then
  if sqlstate=expected then raise notice 'PASS: %',label; return; end if;
  raise exception 'FAIL: % (expected %, got %)',label,expected,sqlstate;
 end;
 raise exception 'FAIL: % unexpectedly succeeded',label;
end$$;
select test.denied($q$insert into auth.users(id) values('00000000-0000-0000-0000-000000000005')$q$,'23514','signup missing agreement');
select test.denied($q$insert into auth.users(id,raw_user_meta_data) values('00000000-0000-0000-0000-000000000005','{"terms_accepted":"true","terms_version":"2026-12-24-v1"}')$q$,'23514','signup string agreement');
select test.denied($q$insert into auth.users(id,raw_user_meta_data) values('00000000-0000-0000-0000-000000000005','{"terms_accepted":true,"terms_version":"old"}')$q$,'23514','signup outdated agreement');
insert into auth.users(id,raw_user_meta_data) values('00000000-0000-0000-0000-000000000005','{"terms_accepted":true,"terms_version":"2026-12-24-v1"}');
select test.ok((select count(*)=1 from wired_private.terms_acceptances where user_id='00000000-0000-0000-0000-000000000005'),'signup ledger recorded once');
set role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000001","aal":"aal2","session_id":"00000000-0000-0000-0000-000000000001"}',false);
select test.ok(not public.wired_current_terms_accepted(),'existing member not backfilled');
select test.denied($q$select public.wired_accept_current_terms('2026-12-24-v1',false)$q$,'22023','false consent denied');
select test.denied($q$select public.wired_accept_current_terms('old',true)$q$,'22023','old version denied');
select public.wired_accept_current_terms('2026-12-24-v1',true) as first_accept \gset
select test.ok(public.wired_current_terms_accepted(),'explicit consent recorded');
select test.ok(public.wired_accept_current_terms('2026-12-24-v1',true)=:'first_accept'::timestamptz,'repeat preserves timestamp');
select test.denied($q$select public.wired_legal_staff_list('open',0)$q$,'42501','ordinary member denied');
select test.denied($q$select * from wired_legal_private.requests$q$,'42501','private table denied');
select test.denied($q$select public.wired_submit_legal_request('support','test@example.invalid','{}')$q$,'42501','client cannot submit via server RPC');
select test.denied($q$select public.wired_legal_alert_claim()$q$,'42501','client cannot claim alert');
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000004","aal":"aal2","session_id":"00000000-0000-0000-0000-000000000004"}',false);
select test.denied($q$select public.wired_legal_staff_counts()$q$,'42501','non-global staff denied');
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000003","aal":"aal2","session_id":"00000000-0000-0000-0000-000000000003"}',false);
select test.denied($q$select public.wired_legal_staff_list('open',0)$q$,'42501','bot admin denied');
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000002","aal":"aal1","session_id":"00000000-0000-0000-0000-000000000002"}',false);
select test.denied($q$select public.wired_legal_staff_list('open',0)$q$,'42501','admin without MFA denied');
reset role;
set role anon;
select test.denied($q$select public.wired_legal_staff_list('open',0)$q$,'42501','signed-out caller denied');
reset role;
set role service_role;
select public.wired_submit_legal_request('intimate','test@example.invalid','{"location":"synthetic fixture"}') as receipt \gset
select public.wired_legal_alert_claim() as jobs \gset
select test.ok(jsonb_array_length(:'jobs'::jsonb)=1,'alert atomically queued');
select test.ok(jsonb_array_length(public.wired_legal_alert_claim())=0,'leased job cannot be claimed twice');
select test.ok(not public.wired_legal_alert_finish(:'receipt','00000000-0000-0000-0000-000000000099',true),'wrong lease rejected');
select test.ok(public.wired_legal_alert_finish(:'receipt',(:'jobs'::jsonb->0->>'lease_id')::uuid,true),'valid alert acknowledgement');
reset role;
set role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000002","aal":"aal2","session_id":"00000000-0000-0000-0000-000000000002"}',false);
select test.ok(jsonb_array_length(public.wired_legal_staff_list('open',0))=1,'human admin with MFA can list');
select test.ok((public.wired_legal_staff_view(:'receipt')->>'category')='intimate','human admin can view');
select test.ok((public.wired_legal_staff_counts()->>'priority')::integer=1,'priority count');
select test.ok(public.wired_legal_staff_status(:'receipt','new','reviewing')='reviewing','begin review');
select test.ok(public.wired_legal_staff_status(:'receipt','reviewing','resolved')='resolved','resolve');
select test.ok((public.wired_legal_staff_counts()->>'unresolved')::integer=0,'resolved count updated');
reset role;
select test.ok((select count(*)>=4 from wired_legal_private.staff_audit),'staff access audited');
delete from public.wired_admins where user_id='00000000-0000-0000-0000-000000000002';
set role authenticated;
select test.denied($q$select public.wired_legal_staff_list('open',0)$q$,'42501','revoked admin denied immediately');
reset role;

-- Test candidate hook in isolation. Maintenance predicate simulated; actual hook logic copied.
create function public.wired_maintenance_write_allowed() returns boolean language sql stable as $$
 select coalesce(current_setting('fixture.maintenance',true),'off') <> 'on'
$$;
create function public.wired_maintenance_pre_request() returns void language plpgsql stable set search_path='' as $$
begin
 if coalesce(current_setting('request.method', true), '') not in ('GET','HEAD','OPTIONS')
  and not public.wired_maintenance_write_allowed() then
  raise sqlstate 'PT503' using message = 'WIRED is temporarily in maintenance mode. Please try again shortly.';
 end if;
end;
$$;
\ir ../docs/terms-pre-request-candidate.sql
create function test.guard_allows(label text) returns void language plpgsql security invoker as $$
begin
 perform public.wired_terms_pre_request_candidate();
 raise notice 'PASS: %',label;
end$$;
set role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000004","aal":"aal2","session_id":"00000000-0000-0000-0000-000000000004"}',false);
select set_config('request.method','GET',false);
select set_config('request.path','/profiles',false);
select test.denied('select public.wired_terms_pre_request_candidate()','PT403','unaccepted member cannot read through guard');
select set_config('request.method','POST',false);
select test.denied('select public.wired_terms_pre_request_candidate()','PT403','unaccepted member cannot write through guard');
select set_config('request.path','/rpc/wired_current_terms_accepted_extra',false);
select test.denied('select public.wired_terms_pre_request_candidate()','PT403','lookalike RPC not exempt');
select set_config('request.path','/rpc/wired_current_terms_accepted',false);
select test.guard_allows('status RPC available before consent');
select set_config('request.method','GET',false);
select set_config('request.path','rpc/wired_accept_current_terms',false);
select test.denied('select public.wired_terms_pre_request_candidate()','PT403','acceptance path not exempt for GET');
select set_config('request.method','POST',false);
select test.guard_allows('acceptance POST available before consent');
select public.wired_accept_current_terms('2026-12-24-v1',true);
select set_config('request.path','/profiles',false);
select test.guard_allows('accepted member passes write guard');
select set_config('request.method','GET',false);
select test.guard_allows('accepted member passes read guard');
select set_config('fixture.maintenance','on',false);
select set_config('request.method','POST',false);
select test.denied('select public.wired_terms_pre_request_candidate()','PT503','maintenance still blocks writes by accepted member');
select set_config('request.method','GET',false);
select test.guard_allows('maintenance still permits accepted member reads');
select set_config('fixture.maintenance','off',false);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000004","is_anonymous":true}',false);
select test.denied('select public.wired_terms_pre_request_candidate()','42501','anonymous Auth cannot use accepted identity');
reset role;
set role anon;
select test.guard_allows('anon guard preserves existing public access rules');
reset role;
set role service_role;
select test.guard_allows('service guard preserves existing service authorization');
reset role;
