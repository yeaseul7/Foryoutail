-- 프로필 사진의 기존 공개 URL을 유지하고 쓰기 권한을 개인 프로필 폴더로 좁힌다.
drop policy if exists "members upload community images" on storage.objects;
drop policy if exists "members update community images" on storage.objects;
drop policy if exists "members delete community images" on storage.objects;

create policy "members manage profile images" on storage.objects
  for all to authenticated
  using (
    bucket_id = 'community-images'
    and storage.foldername(name) = array[(select auth.uid()::text), 'profile']
  )
  with check (
    bucket_id = 'community-images'
    and storage.foldername(name) = array[(select auth.uid()::text), 'profile']
  );

drop table if exists public.comment_likes, public.post_likes, public.post_images,
  public.comments, public.posts, public.community_image_cleanup;

drop function if exists public.queue_deleted_post_images(),
  public.soft_delete_comment(uuid), public.increment_post_share_count(uuid),
  public.increment_post_view_count(uuid), public.set_post_slug(),
  public.sync_comment_like_count(), public.sync_post_comment_count(),
  public.sync_post_like_count();
