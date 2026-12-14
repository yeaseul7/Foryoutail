-- The BEFORE trigger can still read image rows before the foreign key cascade.
create table public.community_image_cleanup (
  path text primary key,
  next_attempt_at timestamptz not null default now()
);
alter table public.community_image_cleanup enable row level security;
revoke all on public.community_image_cleanup from public, anon, authenticated;
grant select, update, delete on public.community_image_cleanup to service_role;
create index community_image_cleanup_due on public.community_image_cleanup (next_attempt_at);

create function public.queue_deleted_post_images() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.community_image_cleanup (path)
  select distinct object.name
  from (
    select coalesce(nullif(image.storage_path, ''),
      split_part(image.image_url, '/storage/v1/object/public/community-images/', 2)) as path
    from public.post_images image where image.post_id = old.id
    union
    select split_part(old.main_image_url, '/storage/v1/object/public/community-images/', 2)
  ) candidate
  join storage.objects object on object.bucket_id = 'community-images' and object.name = candidate.path
  where split_part(object.name, '/', 1) = old.author_id::text
    and not exists (
      select 1 from public.post_images other
      where other.post_id <> old.id and (other.storage_path = object.name or
        split_part(other.image_url, '/storage/v1/object/public/community-images/', 2) = object.name)
    )
    and not exists (
      select 1 from public.posts other where other.id <> old.id and
        split_part(other.main_image_url, '/storage/v1/object/public/community-images/', 2) = object.name
    )
  on conflict (path) do nothing;
  return old;
end;
$$;
revoke all on function public.queue_deleted_post_images() from public, anon, authenticated;

create trigger queue_deleted_post_images before delete on public.posts
for each row execute function public.queue_deleted_post_images();
