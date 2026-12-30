// Keep invite codes in a fragment so they stay out of HTTP requests, previews and referrers.
export function inviteCode(value: unknown) {
  if (typeof value !== 'string') return '';
  const code = value.trim();
  return /^[a-zA-Z0-9+_=-]{1,64}$/.test(code) ? code : '';
}

export function invitePath(value: string) {
  const code = inviteCode(value);
  return code ? '/j#' + code : '';
}

export function parseInvite(value: string, origin: string) {
  const code = inviteCode(value);
  if (code) return code;
  try {
    const link = new URL(value.trim(), origin);
    if (link.origin !== origin || link.pathname !== '/j' || link.search || link.username || link.password) return '';
    return inviteCode(decodeURIComponent(link.hash.slice(1)));
  } catch { return ''; }
}
