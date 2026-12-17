-- Deny-by-default. Only the server (service_role) can touch these tables.
-- RLS is enabled with NO policies for anon/authenticated, so they can read and write nothing.
alter table public.file_visibility  enable row level security;
alter table public.download_records enable row level security;
alter table public.app_settings     enable row level security;
alter table public.audit_logs       enable row level security;
alter table public.admin_sessions   enable row level security;
alter table public.rate_limits      enable row level security;

revoke all on public.file_visibility, public.download_records, public.app_settings,
  public.audit_logs, public.admin_sessions, public.rate_limits from anon, authenticated;
grant usage on schema public to service_role;
grant select, insert, update, delete on public.file_visibility, public.download_records, public.app_settings,
  public.audit_logs, public.admin_sessions, public.rate_limits to service_role;

revoke all on function public.hit_rate_limit(text,int,int) from public, anon, authenticated;
revoke all on function public.search_records(text,text,text,date,date,text,text,int,int) from public, anon, authenticated;
revoke all on function public.dashboard_stats() from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text,int,int) to service_role;
grant execute on function public.search_records(text,text,text,date,date,text,text,int,int) to service_role;
grant execute on function public.dashboard_stats() to service_role;
