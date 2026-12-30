import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { verified } from '@/lib/auth/identity';
import { Wordmark } from '../ui/Brand';
import LoginForm from './LoginForm';
import InvitePage from './InvitePage';
import SignOut from './SignOut';

export default async function AccountPage({ destination }: { destination?: string }) {
  const { data: { user } } = await (await createClient()).auth.getUser();
  const account = verified(user) ? { id: user.id, email: user.email } : null;
  if (account && destination) redirect(destination);
  const signup = process.env.LETSSPLIT_EMAIL_SIGNUP_ENABLED === 'true';
  return <main className="account-page">
    <section className="card auth-card">
      <Link className="brand" href="/" prefetch={false}><Wordmark /></Link>
      {user && !account ? <>
        <h1>Verification needed</h1>
        <p>This session has no verified email. Contact support before logging out if you still need access to its groups.</p>
        <SignOut account={user.id} />
      </> : destination ? <LoginForm signup={signup} destination={destination} /> :
        <InvitePage account={account} signup={signup} />}
    </section>
  </main>;
}
