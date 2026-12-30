import { createServerClient, isChunkLike, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { cookieKey, cookieOptions } from './cookies';
import { isMissingSession } from './session-errors';
import { verified, afterLogin } from '../auth/identity';

const upgraded = 'letssplit-server-session';

export async function updateSession(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const origin = (process.env.VERCEL ? 'https:' : request.nextUrl.protocol) + '//' + request.headers.get('host');
  const dashboard = path === '/dashboard' || path.startsWith('/dashboard/');
  const login = path === '/auth/login';
  if (path !== '/' && !dashboard && !path.startsWith('/auth/') && path !== '/j' &&
      !path.startsWith('/api/receipts/') && path !== '/api/join') return NextResponse.next();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const legacyKey = 'sb-' + new URL(url).hostname.split('.')[0] + '-auth-token';
  const cookies = request.cookies.getAll();
  const current = cookies.filter(({ name }) => isChunkLike(name, cookieKey));
  const legacy = cookies.filter(({ name }) => legacyKey !== cookieKey && isChunkLike(name, legacyKey));
  if (!current.length && !legacy.length && !dashboard) return NextResponse.next();

  // Only publish a migrated cookie once Supabase has validated the original session.
  const staged = new Map<string, { value: string; options: CookieOptions }>();
  function stage(name: string, value: string, options: CookieOptions) {
    staged.set(name, { value, options: { ...cookieOptions, ...options, httpOnly: true } });
    if (options.maxAge === 0) request.cookies.delete(name);
    else request.cookies.set(name, value);
  }
  if (!current.length) {
    for (const { name, value } of legacy) stage(cookieKey + name.slice(legacyKey.length), value, cookieOptions);
  }
  const { auth } = createServerClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookieOptions: { ...cookieOptions, name: cookieKey },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: updates => updates.forEach(({ name, value, options }) => stage(name, value, options)),
    },
  });
  const { data: { user }, error } = await auth.getUser();
  const headers = { 'Cache-Control': 'private, no-store' };
  if (error && !isMissingSession(error)) {
    return NextResponse.json({ error: 'Session verification is temporarily unavailable. Please retry.' },
      { status: 503, headers });
  }

  if (!user && !current.length) {
    for (const name of staged.keys()) request.cookies.delete(name);
    staged.clear();
  }
  if (user) {
    if (!request.cookies.has(upgraded)) {
      for (const { name, value } of current) if (!staged.has(name)) stage(name, value, cookieOptions);
      stage(upgraded, '1', cookieOptions);
    }
    for (const { name } of legacy) stage(name, '', { maxAge: 0 });
  }

  let response;
  if (!verified(user) && dashboard) {
    const target = new URL('/auth/login', origin);
    if (afterLogin(path) !== '/dashboard') target.searchParams.set('next', path);
    response = NextResponse.redirect(target);
  } else if (verified(user) && (login || path === '/')) {
    response = NextResponse.redirect(new URL(login ? afterLogin(request.nextUrl.searchParams.get('next')) : '/dashboard', origin));
  } else {
    response = NextResponse.next({ request });
  }
  for (const [name, { value, options }] of staged) response.cookies.set(name, value, options);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
