create policy "Recipients can delete community notifications"
on public.community_notifications for delete to authenticated
using (recipient_id = (select auth.uid()));

create policy "Recipients can delete global notifications"
on public.global_notifications for delete to authenticated
using (recipient_id = (select auth.uid()) and request_status is distinct from 'pending');
