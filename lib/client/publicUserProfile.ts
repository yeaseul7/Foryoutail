import type { PublicUserProfile } from '@/lib/server/supabase-admin';

export interface ProfileLookup {
  uid: string;
  user: PublicUserProfile | null;
  error: Error | null;
}

export async function readPublicProfile(uid: string, signal: AbortSignal) {
  const response = await fetch(`/api/supabase/users/sync?id=${encodeURIComponent(uid)}`, { signal });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || '사용자 프로필을 불러오지 못했습니다.');
  }
  const body = await response.json() as { user: PublicUserProfile | null; hasCompletedProfile: boolean };
  if (typeof body?.hasCompletedProfile !== 'boolean' || (body.user !== null && body.user?.id !== uid)) {
    throw new Error('사용자 프로필 응답을 확인하지 못했습니다.');
  }
  return body;
}
