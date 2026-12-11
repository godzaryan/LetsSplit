import { createClient } from '@/lib/supabase/server';
import { isMissingSession } from '@/lib/supabase/session-errors';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { data, error } = await (await createClient()).auth.getUser();
  const missing = isMissingSession(error);
  return Response.json({
    id: data.user?.id ?? null,
    canCreateGuest: missing && process.env.LETSSPLIT_GUEST_CREATION_ENABLED === 'true',
  }, {
    status: data.user || missing ? 200 : 503,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
