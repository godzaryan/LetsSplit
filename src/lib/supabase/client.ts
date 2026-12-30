import { createClient as createDataClient } from '@supabase/supabase-js';
import { trackedFetch } from '../activity';

// The SDK formats queries. Only the server attaches the authenticated user's token.
function dataClient() {
  const url = typeof window === 'undefined' ? 'http://localhost'
    : window.location.origin + '/api/supabase-proxy';
  return createDataClient(url, 'same-origin-proxy', {
    accessToken: async () => null,
    global: {
      fetch(input, init) {
        const headers = new Headers(init?.headers);
        const account = typeof document !== 'undefined' && document.querySelector('[data-account]')?.getAttribute('data-account');
        if (account) headers.set('x-letssplit-account', account);
        return trackedFetch(input, { ...init, headers });
      },
    },
  });
}

let browser: ReturnType<typeof dataClient> | undefined;
export function createClient() {
  if (typeof window === 'undefined') return dataClient();
  return browser ??= dataClient();
}
