'use client';

import { useEffect, useState } from 'react';
import { useLanguage } from '@/lib/i18n/language';
import ShelterPostsClient, { type ShelterPostsClientProps } from './ShelterPostsClient';
import ShelterDirectory from './ShelterDirectory';

export default function AdoptionSearchView(props: ShelterPostsClientProps) {
  const { t } = useLanguage();
  const [mode, setMode] = useState<'listings' | 'shelters'>('listings');

  useEffect(() => {
    const savedMode = sessionStorage.getItem('matchichi:adoption-search-mode')
      ?? sessionStorage.getItem('findme:adoption-search-mode');
    if (savedMode === 'shelters') {
      queueMicrotask(() => setMode('shelters'));
    }
    sessionStorage.removeItem('findme:adoption-search-mode');
  }, []);

  const changeMode = (nextMode: 'listings' | 'shelters') => {
    sessionStorage.setItem('matchichi:adoption-search-mode', nextMode);
    setMode(nextMode);
  };

  return (
    <div className="w-full">
      <div className="site-container">
        <div className="flex gap-6 border-b border-border pt-1 md:pt-2" role="tablist" aria-label={t('조회 대상', 'Search type')}>
          {(['listings', 'shelters'] as const).map((tab) => (
            <button key={tab} type="button" role="tab" id={`tab-${tab}`}
              aria-selected={mode === tab} aria-controls="adoption-panel" tabIndex={mode === tab ? 0 : -1}
              className="ui-tab" onClick={() => changeMode(tab)}
              onKeyDown={(event) => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                event.preventDefault();
                const next = event.key === 'Home' ? 'listings' : event.key === 'End' ? 'shelters' : tab === 'listings' ? 'shelters' : 'listings';
                changeMode(next);
                document.getElementById(`tab-${next}`)?.focus();
              }}>
              {tab === 'listings' ? t('공고 조회', 'Listings') : t('보호소 조회', 'Shelters')}
            </button>
          ))}
        </div>
        <div role="tabpanel" id="adoption-panel" aria-labelledby={`tab-${mode}`}>
          {mode === 'listings' ? <ShelterPostsClient {...props} /> : <ShelterDirectory />}
        </div>
      </div>
    </div>
  );
}
