begin;
alter table fortor.invites add column invite_kind text not null default 'email' check(invite_kind in ('email','link'));
alter table fortor.invites alter column email drop not null;
alter table fortor.invites add constraint invite_target_required check(email is not null or invite_kind='link');
-- A link is first bound to one email; the existing Google verification and
-- accept_invite checks still grant membership only to that verified email.
-- Runtime-only helper: a valid, live 256-bit capability is mandatory.
create function fortor.claim_invite(p_hash text,p_email text) returns void language plpgsql security definer set search_path=pg_catalog,fortor as $$
declare invitation fortor.invites;begin
 if p_hash !~ '^[a-f0-9]{64}$' or p_email is null or length(p_email)>254 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise insufficient_privilege using message='Invitation unavailable for this account';end if;
 select * into invitation from fortor.invites where token_hash=p_hash for update;
 if not found or invitation.used_at is not null or invitation.revoked_at is not null or invitation.expires_at<=now() then raise insufficient_privilege using message='Invitation unavailable for this account';end if;
 if invitation.created_by<>(select owner_id from fortor.teams where id=invitation.team_id) then raise insufficient_privilege using message='Invitation unavailable for this account';end if;
 if invitation.email is null and invitation.invite_kind='link' then
  update fortor.invites set email=lower(p_email) where id=invitation.id;
 elsif lower(invitation.email) is distinct from lower(p_email) then
  raise insufficient_privilege using message='Invitation unavailable for this account';
 end if;
end $$;
revoke all on function fortor.claim_invite(text,text) from public;
grant execute on function fortor.claim_invite(text,text) to fortor_runtime;
create or replace function fortor.accept_invite(p_hash text) returns text language plpgsql security definer set search_path=pg_catalog,fortor as $$
declare invitation fortor.invites;verified_email text;begin
 select lower(email) into verified_email from public."user" where id=fortor.actor() and "emailVerified"=true;
 if verified_email is null then raise insufficient_privilege using message='Verified account required';end if;
 select * into invitation from fortor.invites where token_hash=p_hash for update;
 if not found or invitation.email is null or invitation.revoked_at is not null or invitation.used_at is not null or invitation.expires_at<=now() or lower(invitation.email)<>verified_email then raise insufficient_privilege using message='Invitation unavailable for this account';end if;
 if invitation.created_by<>(select owner_id from fortor.teams where id=invitation.team_id) then raise insufficient_privilege using message='Invitation owner changed';end if;
 insert into fortor.members(team_id,user_id,role) values(invitation.team_id,fortor.actor(),invitation.role) on conflict(team_id,user_id) do nothing;
 update fortor.invites set used_at=now() where id=invitation.id;
 insert into fortor.audit(actor_id,team_id,action) values(fortor.actor(),invitation.team_id,'invite.accepted');return invitation.team_id;
end $$;
commit;
