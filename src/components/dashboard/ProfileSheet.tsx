'use client';

import { useRef, useState, type FormEvent } from 'react';
import { ArrowUpRight, Camera, Check, KeyRound, Pencil } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { portraitIndex, portraitUrl } from '@/lib/portraits';
import { Busy } from '../ui/Brand';
import { FacePicker, ProfileAvatar } from '../ui/Faces';
import { useProgressRouter } from '../ui/GlobalLoader';
import Link from '../ui/ProgressLink';
import Sheet from '../ui/Sheet';

export interface Profile {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  upi_id: string | null;
  email: string | null;
  updated_at: string | null;
}

type Props = { user: Profile | null; onClose: () => void; onSaved: () => void };

export default function ProfileSheet({ user, onClose, onSaved }: Props) {
  const router = useProgressRouter();
  const [original] = useState(user);
  const [name, setName] = useState(original?.display_name ?? '');
  const [upi, setUpi] = useState(original?.upi_id ?? '');
  const [avatar, setAvatar] = useState(original?.avatar_url ?? null);
  const [screen, setScreen] = useState<'edit' | 'avatar' | 'close' | 'recover'>('edit');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);

  if (!original) return <Sheet title="My profile" onClose={onClose}>
    <div className="stack">
      <p role="alert">Your profile could not be loaded.</p>
      <button className="btn-primary" onClick={() => { onClose(); router.refresh(); }}>Refresh workspace</button>
      <Link href="/auth/recover" className="btn-secondary">Recovery & device access</Link>
    </div>
  </Sheet>;

  // Leave untouched fields alone, including legacy photos and payment details.
  const changes: Partial<Pick<Profile, 'display_name' | 'upi_id' | 'avatar_url'>> = {};
  if (name.trim() !== (original.display_name ?? '').trim()) changes.display_name = name.trim();
  if (upi.trim() !== (original.upi_id ?? '').trim()) changes.upi_id = upi.trim() || null;
  if (avatar !== original.avatar_url) changes.avatar_url = avatar;
  const dirty = Object.keys(changes).length > 0;
  const goBack = () => setScreen('edit');

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!original || !dirty || saving.current) return;
    if (!name.trim() || name.trim().length > 100) return setError('Enter a display name up to 100 characters.');
    if (changes.upi_id && (changes.upi_id.length > 254 || !/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(changes.upi_id))) {
      return setError('Use a UPI ID like yourname@bank or leave the field empty.');
    }
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      const supabase = createClient();
      const { data: { user: current }, error: authError } = await supabase.auth.getUser();
      if (authError || current?.id !== original.id) {
        setError('Could not confirm this workspace. Refresh before saving.');
        return;
      }
      let update = supabase.from('users').update(changes).eq('id', current.id);
      if (original.updated_at) update = update.eq('updated_at', original.updated_at);
      const { data, error: updateError } = await update.select('id').maybeSingle();
      if (updateError) throw updateError;
      if (data?.id !== original.id) {
        setError('This profile changed or could not be updated. Reopen it to check the latest details.');
        router.refresh();
        return;
      }
      onSaved();
    } catch {
      setError('Could not save your profile. Check your connection and try again.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  if (screen === 'avatar') return <Sheet key="avatar" title="Choose avatar" className="profile-sheet avatar-browser" onClose={goBack}>
    <div className="stack">
      <FacePicker profile value={portraitIndex(avatar)} onChange={index => {
        setAvatar(portraitUrl(index));
        goBack();
      }} />
      <div className="between">
        <button className="btn-secondary" onClick={goBack}>Back</button>
        <button className="text-link" onClick={() => { setAvatar(null); goBack(); }}>Use initials</button>
      </div>
    </div>
  </Sheet>;

  if (screen !== 'edit') return <Sheet key="discard" title="Discard profile changes?" onClose={goBack}>
    <div className="stack">
      <p>Your saved profile will stay as it was.</p>
      <div className="actions">
        <button className="btn-primary" onClick={goBack}>Keep editing</button>
        <button className="btn-secondary danger" onClick={() => {
          onClose();
          if (screen === 'recover') router.push('/auth/recover');
        }}>Discard changes</button>
      </div>
    </div>
  </Sheet>;

  return <Sheet key="profile" title="My profile" className="profile-sheet" busy={busy}
    onClose={() => dirty ? setScreen('close') : onClose()}>
    <form className="stack profile-editor" onSubmit={save}>
      <button className="profile-hero" type="button" aria-label="Change avatar" disabled={busy}
        onClick={() => setScreen('avatar')}>
        <span className="profile-picture">
          <ProfileAvatar name={name || 'Profile'} url={avatar} />
          <span className="camera"><Camera size={15} /></span>
        </span>
        <span className="profile-identity">
          <strong>{name.trim() || 'Your name'}</strong>
          {original.email && <small>{original.email}</small>}
          <span className="text-link">Change avatar <Pencil size={14} /></span>
        </span>
      </button>
      <label>Display name
        <input className="input-field" value={name} placeholder="Your name" autoComplete="nickname" required
          disabled={busy} maxLength={100} onChange={e => { setName(e.target.value); setError(''); }} />
      </label>
      <label>UPI ID (optional)
        <input className="input-field" value={upi} placeholder="yourname@bank" autoCapitalize="none"
          autoComplete="off" spellCheck={false} disabled={busy} maxLength={254}
          onChange={e => { setUpi(e.target.value); setError(''); }} />
      </label>
      <small>Group members can see these details. Names and payment details set in a group take priority.</small>
      {busy ? <span className="row"><KeyRound size={18} /> Recovery & device access</span> :
        <Link className="recovery-link" href="/auth/recover" prefetch={false} onClick={event => {
          if (dirty) { event.preventDefault(); setScreen('recover'); }
          else onClose();
        }}><KeyRound size={18} /> Recovery & device access <ArrowUpRight size={16} /></Link>}
      {error && <p className="danger" role="alert">{error}</p>}
      <button type="submit" className="btn-primary" disabled={!dirty || busy || !name.trim()}>
        {busy ? <Busy>Saving profile…</Busy> : <><Check size={18} />Save changes</>}
      </button>
    </form>
  </Sheet>;
}
