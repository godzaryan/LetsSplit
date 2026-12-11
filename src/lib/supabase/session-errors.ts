import type { AuthError } from '@supabase/supabase-js';

// Network and upstream failures must never be interpreted as a new visitor.
export function isMissingSession(error: AuthError | null) {
  return error?.name === 'AuthSessionMissingError' ||
    error?.code === 'session_not_found' ||
    error?.code === 'session_expired' ||
    error?.code === 'refresh_token_not_found' ||
    error?.code === 'refresh_token_already_used' ||
    error?.code === 'bad_jwt' ||
    error?.code === 'user_not_found';
}
