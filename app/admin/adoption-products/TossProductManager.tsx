'use client';

import { type FormEvent, useEffect, useState } from 'react';
import { useAuth, useCurrentPublicProfile } from '@/lib/supabase/auth';
import { supabase } from '@/lib/supabase/client';
import { useLanguage } from '@/lib/i18n/language';

const kinds = {
  all: ['공통', 'All animals'], '417000': ['강아지', 'Dogs'],
  '422400': ['고양이', 'Cats'], '429900': ['기타 동물', 'Other animals'],
} as const;
type Pick = { id: string; name: string; url: string; animal_kind: keyof typeof kinds };
const columns = 'id,name,url,animal_kind';

export default function TossProductManager() {
  const { loading, user } = useAuth();
  const profile = useCurrentPublicProfile();
  const { t } = useLanguage();
  if (loading || (user && !profile)) return <p>{t('불러오는 중…', 'Loading…')}</p>;
  if (!user || !profile?.user?.fulladmin) return <p>{t('관리자 계정으로 로그인해주세요.', 'Please sign in with an administrator account.')}</p>;
  return <Editor key={user.uid} />;
}

function Editor() {
  const { isEnglish, t } = useLanguage();
  const [rows, setRows] = useState<Pick[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void supabase.from('toss_adoption_products').select(columns).order('created_at', { ascending: false })
      .abortSignal(controller.signal).then(({ data, error }) => {
        if (controller.signal.aborted) return;
        setLoadError(Boolean(error));
        if (!error) setRows(data as Pick[]);
      });
    return () => controller.abort();
  }, [revision]);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const name = String(fields.get('name')).trim();
    const url = String(fields.get('url')).trim();
    if (!name || !/^https:\/\/(toss\.im|toss\.shopping|shopping\.toss\.im)\/[^\s]+$/.test(url)) {
      setMessage(t('상품명과 토스쇼핑 상품 또는 쉐어링크 주소를 확인해주세요.', 'Enter a name and a Toss Shopping product or Sharelink URL.'));
      return;
    }
    setBusy(true);
    try {
      const { data, error } = await supabase.from('toss_adoption_products')
        .insert({ name, url, animal_kind: fields.get('kind') }).select(columns).single();
      if (error?.code === '23505') {
        setMessage(t('이미 등록한 링크입니다.', 'This link is already registered.'));
        return;
      }
      if (error) throw error;
      setRows(prev => [data as Pick, ...(prev ?? [])]);
      form.reset();
      setMessage(t('추천템을 등록했습니다.', 'Product added.'));
    } catch {
      setMessage(t('등록에 실패했습니다. 관리자 권한과 연결 상태를 확인해주세요.', 'Could not add the product. Check your permissions and connection.'));
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: Pick) {
    if (!window.confirm(t(`‘${row.name}’ 추천을 삭제할까요?`, `Remove “${row.name}”?`))) return;
    setBusy(true);
    try {
      const { error } = await supabase.from('toss_adoption_products').delete().eq('id', row.id).select('id').single();
      if (error) throw error;
      setRows(prev => prev?.filter(item => item.id !== row.id) ?? []);
      setMessage(t('추천템을 삭제했습니다.', 'Product removed.'));
    } catch {
      setMessage(t('삭제에 실패했습니다. 새로고침 후 다시 시도해주세요.', 'Could not remove the product. Refresh and try again.'));
    } finally {
      setBusy(false);
    }
  }

  const inputClass = 'mt-1 block w-full rounded-lg border border-border bg-white px-3 py-2';
  return <section className="mx-auto w-full max-w-2xl space-y-5 px-4 py-8">
    <h1 className="type-h1">{t('토스쇼핑 추천템 관리', 'Manage Toss Shopping picks')}</h1>
    <form onSubmit={add}>
      <fieldset disabled={busy || !rows} className="space-y-3">
        <label className="block">{t('상품명', 'Product name')}<input className={inputClass} name="name" maxLength={120} required /></label>
        <label className="block">{t('토스쇼핑 상품 링크', 'Toss Shopping product link')}<input className={inputClass} type="url" name="url" maxLength={2048} required /></label>
        <label className="block">{t('대상 동물', 'Show on listings for')}<select className={inputClass} name="kind" defaultValue="all">
          {Object.entries(kinds).map(([value, label]) => <option key={value} value={value}>{label[isEnglish ? 1 : 0]}</option>)}
        </select></label>
        <button className="rounded-lg bg-primary1 px-4 py-2 font-bold text-text1 hover:bg-primary2 disabled:opacity-50">{t('추천템 등록', 'Add product')}</button>
      </fieldset>
    </form>
    <p role="status">{message}</p>
    {loadError ? <button onClick={() => setRevision(value => value + 1)}>{t('목록 조회 실패 · 다시 시도', 'Could not load products · Retry')}</button>
      : !rows ? <p>{t('불러오는 중…', 'Loading…')}</p>
      : rows.length === 0 ? <p>{t('등록된 상품이 없습니다.', 'No products yet.')}</p>
      : <ul className="divide-y divide-border">{rows.map(row => <li key={row.id} className="flex items-center gap-3 py-3">
        <div className="min-w-0 flex-1"><span className="block text-xs text-text2">{kinds[row.animal_kind][isEnglish ? 1 : 0]}</span>
          <a href={row.url} target="_blank" rel="noopener noreferrer" className="break-words font-semibold underline">{row.name}</a>
        </div>
        <button disabled={busy} onClick={() => void remove(row)} className="shrink-0 p-2 text-alert-ink">{t('삭제', 'Remove')}</button>
      </li>)}</ul>}
  </section>;
}
