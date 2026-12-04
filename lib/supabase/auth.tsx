'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { readPublicProfile, type ProfileLookup } from '@/lib/client/publicUserProfile';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import {
  assertValidSupabaseBrowserKey,
  hasSupabaseConfig,
  loadSupabaseBrowserConfig,
  supabase,
} from '@/lib/supabase/client';

export interface AppAuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

interface RegisterResult {
  needsEmailConfirmation: boolean;
}

interface UpdateAuthProfileParams {
  displayName?: string | null;
  photoURL?: string | null;
}

interface AuthContextType {
  user: AppAuthUser | null;
  loading: boolean;
  login: (email: string) => Promise<void>;
  register: (email: string) => Promise<RegisterResult>;
  logout: () => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginWithGithub: () => Promise<void>;
  loginWithKakao: () => Promise<void>;
  updateUserProfile: (params: UpdateAuthProfileParams) => Promise<void>;
}

const CurrentProfileContext = createContext<ProfileLookup | null>(null);

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  login: async () => {},
  register: async () => ({ needsEmailConfirmation: false }),
  logout: async () => {},
  loginWithGoogle: async () => {},
  loginWithGithub: async () => {},
  loginWithKakao: async () => {},
  updateUserProfile: async () => {},
});

function ensureSupabaseConfigured() {
  assertValidSupabaseBrowserKey();
}

function mapSupabaseUser(user: SupabaseUser | null): AppAuthUser | null {
  if (!user) return null;

  const metadata = user.user_metadata ?? {};
  const displayName =
    typeof metadata.displayName === 'string'
      ? metadata.displayName
      : typeof metadata.full_name === 'string'
        ? metadata.full_name
        : typeof metadata.name === 'string'
          ? metadata.name
          : null;

  const photoURL =
    typeof metadata.photoURL === 'string'
      ? metadata.photoURL
      : typeof metadata.avatar_url === 'string'
        ? metadata.avatar_url
        : typeof metadata.picture === 'string'
          ? metadata.picture
          : null;

  return {
    uid: user.id,
    email: user.email ?? null,
    displayName,
    photoURL,
  };
}

function getRedirectTo(path: string): string | undefined {
  if (typeof window === 'undefined') return undefined;
  return `${window.location.origin}${path}`;
}

async function syncSupabasePublicUser(user: AppAuthUser, accessToken: string): Promise<void> {
  const requestSync = (token: string) => fetch('/api/supabase/users/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ nickname: user.displayName, profile_img: user.photoURL }),
  });

  let response = await requestSync(accessToken);
  if (response.status === 401) {
    const { data: current } = await supabase.auth.getSession();
    if (current.session?.user.id !== user.uid) throw new Error('로그인 계정이 변경되었습니다.');
    const { data, error } = await supabase.auth.refreshSession();
    if (!error && data.session?.user.id === user.uid) {
      response = await requestSync(data.session.access_token);
    } else if (!data.session) {
      const { data: latest } = await supabase.auth.getSession();
      if (latest.session?.access_token === accessToken) await supabase.auth.signOut({ scope: 'local' });
    }
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    throw new Error(body?.error || 'Supabase users 동기화에 실패했습니다.');
  }
}

const login = async (email: string) => {
  ensureSupabaseConfigured();

  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: getRedirectTo('/register'),
      shouldCreateUser: false,
    },
  });

  if (error) {
    throw error;
  }
};

const register = async (email: string): Promise<RegisterResult> => {
  ensureSupabaseConfigured();

  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: getRedirectTo('/register'),
      shouldCreateUser: true,
    },
  });

  if (error) {
    throw error;
  }

  return {
    needsEmailConfirmation: true,
  };
};

const logout = async () => {
  ensureSupabaseConfigured();

  const { error } = await supabase.auth.signOut();
  if (error) {
    throw error;
  }
};

const signInWithOAuthProvider = async (
  provider: 'google' | 'github' | 'kakao',
) => {
  ensureSupabaseConfigured();

  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: getRedirectTo('/register'),
    },
  });

  if (error) {
    throw error;
  }
};

const loginWithGoogle = async () => signInWithOAuthProvider('google');
const loginWithGithub = async () => signInWithOAuthProvider('github');
const loginWithKakao = async () => signInWithOAuthProvider('kakao');

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<AppAuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<ProfileLookup | null>(null);
  const [profileRevision, setProfileRevision] = useState(0);
  const uid = user?.uid;

  const lastSync = useRef<{ uid: string; key: string; result: Promise<void> } | null>(null);
  const syncProfile = useCallback((updated: AppAuthUser, token: string, edited = false) => {
    const previous = lastSync.current;
    const key = JSON.stringify([updated.uid, updated.email, updated.displayName, updated.photoURL]);
    if (previous?.key === key) return previous.result;

    // 인증 이벤트와 저장 버튼이 같은 변경을 전달하며, 연속 수정은 저장 순서를 지켜야 한다.
    const write = () => syncSupabasePublicUser(updated, token);
    const sameAccount = previous?.uid === updated.uid;
    const request = sameAccount ? previous.result.then(write, write) : write();
    const result = request.then(() => {
      if ((edited || sameAccount) && lastSync.current?.result === result) setProfileRevision((value) => value + 1);
    }).catch((error) => {
      if (lastSync.current?.result === result) lastSync.current = null;
      throw error;
    });
    lastSync.current = { uid: updated.uid, key, result };
    return result;
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    const init = async () => {
      const configured = hasSupabaseConfig || await loadSupabaseBrowserConfig();
      if (!active) return;
      if (!configured) {
        setUser(null);
        setLoading(false);
        return;
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();
      let verifiedSession = session;
      if (session) {
        const { data: verified, error: verificationError } = await supabase.auth.getUser();
        if (verificationError || !verified.user) {
          const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
          verifiedSession = refreshError ? null : refreshed.session;
          if (!verifiedSession) await supabase.auth.signOut({ scope: 'local' });
        }
      }
      if (!active) return;
      const mappedUser = mapSupabaseUser(verifiedSession?.user ?? null);
      setUser(mappedUser);
      setLoading(false);

      if (mappedUser) {
        void syncProfile(mappedUser, verifiedSession!.access_token).catch((error) => {
          console.error('Supabase public.users 초기 동기화 실패:', error);
        });
      }

      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((event, session) => {
        if (!active) return;
        if (event === 'INITIAL_SESSION' && session?.access_token === verifiedSession?.access_token) return;
        const nextUser = mapSupabaseUser(session?.user ?? null);
        if (!nextUser) {
          lastSync.current = null;
          setProfile(null);
        }
        setUser(nextUser);
        setLoading(false);

        if (nextUser) {
          void syncProfile(nextUser, session!.access_token, event === 'USER_UPDATED').catch((error) => {
            console.error('Supabase public.users 자동 동기화 실패:', error);
          });
        }
      });
      unsubscribe = () => subscription.unsubscribe();
    };

    void init();

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [syncProfile]);

  useEffect(() => {
    if (!uid) return;

    const controller = new AbortController();

    const routeByProfile = async () => {
      try {
        const result = await readPublicProfile(uid, controller.signal);
        if (controller.signal.aborted) return;

        setProfile({ uid, user: result.user, error: null });

        if (!result.hasCompletedProfile && pathname !== '/register') {
          router.replace('/register');
          return;
        }

        if (result.hasCompletedProfile && pathname === '/register') {
          router.replace('/');
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        const cause = error instanceof Error ? error : new Error('프로필 조회에 실패했습니다.');
        setProfile({ uid, user: null, error: cause });
        console.error('사용자 프로필 확인 중 오류:', cause);
      }
    };

    routeByProfile();

    return () => controller.abort();
  }, [pathname, router, uid, profileRevision]);

  const updateUserProfile = useCallback(async ({
    displayName,
    photoURL,
  }: UpdateAuthProfileParams) => {
    ensureSupabaseConfigured();

    const { data, error } = await supabase.auth.updateUser({
      data: {
        ...(displayName !== undefined
          ? { displayName, full_name: displayName }
          : {}),
        ...(photoURL !== undefined
          ? { photoURL, avatar_url: photoURL, picture: photoURL }
          : {}),
      },
    });

    if (error) {
      throw error;
    }

    const updated = mapSupabaseUser(data.user);
    const { data: { session } } = await supabase.auth.getSession();
    if (!updated || session?.user.id !== updated.uid) throw new Error('인증 세션이 변경되었습니다.');
    await syncProfile(updated, session.access_token, true);
  }, [syncProfile]);

  const value = useMemo<AuthContextType>(() => ({
    user,
    loading,
    login,
    register,
    logout,
    loginWithGoogle,
    loginWithGithub,
    loginWithKakao,
    updateUserProfile,
  }), [user, loading, updateUserProfile]);

  return (
    <AuthContext.Provider value={value}>
      <CurrentProfileContext.Provider value={profile?.uid === uid ? profile : null}>
        {children}
      </CurrentProfileContext.Provider>
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);

export const useCurrentPublicProfile = () => useContext(CurrentProfileContext);
