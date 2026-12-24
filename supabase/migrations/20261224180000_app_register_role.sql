-- Lets the app-role function record the portal a person signs in to.
begin;

create function public.app_register_role(
  p_uid text, p_email text, p_email_verified boolean, p_name text, p_role text
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_role text;
begin
  -- The next Firebase sync fills in the rest.
  insert into public.firebase_users (uid, email, email_verified, display_name, created_at)
  values (p_uid, p_email, p_email_verified, nullif(trim(p_name), ''), now())
  on conflict (uid) do nothing;

  select role into v_role from public.firebase_users where uid = p_uid and removed_at is null for update;
  if not found or v_role is not null then
    return v_role;
  end if;

  -- Someone could sign up with the email of a buddy an admin added. Until that email is
  -- verified, leave the account for an admin to sort. Accounts without an email go there too.
  if p_role = 'buddy' and (
    p_email is null or (
      not p_email_verified
      and exists (select 1 from public.local_buddies where lower(email) = lower(p_email))
    )
  ) then
    return null;
  end if;

  perform public.admin_assign_role(p_uid, p_role);
  return p_role;
end;
$$;

revoke execute on function public.app_register_role(text, text, boolean, text, text)
  from public, anon, authenticated;
grant execute on function public.app_register_role(text, text, boolean, text, text) to service_role;

commit;
