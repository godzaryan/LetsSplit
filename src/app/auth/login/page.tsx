import AccountPage from '@/components/auth/AccountPage';
import { afterLogin } from '@/lib/auth/identity';

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <AccountPage destination={afterLogin((await searchParams).next)} />;
}
