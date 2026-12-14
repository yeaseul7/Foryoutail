'use client';

import ModalDialog from '@/packages/components/common/ModalDialog';
import { useState } from 'react';
import { MdClose, MdEditNote } from 'react-icons/md';
import { useLanguage } from '@/lib/i18n/language';
import FeedbackForm from './FeedbackForm';
import FeedbackList from './FeedbackList';

export default function FeedbackPageContent() {
  const { t } = useLanguage();
  const [writeOpen, setWriteOpen] = useState(false);

  return (
    <div className="mx-auto w-full max-w-4xl py-5 sm:py-10">
      <section className="mb-5 flex items-center justify-between gap-4 px-1 sm:mb-7">
          <div>
            <h1 className="type-h1 text-text1">{t('건의함', 'Feedback')}</h1>
            <p className="mt-1 text-sm text-text2">{t('서비스에 대한 의견과 문의를 확인해보세요.', 'Browse suggestions and inquiries about the service.')}</p>
          </div>
          <button type="button" onClick={() => setWriteOpen(true)} className="ui-button ui-button-primary h-10 shrink-0">
            <MdEditNote className="h-5 w-5" aria-hidden />
            {t('문의하기', 'New inquiry')}
          </button>
      </section>

      <FeedbackList />

      {writeOpen && (
        <ModalDialog label={t('문의 작성', 'Write an inquiry')} className="backdrop:bg-black/35 sm:p-4" onDismiss={() => setWriteOpen(false)} dismissOnBackdrop>
          <div className="modal-panel relative max-w-xl">
            <button type="button" onClick={() => setWriteOpen(false)} className="absolute right-4 top-4 z-10 rounded-full p-2 text-text2 transition hover:bg-primary-soft" aria-label={t('닫기', 'Close')}>
              <MdClose className="h-5 w-5" aria-hidden />
            </button>
            <FeedbackForm />
          </div>
        </ModalDialog>
      )}
    </div>
  );
}
