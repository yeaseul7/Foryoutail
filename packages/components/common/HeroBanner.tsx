'use client';

import Link from 'next/link';
import { type PointerEvent, useCallback, useEffect, useRef, useState } from 'react';
import { MdPause, MdPlayArrow, MdChevronRight } from 'react-icons/md';
import type { FeaturedAnimalPage } from '@/lib/server/featured-animals';
import { animalBreedLabel } from '@/lib/i18n/animal-labels';
import { useLanguage } from '@/lib/i18n/language';
import { normalizeAnimalImageUrl } from '@/packages/utils/imageSource';
import CardImage from './CardImage';
import styles from './HeroBanner.module.css';

export default function HeroBanner({ initialPage, year }: { initialPage: FeaturedAnimalPage; year: string }) {
  const { t, isEnglish } = useLanguage();
  const [deck, setDeck] = useState(initialPage.items);
  const [nextCursor, setNextCursor] = useState(initialPage.nextCursor);
  const [requestedCursor, setRequestedCursor] = useState<string | null>(null);
  const [position, setPosition] = useState(0);
  const seenIds = useRef(new Set(initialPage.items.map(item => item.desertionNo)));
  const stage = useRef<HTMLDivElement>(null);
  const inView = useRef(true);
  const touch = useRef<{ id: number; x: number; y: number } | null>(null);
  const suppressClick = useRef(false);
  const [playing, setPlaying] = useState<boolean | null>(null);
  const canAdvance = deck.length > 1;

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const respectPreference = () => setPlaying(!motion.matches);
    respectPreference();
    motion.addEventListener('change', respectPreference);
    const observer = new IntersectionObserver(([entry]) => { inView.current = entry.isIntersecting; });
    if (stage.current) observer.observe(stage.current);
    return () => {
      observer.disconnect();
      motion.removeEventListener('change', respectPreference);
    };
  }, []);

  useEffect(() => {
    if (!requestedCursor) return;
    const controller = new AbortController();
    async function load(cursor: string) {
      try {
        const response = await fetch(`/api/featured-animals?after=${encodeURIComponent(cursor)}`, { signal: controller.signal });
        if (!response.ok) throw new Error('Failed to fetch featured animals');
        const more: FeaturedAnimalPage = await response.json();
        if (controller.signal.aborted) return;
        const fresh = more.items.filter(item => {
          if (seenIds.current.has(item.desertionNo)) return false;
          seenIds.current.add(item.desertionNo);
          return true;
        });
        setDeck(items => [...items, ...fresh]);
        setNextCursor(more.nextCursor);
      } catch {
        if (!controller.signal.aborted) setRequestedCursor(null);
      }
    }
    void load(requestedCursor);
    return () => controller.abort();
  }, [requestedCursor]);

  const move = useCallback((direction: -1 | 1) => {
    if (!canAdvance) return;
    const target = position + direction;
    const index = target < 0 ? 1 - target : target;
    if (nextCursor && index >= deck.length - 4) {
      setRequestedCursor(nextCursor);
      if (index >= deck.length - 1) return;
    }
    setPosition(target);
  }, [canAdvance, deck.length, nextCursor, position]);

  useEffect(() => {
    if (!playing || !canAdvance) return;
    const timer = window.setInterval(() => {
      if (inView.current && !document.hidden && !touch.current && !stage.current?.contains(document.activeElement)) void move(1);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [canAdvance, move, playing, position]);

  function startSwipe(event: PointerEvent<HTMLDivElement>) {
    suppressClick.current = false;
    if (event.pointerType !== 'touch' || !canAdvance) return;
    if (!event.isPrimary) {
      clearSwipe();
      return;
    }
    const container = event.currentTarget;
    const cards = Array.from(container.querySelectorAll<HTMLElement>('[data-position]'));
    // A new touch can interrupt a settling card. Start at its visible position.
    const transforms = cards.map((card) => getComputedStyle(card).transform);
    cards.forEach((card, index) => card.style.setProperty('--drag-start', transforms[index]));
    container.dataset.dragging = 'true';
    touch.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  function clearSwipe() {
    touch.current = null;
    stage.current?.style.removeProperty('--drag-x');
    stage.current?.removeAttribute('data-dragging');
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const start = touch.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!suppressClick.current) {
      if (Math.abs(dx) < 5 || Math.abs(dx) <= Math.abs(dy)) return;
      suppressClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    event.currentTarget.style.setProperty('--drag-x', `${dx}px`);
  }

  function endSwipe(event: PointerEvent<HTMLDivElement>) {
    const start = touch.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    clearSwipe();
    if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy) * 1.25) return;
    suppressClick.current = true;
    void move(dx < 0 ? 1 : -1);
  }

  function cardAt(offset: number) {
    if (!deck.length) return undefined;
    const distance = Math.abs(offset) % deck.length;
    // Keep the three newest cards visible at the start. Backward discovery
    // follows the third card into the same feed, and retraces on reversal.
    if (offset < 0 && distance > 0) return deck[1 + distance % (deck.length - 1)];
    return deck[distance];
  }
  const animal = cardAt(position);
  const cards = [animal, deck.length > 1 ? cardAt(position + 1) : undefined, deck.length > 2 ? cardAt(position - 1) : undefined];
  const positions = ['center', 'right', 'left'] as const;
  const breed = animalBreedLabel(animal?.kindNm, isEnglish) || t('품종 미상', 'Unknown breed');
  const href = animal?.desertionNo ? `/${encodeURIComponent(animal.desertionNo)}` : null;

  return (
    <section className="overflow-x-clip bg-banner text-text1" aria-labelledby="featured-heading">
      <div className="site-container grid items-center gap-4 py-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-8 md:py-8">
        <div>
          <h1 id="featured-heading" className="type-display break-keep">
            {t(`${year}년에 가족을 기다리는 아이들`, `Animals waiting for a family in ${year}`)}
          </h1>
          {animal && <p className="mt-3 font-semibold">{[breed, animal.careNm].filter(Boolean).join(' · ')}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {href && <Link href={href} prefetch={false} className="ui-button ui-button-outline h-9">{t('공고 보기', 'View listing')}<MdChevronRight aria-hidden /></Link>}
            {canAdvance && <button type="button" disabled={playing === null} onClick={() => setPlaying(!playing)} className="grid size-9 place-items-center rounded-full hover:bg-white" aria-label={playing ? t('자동 전환 일시정지', 'Pause rotation') : t('자동 전환 재생', 'Start rotation')}>
              {playing ? <MdPause aria-hidden /> : <MdPlayArrow aria-hidden />}
            </button>}
          </div>
        </div>
        {animal && <div ref={stage} className={styles.stage}
          onPointerDown={startSwipe} onPointerMove={drag} onPointerUp={endSwipe} onPointerCancel={clearSwipe}
          onClickCapture={(event) => {
            if (suppressClick.current && event.detail > 0) {
              event.preventDefault();
              event.stopPropagation();
            }
          }}>
          {cards.map((card, index) => {
            if (!card) return null;
            const label = animalBreedLabel(card.kindNm, isEnglish) || t('품종 미상', 'Unknown breed');
            const image = normalizeAnimalImageUrl(card.image || '/static/images/notfound_img_700.jpg');
            const preview = <>
              <div className={styles.photo}>
                <CardImage key={image} src={image} alt="" sizes="(min-width: 768px) 23vw, 40vw" className="object-cover" priority={position === 0 && index === 0} unoptimized />
              </div>
              <figcaption className={styles.caption}>
                <strong>{label}</strong>
                {card.careNm && <span>{card.careNm}</span>}
              </figcaption>
            </>;
            const slot = ((position + index) % 3 + 3) % 3;
            return <div key={slot} className={styles.card} data-position={positions[index]}>
              {card.desertionNo ? <Link href={`/${encodeURIComponent(card.desertionNo)}`} prefetch={false}>
                <figure>{preview}</figure>
              </Link> : <figure>{preview}</figure>}
            </div>;
          })}
        </div>}
      </div>
    </section>
  );
}
