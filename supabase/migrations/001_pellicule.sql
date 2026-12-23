begin;
create schema pellicule_private;
revoke all on schema pellicule_private from public, anon, authenticated;

create table public.events (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(btrim(name)) between 1 and 80),
 event_date date not null,
 owner_id uuid not null references auth.users,
 created_at timestamptz not null default now()
);
create table public.participants (
 event_id uuid references public.events on delete cascade,
 user_id uuid references auth.users on delete cascade,
 joined_at timestamptz not null default now(),
 primary key(event_id,user_id)
);
create table pellicule_private.invites (
 event_id uuid primary key references public.events on delete cascade,
 digest bytea unique not null,
 revoked_at timestamptz
);
create table public.photos (
 path text primary key,
 event_id uuid not null references public.events on delete cascade,
 uploader_id uuid not null default auth.uid() references auth.users,
 created_at timestamptz not null default now()
);
create index photos_gallery on public.photos(event_id,created_at desc);
alter table public.events enable row level security;
alter table public.participants enable row level security;
alter table public.photos enable row level security;
alter table pellicule_private.invites enable row level security;
revoke all on public.events,public.participants,public.photos from public,anon,authenticated;
grant select on public.events,public.participants,public.photos to authenticated;
grant insert(path,event_id) on public.photos to authenticated;

create policy self_only on public.participants for select to authenticated
 using (user_id = (select auth.uid()));
create policy member_events on public.events for select to authenticated
 using (exists(select from public.participants p where p.event_id=events.id and p.user_id=auth.uid()));
create policy member_photos on public.photos for select to authenticated
 using (exists(select from public.participants p where p.event_id=photos.event_id and p.user_id=auth.uid()));

create function public.create_party(title text, day date) returns text
language plpgsql security definer set search_path='' as $$
declare
 uid uuid := auth.uid();
 eid uuid;
 token text := replace(gen_random_uuid()::text || gen_random_uuid()::text,'-','');
begin
 if uid is null then raise exception 'Authentication required'; end if;
 insert into public.events(name,event_date,owner_id) values(btrim(title),day,uid) returning id into eid;
 insert into public.participants(event_id,user_id) values(eid,uid);
 insert into pellicule_private.invites(event_id,digest) values(eid,sha256(convert_to(token,'UTF8')));
 return token;
end;
$$;

create function public.join_party(token text) returns uuid
language plpgsql security definer set search_path='' as $$
declare
 eid uuid;
 uid uuid := auth.uid();
begin
 select event_id into eid from pellicule_private.invites
 where digest=sha256(convert_to(token,'UTF8')) and revoked_at is null;
 if uid is null or eid is null then raise exception 'Invalid invitation' using errcode='42501'; end if;
 insert into public.participants(event_id,user_id) values(eid,uid) on conflict do nothing;
 return eid;
end;
$$;
revoke execute on function public.create_party(text,date),public.join_party(text) from public,anon;
grant execute on function public.create_party(text,date),public.join_party(text) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('pellicule','pellicule',false,5242880,array['image/jpeg','image/png','image/webp']);

create policy pellicule_read on storage.objects for select to authenticated
 using (bucket_id='pellicule' and exists(
 select from public.participants p where p.user_id=auth.uid() and p.event_id::text=split_part(objects.name,'/',1)));
create policy pellicule_upload on storage.objects for insert to authenticated
 with check (bucket_id='pellicule' and exists(
 select from public.participants p where p.user_id=auth.uid()
 and objects.name ~ ('^'||p.event_id::text||'/'||p.user_id::text||'/[a-f0-9-]{36}[.](jpg|png|webp)$')));

create policy register_photo on public.photos for insert to authenticated
 with check (uploader_id=auth.uid() and split_part(path,'/',1)=event_id::text
 and split_part(path,'/',2)=auth.uid()::text
 and exists(select from storage.objects o where o.bucket_id='pellicule'
 and o.name=photos.path and o.owner_id=auth.uid()::text));
commit;
