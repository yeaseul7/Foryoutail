import { featuredCursorPattern, getFeaturedAnimals } from '@/lib/server/featured-animals';

export async function GET(request: Request) {
  const cursor = new URL(request.url).searchParams.get('after');
  const match = cursor && featuredCursorPattern.exec(cursor);
  const date = match && match[1];
  if (!cursor || !date || (date !== 'undated' &&
      new Date(date).toJSON()?.slice(0, 10) !== date)) {
    return Response.json({ error: 'Invalid cursor' }, { status: 400 });
  }
  return Response.json(await getFeaturedAnimals(cursor), {
    headers: { 'Cache-Control': 'public, max-age=60, s-maxage=600' },
  });
}
