-- Pellicule 02. Execute after 001 in the Supabase SQL Editor.
begin;
alter table public.photos add column if not exists hidden boolean not null default false;
revoke update, delete on public.photos from public, anon, authenticated;

-- Only the original creator can request a visibility change.
create or replace function public.set_photo_hidden(photo_path text, hide boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.photos p set hidden = hide
  from public.events e
  where p.path = photo_path and e.id = p.event_id and e.owner_id = auth.uid();
  if not found then
    raise exception 'Moderation denied' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.set_photo_hidden(text,boolean) from public,anon;
grant execute on function public.set_photo_hidden(text,boolean) to authenticated;

alter policy member_photos on public.photos using (
  exists (select from public.events e where e.id = photos.event_id
    and (not photos.hidden or e.owner_id = (select auth.uid())))
);

-- Separate helper avoids recursion with register_photo. Only the uploader
-- can read a pending upload, and only while a participant.
create or replace function pellicule_private.can_read_object(object_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.events e
    join public.participants m on m.event_id = e.id and m.user_id = auth.uid()
    left join public.photos p on p.path = object_path and p.event_id = e.id
    where e.id::text = split_part(object_path,'/',1)
      and (e.owner_id = auth.uid() or p.hidden = false
        or (p.path is null and split_part(object_path,'/',2) = auth.uid()::text))
  );
$$;
revoke all on function pellicule_private.can_read_object(text) from public,anon;
grant execute on function pellicule_private.can_read_object(text) to authenticated;
alter policy pellicule_read on storage.objects using (
  bucket_id = 'pellicule' and pellicule_private.can_read_object(name)
);

-- Exercise real owner and guest accounts if an album has both.
-- No files are modified. Test changes are rolled back before commit.
do $test$
declare
  host uuid;
  guest uuid;
  target text;
  album uuid;
begin
  select e.owner_id,m.user_id,p.path,e.id into host,guest,target,album
  from public.events e join public.participants m on m.event_id=e.id
  join public.photos p on p.event_id=e.id
  where m.user_id<>e.owner_id and not p.hidden
  order by (m.user_id=p.uploader_id) desc, p.created_at desc limit 1;
  if target is null then
    perform set_config('pellicule.result','Migration OK. Test à relancer avec un invité et une photo.',false);
    return;
  end if;
  begin
    set local role authenticated;
    perform set_config('request.jwt.claim.sub',guest::text,true);
    if not exists(select from public.photos where path=target)
      or not exists(select from storage.objects where bucket_id='pellicule' and name=target)
      then raise exception 'Guest read failed'; end if;
    begin
      perform public.set_photo_hidden(target,true);
      raise exception 'Guest moderation allowed';
    exception when insufficient_privilege then null;
    end;
    perform set_config('request.jwt.claim.sub',host::text,true);
    perform public.set_photo_hidden(target,true);
    if not exists(select from public.photos where path=target and hidden)
      or not exists(select from storage.objects where bucket_id='pellicule' and name=target)
      then raise exception 'Owner read failed'; end if;
    perform set_config('request.jwt.claim.sub',guest::text,true);
    if exists(select from public.photos where path=target)
      or exists(select from storage.objects where bucket_id='pellicule' and name=target)
      then raise exception 'Hidden photo exposed'; end if;
    perform set_config('request.jwt.claim.sub',host::text,true);
    perform public.set_photo_hidden(target,false);
    reset role;
    -- Simulate a non-member by temporarily removing the guest in this subtransaction.
    delete from public.participants where event_id=album and user_id=guest;
    set local role authenticated;
    perform set_config('request.jwt.claim.sub',guest::text,true);
    if exists(select from public.events where id=album)
      or exists(select from public.photos where path=target)
      or exists(select from storage.objects where bucket_id='pellicule' and name=target)
      then raise exception 'Non-member access'; end if;
    raise exception using errcode='P3001',message='Rollback test only';
  exception when sqlstate 'P3001' then null;
  end;
  perform set_config('pellicule.result','OK — organisateur, invité, non-membre et stockage privé',false);
end;
$test$;
notify pgrst, 'reload schema';
commit;

select current_setting('pellicule.result', true) as resultat,
       exists (select 1 from information_schema.columns where table_schema='public' and table_name='photos' and column_name='hidden' and data_type='boolean') as colonne_hidden_ok,
       to_regprocedure('public.set_photo_hidden(text,boolean)') is not null as fonction_ok;
