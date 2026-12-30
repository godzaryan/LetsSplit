import { verified } from '@/lib/auth/identity';
import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import DashboardShell from '@/components/dashboard/DashboardShell';

export { privatePage as metadata } from '@/lib/seo';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!verified(user)) {
    redirect('/auth/login');
  }

  const [{ data: memberships }, { data: profile }] = await Promise.all([
    supabase.from('group_members')
      .select('group_id,role,status,groups(name,currency)')
      .eq('user_id', user.id).eq('is_ghost', false),
    supabase.from('users').select('id,display_name,avatar_url,upi_id,updated_at').eq('id', user.id).single(),
  ]);

  const groups = memberships?.map(m => {
    const group = Array.isArray(m.groups) ? m.groups[0] : m.groups;
    return {
      id: m.group_id,
      name: group?.name || 'Pending group',
      currency: group?.currency,
      role: m.role,
      status: m.status,
    };
  }) ?? [];

  return (
    <DashboardShell key={user.id} accountId={user.id} user={profile ? { ...profile, email: user.email } : null} groups={groups}>
      {children}
    </DashboardShell>
  );
}
