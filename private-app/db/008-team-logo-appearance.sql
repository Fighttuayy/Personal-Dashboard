begin;
create or replace function fortor.guard_team() returns trigger language plpgsql set search_path=pg_catalog,fortor as $$ begin
 if new.id<>old.id or new.owner_id<>old.owner_id then raise insufficient_privilege using message='Team identity is immutable';end if;
 if fortor.role_for(old.id)<>'owner' and (
  new.data->>'name' is distinct from old.data->>'name' or new.data->>'description' is distinct from old.data->>'description' or
  coalesce(new.data->>'logo','') is distinct from coalesce(old.data->>'logo','') or
  coalesce(new.data->>'logoLight','') is distinct from coalesce(old.data->>'logoLight','') or
  coalesce(new.data->>'logoScale','100') is distinct from coalesce(old.data->>'logoScale','100')
 ) then raise insufficient_privilege using message='Only the owner can change team settings';end if;
 new.version=old.version+1;new.updated_at=now();return new;
end $$;
commit;
