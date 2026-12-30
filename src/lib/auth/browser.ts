export async function submit(path: '/auth/otp' | '/auth/logout' | '/api/join', values: object) {
  try {
    const response = await fetch(path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values),
      credentials: 'same-origin', cache: 'no-store', redirect: 'error',
    });
    const result = await response.json();
    if (response.ok && result.ok) return { ok: true, error: '', wait: Number(result.wait) || 0 };
    return { ok: false, error: String(result.error || 'Please refresh and try again.'), wait: Number(result.wait) || 0 };
  } catch {
    return { ok: false, error: 'Couldn’t reach LetsSplit. Check your connection and try again.', wait: 0 };
  }
}

export function accountChanged() {
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel('letssplit-account');
    channel.postMessage('changed');
    channel.close();
  }
}

export function watchAccount() {
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('letssplit-account');
  if (channel) channel.onmessage = () => window.location.reload();
  const revalidate = (event: PageTransitionEvent) => { if (event.persisted) window.location.reload(); };
  window.addEventListener('pageshow', revalidate);
  return () => {
    channel?.close();
    window.removeEventListener('pageshow', revalidate);
  };
}
