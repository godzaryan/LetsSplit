'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { watchAccount } from '@/lib/auth/browser';
import { parseInvite } from '@/lib/auth/invites';
import { JoinRequest } from '../dashboard/JoinGroupModal';
import { Busy } from '../ui/Brand';
import LoginForm from './LoginForm';

function subscribe(update: () => void) {
  window.addEventListener('hashchange', update);
  return () => window.removeEventListener('hashchange', update);
}

export default function InvitePage({ account, signup }: {
  account: { id: string; email: string } | null; signup: boolean;
}) {
  const invitation = useSyncExternalStore(subscribe,
    () => parseInvite('/j' + window.location.hash, window.location.origin), () => null);
  useEffect(() => account ? watchAccount() : undefined, [account]);
  if (invitation === null) return <Busy>Opening invitation…</Busy>;
  if (!invitation) return <><h1>Incomplete link</h1><p>Ask for the full invitation link, including the part after #.</p></>;
  if (!account) return <LoginForm signup={signup} />;
  return <>
    <h1>Join a group</h1>
    <p>Logged in as <strong>{account.email}</strong></p>
    <JoinRequest key={invitation} accountId={account.id} invitation={invitation}
      onDone={() => window.location.replace('/dashboard')} />
    <a href="/dashboard">Back to my groups</a>
  </>;
}
