import 'server-only';

// Supabase Auth may exempt privileged server calls from its CAPTCHA check.
// Verify once here before reserving quota. Hosted CAPTCHA still protects public Auth calls.
export async function validChallenge(secret: string, token: string, ip: string, host: string) {
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({ secret, response: token, remoteip: ip }),
  });
  if (!response.ok) throw new Error('Verification unavailable');
  const data = await response.json();
  return data.success === true && data.hostname === host && data.action === 'email_login';
}
