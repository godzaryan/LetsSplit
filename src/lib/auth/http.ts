import 'server-only';
import type { NextRequest } from 'next/server';

export const privateHeaders = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' };

export function sameOrigin(request: NextRequest) {
  // Next can normalize a loopback IP to localhost in nextUrl. Use the actual
  // Host header, and require TLS for all hosted requests.
  const protocol = process.env.VERCEL ? 'https:' : request.nextUrl.protocol;
  const site = protocol + '//' + request.headers.get('host');
  const fetchSite = request.headers.get('sec-fetch-site');
  return request.headers.get('origin') === site && (!fetchSite || fetchSite === 'same-origin');
}

export async function readPost(request: NextRequest): Promise<Record<string, unknown> | null> {
  if (!sameOrigin(request) || request.headers.get('content-type')?.split(';')[0] !== 'application/json') return null;
  if (!request.body || Number(request.headers.get('content-length')) > 4096) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let json = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) {
        await reader.cancel();
        return null;
      }
      json += decoder.decode(value, { stream: true });
    }
    const body = JSON.parse(json + decoder.decode());
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

export function reply(status: number, error?: string, wait?: number) {
  return Response.json({ ok: status === 200, error, wait }, {
    status, headers: { ...privateHeaders, ...(wait && status === 429 ? { 'Retry-After': String(wait) } : {}) },
  });
}
