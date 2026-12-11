import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

// Supports existing Supabase email templates that send a PKCE link.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  let destination = '/auth/recover?link=expired';
  if (code) {
    const { error } = await (await createClient()).auth.exchangeCodeForSession(code);
    if (!error) destination = '/dashboard';
  }
  return NextResponse.redirect(new URL(destination, url.origin), {
    headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
  });
}
