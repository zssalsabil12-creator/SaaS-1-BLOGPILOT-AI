import { getIndexNowKey, isValidIndexNowKey } from '@/lib/indexnow';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * Public IndexNow verification key. The value itself is not a credential:
 * it proves control of this host to participating search engines.
 */
export async function GET() {
  const key = getIndexNowKey();

  if (!isValidIndexNowKey(key)) {
    return new Response('Not Found', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  }

  return new Response(key, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=300, must-revalidate',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
