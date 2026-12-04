import { loadSupabaseBrowserConfig, supabase } from '@/lib/supabase/client';

interface LikeBatch {
  postIds: Set<string>;
  result: Promise<Set<string>>;
}

const batches = new Map<string, LikeBatch>();
const MAX_IDS_PER_REQUEST = 50;

export async function readPostLike(userId: string, postId: string): Promise<boolean> {
  let batch = batches.get(userId);
  if (!batch || batch.postIds.size >= MAX_IDS_PER_REQUEST) {
    const postIds = new Set<string>();
    // 같은 렌더에서 추가된 카드만 묶고, 다음 화면에서는 서버 상태를 다시 읽는다.
    const result = Promise.resolve().then(async () => {
      if (batches.get(userId)?.postIds === postIds) batches.delete(userId);
      if (!(await loadSupabaseBrowserConfig())) throw new Error('Supabase is not configured');
      const { data, error } = await supabase.from('post_likes').select('post_id')
        .eq('user_id', userId).in('post_id', [...postIds]);
      if (error) throw error;
      return new Set<string>((data ?? []).map((row) => row.post_id));
    });
    batch = { postIds, result };
    batches.set(userId, batch);
  }
  batch.postIds.add(postId);
  return (await batch.result).has(postId);
}

export async function setPostLiked(postId: string, liked: boolean, expectedUserId: string) {
  const { data, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  const user = data.session?.user;
  if (!user || user.id !== expectedUserId) throw new Error('로그인 계정이 변경되었습니다.');
  const { error } = liked
    ? await supabase.from('post_likes').insert({ post_id: postId, user_id: user.id })
    : await supabase.from('post_likes').delete().eq('post_id', postId).eq('user_id', user.id);
  if (error) throw error;
}
