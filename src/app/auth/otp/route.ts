import { createHash, randomBytes } from 'node:crypto';
import { isIP } from 'node:net';
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { createClient as authClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { cookieOptions } from '@/lib/supabase/cookies';
import { isMissingSession } from '@/lib/supabase/session-errors';
import { loginEmail, mailboxBucket, otpProblem, verified } from '@/lib/auth/identity';
import { validChallenge } from '@/lib/auth/turnstile';
import { readPost, reply } from '@/lib/auth/http';

const flowKey = 'letssplit-otp';
const hiddenErrors = ['otp_disabled', 'user_not_found', 'user_already_exists', 'email_exists'];
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const unavailable = () => reply(503, 'Email login is temporarily unavailable. Please try again later.');

export async function POST(request: NextRequest) {
  const body = await readPost(request);
  if (!body) return reply(403, 'Request denied.');
  const email = loginEmail(body.email);
  if (!email) return reply(400, 'Enter a valid email address, like name@example.com.');
  const checking = body.action === 'verify';
  if (!checking && body.action !== 'send') return reply(400, 'Invalid request.');
  const code = typeof body.code === 'string' ? body.code.trim() : '';
  if (checking && !/^\d{6,8}$/.test(code)) return reply(400, 'Enter the complete numeric code from your email.');

  const key = process.env.LETSSPLIT_SUPABASE_SECRET_KEY;
  const signup = process.env.LETSSPLIT_EMAIL_SIGNUP_ENABLED === 'true';
  const sitekey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const secret = process.env.TURNSTILE_SECRET_KEY;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  if (signup && !key) return unavailable();
  if (key && (!key.startsWith('sb_secret_') || !sitekey || !secret ||
      (process.env.VERCEL && !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)))) return unavailable();
  const captcha = typeof body.captcha === 'string' ? body.captcha : '';
  if (!checking && sitekey && (!captcha || captcha.length > 2048)) return reply(400, 'Please complete the verification.');

  const jar = await cookies();
  const flow = checking ? jar.get(flowKey)?.value : randomBytes(32).toString('hex');
  if (!flow || !/^[a-f0-9]{64}$/.test(flow)) return reply(400, 'Request a new code on this device.');

  try {
    const session = await createClient();
    const current = await session.auth.getUser();
    if (current.error && !isMissingSession(current.error)) return unavailable();
    if (current.data.user) return reply(409, 'An account is already open. Refresh before continuing.');

    // Vercel sets this header at the edge. Never forward a caller-supplied IP to Auth.
    const ip = process.env.VERCEL ? request.headers.get('x-vercel-forwarded-for')?.trim() : '127.0.0.1';
    if (!ip || !isIP(ip)) return unavailable();
    if (key && secret && !checking) {
      const hostname = request.headers.get('host')?.split(':')[0] ?? '';
      if (!await validChallenge(secret, captcha, ip, hostname)) return reply(400, 'Security check expired. Try again.');
    }
    const service = authClient(url, key || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
      global: { headers: key && process.env.VERCEL ? { 'Sb-Forwarded-For': ip } : {} },
    });

    // Before rollout, keep only the existing-account OTP path with Supabase's native limits.
    // With the server key configured, a failed quota check always stops the operation.
    const signupProof = signup && !checking ? digest('signup:' + flow) : null;
    if (key) {
      const { data: wait, error } = await service.rpc('reserve_email_attempt', {
        p_check: checking, p_email: digest(email), p_mailbox: digest(mailboxBucket(email)),
        p_network: digest(ip), p_flow: digest(flow), p_signup: signupProof,
      });
      if (error || typeof wait !== 'number') return unavailable();
      if (wait < 0) return reply(400, 'This code expired. Request a new one on this device.');
      if (wait > 0) return reply(429, 'Too many attempts. Please wait before trying again.', wait);
    }

    if (!checking) {
      const { error } = await service.auth.signInWithOtp({
        email, options: {
          shouldCreateUser: signup, captchaToken: key ? undefined : captcha || undefined,
          data: signupProof ? { signup_request: signupProof } : undefined,
        },
      });
      // Keep the response the same for unknown emails during the existing-account rollout.
      if (error && (signup || !hiddenErrors.includes(error.code ?? ''))) {
        const problem = otpProblem(error.code, error.status, false);
        return reply(problem.status, problem.error, problem.status === 429 ? 60 : undefined);
      }
      jar.set(flowKey, flow, { ...cookieOptions, maxAge: 600 });
      return reply(200, undefined, 60);
    }

    const { data, error } = await service.auth.verifyOtp({ type: 'email', email, token: code });
    if (error) {
      const problem = otpProblem(error.code, error.status, true);
      return reply(problem.status, problem.error, problem.status === 429 ? 60 : undefined);
    }
    if (!data.session || !verified(data.user) || data.user.email.toLowerCase() !== email) return unavailable();
    const saved = await session.auth.setSession({
      access_token: data.session.access_token, refresh_token: data.session.refresh_token,
    });
    if (saved.error || saved.data.user?.id !== data.user.id || !verified(saved.data.user)) return unavailable();
    jar.delete(flowKey);
    return reply(200);
  } catch {
    return unavailable();
  }
}
