-- Run this first in the Supabase SQL editor, then policies.sql.
create table if not exists public.file_visibility (
  file_id    text primary key check (file_id ~ '^[A-Za-z0-9_-]{3,200}$'),
  visibility text not null default 'private' check (visibility in ('public','private')),
  updated_at timestamptz not null default now()
);
create table if not exists public.download_records (
  id            bigint generated always as identity primary key,
  full_name     text not null check (char_length(full_name) between 2 and 100),
  email         text not null check (char_length(email) between 5 and 254),
  file_name     text not null,
  file_id       text not null,
  ip            text,
  downloaded_at timestamptz not null default now(),
  download_date date not null,
  download_time time not null
);
create index if not exists download_records_at_idx on public.download_records (downloaded_at desc);
create index if not exists download_records_date_idx on public.download_records (download_date);

create table if not exists public.app_settings (
  key text primary key, value jsonb not null, updated_at timestamptz not null default now()
);
create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  action text not null, detail jsonb not null default '{}', ip text,
  created_at timestamptz not null default now()
);
create table if not exists public.admin_sessions (
  id_hash text primary key, csrf_token text not null, expires_at timestamptz not null
);
create table if not exists public.rate_limits (
  key text primary key, hits int not null, window_start timestamptz not null
);

-- Atomic fixed-window rate limiter. Returns false once the limit is exceeded.
create or replace function public.hit_rate_limit(p_key text, p_max int, p_window_seconds int)
returns boolean language plpgsql security invoker set search_path = public as $$
declare n int;
begin
  insert into rate_limits as r (key, hits, window_start) values (p_key, 1, now())
  on conflict (key) do update set
    hits = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning hits into n;
  -- occasional housekeeping
  if random() < 0.01 then
    delete from rate_limits where window_start < now() - interval '2 days';
    delete from admin_sessions where expires_at < now();
  end if;
  return n <= p_max;
end $$;

-- Parameterised search. strpos avoids LIKE wildcards; no dynamic SQL.
create or replace function public.search_records(
  p_name text, p_email text, p_file text, p_from date, p_to date,
  p_sort text, p_dir text, p_limit int, p_offset int)
returns table (id bigint, full_name text, email text, file_name text, file_id text, ip text,
  downloaded_at timestamptz, download_date date, download_time time, total_count bigint)
language sql stable security invoker set search_path = public as $$
  select d.id, d.full_name, d.email, d.file_name, d.file_id, d.ip, d.downloaded_at,
         d.download_date, d.download_time, count(*) over() as total_count
  from download_records d
  where (p_name  is null or strpos(lower(d.full_name), lower(p_name)) > 0)
    and (p_email is null or strpos(lower(d.email), lower(p_email)) > 0)
    and (p_file  is null or strpos(lower(d.file_name), lower(p_file)) > 0 or d.file_id = p_file)
    and (p_from  is null or d.download_date >= p_from)
    and (p_to    is null or d.download_date <= p_to)
  order by
    case when p_dir = 'asc'  and p_sort = 'full_name' then lower(d.full_name) end asc,
    case when p_dir = 'desc' and p_sort = 'full_name' then lower(d.full_name) end desc,
    case when p_dir = 'asc'  and p_sort = 'email' then d.email end asc,
    case when p_dir = 'desc' and p_sort = 'email' then d.email end desc,
    case when p_dir = 'asc'  and p_sort = 'file_name' then lower(d.file_name) end asc,
    case when p_dir = 'desc' and p_sort = 'file_name' then lower(d.file_name) end desc,
    case when p_dir = 'asc'  and p_sort = 'id' then d.id end asc,
    case when p_dir = 'desc' and p_sort = 'id' then d.id end desc,
    case when p_dir = 'asc'  and p_sort = 'downloaded_at' then d.downloaded_at end asc,
    d.downloaded_at desc, d.id desc
  limit least(greatest(p_limit, 1), 1000) offset greatest(p_offset, 0)
$$;

create or replace function public.dashboard_stats()
returns json language sql stable security invoker set search_path = public as $$
  select json_build_object('downloads', count(*), 'visitors', count(distinct email)) from download_records
$$;
