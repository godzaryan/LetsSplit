import { type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { verified } from '@/lib/auth/identity';
import { privateHeaders, reply, sameOrigin } from '@/lib/auth/http';

// Keep REST policies scoped to the signed-in user. This proxy never accepts an
// upstream URL, an Auth operation, or a credential supplied by client JS.
const rest = /^rest\/v1\/(?:groups|group_members|users|audit_logs|expenses|expense_payers|expense_splits|settlements|recurring_expenses|recurring_expense_splits|rpc\/save_roster_member)$/;

async function handle(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const route = path.join('/');
  const read = request.method === 'GET';
  const receipt = /^storage\/v1\/object\/(?:sign\/)?receipts\/[a-f\d-]{36}\/[^/]+$/i.test(route);
  if (!rest.test(route) && !receipt) return reply(404, 'Unavailable');
  if (!read && !sameOrigin(request)) return reply(403, 'Request denied.');
  if (path.some(part => part === '.' || part === '..' || /[\/\\]/.test(part))) return reply(400, 'Invalid path.');
  if (receipt && (read ? path[3] !== 'sign' : request.method !== 'POST' || path[3] !== 'receipts')) return reply(405);

  try {
    const db = await createClient();
    const { data: { user }, error } = await db.auth.getUser();
    if (error || !verified(user)) return reply(401, 'Log in to continue.');
    if (!receipt || !read) {
      if (request.headers.get('x-letssplit-account') !== user.id) return reply(409, 'Your account changed. Reload to continue.');
    }
    const { data: { session } } = await db.auth.getSession();
    if (!session) return reply(401, 'Log in to continue.');
    const headers = new Headers({
      apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      authorization: 'Bearer ' + session.access_token,
    });
    for (const key of ['content-type', 'accept', 'prefer', 'range', 'range-unit', 'x-upsert', 'cache-control']) {
      const value = request.headers.get(key);
      if (value) headers.set(key, value);
    }
    const url = new URL('/' + path.map(encodeURIComponent).join('/'), process.env.NEXT_PUBLIC_SUPABASE_URL);
    url.search = request.nextUrl.search;
    const result = await fetch(url, {
      method: request.method, headers, body: read ? undefined : await request.arrayBuffer(),
      cache: 'no-store', redirect: 'error',
    });
    const out = new Headers({ ...privateHeaders, 'X-Content-Type-Options': 'nosniff' });
    if (receipt) out.set('Content-Security-Policy', "sandbox; default-src 'none'");
    for (const key of ['content-type', 'content-range', 'content-disposition']) {
      const value = result.headers.get(key);
      if (value) out.set(key, value);
    }
    return new Response(result.body, { status: result.status, headers: out });
  } catch {
    return reply(503, 'Connection unavailable. Try again shortly.');
  }
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const DELETE = handle;
