'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import { FaCheck, FaGear, FaHeart, FaPen, FaXmark } from 'react-icons/fa6';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useLanguage } from '@/lib/i18n/language';
import { type AppAuthUser, useAuth, useCurrentPublicProfile } from '@/lib/supabase/auth';
import { loadSupabaseBrowserConfig, supabase } from '@/lib/supabase/client';
import PageFooter from '@/packages/components/base/PageFooter';
import Loading from '@/packages/components/base/Loading';
import PageTemplate from '@/packages/components/base/PageTemplate';
import LikedAnimalList from '@/packages/components/shelter/LikedAnimalList';

const MAX_PROFILE_IMAGE_BYTES = 5 * 1024 * 1024;

async function makeProfileImage(file: File): Promise<Blob> {
  const image = document.createElement('img');
  const objectUrl = URL.createObjectURL(file);
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Image decode failed'));
      image.src = objectUrl;
    });
    const sourceSize = Math.min(image.naturalWidth, image.naturalHeight);
    const sourceX = (image.naturalWidth - sourceSize) / 2;
    const sourceY = (image.naturalHeight - sourceSize) / 2;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is unavailable');
    context.drawImage(image, sourceX, sourceY, sourceSize, sourceSize, 0, 0, 512, 512);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Image conversion failed')), 'image/jpeg', 0.82));
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function profileStoragePath(url: string | null, userId: string): string | null {
  if (!url) return null;
  const marker = '/storage/v1/object/public/community-images/';
  try {
    const pathname = new URL(url).pathname;
    const index = pathname.indexOf(marker);
    if (index < 0) return null;
    const path = decodeURIComponent(pathname.slice(index + marker.length));
    return path.startsWith(`${userId}/profile/`) ? path : null;
  } catch {
    return null;
  }
}

export default function MyPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  useEffect(() => {
    if (!loading && !user) router.replace('/');
  }, [loading, router, user]);
  if (loading || !user) return <main className="page-container-full"><PageTemplate><Loading /></PageTemplate></main>;
  return <MyProfile key={user.uid} user={user} />;
}

function MyProfile({ user }: { user: AppAuthUser }) {
  const router = useRouter();
  const { logout, updateUserProfile } = useAuth();
  const profile = useCurrentPublicProfile();
  const { photoURL, nickname } = useUserProfile();
  const { t } = useLanguage();
  const menuRef = useRef<HTMLDivElement>(null);
  const profileInputRef = useRef<HTMLInputElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [savedName, setSavedName] = useState<string | null>(null);
  const [namePending, setNamePending] = useState(false);
  const [savedPhoto, setSavedPhoto] = useState<string | null>(null);
  const [photoPending, setPhotoPending] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menuOpen]);

  const handleLogout = async () => {
    await logout();
    router.replace('/');
  };

  const saveNickname = async () => {
    const normalizedName = nameDraft.trim();
    if (namePending || normalizedName.length < 2 || normalizedName.length > 30) {
      if (!namePending) window.alert(t('닉네임은 2~30자로 입력해주세요.', 'Enter a nickname between 2 and 30 characters.'));
      return;
    }
    setNamePending(true);
    try {
      await updateUserProfile({ displayName: normalizedName });
      setSavedName(normalizedName);
      setEditingName(false);
    } catch {
      window.alert(t('닉네임을 수정하지 못했습니다.', 'Could not update your nickname.'));
    } finally {
      setNamePending(false);
    }
  };

  const updateProfilePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || photoPending) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      window.alert(t('JPG, PNG, WebP 이미지만 사용할 수 있습니다.', 'Only JPG, PNG, and WebP images are supported.'));
      return;
    }
    if (file.size > MAX_PROFILE_IMAGE_BYTES) {
      window.alert(t('프로필 사진은 5MB 이하여야 합니다.', 'Profile images must be 5 MB or smaller.'));
      return;
    }

    setPhotoPending(true);
    let uploadedPath: string | null = null;
    try {
      if (!(await loadSupabaseBrowserConfig())) throw new Error('Supabase is not configured');
      const profileImage = await makeProfileImage(file);
      uploadedPath = `${user.uid}/profile/${crypto.randomUUID()}.jpg`;
      const { error: uploadError } = await supabase.storage.from('community-images').upload(uploadedPath, profileImage, { contentType: 'image/jpeg', upsert: false });
      if (uploadError) throw uploadError;
      const nextPhotoUrl = supabase.storage.from('community-images').getPublicUrl(uploadedPath).data.publicUrl;
      await updateUserProfile({ photoURL: nextPhotoUrl });
      const oldPath = profileStoragePath(savedPhoto || photoURL, user.uid);
      setSavedPhoto(nextPhotoUrl);
      if (oldPath && oldPath !== uploadedPath) await supabase.storage.from('community-images').remove([oldPath]);
    } catch (error) {
      console.error('프로필 사진 수정 실패:', error);
      if (uploadedPath) await supabase.storage.from('community-images').remove([uploadedPath]);
      window.alert(t('프로필 사진을 수정하지 못했습니다.', 'Could not update your profile image.'));
    } finally {
      setPhotoPending(false);
    }
  };

  const deleteAccount = async () => {
    if (deleting || !window.confirm(t('계정을 탈퇴할까요? 이 작업은 복구할 수 없습니다.', 'Delete your account? This cannot be undone.'))) return;
    setDeleting(true);
    try {
      if (!(await loadSupabaseBrowserConfig())) throw new Error('Supabase is not configured');
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('No session');
      const response = await fetch('/api/account', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!response.ok) throw new Error('Account deletion failed');
      await supabase.auth.signOut();
      router.replace('/');
      router.refresh();
    } catch {
      window.alert(t('회원 탈퇴에 실패했습니다.', 'Could not delete your account.'));
      setDeleting(false);
    }
  };

  const displayName = savedName || nickname || user.displayName || user.email?.split('@')[0] || t('사용자', 'User');
  const displayPhoto = savedPhoto || photoURL;

  return (
    <main className="page-container-full">
      <PageTemplate>
        <section className="mx-auto w-full max-w-5xl flex-1 py-[var(--section-gap)]">
          <div className="relative flex items-center gap-4 pb-6 pr-12 sm:gap-8">
            <button type="button" disabled={photoPending} onClick={() => profileInputRef.current?.click()} className="group relative flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-primary-soft text-2xl font-semibold text-primary-ink disabled:cursor-wait sm:h-28 sm:w-28" aria-label={t('프로필 사진 수정', 'Edit profile image')}>
              <span className="absolute inset-0 overflow-hidden rounded-full">
                {displayPhoto ? <Image src={displayPhoto} alt="" fill sizes="112px" className={`object-cover transition ${photoPending ? 'opacity-50' : 'group-hover:brightness-90'}`} /> : displayName.slice(0, 1).toUpperCase()}
              </span>
              <span className="absolute bottom-0 right-0 z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-text1 text-xs text-white sm:h-8 sm:w-8" aria-hidden><FaPen /></span>
              {photoPending && <span className="absolute inset-0 z-20 flex items-center justify-center rounded-full bg-black/30 text-xs font-bold text-white">{t('저장 중', 'Saving')}</span>}
            </button>
            <input ref={profileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void updateProfilePhoto(event)} hidden aria-label={t('프로필 사진 선택', 'Choose profile photo')} />
            <div className="min-w-0 flex-1">
              {editingName ? <div className="flex max-w-sm items-center gap-1.5">
                <input value={nameDraft} onChange={(event) => setNameDraft(event.target.value.slice(0, 30))} onKeyDown={(event) => { if (event.key === 'Enter') void saveNickname(); if (event.key === 'Escape') setEditingName(false); }} maxLength={30} autoFocus aria-label={t('닉네임', 'Nickname')} className="min-w-0 flex-1 border-b border-primary1 bg-transparent py-1 text-xl font-semibold text-text1 outline-none sm:text-2xl" />
                <button type="button" disabled={namePending} onClick={() => void saveNickname()} className="rounded-full p-2 text-primary-ink hover:bg-primary-soft disabled:opacity-50" aria-label={t('저장', 'Save')}><FaCheck aria-hidden /></button>
                <button type="button" disabled={namePending} onClick={() => setEditingName(false)} className="rounded-full p-2 text-text2 hover:bg-surface-muted" aria-label={t('취소', 'Cancel')}><FaXmark aria-hidden /></button>
              </div> : <div className="flex min-w-0 items-center gap-2">
                <h1 className="type-h1 truncate">{displayName}</h1>
                <button type="button" onClick={() => { setNameDraft(displayName); setEditingName(true); }} className="shrink-0 rounded-full p-2 text-sm text-text2 transition hover:bg-surface-muted hover:text-primary-ink" aria-label={t('닉네임 수정', 'Edit nickname')}><FaPen aria-hidden /></button>
              </div>}
              <p className="mt-1 truncate text-sm text-text2">{user.email}</p>
            </div>
            <div ref={menuRef} className="absolute right-3 top-0 sm:right-8">
              <button type="button" onClick={() => setMenuOpen((open) => !open)} className="rounded-full p-2.5 text-xl text-text2 transition hover:bg-surface-muted" aria-label={t('계정 설정', 'Account settings')}><FaGear aria-hidden /></button>
              {menuOpen && <div className="absolute right-0 top-12 z-20 w-36 overflow-hidden rounded-xl border border-border bg-white py-1 text-sm font-bold shadow-dropdown">
                {profile?.user?.fulladmin && <Link href="/admin/adoption-products" className="block px-4 py-2.5 text-text1 hover:bg-surface-muted">{t('추천템 관리', 'Adoption picks')}</Link>}
                <button type="button" onClick={() => void handleLogout()} className="block w-full px-4 py-2.5 text-left text-text1 hover:bg-surface-muted">{t('로그아웃', 'Log out')}</button>
                <button type="button" disabled={deleting} onClick={() => void deleteAccount()} className="block w-full px-4 py-2.5 text-left text-alert-ink hover:bg-alert/10 disabled:opacity-50">{deleting ? t('탈퇴 중...', 'Deleting...') : t('회원 탈퇴', 'Delete account')}</button>
              </div>}
            </div>
          </div>

          <h2 className="flex items-center gap-2 border-t border-border px-4 py-4 text-sm font-bold text-text1">
            <FaHeart aria-hidden />{t('찜한 동물', 'Saved animals')}
          </h2>
          <LikedAnimalList userId={user.uid} compact />
        </section>
      </PageTemplate>
      <PageFooter />
    </main>
  );
}
