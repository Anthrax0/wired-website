-- REVIEW CANDIDATE ONLY. Apply to an isolated database before production.
-- Keep report intake separate from community flagging; no member-facing access.
begin;
create schema if not exists wired_legal_private;
revoke all on schema wired_legal_private from public, anon, authenticated;
create table wired_legal_private.requests (
 id uuid primary key default gen_random_uuid(),
 received_at timestamptz not null default clock_timestamp(),
 category text not null check(category in ('support','abuse','intimate','copyright','privacy','security')),
 reply_email text not null check(char_length(reply_email) between 3 and 254),
 details jsonb not null check(jsonb_typeof(details)='object' and octet_length(details::text)<=18000),
 status text not null default 'new' check(status in ('new','reviewing','resolved')),
 resolved_at timestamptz,
 check ((status='resolved')=(resolved_at is not null))
);
alter table wired_legal_private.requests enable row level security;
revoke all on wired_legal_private.requests from public, anon, authenticated;
create index on wired_legal_private.requests(received_at);
create index on wired_legal_private.requests(lower(reply_email),received_at);
-- Exposed RPC is callable ONLY by the trusted server, after server-side
-- validation, CAPTCHA and source rate limiting. No direct client table access.
create function public.wired_submit_legal_request(p_category text,p_reply_email text,p_details jsonb)
returns uuid
language plpgsql security definer set search_path=''
as $$
declare receipt uuid;
begin
 if p_category is null or p_category not in ('support','abuse','intimate','copyright','privacy','security')
 or p_reply_email is null or char_length(p_reply_email) not between 3 and 254
 or p_reply_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
 or p_details is null or jsonb_typeof(p_details)<>'object' or octet_length(p_details::text)>18000
 then raise exception 'Invalid request' using errcode='22023'; end if;
 -- A transaction lock prevents concurrent submissions bypassing this secondary
 -- email-based cap; the edge must separately throttle sources and bot traffic.
 -- Do not block intimate-image notices using an email-only quota.
 if p_category<>'intimate' then
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(lower(trim(p_reply_email)), 0));
   if (select count(*) from wired_legal_private.requests
     where lower(reply_email)=lower(trim(p_reply_email))
       and category<>'intimate'
       and received_at>clock_timestamp()-interval '1 hour')>=10
   then raise exception 'Request limit reached' using errcode='P0001'; end if;
 end if;
 insert into wired_legal_private.requests(category,reply_email,details)
 values(p_category,trim(p_reply_email),p_details) returning id into receipt;
 return receipt;
end; $$;
revoke all on function public.wired_submit_legal_request(text,text,jsonb) from public, anon, authenticated;
grant execute on function public.wired_submit_legal_request(text,text,jsonb) to service_role;
commit;
