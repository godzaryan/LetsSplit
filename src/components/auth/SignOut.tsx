'use client';

import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { accountChanged, submit } from '@/lib/auth/browser';

export default function SignOut({ account, disabled, dirty }: { account: string; disabled?: boolean; dirty?: boolean }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function exit() {
    if (busy || (dirty && !window.confirm('Discard your profile changes and log out?'))) return;
    setBusy(true);
    const result = await submit('/auth/logout', { account });
    if (!result.ok) {
      setBusy(false);
      return setError(result.error);
    }
    accountChanged();
    window.location.replace('/auth/login');
  }
  return <>
    <button type="button" className="logout-link" onClick={exit} disabled={disabled || busy}>
      <LogOut size={18} />{busy ? 'Logging out…' : 'Log out on this device'}
    </button>
    {error && <p role="alert" className="danger">{error}</p>}
  </>;
}
