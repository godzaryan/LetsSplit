import { trackedFetch } from '../activity';
import { createClient } from './client';
import { isMissingSession } from './session-errors';

// This marker only suppresses automatic creation. It never identifies a person.
export const sessionSeen = 'letssplit.session-seen';

export async function withIdentityLock<T>(action: () => Promise<T>): Promise<T> {
  if (!navigator.locks) throw new Error('Use a browser with Web Locks over HTTPS to protect your saved identity.');
  return await navigator.locks.request('letssplit.identity', action);
}

export async function openGuestSession(captcha: () => Promise<string | undefined>, allowNew: boolean) {
  return withIdentityLock(async () => {
    const { auth } = createClient();
    const { data, error } = await auth.getSession();
    if (error && !isMissingSession(error)) throw error;
    const check = await trackedFetch('/auth/session', { cache: 'no-store' });
    if (!check.ok) throw new Error('Session verification is temporarily unavailable. Please retry.');
    const verified = await check.json();
    if (verified.id) {
      localStorage.setItem(sessionSeen, '1');
      return true;
    }
    if (data.session) throw new Error('Your browser has a session that the server could not confirm. Retry or recover your workspace by email.');
    if (!allowNew && (error || localStorage.getItem(sessionSeen))) return false;
    if (!verified.canCreateGuest) throw new Error('New guest workspaces are paused. Existing workspaces can still be recovered.');
    const captchaToken = await captcha();
    // An interrupted signup may have reached Auth. Never retry it on a timer.
    localStorage.setItem(sessionSeen, '1');
    const signed = await auth.signInAnonymously({ options: { captchaToken } });
    if (signed.error) throw signed.error;
    const id = signed.data.user?.id;
    const response = await trackedFetch('/auth/session', { cache: 'no-store' });
    if (!id || !response.ok || (await response.json()).id !== id) {
      throw new Error('Could not confirm your saved session. Check your connection and allow site cookies, then retry.');
    }
    localStorage.setItem(sessionSeen, '1');
    return true;
  });
}
