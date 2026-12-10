create extension if not exists pgcrypto;

create type public.app_role as enum ('admin','operator','analyst');
create type public.severity as enum ('info','low','medium','high','critical');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
create or replace function public.is_staff(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id)
$$;
create or replace function public.can_act(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role in ('admin','operator'))
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
revoke execute on function public.is_staff(uuid) from public, anon;
revoke execute on function public.can_act(uuid) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
grant execute on function public.is_staff(uuid) to authenticated, service_role;
grant execute on function public.can_act(uuid) to authenticated, service_role;

create policy "own roles or admin" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));

-- bootstrap admin: only this exact verified owner email
create or replace function public.handle_new_user_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if lower(new.email) = 'labankhisa@gmail.com' then
    insert into public.user_roles(user_id, role) values (new.id, 'admin') on conflict do nothing;
  end if;
  return new;
end $$;
create trigger on_auth_user_created_role after insert on auth.users
  for each row execute function public.handle_new_user_role();

create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  title text not null,
  severity public.severity not null default 'medium',
  status text not null default 'open',
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.security_events (
  id uuid primary key default gen_random_uuid(),
  external_id text unique,
  occurred_at timestamptz not null default now(),
  severity public.severity not null default 'info',
  category text not null,
  source text not null,
  actor text,
  ip inet,
  description text not null,
  incident_id uuid references public.incidents(id) on delete set null,
  status text not null default 'new',
  action_taken text,
  approx_lat double precision,
  approx_lon double precision,
  approx_country text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.security_events (occurred_at desc);
create index on public.security_events (severity, occurred_at desc);
create index on public.security_events (category, occurred_at desc);
create index on public.security_events (incident_id);

create table public.ip_blocks (
  id uuid primary key default gen_random_uuid(),
  ip inet not null,
  reason text not null,
  scope text not null default 'application',
  enforced boolean not null default false,
  expires_at timestamptz,
  created_by uuid,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint ip_blocks_scope check (scope in ('application','host_firewall'))
);
create index on public.ip_blocks (ip);

create table public.security_agents (
  code text primary key,
  name text not null,
  mission text not null,
  configured boolean not null default false,
  state text not null default 'NEVER EXECUTED',
  last_run_at timestamptz,
  last_result text,
  findings_count integer not null default 0,
  next_run_at timestamptz,
  heartbeat_at timestamptz,
  sort_order integer not null default 0,
  constraint agent_state check (state in ('ONLINE','IDLE','RUNNING','DEGRADED','BLOCKED','NOT CONFIGURED','NEVER EXECUTED','FAILED'))
);

create table public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  agent_code text not null references public.security_agents(code) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null,
  findings integer not null default 0,
  summary text
);
create index on public.agent_runs (agent_code, started_at desc);

create table public.backup_jobs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null,
  verification text not null default 'UNVERIFIED',
  size_bytes bigint,
  checksum text,
  restore_tested_at timestamptz,
  restore_test_passed boolean,
  notes text,
  constraint backup_verification check (verification in ('UNVERIFIED','VERIFIED_LOCAL_ONLY','VERIFIED_REMOTE','FAILED'))
);
create index on public.backup_jobs (started_at desc);

create table public.health_checks (
  component text primary key,
  status text not null,
  detail text,
  checked_at timestamptz not null default now(),
  constraint health_status check (status in ('OK','DEGRADED','DOWN','NOT CONFIGURED'))
);

-- tamper-evident audit chain
create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  action text not null,
  target text,
  payload jsonb not null default '{}'::jsonb,
  prev_hash text,
  hash text not null default ''
);
create or replace function public.audit_chain()
returns trigger language plpgsql security definer set search_path = public as $$
declare p text;
begin
  select hash into p from public.audit_log order by id desc limit 1;
  new.prev_hash := coalesce(p, 'GENESIS');
  new.at := now();
  new.hash := encode(extensions.digest(new.prev_hash || '|' || new.at::text || '|' || coalesce(new.actor::text,'system') || '|' || new.action || '|' || coalesce(new.target,'') || '|' || new.payload::text, 'sha256'), 'hex');
  return new;
end $$;
create trigger audit_chain_bi before insert on public.audit_log for each row execute function public.audit_chain();
create or replace function public.audit_immutable() returns trigger language plpgsql as $$
begin raise exception 'audit_log is append-only'; end $$;
create trigger audit_no_update before update or delete on public.audit_log for each row execute function public.audit_immutable();

create or replace function public.verify_audit_chain()
returns table(total bigint, broken_at bigint) language plpgsql stable security definer set search_path = public as $$
declare r record; p text := 'GENESIS'; n bigint := 0; h text;
begin
  if not public.is_staff(auth.uid()) then raise exception 'forbidden'; end if;
  for r in select * from public.audit_log order by id loop
    n := n + 1;
    h := encode(extensions.digest(p || '|' || r.at::text || '|' || coalesce(r.actor::text,'system') || '|' || r.action || '|' || coalesce(r.target,'') || '|' || r.payload::text, 'sha256'), 'hex');
    if r.prev_hash <> p or r.hash <> h then total := n; broken_at := r.id; return next; return; end if;
    p := r.hash;
  end loop;
  total := n; broken_at := null; return next;
end $$;
revoke execute on function public.verify_audit_chain() from public, anon;
grant execute on function public.verify_audit_chain() to authenticated;

-- grants + RLS
grant select on public.incidents, public.security_events, public.ip_blocks, public.security_agents, public.agent_runs, public.backup_jobs, public.health_checks, public.audit_log to authenticated;
grant insert, update on public.incidents, public.ip_blocks to authenticated;
grant update (status, incident_id) on public.security_events to authenticated;
grant insert on public.audit_log to authenticated;
grant all on public.incidents, public.security_events, public.ip_blocks, public.security_agents, public.agent_runs, public.backup_jobs, public.health_checks, public.audit_log to service_role;

alter table public.incidents enable row level security;
alter table public.security_events enable row level security;
alter table public.ip_blocks enable row level security;
alter table public.security_agents enable row level security;
alter table public.agent_runs enable row level security;
alter table public.backup_jobs enable row level security;
alter table public.health_checks enable row level security;
alter table public.audit_log enable row level security;

create policy "staff read" on public.incidents for select to authenticated using ((select public.is_staff((select auth.uid()))));
create policy "act insert" on public.incidents for insert to authenticated with check ((select public.can_act((select auth.uid()))));
create policy "act update" on public.incidents for update to authenticated using ((select public.can_act((select auth.uid()))));
create policy "staff read" on public.security_events for select to authenticated using ((select public.is_staff((select auth.uid()))));
create policy "act update" on public.security_events for update to authenticated using ((select public.can_act((select auth.uid()))));
create policy "staff read" on public.ip_blocks for select to authenticated using ((select public.is_staff((select auth.uid()))));
create policy "act insert" on public.ip_blocks for insert to authenticated with check ((select public.can_act((select auth.uid()))) and scope = 'application' and enforced = false);
create policy "act update" on public.ip_blocks for update to authenticated using ((select public.can_act((select auth.uid()))));
create policy "staff read" on public.security_agents for select to authenticated using ((select public.is_staff((select auth.uid()))));
create policy "staff read" on public.agent_runs for select to authenticated using ((select public.is_staff((select auth.uid()))));
create policy "staff read" on public.backup_jobs for select to authenticated using ((select public.is_staff((select auth.uid()))));
create policy "staff read" on public.health_checks for select to authenticated using ((select public.is_staff((select auth.uid()))));
create policy "staff read" on public.audit_log for select to authenticated using ((select public.is_staff((select auth.uid()))));
create policy "staff append" on public.audit_log for insert to authenticated with check ((select public.is_staff((select auth.uid()))) and actor = (select auth.uid()));

insert into public.security_agents(code,name,mission,sort_order) values
('panda_sentinel','PANDA SENTINEL','Coordinates detections and correlates events into incidents',1),
('iron_wall','IRON WALL','Enforces IP blocks and firewall policy',2),
('identity_warden','IDENTITY WARDEN','Watches sign-ins, sessions, MFA and lockouts',3),
('network_hunter','NETWORK HUNTER','Detects request anomalies and rate-limit abuse',4),
('application_guard','APPLICATION GUARD','Inspects application requests for injection and abuse',5),
('signature_hunter','SIGNATURE HUNTER','Matches traffic and files against known threat signatures',6),
('ledger_sentinel','LEDGER SENTINEL','Read-only reconciliation of KHWWC financial records',7),
('evidence_keeper','EVIDENCE KEEPER','Preserves forensic evidence and verifies the audit chain',8),
('backup_guardian','BACKUP GUARDIAN','Verifies backups and restore tests',9),
('integrity_watch','INTEGRITY WATCH','Monitors file and configuration integrity',10);

insert into public.health_checks(component,status,detail) values
('laravel_api','NOT CONFIGURED','Laravel service has not reported yet'),
('database','NOT CONFIGURED',null),('queue','NOT CONFIGURED',null),('scheduler','NOT CONFIGURED',null),
('cache','NOT CONFIGURED',null),('storage','NOT CONFIGURED',null),('host_firewall','NOT CONFIGURED','nftables/UFW adapter not connected');

alter publication supabase_realtime add table public.security_events;