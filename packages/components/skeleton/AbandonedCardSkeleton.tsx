export default function AbandonedCardSkeleton() {
  return (
    <article aria-hidden className="flex w-full animate-pulse flex-col gap-2">
      <div className="aspect-[4/3] w-full rounded-lg bg-surface-muted" />
      <div className="mt-1 h-5 w-1/2 rounded-sm bg-surface-muted" />
      <div className="h-4 w-2/3 rounded-sm bg-surface-muted" />
      <div className="h-4 w-3/5 rounded-sm bg-surface-muted" />
    </article>
  );
}
