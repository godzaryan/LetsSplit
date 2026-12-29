'use client';

import { useState, useSyncExternalStore } from 'react';
import Image from 'next/image';
import { portraitCount, portraitSheet, portraitIndex } from '@/lib/portraits';
import { Check } from 'lucide-react';

export { portraitCount };

// Numeric choices are illustrations, never a source of account or payment identity.
function portraitStyle(index: number) {
  const id = Number.isInteger(index) && index >= 0 && index < portraitCount ? index : 0;
  const sheet = portraitSheet(id);
  const tile = id < 4 ? id : (id - 4) % 16;
  const side = sheet === 0 ? 2 : 4;
  const step = 100 / (side - 1);
  return {
    backgroundImage: `url("/faces-${sheet}.webp")`,
    backgroundPosition: `${tile % side * step}% ${Math.floor(tile / side) * step}%`,
    backgroundSize: `${side * 101}% ${side * 101}%`,
  };
}

function subscribe(listener: () => void) {
  window.addEventListener('storage', listener);
  window.addEventListener('portrait-change', listener);
  return () => {
    window.removeEventListener('storage', listener);
    window.removeEventListener('portrait-change', listener);
  };
}

export function readPortrait(key: string) {
  try {
    const saved = localStorage.getItem(`letssplit.face.${key}`);
    if (saved !== null && Number.isInteger(+saved) && +saved >= 0 && +saved < portraitCount) return +saved;
  } catch { /* Private browsing can disable preferences. */ }
  return null;
}

export function rememberPortrait(key: string, index: number) {
  try {
    localStorage.setItem(`letssplit.face.${key}`, String(index));
    window.dispatchEvent(new Event('portrait-change'));
    return true;
  } catch {
    return false;
  }
}

export function Face({ index, storageKey, large = false }: { index: number; storageKey?: string; large?: boolean }) {
  const saved = useSyncExternalStore(subscribe, () => storageKey ? readPortrait(storageKey) : null, () => null);
  return <span aria-hidden="true" className={large ? 'portrait' : 'avatar'} style={portraitStyle(saved ?? (index % portraitCount))} />;
}

// Sheet zero has two mixed pairs. The remaining sheets alternate women and men.
const women = [0, 2, ...Array.from({length: 32}, (_, i) => i < 16 ? i + 4 : i + 20)];
const all = women.flatMap(n => [n, n < 4 ? n + 1 : n + 16]);

export function ProfileAvatar({ name, url }: {name: string; url?: string | null}) {
  const index = portraitIndex(url);
  const [failed, setFailed] = useState<string>();
  if (index !== null) return <Face index={index} />;
  // Keep existing provider photos usable without accepting arbitrary image hosts.
  if (url && failed !== url && /^https:\/\/lh\d+\.googleusercontent\.com\//i.test(url)) {
    return <Image unoptimized className="avatar" src={url} width={96} height={96} alt=""
      referrerPolicy="no-referrer" onError={() => setFailed(url)} />;
  }
  return <span className="avatar initials" aria-hidden="true">{Array.from(name.trim())[0]?.toUpperCase() || '?'}</span>;
}

export function FacePicker({ value, onChange, profile = false }: {
  value: number | null; onChange: (n: number) => void; profile?: boolean;
}) {
  const [filter, setFilter] = useState(() =>
    profile && value !== null ? women.includes(value) ? 'Women' : 'Men' : 'All');
  const choices = filter === 'All' ? all : filter === 'Women' ? women : all.filter(i => !women.includes(i));
  const filters = profile ? ['All', 'Men', 'Women'] : ['All', 'Women', 'Men'];
  return <div className="picker">
    <div className="between">
      {!profile && <strong>Choose a portrait</strong>}
      <div className="segments" role="group" aria-label="Avatar choices">
        {filters.map(label => <button key={label} type="button" aria-pressed={filter === label}
          onClick={() => setFilter(label)}>{profile && label !== 'All' ? label === 'Women' ? 'Female' : 'Male' : label}</button>)}
      </div>
    </div>
    <div className="choices" key={filter} role="group" aria-label="Portraits">
      {choices.map(index => <button key={index} type="button" aria-pressed={value === index}
        aria-label={`Portrait ${index + 1}`} onClick={() => onChange(index)}>
        <Face index={index} large />
        {value === index && <span><Check size={14} strokeWidth={3} /></span>}
      </button>)}
    </div>
  </div>;
}
