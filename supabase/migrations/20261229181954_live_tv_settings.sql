-- Independent display-only setting. Does not modify result tables or existing policies.
create table public.tv_settings (
  id uuid primary key default gen_random_uuid(),
  singleton boolean not null default true unique check (singleton),
  programme_count integer not null default 5 check (programme_count between 1 and 20)
);
insert into public.tv_settings (singleton, programme_count) values (true, 5);
alter table public.tv_settings enable row level security;
revoke all on table public.tv_settings from public, anon, authenticated;
grant select on table public.tv_settings to anon, authenticated;
grant update (programme_count) on table public.tv_settings to authenticated;
create policy tv_settings_public_read on public.tv_settings for select to anon, authenticated using (true);
create policy tv_settings_super_admin_update on public.tv_settings for update to authenticated using (public.is_super_admin()) with check (public.is_super_admin());
create trigger audit_tv_settings after update on public.tv_settings for each row execute function public.audit_managed_change();
