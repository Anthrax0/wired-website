-- Retire new story posts while permitting existing posts to be edited.
do $migration$
declare d text; orig text;
begin
 d:=pg_get_functiondef('private.wired_enforce_community_post_types()'::regprocedure); orig:=d;
 if position('Story posts are no longer available' in d)>0 then return; end if;
 d:=replace(d,$old$ if exists(select 1 from public.community_post_type_settings$old$,$new$ if new.kind='story' then
  raise exception 'Story posts are no longer available.' using errcode='23514';
 end if;
 if exists(select 1 from public.community_post_type_settings$new$);
 if d=orig then raise exception 'Expected post type guard not found'; end if;
 execute d;
end $migration$;