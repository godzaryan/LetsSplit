import type { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isMissingSession } from '@/lib/supabase/session-errors';
import { readPost, reply } from '@/lib/auth/http';

export async function POST(request: NextRequest) {
  const body = await readPost(request);
  if (!body) return reply(403, 'Request denied.');
  const { auth } = await createClient();
  const { data: { user }, error } = await auth.getUser();
  if (error && !isMissingSession(error)) return reply(503, 'Couldn’t check your session. Try again.');
  if (user && user.id !== body.account) return reply(409, 'Your account changed. Reload before signing out.');
  const result = await auth.signOut({ scope: 'local' });
  return result.error && !isMissingSession(result.error) ? reply(503, 'Couldn’t sign out. Please try again.') : reply(200);
}
