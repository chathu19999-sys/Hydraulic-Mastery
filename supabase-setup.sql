-- HYDRAULIC MASTERY ENGINEERING HUB
-- Run this entire script in Supabase Dashboard > SQL Editor.
-- Then add your own admin user ID to public.admin_users (instructions in README).

create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 140),
  category text not null check (category in (
    'PDF Library',
    'Pump & Motor Gallery',
    'Calculations',
    'Technical Notes',
    'Special Resources'
  )),
  model text,
  tags text,
  description text,
  content text,
  file_name text,
  file_path text,
  file_url text,
  mime_type text,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists resources_created_at_idx on public.resources(created_at desc);
create index if not exists resources_category_idx on public.resources(category);
create index if not exists resources_published_idx on public.resources(published);

alter table public.admin_users enable row level security;
alter table public.resources enable row level security;

-- Admin status comes from this protected table, not user-editable metadata.
create or replace function public.is_hm_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users a where a.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_hm_admin() from public;
grant execute on function public.is_hm_admin() to anon, authenticated;

drop policy if exists "Admins can read admin list" on public.admin_users;
create policy "Admins can read admin list"
on public.admin_users for select to authenticated
using (public.is_hm_admin());

drop policy if exists "Public can read published resources" on public.resources;
create policy "Public can read published resources"
on public.resources for select to anon, authenticated
using (published = true or public.is_hm_admin());

drop policy if exists "Admins can insert resources" on public.resources;
create policy "Admins can insert resources"
on public.resources for insert to authenticated
with check (public.is_hm_admin());

drop policy if exists "Admins can update resources" on public.resources;
create policy "Admins can update resources"
on public.resources for update to authenticated
using (public.is_hm_admin())
with check (public.is_hm_admin());

drop policy if exists "Admins can delete resources" on public.resources;
create policy "Admins can delete resources"
on public.resources for delete to authenticated
using (public.is_hm_admin());

-- Create a PUBLIC bucket so published files can be opened by visitors.
-- Public bucket means anyone with a file URL can read/download that file.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'hm-resources',
  'hm-resources',
  true,
  26214400,
  array[
    'application/pdf',
    'image/png','image/jpeg','image/webp',
    'text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/zip',
    'application/x-zip-compressed'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view resource files" on storage.objects;
create policy "Public can view resource files"
on storage.objects for select to anon, authenticated
using (bucket_id = 'hm-resources');

drop policy if exists "Admins can upload resource files" on storage.objects;
create policy "Admins can upload resource files"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'hm-resources'
  and public.is_hm_admin()
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Admins can update own resource files" on storage.objects;
create policy "Admins can update own resource files"
on storage.objects for update to authenticated
using (
  bucket_id = 'hm-resources'
  and public.is_hm_admin()
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'hm-resources'
  and public.is_hm_admin()
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Admins can delete own resource files" on storage.objects;
create policy "Admins can delete own resource files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'hm-resources'
  and public.is_hm_admin()
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
