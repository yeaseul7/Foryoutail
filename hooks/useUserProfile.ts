import { useState, useEffect } from 'react';
import { readPublicProfile, type ProfileLookup } from '@/lib/client/publicUserProfile';
import { useAuth, useCurrentPublicProfile } from '@/lib/supabase/auth';

interface UserProfileData {
  photoURL: string | null;
  nickname: string;
  loading: boolean;
  error: Error | null;
}

function useProfileById(uid: string | null): ProfileLookup | null {
  const [profile, setProfile] = useState<ProfileLookup | null>(null);
  useEffect(() => {
    if (!uid) return;
    const controller = new AbortController();
    readPublicProfile(uid, controller.signal).then(({ user }) => {
      if (!controller.signal.aborted) setProfile({ uid, user, error: null });
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      const cause = error instanceof Error ? error : new Error('사용자 조회에 실패했습니다.');
      setProfile({ uid, user: null, error: cause });
    });
    return () => controller.abort();
  }, [uid]);
  return profile?.uid === uid ? profile : null;
}

export function useUserProfile(
  userId?: string | null,
  fallbackName?: string,
  fallbackPhotoURL?: string | null,
): UserProfileData {
  const { user } = useAuth();
  const currentProfile = useCurrentPublicProfile();
  const otherId = userId && userId !== user?.uid ? userId : null;
  const otherProfile = useProfileById(otherId);
  const lookup = otherId ? otherProfile : currentProfile;
  const self = otherId ? null : user;
  const row = lookup?.user;
  const missingName = self && !row ? 'User' : '탈퇴한 사용자';

  return {
    photoURL: row ? row.profile_img || null : self?.photoURL || fallbackPhotoURL || null,
    nickname: row?.nickname || self?.displayName || fallbackName || (lookup ? missingName : ''),
    loading: Boolean((otherId || self) && !lookup),
    error: lookup?.error ?? null,
  };
}

/**
 * 여러 사용자의 프로필 정보를 한 번에 가져오는 커스텀 훅
 * @param userIds - 가져올 사용자들의 uid 배열
 * @returns Map<string, { nickname: string; photoURL: string | null }> - userId를 키로 하는 프로필 정보 맵
 */
export function useUserProfiles(
  userIds: (string | null | undefined)[],
): Map<string, { nickname: string; photoURL: string | null }> {
  const { user } = useAuth();
  const [authorInfoMap, setAuthorInfoMap] = useState<
    Map<string, { nickname: string; photoURL: string | null }>
  >(new Map());

  useEffect(() => {
    const fetchAuthorInfo = async () => {
      const uniqueAuthorIds = [
        ...new Set(
          userIds
            .filter((id): id is string => typeof id === 'string')
            .map((id) => id.trim())
            .filter(Boolean),
        ),
      ];

      if (uniqueAuthorIds.length === 0) return;

      const authorIdsToFetch = uniqueAuthorIds.filter(
        (authorId) => !authorInfoMap.has(authorId),
      );

      if (authorIdsToFetch.length === 0) return;

      try {
        const response = await fetch(
          `/api/supabase/users/sync?ids=${encodeURIComponent(
            authorIdsToFetch.join(','),
          )}`,
        );
        if (!response.ok) {
          throw new Error('사용자 목록 조회에 실패했습니다.');
        }

        const result = (await response.json()) as {
          users?: Array<{
            id: string;
            nickname: string | null;
            profile_img: string | null;
          }>;
        };

        const nextMap = new Map(authorInfoMap);
        const fetchedMap = new Map(
          (result.users ?? []).map((item) => [item.id, item]),
        );

        authorIdsToFetch.forEach((authorId) => {
          const fetched = fetchedMap.get(authorId);
          if (fetched) {
            nextMap.set(authorId, {
              nickname:
                fetched.nickname ||
                (authorId === user?.uid ? user.displayName : null) ||
                '탈퇴한 사용자',
              photoURL: fetched.profile_img || null,
            });
            return;
          }

          if (authorId === user?.uid) {
            nextMap.set(authorId, {
              nickname: user.displayName || 'User',
              photoURL: user.photoURL || null,
            });
            return;
          }

          nextMap.set(authorId, {
            nickname: '탈퇴한 사용자',
            photoURL: null,
          });
        });

        setAuthorInfoMap(nextMap);
      } catch (error) {
        console.error('작성자 정보 일괄 가져오기 실패:', error);
      }
    };

    fetchAuthorInfo();
  }, [authorInfoMap, userIds, user]);

  return authorInfoMap;
}
