import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isMissingSession } from './session-errors';

export async function updateSession(request: NextRequest) {
  if (!request.nextUrl.pathname.startsWith('/dashboard')) return NextResponse.next();
  const hadCredential = request.cookies.getAll().some(({ name }) => /^sb-letssplit-auth-token(?:\.\d+)?$/.test(name));
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: {
        name: 'sb-letssplit-auth-token',
      },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const { data: { user }, error } = await supabase.auth.getUser();
  if (error && !isMissingSession(error)) {
    return new NextResponse('Session verification is temporarily unavailable. Please refresh to retry.', {
      status: 503, headers: { 'Cache-Control': 'private, no-store' },
    });
  }
  if (!user) {
    const url = new URL('/auth/start', request.url);
    url.searchParams.set('next', request.nextUrl.pathname);
    if (hadCredential) url.searchParams.set('returning', '1');
    const response = NextResponse.redirect(url);
    for (const cookie of supabaseResponse.cookies.getAll()) response.cookies.set(cookie);
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }
  supabaseResponse.headers.set('Cache-Control', 'private, no-store');
  return supabaseResponse;
}
