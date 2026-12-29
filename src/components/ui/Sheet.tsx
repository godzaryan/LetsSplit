'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll';

export default function Sheet({ title, onClose, children, busy = false, className = '' }: {
  title: string; onClose: () => void; children: ReactNode; busy?: boolean; className?: string;
}) {
  useLockBodyScroll();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog className={`sheet ${className}`} ref={ref} aria-label={title} aria-busy={busy}
    onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}
    onClick={e => {
      if (e.target !== ref.current || busy) return;
      const box = e.currentTarget.getBoundingClientRect();
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) onClose();
    }}>
    {busy && <div className="progress-rail" aria-hidden="true" />}
    <div className="sheet-body">
      <div className="between sheet-top">
        <h2>{title}</h2>
        <button type="button" aria-label="Close" className="round" onClick={onClose} disabled={busy}><X size={19} /></button>
      </div>
      {children}
    </div>
  </dialog>;
}
