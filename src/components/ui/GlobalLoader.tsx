'use client';

import { createContext, startTransition, useContext, useSyncExternalStore, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { hasActivity, subscribe } from '@/lib/activity';

const Transition = createContext(startTransition);
const idle = () => false;

export function useProgressRouter() {
  const router = useRouter();
  const transition = useContext(Transition);
  return {
    push: (destination: string) => transition(() => router.push(destination)),
    refresh: () => transition(() => router.refresh()),
  };
}

export default function GlobalLoader({ children }: { children: React.ReactNode }) {
  // Keep the transition alive when the dialog that started it closes.
  const [pending, transition] = useTransition();
  const fetching = useSyncExternalStore(subscribe, hasActivity, idle);
  return <Transition.Provider value={transition}>
    {pending || fetching ? <div className="progress-rail" role="status" aria-label="Loading">
      <span className="sr-only">Loading…</span>
    </div> : null}
    {children}
  </Transition.Provider>;
}
