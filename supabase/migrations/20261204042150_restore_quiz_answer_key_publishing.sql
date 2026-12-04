create view public.wired_api_post_quiz_answers with (security_invoker = true) as select * from wired_private.post_quiz_answers;
revoke all on public.wired_api_post_quiz_answers from public, anon, authenticated, service_role;
grant select, insert on public.wired_api_post_quiz_answers to service_role;

create view public.wired_api_post_quiz_questions with (security_invoker = true) as select * from wired_private.post_quiz_questions;
revoke all on public.wired_api_post_quiz_questions from public, anon, authenticated, service_role;
grant select, insert on public.wired_api_post_quiz_questions to service_role;

create view public.wired_api_post_quiz_attempts with (security_invoker = true) as select * from wired_private.post_quiz_attempts;
revoke all on public.wired_api_post_quiz_attempts from public, anon, authenticated, service_role;
grant select, insert on public.wired_api_post_quiz_attempts to service_role;
notify pgrst, 'reload schema';
