import { verified } from '@/lib/auth/identity';
import { createClient } from '@/lib/supabase/server';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!verified(user)) return new Response(null, { status: 401, headers: { 'Cache-Control': 'private, no-store' } });
  const { data } = await supabase.from('expenses').select('group_id,receipt_url').eq('id', id).maybeSingle();
  const missing = () => new Response('Receipt unavailable', { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
  if (!data?.receipt_url) return missing();

  // Older rows can contain either an object path or an expired signed URL.
  const marker = '/object/sign/receipts/';
  const value: string = data.receipt_url;
  const path = value.includes(marker) ? value.split(marker)[1].split('?')[0] : value;
  if (!path.startsWith(data.group_id + '/' + id + '_') || path.split('/').length !== 2) return missing();
  const signed = await supabase.storage.from('receipts').createSignedUrl(path, 60, { download: true });
  if (!signed.data) return missing();
  const target = new URL(signed.data.signedUrl);
  const location = new URL('/api/supabase-proxy' + target.pathname + target.search, request.url);
  return NextResponse.redirect(location, { headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' } });
}
