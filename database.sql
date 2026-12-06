begin;

create table public.tasks (
  id bigint generated always as identity primary key,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text,
  completed boolean not null default false
);

alter table public.tasks enable row level security;
revoke all on public.tasks from public, anon, authenticated;
grant select, insert, update, delete on public.tasks to anon;
create policy demo_read_tasks on public.tasks for select to anon using (true);
create policy demo_add_tasks on public.tasks for insert to anon with check (true);
create policy demo_edit_tasks on public.tasks for update to anon using (true) with check (true);
create policy demo_delete_tasks on public.tasks for delete to anon using (true);

commit;
