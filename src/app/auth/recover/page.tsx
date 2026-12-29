'use client';

import { Busy, WorkspaceLoader } from '@/components/ui/Brand';
import { Face } from '@/components/ui/Faces';
import Link from '@/components/ui/ProgressLink';
import { useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { sessionSeen, withIdentityLock } from '@/lib/supabase/guest';
import { captchaToken } from '@/lib/supabase/captcha';
import { isMissingSession } from '@/lib/supabase/session-errors';

type Identity = { id: string; guest: boolean; email?: string };
async function currentIdentity(): Promise<Identity | null> {
  const { auth } = createClient();
  const session = await auth.getSession();
  if (isMissingSession(session.error)) return null;
  if (session.error) throw session.error;
  if (!session.data.session) return null;
  const { data, error } = await auth.getUser();
  if (isMissingSession(error)) return null;
  if (error) throw error;
  return { id: data.user.id, guest: !!data.user.is_anonymous, email: data.user.email };
}

export default function Recovery() {
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'email_change' | null>(null);
  const [message, setMessage] = useState('');
  const [operation, setOperation] = useState('');
  const busy = !!operation;
  const widget = useRef<HTMLDivElement>(null);
  const working = useRef(false);
  useEffect(() => {
    currentIdentity().then(value => {
      setIdentity(value);
      setReady(true);
      if (new URLSearchParams(location.search).get('link') === 'expired') {
        setMessage('This verification link could not be opened. Request a fresh email in this browser.');
      }
    })
      .catch(() => setMessage('Could not verify this device. Refresh the page to retry.'));
  }, []);

  async function act(action: 'enroll' | 'recover' | 'verify' | 'forget') {
    if (working.current) return;
    if (action === 'forget' && !window.confirm('Remove this session from this browser? An unlinked guest cannot be recovered after this.')) return;
    if (action === 'recover' && identity && !window.confirm('Verifying another workspace will replace this device session. Link a recovery email first to keep access to this guest. Balances and memberships stay separate.')) return;
    working.current = true;
    setOperation(action);
    setMessage('');
    try {
      await withIdentityLock(async () => {
        const now = await currentIdentity();
        if (now?.id !== identity?.id || now?.guest !== identity?.guest) throw new Error('Your session changed in another tab. Refresh this page.');
        const { auth } = createClient();
        if (action === 'forget') {
          const { error } = await auth.signOut({ scope: 'local' });
          if (error) throw error;
          localStorage.setItem(sessionSeen, '1');
          location.replace('/auth/recover');
          return;
        }
        if (action === 'verify') {
          if (!step) return;
          const { data, error } = await auth.verifyOtp({ type: step, email: email.trim(), token: code.trim() });
          if (error || !data.session || (step === 'email_change' && data.user?.id !== now?.id)) throw new Error('Could not confirm the code. Check the email and request a fresh code if needed.');
          localStorage.setItem(sessionSeen, '1');
          location.replace('/dashboard');
          return;
        }
        if (action === 'enroll') {
          if (!now?.guest) throw new Error('Open your guest workspace first.');
          const { error } = await auth.updateUser({ email: email.trim() }, {
            emailRedirectTo: location.origin + '/auth/callback',
          });
          if (error) throw new Error('Could not link this email. If it already has a workspace, use recovery.');
          setStep('email_change');
        } else {
          const token = await captchaToken(widget.current);
          const { error } = await auth.signInWithOtp({ email: email.trim(), options: {
            shouldCreateUser: false, captchaToken: token, emailRedirectTo: location.origin + '/auth/callback',
          } });
          // Keep registration status private while surfacing operational failures.
          if (error && error.code !== 'otp_disabled' && error.code !== 'user_not_found') throw new Error('Could not request a code. Check your connection or try again later.');
          setStep('email');
        }
        setMessage('Check your inbox. Enter the code below, or open the verification link in this browser if your email includes one.');
      });
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Request failed. Please try again.');
    } finally {
      working.current = false;
      setOperation('');
    }
  }

  if (!ready && !message) return <WorkspaceLoader label="Checking this device…" />;

  return <main className="card auth-card" style={{ margin: '10vh auto', maxWidth: 480, padding: 28 }}>
    <div className="welcome-faces">{[0,1,2,3].map(i => <Face key={i} index={i} large />)}</div>
    <h1>Workspace recovery</h1>
    {ready && <p>{identity?.guest ? 'Save access to this guest by verifying an email address.' : identity ? 'Your workspace is saved on this device. Recover it elsewhere with your verified email.' : 'Use the email from your previous LetsSplit workspace, including Google accounts.'}</p>}
    {identity?.email && <p>{identity.email}</p>}
    {ready && (!identity || identity.guest) && <form onSubmit={e => { e.preventDefault(); void act(step ? 'verify' : identity?.guest ? 'enroll' : 'recover'); }} style={{ display: 'grid', gap: 12 }}>
      <label>Email <input type="email" required autoComplete="email" readOnly={!!step || busy} value={email} onChange={e => setEmail(e.target.value)} /></label>
      {step && <label>One-time code <input required inputMode="numeric" autoComplete="one-time-code" value={code} readOnly={busy} onChange={e => setCode(e.target.value)} /></label>}
      <button className="btn-primary" disabled={busy}>{operation === 'verify' ? <Busy>Verifying code…</Busy> : operation === 'enroll' || (operation === 'recover' && !identity) ? <Busy>Sending code…</Busy> : step ? 'Verify code' : identity?.guest ? 'Link recovery email' : 'Send recovery code'}</button>
      {!step && identity?.guest && <button type="button" className="btn-secondary" disabled={busy || !email.trim()} onClick={() => act('recover')}>{operation === 'recover' ? <Busy>Sending code…</Busy> : 'Recover another workspace'}</button>}
      {step && <button type="button" disabled={busy} onClick={() => { setStep(null); setCode(''); setMessage(''); }}>Use another email or request a new code</button>}
    </form>}
    <div ref={widget} />
    <p role="status">{message}</p>
    <p><Link href="/dashboard">Continue to LetsSplit</Link></p>
    {identity && <button className="btn-secondary" disabled={busy} onClick={() => act('forget')}>{operation === 'forget' ? <Busy>Signing out…</Busy> : 'Sign out on this device'}</button>}
  </main>;
}
