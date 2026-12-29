'use client';

import { Busy } from '../ui/Brand';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import Sheet from '../ui/Sheet';

export default function UpiPromptModal({ userId, initialValue, onComplete }: { userId: string, initialValue: string, onComplete: () => void }) {
  const [upiId, setUpiId] = useState(initialValue);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const supabase = createClient();

  // Pattern for validating UPI ID (e.g., username@bank)
  const upiRegex = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');

    const trimmedId = upiId.trim();

    if (!trimmedId) {
      setError('UPI ID cannot be empty');
      return;
    }

    if (!upiRegex.test(trimmedId)) {
      setError('Invalid UPI ID format. Expected format: username@bank');
      return;
    }

    setLoading(true);

    try {
      const { error: updateError } = await supabase
        .from('users')
        .update({ upi_id: trimmedId })
        .eq('id', userId);

      if (updateError) throw updateError;
      
      onComplete();
    } catch (err: any) {
      setError(err.message || 'Failed to save UPI ID');
      setLoading(false);
    }
  };

  return <Sheet title="UPI details" busy={loading} onClose={onComplete}>
    <form className="stack" onSubmit={handleSubmit}>
      <label>Your UPI ID
        <input className="input-field" placeholder="yourname@bank" required value={upiId}
          onChange={e => { setUpiId(e.target.value); setError(''); }} />
      </label>
      {error && <p className="danger" role="alert">{error}</p>}
      <button className="btn-primary" disabled={loading || !upiId.trim()}>{loading ? <Busy>Saving UPI ID…</Busy> : 'Save UPI ID'}</button>
    </form>
  </Sheet>;
}
