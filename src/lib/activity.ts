// A completion releases only its own request. No global fetch patch or request data retained.
let active = 0;
const listeners = new Set<() => void>();

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const hasActivity = () => active > 0;

export function beginActivity() {
  active++;
  if (active === 1) listeners.forEach(listener => listener());
  let done = false;
  return () => {
    if (done) return;
    done = true;
    active--;
    if (!active) listeners.forEach(listener => listener());
  };
}

export const trackedFetch: typeof fetch = async (input, init) => {
  if (typeof window === 'undefined') return fetch(input, init);
  const finish = beginActivity();
  try {
    return await fetch(input, init);
  } finally {
    finish();
  }
};
