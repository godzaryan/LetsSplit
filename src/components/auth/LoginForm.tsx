'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowRight, MailCheck, UsersRound } from 'lucide-react';
import { accountChanged, submit, watchAccount } from '@/lib/auth/browser';
import { loginEmail } from '@/lib/auth/identity';
import { captchaToken } from '@/lib/supabase/captcha';
import { Busy } from '../ui/Brand';

export default function LoginForm({ signup, destination }: { signup: boolean; destination?: string }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'send' | 'verify' | null>(null);
  const [wait, setWait] = useState(0);
  const widget = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const locked = useRef(false);

  useEffect(watchAccount, []);
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function request(action: 'send' | 'verify') {
    if (locked.current || (action === 'send' && wait)) return;
    const address = loginEmail(email);
    if (!address) return setError('Enter a valid email address, like name@example.com.');
    if (action === 'verify' && !/^\d{6,8}$/.test(code)) return setError('Enter the complete code from your email.');
    locked.current = true;
    setBusy(action);
    setError('');
    try {
      const values = action === 'send' ? { captcha: await captchaToken(widget.current) } : { code };
      const result = await submit('/auth/otp', { action, email: address, ...values });
      if (result.wait && action === 'send') setWait(result.wait);
      if (!result.ok) {
        setError(result.error);
        if (action === 'verify') input.current?.select();
        return;
      }
      if (action === 'send') {
        setEmail(address);
        setCode('');
        setSent(true);
        requestAnimationFrame(() => input.current?.focus());
      } else {
        accountChanged();
        if (destination) window.location.replace(destination);
        else window.location.reload();
      }
    } catch {
      setError('Couldn’t complete the security check. Check your connection and try again.');
    } finally {
      locked.current = false;
      setBusy(null);
    }
  }

  const sending = busy === 'send';
  const delay = wait > 60 ? `${Math.ceil(wait / 60)} min` : `${wait}s`;
  const resend = wait ? `Resend in ${delay}` : 'Resend code';
  return <form className="stack login-form" noValidate onSubmit={e => { e.preventDefault(); void request(sent ? 'verify' : 'send'); }}>
    <div className="account-intro" aria-live="polite">
      {sent ? <>
        <MailCheck size={30} aria-hidden="true" />
        <h1>Check your email</h1>
        <p>Enter the latest code for <strong>{email}</strong>.</p>
      </> : <>
        {!destination && <UsersRound size={30} aria-hidden="true" />}
        <h1>{!destination ? 'Join a group' : signup ? 'Welcome to LetsSplit' : 'Log in'}</h1>
        <p>{signup ? 'One email code logs you in or creates your account.' : 'Use the email you already use for LetsSplit.'}
          {!destination && ' Your invitation will stay here.'}</p>
      </>}
    </div>
    {sent ? <label key="code">Email code
      <input ref={input} type="text" inputMode="numeric" autoComplete="one-time-code" className="otp-digits"
        placeholder="Enter code" maxLength={8} readOnly={!!busy} required value={code}
        onChange={e => { setCode(e.target.value.replace(/\D/g, '')); setError(''); }} />
    </label> : <label key="email">Email address
      <input type="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false}
        placeholder="you@example.com" maxLength={254} readOnly={!!busy} value={email} required
        onChange={e => { setEmail(e.target.value); setError(''); }} />
    </label>}
    <div ref={widget} className="security-check" />
    {error && <p className="danger" role="alert">{error}</p>}
    <button className="btn-primary" type="submit" disabled={!!busy || (!sent && wait > 0)}>
      {busy ? <Busy>{sending ? 'Sending code…' : 'Verifying…'}</Busy> :
        <>{sent ? 'Verify and continue' : wait ? resend : 'Send code'} <ArrowRight size={18} /></>}
    </button>
    {sent ? <div className="between login-tools">
      <button type="button" className="text-link" disabled={!!busy} onClick={() => {
        setSent(false); setCode(''); setError(''); setWait(0);
      }}>Change email</button>
      <button type="button" className="text-link" disabled={!!busy || !!wait} onClick={() => request('send')}>{resend}</button>
    </div> : <small>{signup ? 'Returning? Use your original email to keep your groups.' : 'New accounts will be available soon.'}</small>}
  </form>;
}
