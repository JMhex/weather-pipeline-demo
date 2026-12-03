-- Saved towns, one row per town per visitor.
-- Each visitor signs in anonymously; row-level security limits every row to its owner.
create table public.saved_places (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 100),
  latitude double precision not null,
  longitude double precision not null,
  note text check (note is null or length(note) <= 280),
  created_at timestamptz not null default now()
);

alter table public.saved_places enable row level security;

create policy "owner can read"   on public.saved_places for select to authenticated using (owner = auth.uid());
create policy "owner can insert" on public.saved_places for insert to authenticated with check (owner = auth.uid());
create policy "owner can update" on public.saved_places for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
create policy "owner can delete" on public.saved_places for delete to authenticated using (owner = auth.uid());
