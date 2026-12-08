begin;
create table fortor.team_files(
 id text primary key,
 team_id text not null references fortor.teams(id) on delete cascade,
 task_id text not null,
 user_id text not null references public."user"(id),
 uploaded_by text not null references public."user"(id),
 kind text not null default 'file' check(kind='file'),
 filename text not null check(length(filename) between 1 and 240 and lower(filename) like '%.pdf'),
 size bigint not null check(size between 5 and 20971520),
 drive_id text not null unique,
 ready boolean not null default false,
 upload_until timestamptz,
 created_at timestamptz not null default now(),
 archived_at timestamptz
);
create index team_files_work on fortor.team_files(team_id,task_id,created_at desc) where archived_at is null;
revoke all on fortor.team_files from public;
do $$ declare r text;begin foreach r in array array['anon','authenticated'] loop if exists(select 1 from pg_roles where rolname=r) then execute format('revoke all on fortor.team_files from %I',r);end if;end loop;end $$;
alter table fortor.team_files enable row level security;
alter table fortor.team_files force row level security;
create policy team_file_read on fortor.team_files for select to fortor_app using(
 fortor.role_for(team_id) is not null and exists(select 1 from fortor.teams t where t.id=team_id and t.data->'tasks' @> jsonb_build_array(jsonb_build_object('id',task_id)))
);
create policy team_file_insert on fortor.team_files for insert to fortor_app with check(
 fortor.role_for(team_id) in ('owner','editor') and uploaded_by=fortor.actor() and not ready and archived_at is null and
 exists(select 1 from fortor.teams t where t.id=team_id and t.owner_id=user_id and t.data->'tasks' @> jsonb_build_array(jsonb_build_object('id',task_id)))
);
create policy team_file_update on fortor.team_files for update to fortor_app using(fortor.role_for(team_id) in ('owner','editor')) with check(fortor.role_for(team_id) in ('owner','editor'));
grant select,insert on fortor.team_files to fortor_app;
grant update(ready,upload_until,archived_at) on fortor.team_files to fortor_app;
create function fortor.team_file_changed() returns trigger language plpgsql set search_path=pg_catalog,fortor as $$ begin
 if new.ready is distinct from old.ready or new.archived_at is distinct from old.archived_at then
  update fortor.teams set data=data where id=new.team_id;
 end if;return new;
end $$;
revoke all on function fortor.team_file_changed() from public;
create trigger team_file_changed after update on fortor.team_files for each row execute function fortor.team_file_changed();
commit;
