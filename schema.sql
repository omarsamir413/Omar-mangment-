create table public.kanban_workspaces (
 owner_id uuid primary key default auth.uid() references auth.users on delete cascade,
 revision uuid not null, settings jsonb not null, updated_at timestamptz default now()
);
create table public.kanban_boards (
 owner_id uuid default auth.uid() references public.kanban_workspaces on delete cascade,
 board_id text, position bigint not null, name text not null, activity jsonb not null,
 primary key(owner_id,board_id)
);
create table public.kanban_columns (
 owner_id uuid default auth.uid(), board_id text, id text, position bigint not null, title text not null, details jsonb not null,
 primary key(owner_id,board_id,id),
 foreign key(owner_id,board_id) references public.kanban_boards on delete cascade
);
create table public.kanban_tasks (
 owner_id uuid default auth.uid(), board_id text, id text, position bigint not null, title text not null, details jsonb not null,
 primary key(owner_id,board_id,id),
 foreign key(owner_id,board_id) references public.kanban_boards on delete cascade
);
alter table public.kanban_workspaces enable row level security;
revoke all on public.kanban_workspaces from public, anon, authenticated;
grant select,insert,update,delete on public.kanban_workspaces to authenticated;
create policy own_data on public.kanban_workspaces for all to authenticated using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
alter table public.kanban_boards enable row level security;
revoke all on public.kanban_boards from public, anon, authenticated;
grant select,insert,update,delete on public.kanban_boards to authenticated;
create policy own_data on public.kanban_boards for all to authenticated using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
alter table public.kanban_columns enable row level security;
revoke all on public.kanban_columns from public, anon, authenticated;
grant select,insert,update,delete on public.kanban_columns to authenticated;
create policy own_data on public.kanban_columns for all to authenticated using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
alter table public.kanban_tasks enable row level security;
revoke all on public.kanban_tasks from public, anon, authenticated;
grant select,insert,update,delete on public.kanban_tasks to authenticated;
create policy own_data on public.kanban_tasks for all to authenticated using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
create function public.save_kanban(payload jsonb, previous uuid, next_id uuid)
returns uuid language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 if previous is null then
   insert into kanban_workspaces(revision,settings) values(next_id,payload-'boards') on conflict do nothing;
 else
   update kanban_workspaces set settings=payload-'boards', revision=next_id,updated_at=now()
   where owner_id=auth.uid() and revision=previous;
 end if;
 if not found then
   if exists(select from kanban_workspaces where owner_id=auth.uid() and revision=next_id) then return next_id; end if;
   raise sqlstate 'PT409' using message='Workspace changed';
 end if;
 if coalesce(jsonb_array_length(payload->'boards'),0)=0 then raise exception 'Missing boards'; end if;
 delete from kanban_boards where owner_id=auth.uid();
 insert into kanban_boards(board_id,position,name,activity)
 select item->>'id',ord,item->>'name',item->'activity' from jsonb_array_elements(payload->'boards') with ordinality as boards(item,ord);
 insert into kanban_columns(board_id,id,position,title,details)
 select board->>'id',item->>'id',ord,item->>'title',item-'title'-'id'
 from jsonb_array_elements(payload->'boards') board cross join lateral jsonb_array_elements(board->'columns') with ordinality as entries(item,ord);
 insert into kanban_tasks(board_id,id,position,title,details)
 select board->>'id',item->>'id',ord,item->>'title',item-'title'-'id'
 from jsonb_array_elements(payload->'boards') board cross join lateral jsonb_array_elements(board->'tasks') with ordinality as entries(item,ord);
 return next_id;
end $$;
create function public.load_kanban() returns jsonb language sql stable security invoker set search_path=public,pg_temp as $$
 select jsonb_build_object('revision',revision,'payload',settings || jsonb_build_object('boards',(
 select jsonb_agg(jsonb_build_object('id',board_id,'name',name,'activity',activity,
 'columns',coalesce((select jsonb_agg(details || jsonb_build_object('id',id,'title',title) order by position) from kanban_columns entries where entries.owner_id=boards.owner_id and entries.board_id=boards.board_id),'[]'),
 'tasks',coalesce((select jsonb_agg(details || jsonb_build_object('id',id,'title',title) order by position) from kanban_tasks entries where entries.owner_id=boards.owner_id and entries.board_id=boards.board_id),'[]')
 ) order by position) from kanban_boards boards where boards.owner_id=workspace.owner_id)))
 from kanban_workspaces workspace where owner_id=auth.uid()
$$;
revoke execute on function public.save_kanban(jsonb,uuid,uuid), public.load_kanban() from public,anon;
grant execute on function public.save_kanban(jsonb,uuid,uuid), public.load_kanban() to authenticated;
