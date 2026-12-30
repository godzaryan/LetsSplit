'use client';

import { useState } from 'react';
import { Share, Link2, Check } from 'lucide-react';
import { invitePath } from '@/lib/auth/invites';
import type { Group } from '@/lib/ledger';

export type Invitation = Pick<Group, 'invite_code' | 'invite_expires_at'>;

export default function ShareInvite({ group }: { group: Invitation }) {
  const [result, setResult] = useState('');
  const path = invitePath(group.invite_code);
  const expiry = group.invite_expires_at && new Date(group.invite_expires_at);
  const [openedAt] = useState(Date.now);
  const expired = expiry && expiry.getTime() <= openedAt;
  const nativeShare = typeof navigator !== 'undefined' && !!navigator.share;

  async function share(native: boolean) {
    const url = window.location.origin + path;
    try {
      if (native) await navigator.share({ title: 'Join my group on LetsSplit', url });
      else {
        await navigator.clipboard.writeText(url);
        setResult('copied');
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) setResult(url);
    }
  }

  return <div className="stack share-invite">
    <h3>Invite people</h3>
    {!path || expired ? <p>{expired ? 'This invite has expired.' : 'The invite link is unavailable.'}</p> : <>
      <p>Send a private link. Each person verifies their email and waits for approval.</p>
      <div className="actions">
        {nativeShare && <button className="btn-primary" onClick={() => share(true)}><Share size={18} />Share link</button>}
        <button className={nativeShare ? 'btn-secondary' : 'btn-primary'} onClick={() => share(false)} aria-live="polite">
          {result === 'copied' ? <><Check size={18} />Link copied</> : <><Link2 size={18} />Copy link</>}
        </button>
      </div>
      {result && result !== 'copied' && <label>Copy this link<input className="input-field" readOnly value={result} onFocus={e => e.target.select()} /></label>}
      {expiry && <small>Expires {expiry.toLocaleDateString()}</small>}
    </>}
  </div>;
}
