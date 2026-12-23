begin;
create table if not exists pellicule_private.party_codes(
 event_id uuid primary key references pellicule_private.invites(event_id) on delete cascade,
 code text unique not null,
 expires_at timestamptz not null
);
create table if not exists pellicule_private.code_limits(
 uid uuid primary key references auth.users on delete cascade,
 until_at timestamptz not null, attempts integer not null
);
alter table pellicule_private.party_codes enable row level security;
alter table pellicule_private.code_limits enable row level security;
revoke all on pellicule_private.party_codes,pellicule_private.code_limits from public,anon,authenticated;

create or replace function public.show_party_code(eid uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 item pellicule_private.party_codes%rowtype;
 alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
 candidate text;
 bytes bytea;
begin
 perform 1 from public.events e join pellicule_private.invites i on i.event_id=e.id
 where e.id=eid and e.owner_id=auth.uid() and i.revoked_at is null for update of i;
 if not found then raise exception 'Forbidden' using errcode='42501'; end if;
 select * into item from pellicule_private.party_codes where event_id=eid;
 if not found or item.expires_at<=now() then
   for retry in 1..10 loop
     bytes:=uuid_send(gen_random_uuid());
     candidate:='';
     for n in 0..5 loop
       candidate:=candidate||substr(alphabet,1+(get_byte(bytes,n)%32),1);
     end loop;
     begin
       insert into pellicule_private.party_codes values(eid,candidate,now()+interval '24 hours')
       on conflict(event_id) do update set code=excluded.code, expires_at=excluded.expires_at
       returning * into item;
       exit;
     exception when unique_violation then
       if retry=10 then raise; end if;
     end;
   end loop;
 end if;
 return jsonb_build_object('code',item.code,'expires_at',item.expires_at);
end;
$$;

create or replace function public.join_by_code(entry text) returns text
language plpgsql security definer set search_path='' as $$
declare
 who uuid:=auth.uid();
 eid uuid;
 tries integer;
begin
 if who is null then raise exception 'Forbidden' using errcode='42501'; end if;
 insert into pellicule_private.code_limits as l values(who,now()+interval '5 minutes',1)
 on conflict(uid) do update set
 attempts=case when l.until_at<=now() then 1 else least(11,l.attempts+1) end,
 until_at=case when l.until_at<=now() then now()+interval '5 minutes' else l.until_at end
 returning attempts into tries;
 if tries>10 then return 'limited'; end if;
 select c.event_id into eid from pellicule_private.party_codes c
 join pellicule_private.invites i on i.event_id=c.event_id
 where c.code=upper(trim(entry)) and c.expires_at>now() and i.revoked_at is null;
 if not found then return 'invalid'; end if;
 insert into public.participants(event_id,user_id) values(eid,who) on conflict do nothing;
 return eid::text;
end;
$$;
revoke all on function public.show_party_code(uuid), public.join_by_code(text) from public,anon;
grant execute on function public.show_party_code(uuid), public.join_by_code(text) to authenticated;
notify pgrst,'reload schema';
commit;
select to_regprocedure('public.show_party_code(uuid)') is not null as creation_ok,
       to_regprocedure('public.join_by_code(text)') is not null as acces_ok;
