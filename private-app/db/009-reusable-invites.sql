begin;
alter table fortor.invites add column max_uses integer not null default 1 check(max_uses between 1 and 100);
alter table fortor.invites add column use_count integer not null default 0 check(use_count>=0 and use_count<=max_uses);
alter table fortor.invites add constraint email_invite_single_use check(invite_kind='link' or max_uses=1);
create table fortor.invite_claims(invite_id text not null references fortor.invites(id) on delete cascade,email text not null,expires_at timestamptz not null,primary key(invite_id,email));
create index invite_claims_email on fortor.invite_claims(email,expires_at);
create table fortor.invite_redemptions(invite_id text not null references fortor.invites(id) on delete cascade,email text not null,user_id text references public."user"(id) on delete set null,accepted_at timestamptz not null default now(),primary key(invite_id,email));
alter table fortor.invite_claims enable row level security;alter table fortor.invite_claims force row level security;
alter table fortor.invite_redemptions enable row level security;alter table fortor.invite_redemptions force row level security;
revoke all on fortor.invite_claims,fortor.invite_redemptions from public,fortor_app,fortor_runtime;
do $$ declare r text;begin for r in select rolname from pg_roles where rolname in ('anon','authenticated') loop execute format('revoke all on fortor.invite_claims,fortor.invite_redemptions from %I',r);end loop;end $$;
create or replace function fortor.claim_invite(p_hash text,p_email text) returns void language plpgsql security definer set search_path=pg_catalog,fortor as $$
declare invitation fortor.invites;begin
 if p_hash !~ '^[a-f0-9]{64}$' or p_email is null or length(p_email)>254 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise insufficient_privilege using message='Invitation unavailable for this account';end if;
 select * into invitation from fortor.invites where token_hash=p_hash for update;
 if not found or invitation.used_at is not null or invitation.revoked_at is not null or invitation.expires_at<=now() or invitation.use_count>=invitation.max_uses then raise insufficient_privilege using message='Invitation unavailable for this account';end if;
 if invitation.created_by<>(select owner_id from fortor.teams where id=invitation.team_id) then raise insufficient_privilege using message='Invitation unavailable for this account';end if;
 if invitation.max_uses=1 then
  if invitation.email is null and invitation.invite_kind='link' then update fortor.invites set email=lower(p_email) where id=invitation.id;
  elsif lower(invitation.email) is distinct from lower(p_email) then raise insufficient_privilege using message='Invitation unavailable for this account';end if;
 else
  if exists(select 1 from fortor.invite_redemptions where invite_id=invitation.id and email=lower(p_email)) then
   if not exists(select 1 from fortor.members m join public."user" u on u.id=m.user_id where m.team_id=invitation.team_id and lower(u.email)=lower(p_email)) then raise insufficient_privilege using message='Invitation unavailable for this account';end if;
   return;
  end if;
  insert into fortor.invite_claims(invite_id,email,expires_at) values(invitation.id,lower(p_email),least(invitation.expires_at,now()+interval '15 minutes')) on conflict(invite_id,email) do update set expires_at=excluded.expires_at;
 end if;
end $$;
create or replace function fortor.accept_invite(p_hash text) returns text language plpgsql security definer set search_path=pg_catalog,fortor as $$
declare invitation fortor.invites;verified_email text;begin
 select lower(email) into verified_email from public."user" where id=fortor.actor() and "emailVerified"=true;
 if verified_email is null then raise insufficient_privilege using message='Verified account required';end if;
 select * into invitation from fortor.invites where token_hash=p_hash for update;
 if not found or invitation.revoked_at is not null or invitation.used_at is not null or invitation.expires_at<=now() or invitation.use_count>=invitation.max_uses then raise insufficient_privilege using message='Invitation unavailable for this account';end if;
 if invitation.created_by<>(select owner_id from fortor.teams where id=invitation.team_id) then raise insufficient_privilege using message='Invitation owner changed';end if;
 if invitation.max_uses=1 then
  if invitation.email is null or lower(invitation.email)<>verified_email then raise insufficient_privilege using message='Invitation unavailable for this account';end if;
 else
  if exists(select 1 from fortor.members where team_id=invitation.team_id and user_id=fortor.actor()) then return invitation.team_id;end if;
  if exists(select 1 from fortor.invite_redemptions where invite_id=invitation.id and email=verified_email) or not exists(select 1 from fortor.invite_claims where invite_id=invitation.id and email=verified_email and expires_at>now()) then raise insufficient_privilege using message='Invitation unavailable for this account';end if;
  insert into fortor.invite_redemptions(invite_id,email,user_id) values(invitation.id,verified_email,fortor.actor());
  delete from fortor.invite_claims where invite_id=invitation.id and email=verified_email;
 end if;
 insert into fortor.members(team_id,user_id,role) values(invitation.team_id,fortor.actor(),invitation.role) on conflict(team_id,user_id) do nothing;
 update fortor.invites set use_count=use_count+1,used_at=case when use_count+1>=max_uses then now() else null end where id=invitation.id;
 insert into fortor.audit(actor_id,team_id,action) values(fortor.actor(),invitation.team_id,'invite.accepted');return invitation.team_id;
end $$;
create or replace function fortor.can_sign_in(p_email text) returns boolean language sql stable security definer set search_path=pg_catalog,fortor as $$
 select exists(select 1 from fortor.owner_binding o join public."user" u on u.id=o.user_id where lower(u.email)=lower(p_email))
 or exists(select 1 from fortor.members m join public."user" u on u.id=m.user_id where lower(u.email)=lower(p_email))
 or exists(select 1 from fortor.invites where lower(email)=lower(p_email) and max_uses=1 and used_at is null and revoked_at is null and expires_at>now())
 or exists(select 1 from fortor.invite_claims c join fortor.invites i on i.id=c.invite_id where c.email=lower(p_email) and c.expires_at>now() and i.expires_at>now() and i.used_at is null and i.revoked_at is null and i.use_count<i.max_uses and not exists(select 1 from fortor.invite_redemptions r where r.invite_id=i.id and r.email=c.email))
$$;
commit;
