-- Paste this whole file into Supabase > SQL Editor > New query, then click Run.
create table if not exists toasts (
  id bigint generated always as identity primary key,
  brand text not null,
  key text not null,
  fresh int not null,
  burnt int not null,
  remix int not null,
  score int not null,
  self boolean not null default false,
  founder text,
  cc text,
  ref text,
  day text not null,
  ts bigint not null
);
alter table toasts enable row level security;
create policy "anyone can read" on toasts for select using (true);
create policy "anyone can add" on toasts for insert with check (
  length(brand) <= 40 and fresh between 0 and 100 and burnt between 0 and 100 and remix between 0 and 100
);
