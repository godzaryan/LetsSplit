import { createServerClient, DEFAULT_COOKIE_OPTIONS, isChunkLike, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isMissingSession } from './session-errors';

const cookieKey = 'sb-letssplit-auth-token';
const seenKey = 'letssplit-session-seen';

export async function updateSession(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const home = path === '/';
  const dashboard = path.startsWith('/dashboard');
  const sessionEndpoint = path === '/auth/session';
  if (!home && !dashboard && !sessionEndpoint && !path.startsWith('/api/receipts/') &&
      path !== '/auth/start' && path !== '/auth/recover') return NextResponse.next();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const legacyKey = 'sb-' + new URL(url).hostname.split('.')[0] + '-auth-token';
  const cookies = request.cookies.getAll();
  const current = cookies.some(({ name }) => isChunkLike(name, cookieKey));
  const legacy = cookies.filter(({ name }) => legacyKey !== cookieKey && isChunkLike(name, legacyKey));
  // A cookie only selects the destination. The dashboard still verifies the user.
  if (home) {
    if (!current && !legacy.length) return NextResponse.next();
    const saved = NextResponse.redirect(new URL('/dashboard', request.url));
    saved.headers.set('Cache-Control', 'private, no-store');
    return saved;
  }
  const seen = request.cookies.get(seenKey)?.value === '1';
  if (!dashboard && !legacy.length && !current && !seen) return NextResponse.next();

  // Present the old chunks under the current SDK key in memory. Publish them
  // only after getUser validates the session (and refreshes it when needed).
  const staged = new Map<string, { value: string; options: CookieOptions }>();
  function stage(name: string, value: string, options: CookieOptions) {
    staged.set(name, { value, options });
    if (options.maxAge === 0) request.cookies.delete(name);
    else request.cookies.set(name, value);
  }
  if (!current) {
    for (const { name, value } of legacy) {
      stage(cookieKey + name.slice(legacyKey.length), value, DEFAULT_COOKIE_OPTIONS);
    }
  }
  const auth = createServerClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookieOptions: { name: cookieKey },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: updates => updates.forEach(({ name, value, options }) => stage(name, value, options)),
    },
  }).auth;
  const { data: { user }, error } = await auth.getUser();
  if (error && !isMissingSession(error)) {
    if (sessionEndpoint) {
      return NextResponse.json({ id: null, canCreateGuest: false }, {
        status: 503, headers: { 'Cache-Control': 'private, no-store' },
      });
    }
    return new NextResponse('Session verification is temporarily unavailable. Please refresh to retry.', {
      status: 503, headers: { 'Cache-Control': 'private, no-store' },
    });
  }

  const returning = seen || current || legacy.length > 0;
  if (!user && !current) {
    // A malformed or expired legacy credential must never be published.
    for (const name of staged.keys()) request.cookies.delete(name);
    staged.clear();
  }
  // Prefer the current credential whenever both generations are present.
  if (user || current) {
    for (const { name } of legacy) stage(name, '', { path: '/', maxAge: 0 });
  }
  let response;
  if (!user && (dashboard || (path === '/auth/start' && returning && !request.nextUrl.searchParams.has('returning')))) {
    const target = path === '/auth/start' ? request.nextUrl.clone() : new URL('/auth/start', request.url);
    if (dashboard) target.searchParams.set('next', path);
    if (returning) target.searchParams.set('returning', '1');
    response = NextResponse.redirect(target);
  } else {
    response = NextResponse.next({ request });
  }
  for (const [name, { value, options }] of staged) response.cookies.set(name, value, options);
  if (user && !seen) {
    response.cookies.set(seenKey, '1', {
      ...DEFAULT_COOKIE_OPTIONS, httpOnly: true, secure: request.nextUrl.protocol === 'https:',
    });
  }
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
