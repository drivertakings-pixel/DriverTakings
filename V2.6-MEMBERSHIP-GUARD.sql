-- Additive guard for installations with legacy authenticated write grants.
-- Service-role billing functions and owner-run signup triggers are unaffected.
begin;
create or replace function public.dt_guard_plan_write() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if current_user in ('anon','authenticated') then
    raise exception 'Membership changes require the billing service' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create or replace trigger dt_guard_plan_write
before insert or update or delete on public.memberships
for each row execute function public.dt_guard_plan_write();
commit;
