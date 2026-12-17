-- Bovine's Day: database setup.
-- Paste this whole file into Supabase → SQL Editor → New query → Run. Safe to run again.

-- One table holds every synced record (tasks, completions, settings, …) as JSON.
-- New features in later phases don't need database changes.
create table if not exists public.records (
  user_id    uuid    not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text    not null,          -- 'task' | 'completion' | 'settings' | …
  id         text    not null,
  data       jsonb   not null,
  updated_at bigint  not null,          -- client time in ms; newest copy wins
  deleted    boolean not null default false,
  rev        bigint  not null default 0, -- server change counter, used to pull "what's new"
  primary key (user_id, kind, id)
);

create sequence if not exists public.records_rev_seq;

create or replace function public.records_bump_rev() returns trigger
language plpgsql as $$
begin
  new.rev := nextval('public.records_rev_seq');
  return new;
end $$;

drop trigger if exists records_bump_rev on public.records;
create trigger records_bump_rev before insert or update on public.records
  for each row execute function public.records_bump_rev();

create index if not exists records_user_rev on public.records (user_id, rev);

-- Row Level Security: each signed-in user can only ever see and change their own rows.
alter table public.records enable row level security;

drop policy if exists "own rows: read" on public.records;
create policy "own rows: read" on public.records for select to authenticated using (user_id = auth.uid());
drop policy if exists "own rows: insert" on public.records;
create policy "own rows: insert" on public.records for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "own rows: update" on public.records;
create policy "own rows: update" on public.records for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Upload a batch of changes. A row only replaces the stored one if it is newer.
create or replace function public.push_records(rows jsonb) returns void
language sql security invoker set search_path = '' as $$
  insert into public.records (user_id, kind, id, data, updated_at, deleted)
  select auth.uid(), r->>'kind', r->>'id', r->'data', (r->>'updated_at')::bigint, coalesce((r->>'deleted')::boolean, false)
  from jsonb_array_elements(rows) as r
  on conflict (user_id, kind, id) do update
    set data = excluded.data, updated_at = excluded.updated_at, deleted = excluded.deleted
    where public.records.updated_at < excluded.updated_at;
$$;

revoke all on function public.push_records(jsonb) from public, anon;
grant execute on function public.push_records(jsonb) to authenticated;
grant usage on sequence public.records_rev_seq to authenticated;
grant select, insert, update on public.records to authenticated;
