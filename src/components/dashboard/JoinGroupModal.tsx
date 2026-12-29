'use client';

import { errorMessage } from '@/lib/display';
import { Busy } from '../ui/Brand';
import { createClient } from '@/lib/supabase/client';
import { useProgressRouter } from '@/components/ui/GlobalLoader';
import { useState } from 'react';
import Sheet from '../ui/Sheet';

export default function JoinGroupModal({ onClose }: { onClose: () => void }) {
  const [inviteCode, setInviteCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const router = useProgressRouter();
  const supabase = createClient();

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (!inviteCode.trim()) return;

    setLoading(true);
    setError('');

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { error: joinError } = await supabase.rpc('request_group_membership', {
        p_invite_code: inviteCode.trim(),
      });
      if (joinError) throw joinError;

      setSuccess(true);
      router.refresh();
      
    } catch (err) {
      setError(errorMessage(err, 'Couldn’t send your request to join this group.'));
      setLoading(false);
    }
  };

  return <Sheet title={success ? 'Request sent' : 'Join a group'} onClose={onClose} busy={loading && !success}>
    {success ? <div className="stack">
      <p role="status">The group will appear in My groups when an owner or admin approves your request.</p>
      <button className="btn-primary" onClick={onClose}>Done</button>
    </div> : <form onSubmit={handleJoin} className="stack">
      <p>Enter the invitation code from your group.</p>
      <label>Invite code<input className="input-field" value={inviteCode} onChange={e => setInviteCode(e.target.value)}
        required autoCapitalize="none" spellCheck={false} autoComplete="off" placeholder="Ab3xK9mQ" /></label>
      {error && <p className="danger" role="alert">{error}</p>}
      <button className="btn-primary" disabled={loading || !inviteCode.trim()}>{loading ? <Busy>Sending request…</Busy> : 'Request to join'}</button>
    </form>}
  </Sheet>;
}
