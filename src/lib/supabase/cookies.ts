import 'server-only';
import { DEFAULT_COOKIE_OPTIONS } from '@supabase/ssr';

export const cookieKey = 'sb-letssplit-auth-token';
export const cookieOptions = {
  ...DEFAULT_COOKIE_OPTIONS,
  httpOnly: true, secure: !!process.env.VERCEL || process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith('https://'),
  sameSite: 'lax' as const, path: '/',
};
