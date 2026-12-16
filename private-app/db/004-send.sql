create table fortor.send_items(
 id text primary key,
 user_id text not null references public."user"(id),
 kind text not null check(kind in ('text','file')),
 title text not null default '' check(length(title)<=150),
 body text not null default '' check(length(body)<=100000),
 filename text not null default '' check(length(filename)<=240),
 size bigint not null default 0 check(size between 0 and 104857600),
 drive_id text,
 ready boolean not null default false,
 upload_until timestamptz,
 created_at timestamptz not null default now(),
 archived_at timestamptz,
 share_hash text unique,
 share_expires_at timestamptz,
 check((kind='text' and drive_id is null and size=0) or (kind='file' and drive_id is not null)),
 check((share_hash is null)=(share_expires_at is null))
);
create index send_owner_created on fortor.send_items(user_id,created_at desc);
alter table fortor.send_items enable row level security;
alter table fortor.send_items force row level security;
create policy send_owner on fortor.send_items for all to fortor_app
 using(user_id=fortor.actor() and fortor.is_owner())
 with check(user_id=fortor.actor() and fortor.is_owner());
grant select,insert on fortor.send_items to fortor_app;
grant update(ready,upload_until,archived_at,share_hash,share_expires_at) on fortor.send_items to fortor_app;
create role fortor_send_reader nologin noinherit;
grant fortor_send_reader to fortor_runtime;
grant usage on schema fortor to fortor_send_reader;
grant select on fortor.send_items to fortor_send_reader;
create policy send_link_reader on fortor.send_items for select to fortor_send_reader
 using(ready and archived_at is null and share_expires_at>now() and
  share_hash=nullif(current_setting('fortor.send_hash',true),''));
