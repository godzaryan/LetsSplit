'use client';

import { useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { submit } from '@/lib/auth/browser';
import { parseInvite } from '@/lib/auth/invites';
import { Busy } from '../ui/Brand';
import { useProgressRouter } from '../ui/GlobalLoader';
import Sheet from '../ui/Sheet';

export function JoinRequest({ accountId, invitation, onDone }: {
  accountId: string; invitation?: string; onDone: () => void;
}) {
  const [input, setInput] = useState('');
  const [state, setState] = useState<'ready' | 'waiting' | 'sent'>('ready');
  const [error, setError] = useState('');
  const pending = useRef(false);

  async function join() {
    if (pending.current) return;
    const code = invitation || parseInvite(input, window.location.origin);
    if (!code) return setError('Paste the complete LetsSplit invitation link or code.');
    pending.current = true;
    setError('');
    setState('waiting');
    const result = await submit('/api/join', { account: accountId, code });
    if (result.ok) return setState('sent');
    setError(result.error);
    setState('ready');
    pending.current = false;
  }

  if (state === 'sent') return <div className="stack">
    <p role="status">Request sent. You’ll see the group in My groups once you’re approved.</p>
    <button className="btn-primary" onClick={onDone}><Check size={18} />My groups</button>
  </div>;

  return <form className="stack" onSubmit={e => { e.preventDefault(); void join(); }}>
    {!invitation && <label>Invitation link or code
      <input className="input-field" value={input} onChange={e => { setInput(e.target.value); setError(''); }}
        placeholder="Paste your invitation" required maxLength={512} autoComplete="off" spellCheck={false} autoCapitalize="none" />
    </label>}
    <p>An owner or admin needs to approve your request before you can see the group.</p>
    {error && <p className="danger" role="alert">{error}</p>}
    <button className="btn-primary" disabled={state === 'waiting' || !(invitation || input.trim())}>
      {state === 'waiting' ? <Busy>Sending request…</Busy> : 'Request to join'}
    </button>
  </form>;
}

export default function JoinGroupModal({ accountId, onClose }: { accountId: string; onClose: () => void }) {
  const router = useProgressRouter();
  const finish = () => { onClose(); router.refresh(); };
  return <Sheet title="Join a group" onClose={finish}><JoinRequest accountId={accountId} onDone={finish} /></Sheet>;
}
