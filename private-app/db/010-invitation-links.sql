begin;
alter table fortor.invites add column encrypted_token text;
-- Only the runtime may inspect status, and only with the full hashed capability.
create function fortor.invitation_status(p_hash text) returns jsonb language plpgsql security definer set search_path=pg_catalog,fortor as $$
declare i fortor.invites;begin
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then return jsonb_build_object('status','unavailable');end if;
 select * into i from fortor.invites where token_hash=p_hash;
 if not found then return jsonb_build_object('status','unavailable');end if;
 return jsonb_build_object('status',case when i.revoked_at is not null then 'revoked' when i.expires_at<=now() then 'expired' when i.used_at is not null or i.use_count>=i.max_uses then 'used' else 'available' end,'maxUses',i.max_uses,'useCount',case when i.used_at is not null and i.use_count=0 then 1 else i.use_count end,'expiresAt',i.expires_at);
end $$;
revoke all on function fortor.invitation_status(text) from public;
grant execute on function fortor.invitation_status(text) to fortor_runtime;
commit;
