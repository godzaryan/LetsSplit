type Account = { email?: string; email_confirmed_at?: string | null; is_anonymous?: boolean };

export function verified<T extends Account>(user: T | null): user is T & { email: string; email_confirmed_at: string } {
  return !!user && !user.is_anonymous && !!user.email?.trim() && !!user.email_confirmed_at;
}

export function loginEmail(value: unknown) {
  if (typeof value !== 'string' || value.length > 320) return '';
  const email = value.trim().toLowerCase();
  const [local, domain, extra] = email.split('@');
  if (extra !== undefined || !local || !domain?.includes('.') || email.length > 254 || local.length > 64) return '';
  if (/^\.|\.\.|\.$/.test(local) || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) return '';
  return domain.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ? email : '';
}

// Fold aliases for throttling only. Supabase always receives the actual email.
export function mailboxBucket(email: string) {
  const [name, domain] = email.split('@');
  return domain === 'gmail.com' || domain === 'googlemail.com'
    ? name.split('+')[0].replaceAll('.', '') + '@gmail.com' : email;
}

export function afterLogin(path: unknown) {
  return typeof path === 'string' && /^\/dashboard(?:\/group\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})?$/i.test(path)
    ? path : '/dashboard';
}

export function otpProblem(code: string | undefined, status: number | undefined, checking: boolean) {
  if (status === 429 || code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') {
    return { status: 429, error: 'Too many attempts. Wait a few minutes before trying again.' };
  }
  if (code === 'captcha_failed') return { status: 400, error: 'Verification expired. Please try again.' };
  if (code === 'email_address_invalid' || code === 'email_address_not_authorized') {
    return { status: 400, error: 'We couldn’t send to that address. Check the spelling or try another email.' };
  }
  if (checking && (status === 400 || status === 403 || status === 422)) {
    return { status: 400, error: 'That code is incorrect or has expired. Try the latest code.' };
  }
  return { status: 503, error: checking ? 'We couldn’t verify your code. Please try again shortly.'
    : 'Email delivery is unavailable. Please try again in a few minutes.' };
}
