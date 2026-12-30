import type { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { verified } from '@/lib/auth/identity';
import { inviteCode } from '@/lib/auth/invites';
import { readPost, reply } from '@/lib/auth/http';

export async function POST(request: NextRequest) {
  const body = await readPost(request);
  if (!body) return reply(403, 'Request denied.');
  const code = inviteCode(body.code);
  if (!code) return reply(400, 'Enter a valid invitation link or code.');
  const db = await createClient();
  const { data: { user }, error } = await db.auth.getUser();
  if (error || !verified(user)) return reply(401, 'Please log in with a verified email.');
  if (user.id !== body.account) return reply(409, 'Your account changed. Reload the page.');
  const joined = await db.rpc('request_group_membership', { p_invite_code: code });
  if (!joined.error) return reply(200);
  if (joined.error.code === 'PT429') return reply(429, 'Too many requests. Try again in ten minutes.', 600);
  if (joined.error.code === '23505' || joined.error.message.includes('already exists')) {
    return reply(409, 'You already belong to this group or have a pending request.');
  }
  if (joined.status >= 500) return reply(503, 'Couldn’t reach the group. Try again later.');
  return reply(400, 'This invitation is invalid or expired. Ask the group for a new link.');
}
