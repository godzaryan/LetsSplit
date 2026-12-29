'use client';

import { Wordmark, WorkspaceLoader } from '@/components/ui/Brand';
import { Face } from '@/components/ui/Faces';
import Link from '@/components/ui/ProgressLink';
import { useCallback, useEffect, useRef, useState } from 'react';
import { openGuestSession, sessionSeen } from '@/lib/supabase/guest';
import { captchaToken } from '@/lib/supabase/captcha';

export default function GuestStart() {
  const widget = useRef<HTMLDivElement>(null);
  const running = useRef(false);
  const [message, setMessage] = useState('');
  const [retry, setRetry] = useState(false);
  const [choice, setChoice] = useState(false);

  const open = useCallback(async (allowNew = false) => {
    if (running.current) return;
    running.current = true;
    setRetry(false);
    setChoice(false);
    try {
      if (new URLSearchParams(location.search).has('returning')) localStorage.setItem(sessionSeen, '1');
      if (await openGuestSession(() => captchaToken(widget.current), allowNew)) {
        const next = new URLSearchParams(location.search).get('next') || '';
        location.replace(/^\/dashboard(?:\/group\/[a-f\d-]{36})?$/i.test(next) ? next : '/dashboard');
      } else {
        setMessage('This browser previously opened a workspace. Recover it by email, or start a separate guest workspace.');
        setChoice(true);
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not open your workspace.');
      setRetry(true);
    } finally {
      running.current = false;
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void open(); }, 0);
    return () => window.clearTimeout(timer);
  }, [open]);
  return <main className="card auth-card" style={{ margin: '12vh auto', maxWidth: 480, padding: 28 }}>
    {retry || choice ? <>
      <div className="welcome-faces">{[0,1,2,3].map(i => <Face key={i} index={i} large />)}</div>
      <h1><Wordmark /></h1>
      <p role="status">{message}</p>
    </> : <WorkspaceLoader label="Opening your workspace…" />}
    <div ref={widget} />
    {retry && <button className="btn-primary" onClick={() => open()}>Retry</button>}
    {choice && <button className="btn-secondary" onClick={() => open(true)}>Start a new guest workspace</button>}
    <p><Link href="/auth/recover">Recover an existing workspace</Link></p>
  </main>;
}
