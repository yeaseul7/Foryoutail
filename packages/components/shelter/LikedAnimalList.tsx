'use client';

import { useAuth } from '@/lib/supabase/auth';
import { supabase } from '@/lib/supabase/client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Loading from '../base/Loading';
import { ShelterAnimalItem, ShelterAnimalRow } from '@/packages/type/postType';
import AbandonedCard from '../base/AbandonedCard';
import { useLanguage } from '@/lib/i18n/language';
import CardImage from '../common/CardImage';
import { normalizeAnimalImageUrl, shouldBypassNextImageOptimization } from '@/packages/utils/imageSource';

function mapAnimalRow(row: Pick<ShelterAnimalRow, 'id'> & Partial<ShelterAnimalRow>): ShelterAnimalItem {
  const popfiles = Array.isArray(row.popfiles)
    ? row.popfiles.filter(
      (file): file is string => typeof file === 'string' && file.trim() !== '',
    )
    : [];

  return {
    id: row.id,
    desertionNo: row.desertion_no?.trim(),
    careRegNo: row.care_reg_no?.trim() || undefined,
    noticeNo: row.notice_no?.trim() || undefined,
    noticeSdt: row.notice_sdt?.trim() || undefined,
    noticeEdt: row.notice_edt?.trim() || undefined,
    happenDt: row.happen_dt?.trim() || undefined,
    happenPlace: row.happen_place?.trim() || undefined,
    processState: row.process_state?.trim() || undefined,
    kindCd: row.kind_cd?.trim() || undefined,
    kindNm: row.kind_nm?.trim() || undefined,
    kindFullNm: row.kind_full_nm?.trim() || undefined,
    upKindNm: row.up_kind_nm?.trim() || undefined,
    upKindCd: row.up_kind_cd?.trim() || undefined,
    colorCd: row.color_cd?.trim() || undefined,
    age: row.age?.trim() || undefined,
    weight: row.weight?.trim() || undefined,
    birthYear: row.birth_year ?? undefined,
    weightKg: row.weight_kg ?? undefined,
    sexCd: row.sex_cd?.trim() || undefined,
    neuterYn: row.neuter_yn?.trim() || undefined,
    specialMark: row.special_mark?.trim() || undefined,
    rfidCd: row.rfid_cd?.trim() || undefined,
    updTm: row.upd_tm?.trim() || undefined,
    endReason: row.end_reason?.trim() || undefined,
    careNm: row.care_nm?.trim() || undefined,
    careTel: row.care_tel?.trim() || undefined,
    careAddr: row.care_addr?.trim() || undefined,
    orgNm: row.org_nm?.trim() || undefined,
    careOwnerNm: row.care_owner_nm?.trim() || undefined,
    sfeSoci: row.sfe_soci?.trim() || undefined,
    sfeHealth: row.sfe_health?.trim() || undefined,
    etcBigo: row.etc_bigo?.trim() || undefined,
    vaccinationChk: row.vaccination_chk?.trim() || undefined,
    healthChk: row.health_chk?.trim() || undefined,
    adptnTitle: row.adptn_title?.trim() || undefined,
    adptnSDate: row.adptn_s_date?.trim() || undefined,
    adptnEDate: row.adptn_e_date?.trim() || undefined,
    adptnConditionLimitTxt:
      row.adptn_condition_limit_txt?.trim() || undefined,
    adptnTxt: row.adptn_txt?.trim() || undefined,
    adptnImg: row.adptn_img?.trim() || undefined,
    sprtTitle: row.sprt_title?.trim() || undefined,
    sprtSDate: row.sprt_s_date?.trim() || undefined,
    sprtEDate: row.sprt_e_date?.trim() || undefined,
    sprtConditionLimitTxt:
      row.sprt_condition_limit_txt?.trim() || undefined,
    sprtTxt: row.sprt_txt?.trim() || undefined,
    sprtImg: row.sprt_img?.trim() || undefined,
    srvcTitle: row.srvc_title?.trim() || undefined,
    srvcSDate: row.srvc_s_date?.trim() || undefined,
    srvcEDate: row.srvc_e_date?.trim() || undefined,
    srvcConditionLimitTxt:
      row.srvc_condition_limit_txt?.trim() || undefined,
    srvcTxt: row.srvc_txt?.trim() || undefined,
    srvcImg: row.srvc_img?.trim() || undefined,
    evntTitle: row.evnt_title?.trim() || undefined,
    evntSDate: row.evnt_s_date?.trim() || undefined,
    evntEDate: row.evnt_e_date?.trim() || undefined,
    evntConditionLimitTxt:
      row.evnt_condition_limit_txt?.trim() || undefined,
    evntTxt: row.evnt_txt?.trim() || undefined,
    evntImg: row.evnt_img?.trim() || undefined,
    popfile: popfiles[0] || undefined,
    popfile1: popfiles[0] || undefined,
    popfile2: popfiles[1] || undefined,
    popfile3: popfiles[2] || undefined,
    popfile4: popfiles[3] || undefined,
    popfile5: popfiles[4] || undefined,
    popfile6: popfiles[5] || undefined,
    popfile7: popfiles[6] || undefined,
    popfile8: popfiles[7] || undefined,
  };
}

export default function LikedAnimalList({ userId, compact = false }: { userId?: string; compact?: boolean }) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const targetUserId = userId || user?.uid;
  if (!targetUserId) {
    return <div className="py-12 text-center text-gray-500">{t('사용자 정보를 불러올 수 없습니다.', 'Unable to load user information.')}</div>;
  }
  return <SavedAnimals key={targetUserId} userId={targetUserId} compact={compact} />;
}

async function fetchSavedAnimals(userId: string, compact: boolean, signal: AbortSignal) {
  const { data: likes, error: likesError } = await supabase
    .from('animal_likes')
    .select('animal_id')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .abortSignal(signal);
  if (likesError) throw likesError;

  const ids: string[] = (likes ?? []).map((like) => String(like.animal_id ?? '').trim()).filter(Boolean);
  if (!ids.length || signal.aborted) return [];

  const animals = supabase.from('animals');
  const query = compact ? animals.select('id,desertion_no,care_nm,org_nm,popfiles') : animals.select('*');
  const { data, error } = await query
    .in('id', ids)
    .abortSignal(signal);
  if (error) throw error;
  const byId = new Map((data ?? []).map((row) => [row.id, mapAnimalRow(row)]));
  return ids.map((id) => byId.get(id)).filter((animal): animal is ShelterAnimalItem => Boolean(animal));
}

function SavedAnimals({ userId, compact }: { userId: string; compact: boolean }) {
  const { t } = useLanguage();
  const [animals, setAnimals] = useState<ShelterAnimalItem[] | 'error' | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchSavedAnimals(userId, compact, controller.signal)
      .then((items) => { if (!controller.signal.aborted) setAnimals(items); })
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.error('좋아요한 동물 조회 중 오류 발생:', error);
        setAnimals('error');
      });
    return () => controller.abort();
  }, [userId, compact, attempt]);

  if (animals === null) return <Loading />;

  if (animals === 'error') {
    return (
      <div className="py-12 text-center text-gray-500">
        <p role="alert">{t('찜한 동물을 불러오지 못했습니다.', 'Could not load saved animals.')}</p>
        <button type="button" className="mt-3 font-semibold text-primary1" onClick={() => {
          setAnimals(null);
          setAttempt((value) => value + 1);
        }}>{t('다시 불러오기', 'Try again')}</button>
      </div>
    );
  }

  if (animals.length === 0) {
    return (
      <div className="py-12 text-center text-gray-500">
        {t('좋아요한 구조 동물이 없습니다.', 'You have not saved any animals yet.')}
      </div>
    );
  }

  if (compact) {
    return (
      <ul className="grid w-full grid-cols-2 gap-1 sm:grid-cols-3 sm:gap-2" aria-label={t('찜한 구조 동물 목록', 'Saved shelter animals')}>
        {animals.map((animal) => {
          const image = normalizeAnimalImageUrl(animal.popfile || animal.popfile1 || '/static/images/notfound_img_700.jpg');
          const shelterName = animal.careNm?.trim() || animal.orgNm?.trim() || t('보호소 확인', 'Check shelter');
          return <li key={animal.id}><Link
            href={`/${animal.desertionNo}`}
            target="_blank"
            rel="noopener noreferrer"
            className="group relative block aspect-square overflow-hidden bg-[#f5f2ef]"
            aria-label={t(`${shelterName} 동물 공고 보기`, `View animal listing from ${shelterName}`)}
          >
            <CardImage src={image} alt="" sizes="(max-width: 640px) 50vw, 320px" className="object-cover transition duration-200 group-hover:scale-105" unoptimized={shouldBypassNextImageOptimization(image)} />
            <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/75 to-transparent px-3 pb-3 pt-10">
              <p className="truncate text-sm font-bold text-white">{shelterName}</p>
            </div>
          </Link></li>;
        })}
      </ul>
    );
  }

  return (
    <div className="w-full">
      <ul
        className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5"
        aria-label={t('좋아요한 구조 동물 목록', 'Saved shelter animals')}
      >
        {animals.map((animal) => (
          <li key={animal.id} className="min-w-0">
            <AbandonedCard shelterAnimal={animal} />
          </li>
        ))}
      </ul>
    </div>
  );
}
