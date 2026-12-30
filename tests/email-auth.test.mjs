import test from 'node:test';
import assert from 'node:assert/strict';
import { afterLogin, loginEmail, mailboxBucket, otpProblem, verified } from '../src/lib/auth/identity.ts';
import { invitePath, parseInvite } from '../src/lib/auth/invites.ts';

test('only a confirmed, nonanonymous Auth email qualifies for group access', () => {
  const user = { email: 'person@example.org', email_confirmed_at: '2026-01-01T00:00:00Z' };
  assert.ok(verified(user));
  for (const invalid of [null, {}, { ...user, email: ' ' }, { ...user, is_anonymous: true },
    { ...user, email_confirmed_at: null, user_metadata: { email_verified: true } }]) {
    assert.equal(verified(invalid), false);
  }
});

test('email validation rejects invalid input and preserves mailbox identity', () => {
  assert.equal(loginEmail(' A.Lex+Room@Gmail.com '), 'a.lex+room@gmail.com');
  assert.equal(mailboxBucket('a.lex+room@gmail.com'), mailboxBucket('alex@googlemail.com'));
  assert.notEqual(mailboxBucket('a.lex@example.org'), mailboxBucket('alex@example.org'));
  for (const invalid of [null, 1, 'x@', '@mail.com', 'a@a@b.com', 'a@-host.com', 'a@host', '.a@x.net',
    'a..b@c.org', 'a b@c.org', 'a@foo.com\ncc:other@example.org', 'a'.repeat(65) + '@foo.com']) {
    assert.equal(loginEmail(invalid), '');
  }
});

test('OTP errors translate into actionable messages with no raw provider response', () => {
  assert.equal(otpProblem('captcha_failed', 400, false).status, 400);
  assert.equal(otpProblem('over_email_send_rate_limit', 400, false).status, 429);
  assert.match(otpProblem('otp_expired', 403, true).error, /incorrect or has expired/);
  assert.equal(otpProblem('unexpected_failure', 500, true).status, 503);
  assert.equal(otpProblem('email_address_invalid', 422, false).status, 400);
});

test('login returns only to an exact group URL or the dashboard', () => {
  const path = '/dashboard/group/12345678-1234-1234-1234-123456789abc';
  assert.equal(afterLogin(path), path);
  for (const other of [null, '//example.org', '/dashboard?to=elsewhere', 'https://example.org', '/dashboard/../j']) {
    assert.equal(afterLogin(other), '/dashboard');
  }
});

test('short invitations preserve case and legacy codes, keep the token out of the request and check the origin', () => {
  const base = 'https://letssplit.example';
  for (const code of ['Ab3xK9mQ', 'aB+cdE', '09-Z_a']) {
    assert.equal(invitePath(code), '/j#' + code);
    assert.equal(parseInvite(base + invitePath(code), base), code);
    assert.equal(parseInvite(code, base), code);
    assert.equal(new URL(invitePath(code), base).pathname, '/j');
  }
  for (const invalid of ['/j', '/j#%ZZ', '/j#x/y', '/j?code=123', 'https://elsewhere.example/j#ABC',
    'https://u@letssplit.example/j#ABC', 'x'.repeat(65)]) assert.equal(parseInvite(invalid, base), '');
});
