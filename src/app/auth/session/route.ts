import { createClient } from '@/lib/supabase/server';
import { isMissingSession } from '@/lib/supabase/session-errors';
import { privateHeaders } from '@/lib/auth/http';
import { verified } from '@/lib/auth/identity';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { data, error } = await (await createClient()).auth.getUser();
  return Response.json({ id: verified(data.user) ? data.user.id : null, canCreateGuest: false }, {
    status: error && !isMissingSession(error) ? 503 : 200, headers: privateHeaders,
  });
}
