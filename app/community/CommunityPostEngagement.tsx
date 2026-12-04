'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { FaHeart, FaRegComment, FaRegHeart, FaShare } from 'react-icons/fa6';
import { useLanguage } from '@/lib/i18n/language';
import type { CommunityFeedPost } from '@/lib/server/community-posts';
import { useAuth } from '@/lib/supabase/auth';
import { readPostLike, setPostLiked } from '@/lib/client/communityLikes';

function PostLikeButton({ postId, count }: { postId: string; count: number }) {
  const { user } = useAuth();
  const userId = user?.uid;
  const { t } = useLanguage();
  const [liked, setLiked] = useState<boolean | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const [writeFailed, setWriteFailed] = useState(false);
  const [updatedCount, setUpdatedCount] = useState<{ base: number; value: number } | null>(null);
  const visibleCount = updatedCount?.base === count ? updatedCount.value : count;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    readPostLike(userId, postId).then((value) => {
      if (active) setLiked(value);
    }).catch(() => {
      if (active) setLoadFailed(true);
    });
    return () => { active = false; };
  }, [postId, userId, attempt]);

  const toggle = async () => {
    if (!user) {
      window.alert(t('로그인 후 좋아요를 누를 수 있어요.', 'Log in to like a post.'));
      return;
    }
    if (loadFailed) {
      setLoadFailed(false);
      setAttempt((value) => value + 1);
      return;
    }
    if (liked === null || pending) return;
    const nextLiked = !liked;
    setWriteFailed(false);
    setPending(true);
    setLiked(nextLiked);
    setUpdatedCount({ base: count, value: Math.max(0, visibleCount + (nextLiked ? 1 : -1)) });
    try {
      await setPostLiked(postId, nextLiked, user.uid);
    } catch {
      setWriteFailed(true);
      setLiked(liked);
      setUpdatedCount(updatedCount);
    } finally {
      setPending(false);
    }
  };

  const retryLabel = t('좋아요 다시 불러오기', 'Retry loading likes');
  return (
    <>
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={pending || Boolean(userId && liked === null && !loadFailed)}
        aria-label={loadFailed ? retryLabel : t(`좋아요 ${visibleCount}개`, `${visibleCount} likes`)}
        aria-pressed={liked ?? false}
        className={`inline-flex items-center gap-1.5 transition disabled:opacity-60 ${liked ? 'text-[#e75d68]' : 'hover:text-[#e75d68]'}`}
      >
        {liked ? <FaHeart className="text-xl" aria-hidden /> : <FaRegHeart className="text-xl" aria-hidden />}
        {loadFailed ? retryLabel : visibleCount}
      </button>
      {writeFailed && <span role="status" className="text-xs text-alert">{t('좋아요를 저장하지 못했어요. 다시 시도해주세요.', 'Could not save your like. Try again.')}</span>}
    </>
  );
}

export default function CommunityPostEngagement({ post, inFeed = false }: { post: CommunityFeedPost; inFeed?: boolean }) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [shareCount, setShareCount] = useState<number | null>(null);
  const [sharePending, setSharePending] = useState(false);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(copiedTimer.current), []);

  const sharePost = async () => {
    if (sharePending) return;
    setSharePending(true);

    try {
      const url = `${window.location.origin}/community/${post.slug}`;
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
      else {
        const textarea = document.createElement('textarea');
        textarea.value = url;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.append(textarea);
        textarea.select();
        document.execCommand('copy');
        textarea.remove();
      }

      const response = await fetch(`/api/community/posts/${encodeURIComponent(post.slug)}/share`, { method: 'POST' });
      if (!response.ok) throw new Error('Share count failed');
      const body = await response.json() as { shareCount?: number };
      if (typeof body.shareCount !== 'number') throw new Error('Share count failed');
      setShareCount(body.shareCount);
      setCopied(true);
      window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      window.alert(t('링크를 복사하지 못했습니다.', 'Could not copy the link.'));
    } finally {
      setSharePending(false);
    }
  };

  return (
    <div className={`mx-5 flex items-center gap-5 text-xs font-semibold text-[#817873] sm:mx-7 ${inFeed ? 'py-4' : 'pb-4 pt-1'}`}>
      <PostLikeButton key={`${user?.uid ?? 'guest'}:${post.id}`} postId={post.id} count={post.likesCount} />
      <Link aria-label={t(`댓글 ${post.commentCount}개`, `${post.commentCount} comments`)} href={inFeed ? `/community/${post.slug}#comments` : '#comments'} className="inline-flex items-center gap-1.5 transition hover:text-[#332d2a]">
        <FaRegComment className="text-xl" aria-hidden />
        {post.commentCount}
      </Link>
      <button type="button" onClick={() => void sharePost()} disabled={sharePending} className="inline-flex items-center gap-1.5 transition hover:text-primary1 disabled:opacity-50" aria-label={t('게시물 링크 복사', 'Copy post link')}>
        <FaShare className="text-xl" aria-hidden />
        {copied ? t('복사됨', 'Copied') : shareCount ?? post.shareCount}
      </button>
    </div>
  );
}
